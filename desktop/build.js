/* ============ COMPILARE IL DOCUMENTO INTERO (Tavolo EditorTeX, PIANO-EDITORTEX.md fase E2) ============
   Modulo Node puro (niente Electron), così si prova da solo: node tests/test_build.mjs.
   Come latexmk: si compila, si lancia BibTeX o Biber se il documento ha una bibliografia (decisione 5: si capisce
   dall'.aux e dal .bcf) e si ricompila finché il log chiede «Rerun» o i file di servizio (.aux, .toc, …) cambiano,
   al massimo 4 volte in più. Motore: pdflatex, xelatex o lualatex (decisione 3).
   Dove: nella cartella del .tex (folder.docDir), come LaTeX da solo: i file di servizio (.aux, .log, .toc, .bbl,
   .synctex.gz…) e il PDF restano lì. Si compila «\input{lezione.tex}» con -jobname; TeX trova i file del progetto nella
   cartella del .tex (TEXINPUTS), con il loro percorso vero nel log e nel .synctex. Se la compilazione non riesce, il PDF
   di prima torna com'era. (Con dir diversa dalla cartella del .tex, per le prove, il PDF riuscito si copia accanto al .tex.)
   Sicurezza come nella fase A2: -no-shell-escape, openin_any=p, openout_any=p, limite di tempo su tutti i passaggi.
   Il log: -file-line-error e max_print_line grande, così errori e avvisi hanno file e riga (apps/editortex/js/04-texlog.js). */
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');
const tex = require('./compile');

const ENGINES = ['pdflatex', 'xelatex', 'lualatex'];
const MAX_RERUN = 4;
const MAX_TIMEOUT = 600000;
const SERVICE = ['aux', 'toc', 'lof', 'lot', 'out', 'nav', 'snm', 'bcf'];
const RERUN = /Rerun to get|Please rerun|Rerun LaTeX|may have changed\. Rerun|Please \(re\)run (?:LaTeX|pdfLaTeX)|\(rerunfilecheck\)\s+Rerun|Rerun to get outlines right|Temporary extra page added/;

const BIBKEYS = new Map();   /* cartella|job → {bibtex|biber: impronta} */
const exeName = n => tex.WIN ? n + '.exe' : n;
const isFile = f => { try { return fs.statSync(f).isFile(); } catch (e) { return false; } };

/* un programma della stessa distribuzione di pdflatex (xelatex, lualatex, bibtex, biber): prima accanto a lui, poi
   negli stessi posti in cui si cerca pdflatex. Basta che il file ci sia: --version a Biber può fallire anche quando
   funziona per compilare (e un Biber rotto lo dice meglio il suo .blg) */
function findTool(name, base){
  const near = base && base.path ? path.join(path.dirname(base.path), exeName(name)) : null;
  if (near && isFile(near)) return near;
  for (const c of tex.candidates(process.env, exeName(name))) if (isFile(c)) return c;
  return null;
}

/* i consigli quando manca qualcosa */
function installHint(what, base){
  const miktex = base && base.miktex;
  if (what === 'latex') return process.platform === 'darwin'
    ? 'Installa MacTeX (tug.org/mactex) o MiKTeX (miktex.org), poi «Compilatore LaTeX…» nel menu File → Cerca di nuovo.'
    : 'Installa MiKTeX (miktex.org) o TeX Live (tug.org/texlive), poi «Compilatore LaTeX…» nel menu File → Cerca di nuovo.';
  const pkg = { xelatex: 'xetex', lualatex: 'luatex', biber: 'biber', bibtex: 'bibtex' }[what] || what;
  return miktex
    ? `Apri MiKTeX Console → Pacchetti, cerca «${pkg}» e installalo; oppure scegli pdfLaTeX nelle Impostazioni.`
    : `Con TeX Live o MacTeX, in un terminale: sudo tlmgr install ${pkg}; oppure scegli pdfLaTeX nelle Impostazioni.`;
}

const hash = s => crypto.createHash('sha1').update(s).digest('hex');
async function readOr(f, enc){ try { return await fsp.readFile(f, enc); } catch (e) { return null; } }

/* le citazioni di BibTeX: le righe che contano dell'.aux principale e di quelli inclusi (\@input{cap/uno.aux}) */
async function bibtexKey(dir, job, texDir){
  const seen = new Set(); let lines = []; const bibs = new Set();
  async function walk(rel){
    if (seen.has(rel) || seen.size > 200) return; seen.add(rel);
    const t = await readOr(path.join(dir, rel), 'utf8'); if (t == null) return;
    for (const l of t.split(/\r?\n/)){
      if (/^\\(citation|bibdata|bibstyle|abx@aux@)/.test(l)) lines.push(l);
      const b = /^\\bibdata\{([^}]*)\}/.exec(l); if (b) for (const n of b[1].split(',')) if (n.trim()) bibs.add(n.trim());
      const m = /^\\@input\{([^}]+)\}/.exec(l); if (m) await walk(m[1]);
    }
  }
  await walk(job + '.aux');
  if (!lines.some(l => l.startsWith('\\bibdata'))) return null;
  /* anche il contenuto dei .bib: cambiando una voce si rilancia BibTeX */
  for (const b of [...bibs].sort()){
    const f = path.join(texDir, /\.bib$/i.test(b) ? b : b + '.bib');
    lines.push('#' + b + ':' + hash((await readOr(f)) || ''));
  }
  return hash(lines.join('\n'));
}
async function biberKey(dir, job, texDir){
  const bcf = await readOr(path.join(dir, job + '.bcf'), 'utf8');
  if (bcf == null) return null;
  const parts = [bcf];
  for (const m of bcf.matchAll(/<bcf:datasource[^>]*>([^<]+)<\/bcf:datasource>/g)){
    const f = path.isAbsolute(m[1]) ? m[1] : path.join(texDir, m[1]);
    parts.push('#' + m[1] + ':' + hash((await readOr(f)) || ''));
  }
  return hash(parts.join('\n'));
}
/* l'.aux senza le righe che ci sono sempre: un documento senza riferimenti né indice non chiede un secondo passaggio */
const TRIVIAL = /^\\relax\s*$|^\\gdef \\@abspage@last\{\d+\}\s*$/;
async function serviceHash(dir, job){
  const out = {};
  for (const e of SERVICE){
    let b = await readOr(path.join(dir, job + '.' + e));
    if (b && e === 'aux'){ const t = b.toString('utf8').split(/\r?\n/).filter(l => l.trim() && !TRIVIAL.test(l)).join('\n'); b = t ? t : null; }
    else if (b && !b.length) b = null;
    out[e] = b ? hash(b) : null;
  }
  return out;
}

/* opt: {dir, texDir, main (nome del .tex dentro texDir), job, pdf (dove copiarlo), subdirs ([rel] da texDir),
         engine: {path, miktex}, engineName, timeout}
   → {ok, pdf, synctex, log, blg, bibTool, passes:[nomi], ms, error?, hint?, saved?, saveError?} */
async function compileDocument(opt){
  const t0 = Date.now();
  const { dir, texDir, main, job, engine } = opt;
  const engineName = ENGINES.includes(opt.engineName) ? opt.engineName : 'pdflatex';
  const timeout = Math.min(Math.max(2000, +opt.timeout || 180000), MAX_TIMEOUT);
  const passes = [];
  const res = (x) => ({ ok: false, pdf: null, synctex: null, log: '', blg: null, bibTool: null, passes, ms: Date.now() - t0, ...x });
  if (!engine || !engine.path) return res({ error: `${engineName} non trovato`, hint: installHint(engineName === 'pdflatex' ? 'latex' : engineName, engine) });

  /* nella cartella del .tex (il caso dell'EditorTeX) il .tex principale è lì: guai a toccarlo */
  const here = path.resolve(dir) === path.resolve(texDir);
  await fsp.mkdir(dir, { recursive: true });
  if (!here){
    for (const d of opt.subdirs || []) if (!d.split('/').some(p => !p || p === '..' || p.startsWith('.'))) await fsp.mkdir(path.join(dir, d), { recursive: true }).catch(() => {});
    /* in una cartella di lavoro a parte non ci dev'essere un file con il nome del principale: TeX prenderebbe quello */
    await fsp.rm(path.join(dir, main), { force: true }).catch(() => {});
  }
  /* il PDF che LaTeX scrive al suo posto: se la compilazione non riesce, torna quello di prima */
  const outPdf = path.join(dir, job + '.pdf');
  const prevPdf = await readOr(outPdf);

  const D = path.delimiter;
  const paths = '.' + D + texDir + D + (process.env.TEXINPUTS || '');
  const env = { ...process.env, openin_any: 'p', openout_any: 'p', shell_escape: 'f', max_print_line: '10000', error_line: '254', half_error_line: '238',
    TEXINPUTS: paths, BIBINPUTS: '.' + D + texDir + D + (process.env.BIBINPUTS || ''), BSTINPUTS: '.' + D + texDir + D + (process.env.BSTINPUTS || '') };
  const input = /[\s{}%#]/.test(main) ? `"${main}"` : main;
  const args = ['-interaction=nonstopmode', '-halt-on-error', '-file-line-error', '-no-shell-escape', '-synctex=1', `-jobname=${job}`];
  if (engine.miktex) args.push('-max-print-line=10000', ...tex.MIKTEX_INSTALLER);   /* i pacchetti mancanti si installano da soli */
  args.push(`\\input{${input}}`);

  let left = timeout, r = null, log = '', blg = null, bibTool = null, bibFail = false;
  /* l'impronta delle citazioni e dei .bib dell'ultima volta (in memoria: nella cartella non si scrive un file in più) */
  const keyId = path.resolve(dir) + '|' + job;
  const keys = BIBKEYS.get(keyId) || {};
  const latex = async () => {
    r = await tex.run(engine.path, args, dir, env, left);
    left -= r.ms; passes.push(engineName);
    log = (await readOr(path.join(dir, job + '.log'), 'utf8')) || r.out || '';
    return !r.killed && r.code === 0;
  };

  /* prima di ogni passaggio si guarda come sono i file di servizio: se dopo sono cambiati, serve un altro passaggio */
  let before = await serviceHash(dir, job);
  let ok = await latex(), reruns = 0;
  while (ok && left > 0){
    let ranBib = false;
    if (!bibFail){
      /* la bibliografia, se il documento ne ha una e se le citazioni o i .bib sono cambiati dall'ultima volta */
      const bk = await biberKey(dir, job, texDir), tk = bk ? null : await bibtexKey(dir, job, texDir);
      const tool = bk ? 'biber' : tk ? 'bibtex' : null, key = bk || tk;
      if (tool && (!isFile(path.join(dir, job + '.bbl')) || keys[tool] !== key || /Please \(re\)run Biber/.test(log))){
        bibTool = tool;
        const exe = findTool(tool, engine);
        if (!exe) return res({ log, error: `${tool === 'biber' ? 'Biber' : 'BibTeX'} non trovato: serve per la bibliografia`, hint: installHint(tool, engine), bibTool });
        const bargs = tool === 'biber' ? [`--input-directory=${texDir}`, job] : [...(engine.miktex ? tex.MIKTEX_INSTALLER : []), job];
        const b = await tex.run(exe, bargs, dir, env, left);
        left -= b.ms; passes.push(tool);
        blg = (await readOr(path.join(dir, job + '.blg'), 'utf8')) || b.out || '';
        if (b.killed){ r = b; break; }
        /* BibTeX esce con 1 quando ci sono solo avvisi */
        if (b.code === 0 || (tool === 'bibtex' && b.code === 1)){ keys[tool] = key; BIBKEYS.set(keyId, keys); }
        else { bibFail = true; if (!blg.trim()) blg = b.out; }
        ranBib = true;
      }
    }
    const after = await serviceHash(dir, job);
    const changed = JSON.stringify(before) !== JSON.stringify(after);
    if (!(ranBib || changed || RERUN.test(log)) || reruns >= MAX_RERUN || left <= 0) break;
    before = after;
    ok = await latex(); reruns++;
  }
  const pdf = await readOr(path.join(dir, job + '.pdf'));
  const sync = (await readOr(path.join(dir, job + '.synctex.gz'))) || (await readOr(path.join(dir, job + '.synctex'), 'utf8'));
  const out = res({ ok: ok && !!pdf && !r.killed, log, blg, bibTool,
    pdf: ok && pdf ? new Uint8Array(pdf) : null, synctex: ok && sync ? (typeof sync === 'string' ? sync : new Uint8Array(sync)) : null });
  if (r.killed){ out.ok = false; out.error = `Compilazione interrotta dopo ${Math.round(timeout / 1000)} s (limite di tempo)`; if (engine.miktex) out.hint = tex.MIKTEX_HINT; }
  else if (r.code === -1){ out.error = `${engineName} non si avvia: ${r.out}`; }
  else if (!out.ok && !out.error) out.error = 'Compilazione non riuscita';
  if (!out.ok){
    const miss = tex.missingFiles(log);
    if (miss.length) out.hint = engine.miktex ? tex.MIKTEX_HINT + ` (mancano: ${miss.join(', ')})`
      : `Manca un pacchetto (${miss.join(', ')}): con TeX Live o MacTeX trovalo con «tlmgr search --global --file ${miss[0]}» e installalo con «sudo tlmgr install <nome>».`;
    /* un .aux rotto (compilazione interrotta a metà) non deve rovinare la volta dopo */
    await fsp.rm(path.join(dir, job + '.aux'), { force: true }).catch(() => {});
    /* il PDF di prima torna com'era (LaTeX può averne lasciato uno a metà); senza un PDF di prima, niente PDF */
    if (prevPdf){ const now = await readOr(outPdf); if (!now || !now.equals(prevPdf)) await fsp.writeFile(outPdf, prevPdf).catch(() => {}); }
    else await fsp.rm(outPdf, { force: true }).catch(() => {});
  }
  /* MiKTeX che si ferma senza un errore nel log (tagliato a metà): di solito un pacchetto che non è riuscito a installare */
  if (!out.ok && engine.miktex && !r.killed && r.code !== -1 && !out.hint && !/^! /m.test(log))
    out.hint = 'MiKTeX si è fermato mentre cercava un pacchetto che manca e non è riuscito a installarlo: controlla la connessione a Internet, apri MiKTeX Console → Aggiornamenti, poi riprova.';
  if (bibFail && out.ok && !out.error) out.warning = `${bibTool === 'biber' ? 'Biber' : 'BibTeX'} non è riuscito: la bibliografia può mancare o essere vecchia`;
  if (out.ok && opt.pdf && path.resolve(opt.pdf) === path.resolve(outPdf)) out.saved = path.basename(opt.pdf);   /* già al suo posto */
  else if (out.ok && opt.pdf){
    const t = opt.pdf + '.tavolo-' + process.pid;
    try {
      await fsp.writeFile(t, pdf); await fsp.rename(t, opt.pdf); out.saved = path.basename(opt.pdf);
      /* il PDF sta accanto al .tex: non ne resta una seconda copia (documento.pdf, per un .tex dal nome con spazi) */
      await fsp.rm(outPdf, { force: true }).catch(() => {});
    }
    catch (e) { await fsp.rm(t, { force: true }).catch(() => {}); out.saveError = 'Il PDF non si salva accanto al .tex: ' + e.message; }
  }
  out.ms = Date.now() - t0;
  return out;
}

module.exports = { compileDocument, findTool, installHint, ENGINES, RERUN };
