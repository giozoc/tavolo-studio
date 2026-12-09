/* ============ IL CODICE: Monaco Editor (decisione 1 di PIANO-EDITORTEX.md) ============
   Monaco è incluso nell'app (vendor/monaco-editor-<versione>/min/vs, con il suo loader AMD), a versione fissa, e funziona
   senza rete. Un modello per file aperto (così Annulla vale per file), con la sua scheda; la lingua LaTeX e i colori di
   Tavolo vengono da latex-monarch.js. Il testo si salva da solo sul disco poco dopo l'ultima battitura (Cmd/Ctrl+S salva
   subito); se un file aperto cambia fuori da Tavolo si ricarica, cambiando solo il tratto diverso, così il cursore resta.
   Le schede aperte di ogni cartella si ricordano (et-open). */
const Editor = (() => {
  const F = D && D.folder;
  const VS = 'vendor/monaco-editor-0.58.0/min/vs';
  const SAVE_MS = 700;
  let monaco = null, ed = null;
  let tabs = [];          /* [{rel, model, view, dirty, saved, timer, gone, edited, sub}] */
  let cur = null;         /* la scheda in primo piano */
  let dir = null;         /* la cartella delle schede */

  /* ---------- Monaco ---------- */
  function load(){
    return new Promise((ok, ko) => {
      /* l'italiano è già caricato da index.html (nls/lang/it.js): qui niente availableLanguages, che lo cercherebbe come modulo AMD */
      require.config({ paths: { vs: VS } });
      require(['vs/editor/editor.main'], () => ok(window.monaco), ko);
    });
  }
  async function start(){
    monaco = await load();
    TavoloLatex.register(monaco);
    /* i suggerimenti, i suggerimenti dei parametri e i messaggi al passaggio stanno fuori dal pannello: il vetro (backdrop-filter)
       fa del pannello il riferimento delle posizioni «fixed», e Monaco li metterebbe spostati e tagliati al bordo */
    const over = document.createElement('div');
    over.className = 'monaco-editor'; over.id = 'ed-over';
    document.body.appendChild(over);
    ed = monaco.editor.create($('ed'), {
      model: null,
      theme: Theme.dark() ? 'tavolo-scuro' : 'tavolo-chiaro',
      automaticLayout: true,
      minimap: { enabled: false },
      fontFamily: '"JetBrains Mono", ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace',
      fontSize: 13.5, lineHeight: 21,
      wordWrap: 'on', wrappingIndent: 'same',
      tabSize: 2, insertSpaces: true, detectIndentation: true,
      scrollBeyondLastLine: false, smoothScrolling: true,
      renderLineHighlight: 'all', roundedSelection: true,
      /* le lettere accentate e le virgolette tipografiche non sono un problema in un testo italiano */
      unicodeHighlight: { ambiguousCharacters: false, invisibleCharacters: true, nonBasicASCII: false },
      bracketPairColorization: { enabled: false },
      guides: { indentation: true, bracketPairs: false },
      /* i suggerimenti solo dove servono (14-complete.js): niente parole del testo */
      quickSuggestions: { other: true, comments: false, strings: false }, wordBasedSuggestions: 'off', suggestOnTriggerCharacters: true,
      suggest: { showWords: false, snippetsPreventQuickSuggestions: false }, tabCompletion: 'off',
      folding: true, showFoldingControls: 'mouseover',
      /* niente scorrimento fisso: le righe di \section e \begin che restano in cima mentre si scorre si sovrapponevano
         al testo (lo sfondo del codice è il vetro, trasparente) */
      stickyScroll: { enabled: false },
      /* il menu del tasto destro è quello del sistema (sotto, con Ctx di 01-core.js), non quello disegnato da Monaco */
      contextmenu: false,
      fixedOverflowWidgets: true, overflowWidgetsDomNode: over,
      padding: { top: 8, bottom: 8 },
      ariaLabel: 'Codice LaTeX',
    });
    /* le scorciatoie dell'app anche quando il fuoco è nel codice (il menu dell'app di solito le prende prima) */
    const K = monaco.KeyMod, C = monaco.KeyCode;
    ed.addCommand(K.CtrlCmd | C.KeyS, () => EditorTeX.command('save'));
    ed.addCommand(K.CtrlCmd | C.Enter, () => EditorTeX.command('compile'));
    ed.addCommand(K.CtrlCmd | C.Comma, () => EditorTeX.command('preferences'));
    ed.addCommand(K.CtrlCmd | C.KeyE, () => EditorTeX.command('object'));   /* la formula, tabella o figura sotto il cursore */
    ed.onDidChangeCursorPosition(e => {
      $('st-pos').textContent = cur ? `Riga ${e.position.lineNumber}, colonna ${e.position.column}` : '';
      Bus.emit('cursor', cur && cur.rel, e.position);
    });
    Bus.on('theme', d => monaco.editor.setTheme(d ? 'tavolo-scuro' : 'tavolo-chiaro'));
    ed.onContextMenu(e => contextMenu(e));
    nativeTips($('ed'));
    /* completamento, piegatura, definizioni (fase E5) si registrano qui */
    Bus.emit('monaco', monaco, ed);
    addEventListener('beforeunload', () => { for (const t of tabs) if (t.dirty) flush(t); });
    /* lasciando la finestra o la scheda dello Studio il lavoro va subito sul disco */
    addEventListener('blur', () => flushAll());
    document.addEventListener('visibilitychange', () => { if (document.hidden) flushAll(); });
    return ed;
  }

  /* ---------- i suggerimenti dei pulsanti della ricerca (Cmd/Ctrl+F) ----------
     Monaco li disegna sopra il pulsante; la barra di ricerca sta sul bordo alto del codice e lì Monaco li rimette giù,
     sopra la X e le frecce: coprivano i pulsanti e prendevano i clic. Si nascondono (style.css) e al loro posto c'è il
     suggerimento del sistema (title), che non copre niente. */
  function nativeTips(root){
    const put = () => {
      for (const b of root.querySelectorAll('.find-widget [aria-label]')){
        const t = b.getAttribute('aria-label');
        if (b.matches('input, textarea')) continue;
        if (!t) b.removeAttribute('title'); else if (b.title !== t) b.title = t;
      }
    };
    new MutationObserver(put).observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-label'] });
    put();
  }

  /* ---------- il menu del tasto destro nel codice (come in Visual Studio Code) ----------
     Il cursore va dove si è cliccato, se lì non c'è già una selezione; poi il menu del sistema. */
  function contextMenu(e){
    const ev = e.event; ev.preventDefault(); ev.stopPropagation();
    const model = ed.getModel(); if (!model) return;
    const p = e.target && e.target.position;
    if (p && !ed.getSelections().some(s => s.containsPosition(p))) ed.setPosition(p);
    ed.focus();
    const pos = ed.getPosition(), sel = ed.getSelection();
    const run = id => () => { ed.focus(); const a = ed.getAction(id); if (a) a.run(); else ed.trigger('menu', id, null); };
    const tex = /\.(tex|ltx)$/i.test(cur && cur.rel || '');
    const obj = tex && typeof Ponte !== 'undefined' ? Ponte.under()[0] : null;
    const OBJ = { formula: 'la formula', tabella: 'la tabella', tikz: 'la figura' }, APP = { mathtex: 'MathTeX', tabletex: 'TableTeX', tikz: 'TikZ' };
    const def = tex && typeof Nav !== 'undefined' && Nav.argAt(model.getLineContent(pos.lineNumber), pos.column);
    const has = sel && !sel.isEmpty();
    Ctx.show(ev.posx, ev.posy, [
      ...(tex ? [{ label: 'Vai alla definizione', key: 'F12', enabled: !!def, run: () => Nav.definition() }] : []),
      ...(obj ? [{ label: `Apri ${OBJ[obj.kind]} in Tavolo ${APP[obj.app]}`, key: 'CmdOrCtrl+E', run: () => EditorTeX.command('object') }] : []),
      /* un oggetto nuovo al cursore, nel suo editor: entra nel codice alla prima modifica (08-ponte.js) */
      ...(tex && typeof Ponte !== 'undefined' ? ['-',
        { label: 'Nuova formula qui', run: () => Ponte.openNew('mathtex') },
        { label: 'Nuova tabella qui', run: () => Ponte.openNew('tabletex') },
        { label: 'Nuova figura TikZ qui', run: () => Ponte.openNew('tikz') }, '-'] : []),
      { label: 'Cambia tutte le occorrenze', key: 'CmdOrCtrl+F2', run: run('editor.action.changeAll') },
      '-',
      { label: 'Taglia', key: 'CmdOrCtrl+X', role: 'cut', enabled: has, run: run('editor.action.clipboardCutAction') },
      { label: 'Copia', key: 'CmdOrCtrl+C', role: 'copy', enabled: has, run: run('editor.action.clipboardCopyAction') },
      { label: 'Incolla', key: 'CmdOrCtrl+V', role: 'paste', run: run('editor.action.clipboardPasteAction') },
      '-',
      ...(tex ? [{ label: 'Commenta o scommenta', key: 'CmdOrCtrl+/', run: run('editor.action.commentLine') }] : []),
      { label: 'Seleziona tutto', key: 'CmdOrCtrl+A', run: () => { ed.focus(); ed.setSelection(model.getFullModelRange()); } },
      '-',
      { label: 'Cerca', key: 'CmdOrCtrl+F', run: run('actions.find') },
      { label: 'Sostituisci', key: navigator.platform.startsWith('Mac') ? 'Alt+CmdOrCtrl+F' : 'CmdOrCtrl+H', run: run('editor.action.startFindReplaceAction') },
      { label: 'Tavolozza dei comandi', key: 'F1', run: run('editor.action.quickCommand') },
    ]);
  }

  /* ---------- schede ---------- */
  const find = rel => tabs.find(t => t.rel === rel) || null;
  function renderTabs(){
    const names = tabs.map(t => baseName(t.rel));
    $('tabs').innerHTML = tabs.map((t, i) => {
      const same = names.filter(n => n === names[i]).length > 1;
      const sel = t === cur;
      return `<div class="tab${t.dirty ? ' dirty' : ''}${t.gone ? ' gone' : ''}" role="tab" aria-selected="${sel}" tabindex="${sel ? 0 : -1}" data-rel="${esc(t.rel)}"`
        + ` title="${esc(t.rel)}${t.gone ? ' · eliminato fuori da Tavolo' : t.dirty ? ' · modificato, si sta salvando' : ''}">`
        + `<span class="nm">${esc(baseName(t.rel))}</span>${same && dirName(t.rel) ? `<span class="dir">${esc(dirName(t.rel))}</span>` : ''}`
        + `<span class="dot" aria-hidden="true"></span>`
        + `<span class="x" role="button" aria-label="Chiudi ${esc(baseName(t.rel))}" title="Chiudi"><svg viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M2 2l6 6M8 2l-6 6"/></svg></span></div>`;
    }).join('');
    $('empty').hidden = tabs.length > 0;
    $('empty-msg').textContent = !Files.state() ? 'Apri una cartella: File → Apri cartella…' : 'Apri un file dalla barra a sinistra.';
    if (!tabs.length) $('st-pos').textContent = '';
    $('tabs').querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  $('tabs').addEventListener('click', e => {
    const t = e.target.closest('.tab'); if (!t) return;
    const tab = find(t.dataset.rel); if (!tab) return;
    if (e.target.closest('.x')) close(tab); else activate(tab);
  });
  $('tabs').addEventListener('auxclick', e => { if (e.button !== 1) return; const t = e.target.closest('.tab'); if (t) close(find(t.dataset.rel)); });
  $('tabs').addEventListener('keydown', e => {
    const k = tabs.indexOf(cur); if (k < 0) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft'){
      const n = tabs[(k + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      activate(n, { focus: false }); $('tabs').querySelector('[aria-selected="true"]')?.focus(); e.preventDefault();
    } else if (e.key === 'Delete'){ close(cur); e.preventDefault(); }
    else if (e.key === 'Enter'){ ed.focus(); e.preventDefault(); }
  });

  function activate(t, { focus = true } = {}){
    if (!t) return;
    if (cur && cur !== t && cur.model && !cur.model.isDisposed()) cur.view = ed.saveViewState();
    if (cur && cur !== t && cur.dirty) flush(cur);
    cur = t;
    ed.setModel(t.model);
    if (t.view) ed.restoreViewState(t.view);
    const p = ed.getPosition();
    $('st-pos').textContent = p ? `Riga ${p.lineNumber}, colonna ${p.column}` : '';
    renderTabs(); remember();
    if (focus) ed.focus();
    Bus.emit('active', t.rel);
  }

  async function open(rel, { focus = true } = {}){
    if (!monaco) return null;
    let t = find(rel);
    if (t){ activate(t, { focus }); return t; }
    let text;
    try { text = await F.read(rel); }
    catch (err) { toast(`Non riesco ad aprire ${baseName(rel)}: ${String(err.message || err).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')}`, 3800); return null; }
    t = find(rel); if (t){ activate(t, { focus }); return t; }   /* aperto nel frattempo */
    const model = monaco.editor.createModel(text, TavoloLatex.langOf(rel));
    t = { rel, model, view: null, dirty: false, saved: text, timer: null, gone: false, edited: false, applying: false };
    t.sub = model.onDidChangeContent(() => {
      if (t.applying) return;
      t.edited = true;
      if (!t.dirty){ t.dirty = true; renderTabs(); }
      clearTimeout(t.timer); t.timer = setTimeout(() => flush(t), SAVE_MS);
      Bus.emit('edit', t.rel);
    });
    /* la nuova scheda accanto a quella aperta */
    const k = tabs.indexOf(cur);
    tabs.splice(k < 0 ? tabs.length : k + 1, 0, t);
    activate(t, { focus });
    return t;
  }

  async function close(t){
    if (!t) return;
    if (t.dirty) await flush(t);
    clearTimeout(t.timer);
    const k = tabs.indexOf(t);
    tabs.splice(k, 1);
    if (F && Files.state()) F.forget(t.rel).catch(() => {});
    if (cur === t){
      cur = null;
      const n = tabs[Math.min(k, tabs.length - 1)];
      if (n) activate(n); else { ed.setModel(null); Bus.emit('active', null); }
    }
    t.sub.dispose(); t.model.dispose();
    renderTabs(); remember();
  }
  /* chiudere senza salvare (cartella chiusa, file eliminato) */
  function drop(t){
    clearTimeout(t.timer);
    tabs.splice(tabs.indexOf(t), 1);
    if (cur === t){ cur = null; ed.setModel(null); }
    t.sub.dispose(); t.model.dispose();
  }

  /* ---------- salvataggio ---------- */
  async function flush(t){
    if (typeof t === 'string'){ for (const x of tabs.filter(x => x.rel === t || x.rel.startsWith(t + '/'))) await flush(x); return; }
    if (!t || !t.dirty || t.gone || t.model.isDisposed()) return;
    clearTimeout(t.timer);
    const text = t.model.getValue();
    if (t.saving){ t.again = true; return t.saving; }
    t.saving = (async () => {
      try {
        await F.save(t.rel, text);
        t.saved = text;
        t.dirty = !t.model.isDisposed() && t.model.getValue() !== text;
        status('');
      } catch (err) {
        status(`Non salvato: ${baseName(t.rel)}`);
        toast(`Non riesco a salvare ${baseName(t.rel)}: ${String(err.message || err).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')}`, 4000);
      } finally { t.saving = null; }
      if (t.again){ t.again = false; if (t.dirty) await flush(t); }
      renderTabs();
    })();
    return t.saving;
  }
  async function flushAll(){ await Promise.all(tabs.filter(t => t.dirty).map(t => flush(t))); }
  EditorTeX.cmds.save = async () => {
    if (!tabs.length){ toast('Niente da salvare'); return; }
    const n = tabs.filter(t => t.dirty).length;
    await flushAll();
    status(n ? `Salvato ${n === 1 ? '1 file' : n + ' file'}` : 'Tutto è già salvato: si salva da solo');
  };

  /* ---------- cambiamenti fuori da Tavolo ---------- */
  /* applica il testo nuovo cambiando solo il tratto diverso (prefisso e suffisso comuni restano) */
  function replaceMinimal(model, text){
    const old = model.getValue();
    if (old === text) return;
    let a = 0; const n = Math.min(old.length, text.length);
    while (a < n && old.charCodeAt(a) === text.charCodeAt(a)) a++;
    let b = 0;
    while (b < n - a && old.charCodeAt(old.length - 1 - b) === text.charCodeAt(text.length - 1 - b)) b++;
    const s = model.getPositionAt(a), e = model.getPositionAt(old.length - b);
    model.pushEditOperations([], [{ range: new monaco.Range(s.lineNumber, s.column, e.lineNumber, e.column), text: text.slice(a, text.length - b) }], () => null);
  }
  function external(rel, text){
    const t = find(rel); if (!t) return;
    if (t.gone){ t.gone = false; }
    if (text === t.model.getValue()){ t.saved = text; renderTabs(); return; }
    if (t.dirty){
      toast(`${baseName(rel)} è cambiato fuori da Tavolo mentre lo modificavi qui: resta la versione di Tavolo`, 4500);
      flush(t);
      return;
    }
    t.applying = true;
    try { replaceMinimal(t.model, text); } finally { t.applying = false; }
    t.saved = text;
    renderTabs();
    toast(`${baseName(rel)} è cambiato fuori da Tavolo: ricaricato`, 2600);
  }
  function gone(rel){
    const t = find(rel); if (!t) return;
    t.gone = true; clearTimeout(t.timer);
    renderTabs();
    toast(`${baseName(rel)} è stato eliminato fuori da Tavolo: il testo resta qui finché non chiudi la scheda`, 4500);
  }
  function renamed(from, to){
    for (const t of tabs) if (t.rel === from || t.rel.startsWith(from + '/')){
      t.rel = to + t.rel.slice(from.length);
      monaco.editor.setModelLanguage(t.model, TavoloLatex.langOf(t.rel));
    }
    renderTabs(); remember();
    if (cur) Bus.emit('active', cur.rel);
  }
  function removed(rel){
    for (const t of tabs.filter(t => t.rel === rel || t.rel.startsWith(rel + '/'))) drop(t);
    if (!cur && tabs.length) activate(tabs[0]);
    renderTabs(); remember();
    if (!cur) Bus.emit('active', null);
  }

  /* ---------- la cartella: si riaprono le sue schede ---------- */
  function remember(){
    if (!dir) return;
    const all = store.json('open', {});
    all[dir] = { tabs: tabs.map(t => t.rel), active: cur && cur.rel, at: Date.now() };
    const keep = Object.entries(all).sort((a, b) => (b[1].at || 0) - (a[1].at || 0)).slice(0, 20);
    store.setJson('open', Object.fromEntries(keep));
  }
  async function onFolder(st, changed){
    if (!monaco) return;
    if (!st){
      for (const t of [...tabs]) drop(t);
      dir = null; renderTabs(); Bus.emit('active', null);
      return;
    }
    if (!changed && dir === st.dir){
      /* stessa cartella, elenco cambiato: le schede di file spariti restano, segnate */
      renderTabs(); return;
    }
    for (const t of [...tabs]) drop(t);
    dir = st.dir; cur = null; renderTabs();
    const saved = store.json('open', {})[dir];
    if (saved){
      for (const rel of saved.tabs || []) if (Files.exists(rel) && Files.isText(rel)) await open(rel, { focus: false });
      const a = saved.active && find(saved.active);
      if (a) activate(a, { focus: false });
    }
    if (!tabs.length) Bus.emit('active', null);
  }
  Bus.on('folder', (st, changed) => onFolder(st, changed));

  return {
    start, open, close, activate, flush, flushAll, external, gone, renamed, removed,
    current: () => cur && cur.rel,
    tab: rel => find(rel),
    tabs: () => tabs.map(t => ({ rel: t.rel, dirty: t.dirty, gone: t.gone, edited: t.edited })),
    text: rel => { const t = rel ? find(rel) : cur; return t ? t.model.getValue() : null; },
    editor: () => ed,
    monaco: () => monaco,
  };
})();
