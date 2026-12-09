/* ============ IL PONTE DI COMPILAZIONE (fase A2): pdflatex del computer ============
   Modulo Node puro (niente Electron), così si prova da solo: node tests/test_compile.mjs.
   - find(): trova pdflatex (impostazione a mano, PATH, posti soliti di MacTeX, TeX Live, MiKTeX) e ne legge la versione
   - compile(req): cartella temporanea, file controllati, pdflatex senza shell escape, limite di tempo, cartella cancellata
   - Queue: una compilazione alla volta per finestra; un «frame» nuovo sostituisce quello in coda, un «documento» mai
   Sicurezza di TeX: -no-shell-escape; openin_any=p e openout_any=p (TeX Live, MacTeX: niente letture né scritture
   fuori dalla cartella di lavoro). MiKTeX ignora queste due variabili: nega già le scritture fuori dalla cartella, ma
   per le letture serve la sua impostazione [Core]AllowUnsafeInputFiles=false (vedi engineNotes). */
const { spawn, execFile } = require('child_process');
const fs = require('fs');
const fsp = fs.promises;
const os = require('os');
const path = require('path');

const WIN = process.platform === 'win32';
const EXE = WIN ? 'pdflatex.exe' : 'pdflatex';
const LIMIT_BYTES = 50 * 1024 * 1024;     /* file del documento, in tutto */
const MAX_TIMEOUT = 300000;

/* ---------- dove cercare ---------- */
function newestDirs(base, sub){
  /* /usr/local/texlive/2026/bin/<arch>, C:\texlive\2026\bin\windows: l'anno più recente prima */
  let years = [];
  try { years = fs.readdirSync(base).filter(y => /^\d{4}$/.test(y)).sort().reverse(); } catch (e) { return []; }
  const out = [];
  for (const y of years){
    const bin = path.join(base, y, 'bin');
    let archs = [];
    try { archs = fs.readdirSync(bin); } catch (e) { continue; }
    for (const a of archs) out.push(path.join(bin, a));
    if (sub) for (const s of sub) out.push(path.join(bin, s));
  }
  return out;
}
function candidates(env = process.env, exe = EXE){
  const dirs = [];
  for (const d of String(env.PATH || env.Path || '').split(path.delimiter)) if (d) dirs.push(d);
  if (process.platform === 'darwin'){
    dirs.push('/Library/TeX/texbin', ...newestDirs('/usr/local/texlive'), '/opt/homebrew/bin', '/usr/local/bin');
  } else if (WIN){
    const la = env.LOCALAPPDATA, pf = env.ProgramFiles || 'C:\\Program Files', pf86 = env['ProgramFiles(x86)'];
    if (la) dirs.push(path.join(la, 'Programs', 'MiKTeX', 'miktex', 'bin', 'x64'));
    dirs.push(path.join(pf, 'MiKTeX', 'miktex', 'bin', 'x64'));
    if (pf86) dirs.push(path.join(pf86, 'MiKTeX', 'miktex', 'bin'));
    dirs.push(...newestDirs('C:\\texlive', ['windows', 'win64', 'win32']));
  } else {
    dirs.push(...newestDirs('/usr/local/texlive'), '/usr/bin', '/usr/local/bin');
  }
  return [...new Set(dirs)].map(d => path.join(d, exe));
}
const isFile = f => { try { return fs.statSync(f).isFile(); } catch (e) { return false; } };

function version(exe){
  return new Promise(res => {
    execFile(exe, ['--version'], { timeout: 20000, windowsHide: true }, (err, out) => {
      if (err && !out) return res(null);
      const first = String(out || '').split(/\r?\n/).find(l => l.trim()) || '';
      res({ path: exe, version: first.trim(), miktex: /MiKTeX/i.test(String(out)) });
    });
  });
}
/* manual: il percorso scelto nelle impostazioni (vince, se funziona); exe: un altro programma (xelatex, bibtex…) */
async function find({ manual = null, env = process.env, exe = EXE } = {}){
  const list = (manual ? [manual] : []).concat(candidates(env, exe));
  for (const exe of list){
    if (!isFile(exe)) continue;
    const v = await version(exe);
    if (v) return { ...v, manual: exe === manual };
  }
  return null;
}

/* ---------- nomi dei file: relativi, senza «..», senza caratteri strani (la stessa regola del frontend) ---------- */
function safeName(n){
  n = String(n || '');
  if (!n || n.length > 200) return false;
  if (/^[\\/]|^[a-z]:/i.test(n) || n.includes('\\')) return false;
  if (n.split('/').some(p => p === '' || p === '.' || p === '..')) return false;
  if (/^main\.(tex|log|pdf|aux|synctex(\.gz)?|vrb|nav|snm|toc|out)$/i.test(n)) return false;
  return /^[\w.\-+ /]+$/.test(n);
}
const bytes = d => typeof d === 'string' ? Buffer.from(d, 'utf8') : Buffer.from(d instanceof ArrayBuffer ? new Uint8Array(d) : d);

/* ---------- una compilazione ---------- */
function run(exe, args, cwd, env, timeout){
  return new Promise(res => {
    const t0 = Date.now();
    /* un gruppo di processi a sé: allo scadere si fermano anche i figli (MiKTeX può avviare il suo installatore) */
    const p = spawn(exe, args, { cwd, env, windowsHide: true, detached: !WIN, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', done = false;
    const end = (code, killed) => { if (done) return; done = true; clearTimeout(t); res({ code, out, killed, ms: Date.now() - t0 }); };
    p.stdout.on('data', d => { if (out.length < 2e6) out += d; });
    p.stderr.on('data', d => { if (out.length < 2e6) out += d; });
    let killed = false;
    const t = setTimeout(() => {
      killed = true;
      try { if (WIN) spawn('taskkill', ['/pid', String(p.pid), '/T', '/F'], { windowsHide: true }); else process.kill(-p.pid, 'SIGKILL'); }
      catch (e) { try { p.kill('SIGKILL'); } catch (e2) {} }
      /* non si aspetta che i figli chiudano l'uscita */
      setTimeout(() => end(null, true), 300);
    }, timeout);
    p.on('error', e => { out = String(e.message); end(-1, killed); });
    p.on('exit', code => { if (killed) end(code, true); });
    p.on('close', code => end(code, killed));
  });
}

/* req: {tex, files:[{name, data}], synctex, passes, timeout}; engine: il risultato di find()
   → {ok, pdf (Uint8Array|null), synctex (Uint8Array gzip | testo | null), log, ms, error?, hint?, saved?}
   folder (fase A2+, la cartella di lavoro): {dir, texDir, job, pdf} da folder.buildDir. Allora si lavora in dir (la
   cartella di lavoro di quel .tex, fuori dal progetto) invece che in una cartella usa e getta: lì restano i file di servizio.
   Immagini, CSV e \input si cercano nella cartella del .tex (TEXINPUTS; prima della cartella di lavoro, che ha solo i
   file incorporati in Tavolo). Il frame: prima si tolgono i file del frame precedente (un .aux rotto non deve
   restare). Il documento: il PDF si copia accanto al .tex (pdf), l'.aux resta per la volta dopo (se non è rotto). */
async function compile(req, engine, { tmp = os.tmpdir(), folder = null } = {}){
  const t0 = Date.now();
  const fail = (error, extra = {}) => ({ ok: false, pdf: null, synctex: null, log: '', ms: Date.now() - t0, error, ...extra });
  if (!engine) return fail('pdflatex non trovato');
  if (!req || typeof req.tex !== 'string' || !req.tex.trim()) return fail('Niente da compilare');
  const files = Array.isArray(req.files) ? req.files : [];
  const bad = files.filter(f => !f || !safeName(f.name) || (folder && f.name.toLowerCase().startsWith(folder.job.toLowerCase() + '.'))).map(f => String(f && f.name));
  if (bad.length) return fail('Nomi di file non ammessi: ' + bad.join(', '));
  let total = Buffer.byteLength(req.tex);
  for (const f of files) total += bytes(f.data).length;
  if (total > LIMIT_BYTES) return fail('File troppo grandi per la compilazione');
  const timeout = Math.min(Math.max(1000, +req.timeout || 60000), MAX_TIMEOUT);
  const passes = Math.min(Math.max(1, req.passes | 0), 3);

  const job = folder ? folder.job : 'main';
  const dir = folder ? folder.dir : await fsp.mkdtemp(path.join(tmp, 'tavolo-'));
  try {
    if (folder && job === 'main') for (const n of await fsp.readdir(dir).catch(() => [])) if (/^main\./.test(n)) await fsp.rm(path.join(dir, n), { force: true }).catch(() => {});
    await fsp.writeFile(path.join(dir, job + '.tex'), req.tex, 'utf8');
    for (const f of files){
      const dest = path.resolve(dir, f.name);
      if (!dest.startsWith(dir + path.sep)) return fail('Nome di file non ammesso: ' + f.name);
      await fsp.mkdir(path.dirname(dest), { recursive: true });
      await fsp.writeFile(dest, bytes(f.data));
    }
    const env = { ...process.env, openin_any: 'p', openout_any: 'p', shell_escape: 'f' };
    if (folder){
      /* prima la cartella di lavoro (il nostro .tex, .aux, .vrb), poi quella del .tex (immagini, CSV, \input), poi i
         percorsi soliti di TeX (il separatore finale). I file di servizio che mancano si creano vuoti: altrimenti
         LaTeX leggerebbe quelli vecchi lasciati nella cartella del .tex da un altro editor (main.aux, lezione.toc…) */
      env.TEXINPUTS = '.' + path.delimiter + folder.texDir + path.delimiter + (process.env.TEXINPUTS ? process.env.TEXINPUTS : '');
      for (const ext of ['aux', 'toc', 'nav', 'snm', 'out', 'vrb', 'lof', 'lot']){
        const f = path.join(dir, job + '.' + ext);
        if (!fs.existsSync(f)) await fsp.writeFile(f, '');
      }
    }
    const args = ['-interaction=nonstopmode', '-halt-on-error', '-no-shell-escape'];
    /* MiKTeX: i pacchetti che mancano si installano da soli (MIKTEX_INSTALLER) */
    if (engine.miktex) args.push(...MIKTEX_INSTALLER);
    if (req.synctex !== false) args.push('-synctex=1');
    args.push(job + '.tex');
    let r = null, left = timeout;
    for (let k = 0; k < passes; k++){
      r = await run(engine.path, args, dir, env, left);
      left -= r.ms;
      if (r.killed || r.code !== 0 || left <= 0) break;
    }
    const read = async (n, enc) => { try { return await fsp.readFile(path.join(dir, n), enc); } catch (e) { return null; } };
    const log = (await read(job + '.log', 'utf8')) || r.out || '';
    const pdf = await read(job + '.pdf');
    const sync = (await read(job + '.synctex.gz')) || (await read(job + '.synctex', 'utf8'));
    const res = { ok: !!pdf && !r.killed && r.code === 0, pdf: pdf ? new Uint8Array(pdf) : null,
      synctex: sync ? (typeof sync === 'string' ? sync : new Uint8Array(sync)) : null, log, ms: Date.now() - t0 };
    if (r.killed){ res.ok = false; res.pdf = null; res.error = `Compilazione interrotta dopo ${Math.round(timeout / 1000)} s`;
      if (engine.miktex) res.hint = MIKTEX_HINT; }
    else if (r.code === -1) res.error = 'pdflatex non si avvia: ' + r.out;
    const missing = missingFiles(log);
    if (!res.ok && missing.length && engine.miktex) res.hint = MIKTEX_HINT + ` (mancano: ${missing.join(', ')})`;
    if (folder && !res.ok) await fsp.rm(path.join(dir, job + '.aux'), { force: true }).catch(() => {});
    if (folder && res.ok && folder.pdf){
      /* accanto al .tex, senza mai lasciare un PDF mezzo scritto */
      const t = folder.pdf + '.tavolo-' + process.pid;
      try { await fsp.writeFile(t, pdf); await fsp.rename(t, folder.pdf); res.saved = path.basename(folder.pdf); }
      catch (e) { await fsp.rm(t, { force: true }).catch(() => {}); res.saveError = 'Il PDF non si salva accanto al .tex: ' + e.message; }
    }
    return res;
  } finally {
    if (!folder) await fsp.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/* ---------- MiKTeX e i pacchetti mancanti ---------- */
/* pdflatex parte nascosto (niente finestra nera a ogni compilazione), e con lui resterebbe nascosta la finestra di
   MiKTeX che chiede se installare un pacchetto mancante: la compilazione si fermerebbe a metà, con il log tagliato.
   Con --enable-installer MiKTeX lo installa da solo, senza chiedere, solo per le compilazioni di Tavolo (come cliccare
   «Installa» nella sua finestra). Vale per pdflatex, xelatex, lualatex e bibtex di MiKTeX (non per Biber). */
const MIKTEX_INSTALLER = ['--enable-installer'];
const MIKTEX_HINT = 'MiKTeX deve scaricare dei pacchetti: apri MiKTeX Console → Impostazioni e scegli «Installa sempre i pacchetti mancanti», poi riprova';
function missingFiles(log){
  const out = new Set();
  for (const m of String(log).matchAll(/File `([^']+\.(?:sty|cls|def|cfg|fd|tex))' not found/g)) out.add(m[1]);
  return [...out];
}
function engineNotes(engine){
  if (!engine) return [];
  const n = [];
  if (engine.miktex){
    n.push('MiKTeX può dover scaricare i pacchetti alla prima compilazione: in MiKTeX Console → Impostazioni scegli «Installa sempre i pacchetti mancanti».');
    n.push('MiKTeX non limita le letture alla cartella di lavoro: per farlo, in un terminale: initexmf --set-config-value=[Core]AllowUnsafeInputFiles=false');
  }
  return n;
}

/* ---------- la coda: una compilazione alla volta per finestra ----------
   job 'frame': una nuova sostituisce quella che aspetta (che risponde {superseded:true}); job 'documento': mai scartata */
class Queue {
  constructor(runner){ this.runner = runner; this.busy = false; this.waiting = []; }
  push(req){
    return new Promise(resolve => {
      const job = { req, resolve, kind: req && req.job === 'documento' ? 'documento' : 'frame' };
      if (job.kind === 'frame'){
        for (const w of this.waiting.filter(x => x.kind === 'frame')) w.resolve({ ok: false, superseded: true, pdf: null, synctex: null, log: '', ms: 0, error: 'sostituita da una più recente' });
        this.waiting = this.waiting.filter(x => x.kind !== 'frame');
      }
      this.waiting.push(job);
      this.next();
    });
  }
  async next(){
    if (this.busy || !this.waiting.length) return;
    this.busy = true;
    const job = this.waiting.shift();
    try { job.resolve(await this.runner(job.req)); }
    catch (e){ job.resolve({ ok: false, pdf: null, synctex: null, log: '', ms: 0, error: String(e && e.message || e) }); }
    this.busy = false;
    this.next();
  }
}

module.exports = { MIKTEX_INSTALLER, find, candidates, version, compile, run, safeName, Queue, missingFiles, engineNotes, MIKTEX_HINT, WIN };
