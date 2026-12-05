/* ============ IL PROGETTO: i .tex e i .bib della cartella (PIANO-EDITORTEX.md, fase E5) ============
   Per il completamento (\ref, \cite, \includegraphics), la Struttura e «Vai alla definizione» servono anche i file non
   aperti. Si leggono in sola lettura dal guscio (D.folder.peek: solo quelli cambiati dall'ultima volta); per i file
   aperti vale il testo delle schede, anche se non è ancora sul disco. L'analisi (10-index.js) si fa una volta per testo.
   Project.refresh() aggiorna (va chiamato prima di leggere; costa poco se non è cambiato nulla). */
const Project = (() => {
  const cache = new Map();   /* rel → {m (mtime), text} dal disco */
  const memo = new Map();    /* rel → {text, labels?, bib?, outline?} */
  let stale = true, pending = null;
  const isTex = rel => /\.(tex|ltx)$/i.test(rel);
  const isBib = rel => /\.bib$/i.test(rel);
  const IMG = /\.(png|jpe?g|pdf|eps)$/i;
  const files = () => { const st = Files.state(); return st ? st.files.map(f => f.rel) : []; };

  function refresh(){
    if (pending) return pending;
    if (!stale) return Promise.resolve();
    pending = (async () => {
      stale = false;
      const rels = files().filter(r => isTex(r) || isBib(r));
      for (const k of [...cache.keys()]) if (!rels.includes(k)) cache.delete(k);
      const known = {}; for (const [k, v] of cache) known[k] = v.m;
      try {
        const r = await D.folder.peek(rels, known);
        for (const [k, v] of Object.entries(r || {})){ if (v) cache.set(k, v); else cache.delete(k); }
      } catch (e) { stale = true; }
    })().finally(() => { pending = null; });
    return pending;
  }
  function text(rel){
    const t = Editor.tab(rel); if (t) return t.model.getValue();
    const c = cache.get(rel); return c ? c.text : null;
  }
  function parsed(rel, what){
    const t = text(rel); if (t == null) return [];
    let p = memo.get(rel);
    if (!p || p.text !== t){ p = { text: t }; memo.set(rel, p); }
    if (!(what in p)) p[what] = what === 'bib' ? TexIndex.bib(t) : what === 'labels' ? TexIndex.labels(t) : TexIndex.outline(t);
    return p[what];
  }
  /* le \label di tutti i .tex: prima quelle del file aperto */
  function labels(){
    const cur = Editor.current(), out = [];
    const rels = files().filter(isTex).sort((a, b) => (b === cur) - (a === cur));
    for (const rel of rels) for (const l of parsed(rel, 'labels')) out.push({ ...l, rel });
    return out;
  }
  function bibs(){ const out = []; for (const rel of files().filter(isBib)) for (const b of parsed(rel, 'bib')) out.push({ ...b, rel }); return out; }
  /* la cartella da cui LaTeX legge \input e \includegraphics: quella del documento che si compila */
  function texDir(){
    const t = (typeof Compile !== 'undefined' && Compile.target()) || Editor.current() || '';
    const k = t.lastIndexOf('/'); return k < 0 ? '' : t.slice(0, k);
  }
  /* un percorso come lo scrive il documento (relativo a texDir) */
  const fromTexDir = rel => { const d = texDir(); return !d ? rel : rel.startsWith(d + '/') ? rel.slice(d.length + 1) : null; };
  /* il file del progetto che \input{target} legge, o null */
  function resolve(target, ext = '.tex'){
    const d = texDir();
    let p = (d ? d + '/' : '') + String(target).trim().replace(/^\.\//, '');
    const parts = []; for (const x of p.split('/')){ if (x === '..') parts.pop(); else if (x && x !== '.') parts.push(x); }
    p = parts.join('/');
    const fs = files();
    if (fs.includes(p)) return p;
    if (ext && fs.includes(p + ext)) return p + ext;
    return null;
  }
  /* le immagini e i .tex, come si scrivono in \includegraphics e \input. Niente PDF compilati dai .tex della cartella */
  function images(){
    const fs = files(), pdfOfTex = new Set(fs.filter(isTex).map(r => r.replace(/\.(tex|ltx)$/i, '.pdf')));
    return fs.filter(r => IMG.test(r) && !pdfOfTex.has(r)).map(fromTexDir).filter(Boolean);
  }
  const texFiles = () => files().filter(isTex).map(fromTexDir).filter(Boolean);

  Bus.on('folder', (st, changed) => { stale = true; if (changed || !st){ cache.clear(); memo.clear(); } });
  return { refresh, text, parsed, labels, bibs, images, texFiles, texDir, resolve, files, isTex };
})();
