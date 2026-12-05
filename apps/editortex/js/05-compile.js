/* ============ COMPILA: quale file (decisione 4 di PIANO-EDITORTEX.md) ============
   Si compila il file aperto (la scheda in primo piano) se è un documento, cioè se ha \documentclass. Se non ce l'ha
   (un capitolo incluso con \input o \include), si compila l'ultimo documento compilato o aperto in questa cartella,
   e il tasto lo dice: «Compila lezione.tex». La compilazione vera (motore, passaggi, bibliografia, PDF, errori) arriva
   con la fase E2: per ora il tasto dice quale file compilerebbe. */
const Compile = (() => {
  /* \documentclass fuori dai commenti, nelle prime righe che contano */
  const isDocument = text => /\\documentclass\s*(\[[^\]]*\])?\s*\{/.test(String(text || '').replace(/(^|[^\\])%[^\n]*/g, '$1').slice(0, 20000));
  const key = () => { const st = Files.state(); return st ? st.dir : null; };
  function lastMain(){ const k = key(); return k ? (store.json('main', {})[k] || null) : null; }
  function setMain(rel){
    const k = key(); if (!k || !rel) return;
    const all = store.json('main', {}); all[k] = rel;
    store.setJson('main', Object.fromEntries(Object.entries(all).slice(-30)));
  }
  /* il file da compilare, o null */
  function target(){
    const cur = Editor.current();
    if (cur && /\.(tex|ltx)$/i.test(cur) && isDocument(Editor.text(cur))) return cur;
    const m = lastMain();
    return m && Files.exists(m) ? m : null;
  }
  function render(){
    const t = target(), cur = Editor.current();
    const b = $('c-compile');
    b.disabled = !t;
    $('c-label').textContent = t && t !== cur ? `Compila ${baseName(t)}` : 'Compila';
    b.title = t ? `Compila ${t} (Cmd/Ctrl+Invio)`
      : Files.state() ? 'Apri il documento principale (il file con \\documentclass) e compila da lì' : 'Apri prima una cartella';
  }
  function compile(){
    const t = target();
    if (!t){ toast(Files.state() ? 'Niente da compilare: apri il file con \\documentclass' : 'Apri prima una cartella'); return; }
    setMain(t);
    Editor.flushAll();
    $('pdf-msg').textContent = `La compilazione di ${baseName(t)} con il LaTeX del computer arriva nella prossima versione dell'EditorTeX.`;
    render();
  }
  /* un documento aperto diventa il «principale» della cartella: i capitoli aperti dopo compilano lui */
  let timer = null;
  function note(){ const c = Editor.current(); if (c && /\.(tex|ltx)$/i.test(c) && isDocument(Editor.text(c))) setMain(c); render(); }
  Bus.on('active', note);
  Bus.on('folder', render);
  Bus.on('edit', () => { clearTimeout(timer); timer = setTimeout(note, 400); });
  $('c-compile').onclick = compile;
  EditorTeX.cmds.compile = compile;
  return { target, isDocument, render, lastMain };
})();
