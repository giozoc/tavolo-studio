/* ============ IL LOG DI LATEX: errori e avvisi con file e riga (PIANO-EDITORTEX.md, fase E2) ============
   Si compila con -file-line-error e max_print_line grande (desktop/build.js): ogni errore arriva come
   «/percorso/cap/uno.tex:4: Undefined control sequence.» e le righe del log non vanno a capo. Per gli avvisi
   («LaTeX Warning: Reference `x' on page 1 undefined on input line 12.», «Overfull \hbox … at lines 10--12») il
   file è quello aperto in quel punto del log: si segue la pila delle parentesi, «(/percorso/file.tex» apre un file e
   «)» lo chiude, come fanno latexmk e gli altri editor. I percorsi diventano relativi alla cartella del progetto.
   Si compila nella cartella del .tex: i file del progetto possono arrivare anche relativi a lei («lezione.tex»,
   «./cap/uno.tex»); texDir è quella cartella, relativa al progetto ('' se il .tex sta in cima).
   TexLog.parse(log, {root, files, texDir}) → [{kind:'error'|'warning'|'box', file, line, msg, detail?}]
   TexLog.parseBlg(blg, 'bibtex'|'biber', {root, texDir, files}) → gli stessi, dal .blg della bibliografia.
   Gira nell'EditorTeX e in Node (desktop/tests), senza dipendenze. */
const TexLog = (() => {
  const norm = p => String(p || '').replace(/\\/g, '/').replace(/\/{2,}/g, '/');
  const WIN = /^[A-Za-z]:\//;
  const isAbs = p => p.startsWith('/') || WIN.test(p);

  /* un percorso del log → relativo alla cartella del progetto, o null (i file di TeX e quelli nascosti) */
  function relOf(p, root){
    p = norm(p).trim();
    const r = norm(root).replace(/\/$/, '');
    if (!r || !isAbs(p)) return null;
    const ci = WIN.test(r);
    if ((ci ? p.toLowerCase() : p).startsWith((ci ? r.toLowerCase() : r) + '/')){
      const rel = p.slice(r.length + 1);
      return rel.split('/').some(x => x.startsWith('.')) ? null : rel;
    }
    return null;
  }

  /* dopo «(»: il nome del file che si apre, o null. I file del progetto (anche con spazi nel nome) si riconoscono
     dall'elenco; gli altri finiscono al primo spazio o parentesi */
  const EXT = /\.(tex|ltx|sty|cls|cfg|def|clo|fd|ldf|aux|toc|lof|lot|out|nav|snm|bbl|bib|tikz|pgf|dict|code\.tex|mkii|lua|map|enc|pfb|vrb|w18|dat|csv|txt|eps|pdf|png|jpe?g)$/i;
  function fileAt(s, k, absFiles){
    const rest = s.slice(k);
    if (absFiles){
      let best = null;
      for (const f of absFiles) if (rest.startsWith(f) && (!best || f.length > best.length)){
        const nx = rest[f.length];
        if (nx === undefined || nx === ' ' || nx === ')' || nx === '(' || nx === '[' || nx === '{' || nx === '<') best = f;
      }
      if (best) return best;
    }
    const m = /^[^\s()[\]{}<>"]+/.exec(rest);
    if (!m) return null;
    const t = m[0];
    if (isAbs(norm(t)) || t.startsWith('./') || t.startsWith('../') || EXT.test(t)) return t;
    return null;
  }

  function parse(log, { root = '', files = [], texDir = '' } = {}){
    const r = norm(root).replace(/\/$/, '');
    const t = norm(texDir).replace(/^\/|\/$/g, '');
    const base = t ? r + '/' + t : r;
    /* un percorso relativo alla cartella del .tex → assoluto (senza «.» e «..») */
    const absOf = p => {
      p = norm(p).trim();
      if (!p || !r || isAbs(p)) return p;
      const parts = [];
      for (const x of (base + '/' + p).split('/')){ if (x === '.') continue; if (x === '..') parts.pop(); else parts.push(x); }
      return parts.join('/');
    };
    const rel = p => relOf(absOf(p), r);
    const proj = new Set(files.map(norm));
    const known = p => { const a = rel(p); return !!a && proj.has(a); };
    /* i file del progetto come possono comparire nel log: assoluti, o relativi alla cartella del .tex */
    const forms = [];
    for (const f0 of files){
      const f = norm(f0);
      forms.push(r + '/' + f);
      if (!t || f.startsWith(t + '/')){ const x = t ? f.slice(t.length + 1) : f; forms.push(x, './' + x); }
    }
    const absFiles = forms.sort((a, b) => b.length - a.length);
    const L = String(log || '').split(/\r?\n/);
    const out = [];
    const stack = [];   /* i file aperti (null per le parentesi che non aprono un file) */
    const cur = () => { for (let k = stack.length - 1; k >= 0; k--) if (stack[k]) return stack[k]; return null; };
    const add = it => { if (!out.some(x => x.kind === it.kind && x.file === it.file && x.line === it.line && x.msg === it.msg)) out.push(it); };
    let skip = 0;       /* righe da non leggere per le parentesi (contenuto delle scatole, contesto degli errori) */

    for (let i = 0; i < L.length; i++){
      const s = L[i];

      /* errore con file e riga (-file-line-error) */
      const fe = /^(.+?\.[A-Za-z0-9]+):(\d+): (.*)$/.exec(s);
      if (fe && (isAbs(norm(fe[1])) || fe[1].startsWith('./') || fe[1].startsWith('../') || known(fe[1])) && !/^==>/.test(fe[3].trim())){
        const det = context(L, i);
        add({ kind: 'error', file: rel(fe[1]), line: +fe[2], msg: fe[3].trim(), ...(det ? { detail: det } : {}) });
        skip = Math.max(skip, contextLen(L, i));
        continue;
      }
      /* errore senza file (per esempio prima che si apra un file, o messaggi di TeX stesso) */
      if (s.startsWith('! ')){
        const msg = s.slice(2).trim();
        if (!/^Emergency stop|^==> Fatal error/.test(msg)){
          let line = null, det = '';
          for (let j = i + 1; j < Math.min(L.length, i + 16); j++){ const m = /^l\.(\d+) ?(.*)$/.exec(L[j]); if (m){ line = +m[1]; det = m[2]; break; } }
          add({ kind: 'error', file: rel(cur()), line, msg, ...(det ? { detail: det } : {}) });
        }
        skip = Math.max(skip, contextLen(L, i));
        continue;
      }
      /* avvisi di LaTeX, delle classi e dei pacchetti (con le righe che continuano) */
      const w = /^(LaTeX|Package ([\w.-]+)|Class ([\w.-]+)|pdfTeX|LuaTeX|XeTeX)( Font)? [Ww]arning(?: \(([^)]*)\))?: (.*)$/.exec(s);
      if (w){
        let msg = w[6];
        const name = w[2] || w[3];
        let j = i + 1;
        const cont = name ? new RegExp('^\\(' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\)\\s+(.*)$') : /^\s{4,}(\S.*)$/;
        for (; j < L.length; j++){ const m = cont.exec(L[j]); if (!m) break; msg += ' ' + m[1].trim(); }
        i = j - 1;
        if (w[4]) continue;                                   /* LaTeX Font Warning: rumore */
        if (/^Label\(s\) may have changed|Rerun to get|^There were undefined (references|citations)|^There were multiply-defined labels|^Please \(re\)run|^Please rerun|^Unused global option|^Writing or overwriting file|^File `[^']+' already exists on the system/.test(msg) && !/on input line/.test(msg)) continue;
        const ln = /on input line (\d+)\.?/.exec(msg);
        msg = msg.replace(/\s*on input line \d+\.?$/, '').replace(/\s+/g, ' ').trim();
        add({ kind: 'warning', file: rel(cur()), line: ln ? +ln[1] : null, msg: (name ? name + ': ' : '') + msg });
        continue;
      }
      /* scatole troppo piene o troppo vuote */
      const b = /^(Overfull|Underfull) \\([hv])box \(([^)]*)\) (?:in paragraph at lines (\d+)--(\d+)|in alignment at lines (\d+)--(\d+)|detected at line (\d+)|has occurred while \\output is active)/.exec(s);
      if (b){
        const line = +(b[4] || b[6] || b[8]) || null;
        add({ kind: 'box', file: rel(cur()), line, msg: `${b[1] === 'Overfull' ? 'Scatola troppo piena' : 'Scatola troppo vuota'} (\\${b[2]}box, ${b[3]})` });
        /* le righe dopo sono il contenuto della scatola, fino alla riga vuota: le parentesi lì sono del testo */
        let j = i + 1; while (j < L.length && L[j].trim() !== '') j++;
        skip = Math.max(skip, j - i);
        continue;
      }
      if (skip > 0){ skip--; continue; }

      /* la pila dei file: «(file» apre, «)» chiude */
      for (let k = 0; k < s.length; k++){
        const c = s[k];
        if (c === '('){ const f = fileAt(s, k + 1, absFiles); stack.push(f); if (f) k += f.length; }
        else if (c === ')'){ if (stack.length) stack.pop(); }
      }
    }
    /* il riassunto finale, solo se non c'è già un avviso preciso */
    if (/There were undefined references/.test(log) && !out.some(x => /Reference/.test(x.msg))) add({ kind: 'warning', file: null, line: null, msg: 'Ci sono riferimenti indefiniti' });
    if (/There were undefined citations/.test(log) && !out.some(x => /Citation/.test(x.msg))) add({ kind: 'warning', file: null, line: null, msg: 'Ci sono citazioni indefinite' });
    if (!out.some(x => x.kind === 'error') && /Fatal error occurred|no output PDF file produced|Emergency stop/.test(log)) add({ kind: 'error', file: null, line: null, msg: 'Compilazione non riuscita' });
    return out;
  }
  /* il contesto di un errore: il testo dopo «l.<n>», se c'è */
  function context(L, i){
    for (let j = i + 1; j < Math.min(L.length, i + 16); j++){ const m = /^l\.\d+ ?(.*)$/.exec(L[j]); if (m) return m[1].trim(); }
    return '';
  }
  function contextLen(L, i){
    for (let j = i + 1; j < Math.min(L.length, i + 16); j++) if (/^l\.\d+/.test(L[j])) return j - i + 1;
    return 1;
  }

  /* il .blg di BibTeX o di Biber */
  function parseBlg(blg, tool, { root = '', texDir = '', files = [] } = {}){
    const out = [], L = String(blg || '').split(/\r?\n/);
    const bibRel = name => {
      const n = norm(name).split('/').pop();
      const t = norm(texDir).replace(/^\/|\/$/g, '');
      const cand = files.filter(f => norm(f).split('/').pop() === n);
      return cand.find(f => (t ? f.startsWith(t + '/') : !f.includes('/'))) || cand[0] || null;
    };
    for (let i = 0; i < L.length; i++){
      const s = L[i];
      if (tool === 'biber'){
        const m = /^\[\d+\]\s+\S+>\s+(WARN|ERROR) - (.*)$/.exec(s) || /^(WARN|ERROR) - (.*)$/.exec(s);
        if (!m) continue;
        let msg = m[2].trim(), file = null, line = null;
        const bm = /BibTeX subsystem: (.+?\.bib)[^,]*, line (\d+), (.*)$/.exec(msg);
        if (bm){ file = bibRel(bm[1].replace(/_\d+\.utf8$/, '')); line = +bm[2]; msg = bm[3]; }
        out.push({ kind: m[1] === 'ERROR' ? 'error' : 'warning', file, line, msg: 'Biber: ' + msg });
      } else {
        let m;
        if ((m = /^Warning--(.*)$/.exec(s))){
          let msg = m[1].trim(), file = null, line = null;
          const n = /^--line (\d+) of file (.+)$/.exec(L[i + 1] || '');
          if (n){ line = +n[1]; file = bibRel(n[2]); i++; }
          out.push({ kind: 'warning', file, line, msg: 'BibTeX: ' + msg.replace(/^I didn't find a database entry for "([^"]+)"$/, 'nessuna voce «$1» nei file .bib') });
        } else if ((m = /^(.*)---line (\d+) of file (.+)$/.exec(s))){
          out.push({ kind: 'error', file: bibRel(m[3]), line: +m[2], msg: 'BibTeX: ' + m[1].trim() });
        } else if ((m = /^I couldn't open (database|style|auxiliary) file (.+)$/.exec(s))){
          out.push({ kind: 'error', file: null, line: null, msg: `BibTeX: non trovo il file ${m[2]}` });
        } else if ((m = /^I found no (\\citation|\\bibdata|\\bibstyle) commands?---while reading file (.+)$/.exec(s))){
          if (m[1] !== '\\citation') out.push({ kind: 'error', file: null, line: null, msg: `BibTeX: manca ${m[1]} (\\bibliography o \\bibliographystyle)` });
        }
      }
    }
    return out;
  }

  /* un consiglio per i pacchetti che mancano */
  function missing(log){
    const s = new Set();
    for (const m of String(log || '').matchAll(/File `([^']+\.(?:sty|cls|def|cfg|fd|clo|ldf|bbx|cbx))' not found/g)) s.add(m[1]);
    return [...s];
  }

  return { parse, parseBlg, relOf, missing };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = TexLog;
