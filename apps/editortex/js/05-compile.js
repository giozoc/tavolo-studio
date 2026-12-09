/* ============ COMPILA (PIANO-EDITORTEX.md, fase E2; decisioni 2, 3, 4, 5) ============
   Quale file: il file aperto (la scheda in primo piano) se è un documento, cioè se ha \documentclass. Se non ce l'ha
   (un capitolo incluso con \input o \include), si compila l'ultimo documento compilato o aperto in questa cartella,
   e il tasto lo dice: «Compila lezione.tex».
   Come: il guscio (desktop/build.js) fa i passaggi come latexmk, con BibTeX o Biber, nel motore delle Impostazioni,
   e salva il PDF accanto al .tex. Qui: si salvano prima i file modificati, si mostra il PDF (06-pdf.js), errori e
   avvisi (09-messages.js), e nella barra di stato com'è andata.
   Compilazione automatica (Impostazioni): circa 1,5 s dopo l'ultima battitura, solo dopo una modifica (aprire un file
   non compila). Se ne chiede una mentre un'altra lavora, si aspetta e se ne fa una sola, con il testo più recente. */
const Compile = (() => {
  const AUTO_MS = 1500;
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
  const pdfOf = rel => rel.replace(/\.(tex|ltx)$/i, '') + '.pdf';

  let busy = false, again = false, last = null, autoT = null, runs = 0;
  function render(){
    const t = target(), cur = Editor.current();
    const b = $('c-compile');
    b.disabled = !t;
    $('c-label').textContent = t && t !== cur ? `Compila ${baseName(t)}` : 'Compila';
    b.title = t ? `Compila ${t} (Cmd/Ctrl+Invio)`
      : Files.state() ? 'Apri il documento principale (il file con \\documentclass) e compila da lì' : 'Apri prima una cartella';
    $('c-state').hidden = !busy;
    $('right').classList.toggle('busy', busy);
    const pdf = last && last.saved ? last.pdfRel : t && Files.exists(pdfOf(t)) ? pdfOf(t) : null;
    $('p-open').disabled = !pdf;
    $('p-open').title = pdf ? `Apri ${pdf} con il programma del sistema` : 'Il PDF accanto al .tex c\'è dopo la prima compilazione riuscita';
  }
  const secs = ms => (ms / 1000).toLocaleString('it-IT', { maximumFractionDigits: 1 }) + ' s';
  const clean = e => String(e && e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');

  async function compile({ auto = false } = {}){
    clearTimeout(autoT);
    const t = target();
    if (!t){ if (!auto) toast(Files.state() ? 'Niente da compilare: apri il file con \\documentclass' : 'Apri prima una cartella'); return null; }
    if (busy){ again = true; return null; }
    busy = true; again = false; runs++;
    setMain(t);
    render();
    status(`In compilazione: ${baseName(t)}…`);
    let r;
    try {
      await Editor.flushAll();
      r = await D.folder.build(t);
    } catch (e) { r = { ok: false, error: clean(e), passes: [], log: '' }; }
    busy = false;
    last = { ...r, pdf: null, synctex: null };
    try { await done(t, r); } catch (e) { console.error(e); }
    render();
    if (again){ again = false; return compile({ auto: true }); }
    Bus.emit('compiled', last);
    return last;
  }

  async function done(t, r){
    /* i messaggi: dal log, dal .blg, e quello che dice il guscio */
    const opt = { root: r.root || '', files: r.files || [], texDir: r.texRel || '' };
    const items = r.log ? TexLog.parse(r.log, opt) : [];
    if (r.blg && r.bibTool) items.push(...TexLog.parseBlg(r.blg, r.bibTool, { ...opt, texDir: r.texRel || '' }));
    /* l'errore del guscio (motore mancante, tempo scaduto) va per primo; «non riuscita» solo se il log non dice di più */
    if (r.error && !(r.error === 'Compilazione non riuscita' && items.some(x => x.kind === 'error')))
      items.unshift({ kind: 'error', file: null, line: null, msg: r.error, ...(r.hint ? { detail: r.hint } : {}) });
    else if (r.hint && !r.ok){ const e = items.find(x => x.kind === 'error'); if (e) e.detail = e.detail ? e.detail + ' — ' + r.hint : r.hint; }
    if (r.warning) items.push({ kind: 'warning', file: null, line: null, msg: r.warning });
    if (r.saveError) items.push({ kind: 'warning', file: null, line: null, msg: r.saveError });
    Messages.set(items, t);

    const n = items.filter(x => x.kind === 'error').length, w = items.length - n;
    if (r.ok && r.pdf){
      try { await Pdf.show(r.pdf); }
      catch (e) { items.push({ kind: 'error', file: null, line: null, msg: 'Il PDF non si apre: ' + clean(e) }); Messages.set(items, t); }
      const passes = (r.passes || []).length;
      status(`Compilato in ${secs(r.ms || 0)} · ${passes} ${passes === 1 ? 'passaggio' : 'passaggi'} (${[...new Set(r.passes)].join(', ')})${w ? ` · ${w} ${w === 1 ? 'avviso' : 'avvisi'}` : ''}${r.saved ? ` · salvato ${r.pdfRel}` : ''}`);
    } else {
      const first = items.find(x => x.kind === 'error');
      status(`Non compilato: ${first ? first.msg : r.error || 'errore'}${first && first.file ? ` (${first.file}${first.line ? ':' + first.line : ''})` : ''}`);
      if (!Pdf.pages()) Pdf.clear(r.error && !r.log ? r.error + (r.hint ? '. ' + r.hint : '') : 'Il documento ha degli errori: guarda i messaggi sotto il codice.');
    }
  }

  async function openPdf(){
    const t = target();
    const rel = last && last.saved ? last.pdfRel : t ? pdfOf(t) : null;
    if (!rel){ toast('Compila prima il documento'); return; }
    try { const r = await D.folder.openPdf(rel); if (!r.ok) toast(r.error, 3600); }
    catch (e) { toast(clean(e), 3600); }
  }

  /* un documento aperto diventa il «principale» della cartella: i capitoli aperti dopo compilano lui */
  let timer = null;
  function note(){ const c = Editor.current(); if (c && /\.(tex|ltx)$/i.test(c) && isDocument(Editor.text(c))) setMain(c); render(); }
  Bus.on('active', note);
  Bus.on('folder', (st, changed) => {
    if (changed || !st){ last = null; clearTimeout(autoT); Pdf.clear(st ? undefined : 'Il PDF compilato si vedrà qui.'); }
    render();
  });
  Bus.on('edit', () => {
    clearTimeout(timer); timer = setTimeout(note, 400);
    /* compilazione automatica: solo dopo una modifica vera (Bus 'edit' non arriva aprendo un file né dai cambiamenti esterni) */
    if (Prefs.get().autoCompile){ clearTimeout(autoT); autoT = setTimeout(() => compile({ auto: true }), AUTO_MS); }
  });
  $('c-compile').onclick = () => compile();
  $('p-open').onclick = openPdf;
  EditorTeX.cmds.compile = () => compile();
  EditorTeX.cmds.openpdf = openPdf;
  return { target, isDocument, render, lastMain, compile, openPdf, busy: () => busy, last: () => last, runs: () => runs };
})();
