/* ============ AVVIO: Monaco, poi la cartella della finestra (con le sue schede) ============ */
(async () => {
  try { await Editor.start(); }
  catch (err) { console.error(err); window.__startError = String(err && err.stack || err); $('empty-msg').textContent = 'Non riesco a caricare l\'editor del codice: ' + (err && err.message || err); return; }
  await Files.start();
  EditorTeX.ready = true;
  document.documentElement.dataset.ready = '1';
})();
