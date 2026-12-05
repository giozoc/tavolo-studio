/* ============ ERRORI E AVVISI DELLA COMPILAZIONE (PIANO-EDITORTEX.md, fase E2) ============
   Dal .log (e dal .blg della bibliografia) con TexLog (04-texlog.js): ogni messaggio ha, quando si sa, file e riga.
   - il pannello sotto il codice, con due gruppi: Errori, Avvisi (riferimenti, citazioni, scatole troppo piene…);
     un clic su un messaggio apre il file alla riga giusta
   - i segni nel margine del codice (marker di Monaco), anche nei file aperti dopo
   - nella barra di stato i conteggi, che aprono e chiudono il pannello
   set(items, main) sostituisce tutto; i messaggi senza file ma con la riga vanno al file principale. */
const Messages = (() => {
  let items = [], open = store.get('msgs') === '1', tab = 'error';
  const panel = $('msgs'), list = $('m-list');
  const OWNER = 'latex';

  const errs = () => items.filter(x => x.kind === 'error');
  const warns = () => items.filter(x => x.kind !== 'error');

  function markers(){
    const monaco = Editor.monaco(); if (!monaco) return;
    for (const t of Editor.tabs()){
      const tb = Editor.tab(t.rel); if (!tb) continue;
      const model = tb.model, n = model.getLineCount();
      const ms = items.filter(x => x.file === t.rel && x.line).map(x => {
        const line = Math.min(Math.max(1, x.line), n);
        return { severity: x.kind === 'error' ? monaco.MarkerSeverity.Error : x.kind === 'box' ? monaco.MarkerSeverity.Info : monaco.MarkerSeverity.Warning,
          message: x.msg + (x.detail ? '\n' + x.detail : ''), startLineNumber: line, endLineNumber: line, startColumn: 1, endColumn: model.getLineMaxColumn(line), source: 'LaTeX' };
      });
      monaco.editor.setModelMarkers(model, OWNER, ms);
    }
  }

  function render(){
    const e = errs().length, w = warns().length;
    $('m-err').textContent = e; $('m-warn').textContent = w;
    $('m-tab-err').querySelector('b').textContent = e; $('m-tab-warn').querySelector('b').textContent = w;
    $('m-count').classList.toggle('bad', e > 0);
    $('m-count').hidden = !items.length && !$('m-count').dataset.ran;
    $('m-count').setAttribute('aria-expanded', String(open));
    panel.hidden = !open;
    $('m-tab-err').setAttribute('aria-selected', String(tab === 'error'));
    $('m-tab-warn').setAttribute('aria-selected', String(tab !== 'error'));
    const show = tab === 'error' ? errs() : warns();
    list.replaceChildren();
    if (!show.length){
      const p = document.createElement('p'); p.className = 'm-none';
      p.textContent = tab === 'error' ? (items.length ? 'Nessun errore.' : 'Nessun messaggio: compila per vederli.') : 'Nessun avviso.';
      list.appendChild(p);
    }
    for (const it of show){
      const b = document.createElement('button');
      b.className = 'm-it ' + it.kind; b.type = 'button';
      const ic = document.createElement('i'); ic.setAttribute('aria-hidden', 'true');
      const tx = document.createElement('span'); tx.className = 'm-tx'; tx.textContent = it.msg;
      if (it.detail){ const d = document.createElement('code'); d.textContent = it.detail; tx.appendChild(d); }
      const wh = document.createElement('span'); wh.className = 'm-at';
      wh.textContent = it.file ? (it.line ? `${it.file}:${it.line}` : it.file) : '';
      b.append(ic, tx, wh);
      b.title = it.file ? `Vai a ${it.file}${it.line ? ', riga ' + it.line : ''}` : it.msg;
      b.disabled = !it.file;
      b.onclick = () => go(it);
      list.appendChild(b);
    }
  }
  async function go(it){
    if (!it.file || !Files.exists(it.file)) return;
    const t = await Editor.open(it.file);
    if (!t || !it.line) return;
    const ed = Editor.editor(), line = Math.min(it.line, t.model.getLineCount());
    ed.setSelection({ startLineNumber: line, startColumn: 1, endLineNumber: line, endColumn: t.model.getLineMaxColumn(line) });
    ed.revealLineInCenter(line);
    ed.focus();
  }
  function set(list, main){
    items = (list || []).map(x => ({ ...x, file: x.file || (x.line && main ? main : null) }));
    $('m-count').dataset.ran = '1';
    if (errs().length){ tab = 'error'; if (!open) toggle(true); }
    else if (tab === 'error' && warns().length && open) tab = 'warning';
    markers(); render();
  }
  function toggle(v){ open = v === undefined ? !open : !!v; store.set('msgs', open ? '1' : ''); render(); }
  function clear(){ items = []; delete $('m-count').dataset.ran; markers(); render(); }

  $('m-count').onclick = () => toggle();
  $('m-close').onclick = () => toggle(false);
  $('m-tab-err').onclick = () => { tab = 'error'; render(); };
  $('m-tab-warn').onclick = () => { tab = 'warning'; render(); };
  Bus.on('active', markers);
  Bus.on('folder', (st, changed) => { if (changed || !st) clear(); });
  render();
  return { set, clear, toggle, items: () => items.slice(), errors: () => errs().length, warnings: () => warns().length, go, isOpen: () => open };
})();
