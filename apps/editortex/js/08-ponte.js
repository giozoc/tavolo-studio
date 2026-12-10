/* ============ FORMULE, TABELLE E FIGURE NEGLI ALTRI EDITOR (PIANO-EDITORTEX.md, fase E4; decisioni 6 e 7) ============
   Objects: l'oggetto sotto il cursore (07-objects.js). Il suo tratto si evidenzia appena e nella barra delle attività
   si accende l'icona dell'editor giusto (∿ TikZ, Σ MathTeX, ▦ TableTeX; con una formula dentro una tabella se ne
   accendono due), con il pallino giallo. Solo un'icona accesa si può cliccare, e apre quell'oggetto; senza un oggetto
   del suo tipo sotto il cursore l'icona è spenta (gli editor da soli si aprono dalla barra in alto dello Studio).
   Un oggetto nuovo (openNew: entra al cursore alla prima modifica) si crea dal menu del tasto destro del codice. Cmd/Ctrl+E apre
   l'oggetto più interno sotto il cursore. La scorciatoia la tiene
   questa pagina, non il menu dell'app: in TableTeX Cmd/Ctrl+E serve per la formula della cella.
   Ponte: il protocollo dei ponti della famiglia Tavolo, con il nome #editortex=:
     EditorTeX → Studio  {type:'studio:open', app, hash:'#editortex=<base64 di {id, tex, origin, where, line, kind, mode, pre}>'}
                         (pre, solo per TikZ: i colori e gli stili definiti fuori dalla figura, tikzDefs)
     editor → EditorTeX  {type:'tavolo:snippet', id, kind, tex}   (inoltrato dallo Studio, solo a chi ha aperto il ponte)
     editor → EditorTeX  {type:'tavolo:done', id}                 («Fatto»: lo Studio torna qui; il cursore va sull'oggetto)
   Il tratto dell'oggetto si segue con una decorazione di Monaco: resta agganciato anche se intanto il codice intorno
   cambia (battiture, file cambiato fuori da Tavolo). Se la scheda si chiude, il file si riapre e l'oggetto si ritrova.
   Ogni modifica che torna è una modifica del file come un'altra: si salva da sola e, con la compilazione automatica,
   ricompila. Si accettano solo messaggi della propria origine, dalla cornice dello Studio, con un id noto. */
const Ponte = (() => {
  const NAME = { tikz: 'TikZ', mathtex: 'MathTeX', tabletex: 'TableTeX' };
  const KIND = { mathtex: 'formula', tabletex: 'tabella', tikz: 'tikz' };
  const LABEL = { formula: 'Formula', tabella: 'Tabella', tikz: 'Figura' };
  const ONE = { formula: 'la formula', tabella: 'la tabella', tikz: 'la figura' };
  const NEW = { formula: 'nuova formula', tabella: 'nuova tabella', tikz: 'nuova figura' };
  /* quello che l'editor riceve per un oggetto nuovo */
  const BLANK = { formula: '', tabella: '\\begin{tabular}{ll}\n  A & B \\\\\n\\end{tabular}', tikz: '\\begin{tikzpicture}\n\\end{tikzpicture}' };
  const STICK = 1;   /* monaco.editor.TrackedRangeStickiness.NeverGrowsWhenTypingAtEdges */
  const bridges = new Map();   /* id → {app, kind, rel, model, dec, cur, pending:{pre, post}|null} */
  const isTex = rel => !!rel && /\.(tex|ltx)$/i.test(rel);
  const studio = () => { try { return window.parent !== window && window.parent.location.origin === location.origin && !!window.parent.TavoloStudio; } catch (e) { return false; } };
  const newId = () => (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2);
  const b64 = o => btoa(unescape(encodeURIComponent(JSON.stringify(o))));

  /* ---------- l'oggetto sotto il cursore ---------- */
  let cache = { model: null, ver: -1, list: [] };
  function objects(model){
    if (!model) return [];
    const v = model.getVersionId();
    if (cache.model !== model || cache.ver !== v) cache = { model, ver: v, list: TexObjects.scan(model.getValue()) };
    return cache.list;
  }
  function under(){
    const ed = Editor.editor(), rel = Editor.current();
    if (!ed || !isTex(rel)) return [];
    const model = ed.getModel(), pos = ed.getPosition();
    if (!model || !pos) return [];
    return TexObjects.at(objects(model), model.getOffsetAt(pos));
  }
  let hl = null, rt = null;
  function render(){
    rt = null;
    const objs = under(), top = objs[0] || null, ed = Editor.editor();
    if (ed){
      if (!hl) hl = ed.createDecorationsCollection();
      const m = ed.getModel();
      hl.set(top && m ? [{ range: rangeOf(m, top.s, top.e), options: { className: 'et-obj', stickiness: STICK } }] : []);
    }
    const can = isTex(Editor.current());
    for (const b of document.querySelectorAll('#act .tool')){
      const app = b.dataset.tool, o = objs.find(x => x.app === app), kind = KIND[app];
      b.classList.toggle('lit', !!o);
      /* si clicca solo con l'oggetto sotto il cursore (il pallino giallo) */
      b.disabled = !can || !o;
      const t = !can ? `Apri un file .tex per usare Tavolo ${NAME[app]}`
        : o ? `${LABEL[kind]} sotto il cursore: apri in Tavolo ${NAME[app]}${o === top ? ' (Cmd/Ctrl+E)' : ''}`
        : `Metti il cursore su una ${kind === 'tikz' ? 'figura' : kind} per aprirla in Tavolo ${NAME[app]}`;
      b.title = t; b.setAttribute('aria-label', t);
    }
  }
  const schedule = () => { if (!rt) rt = requestAnimationFrame(render); };
  Bus.on('cursor', schedule); Bus.on('active', schedule); Bus.on('edit', schedule); Bus.on('folder', schedule);

  function rangeOf(model, a, b){
    const p = model.getPositionAt(a), q = model.getPositionAt(b);
    return { startLineNumber: p.lineNumber, startColumn: p.column, endLineNumber: q.lineNumber, endColumn: q.column };
  }

  /* ---------- aprire ---------- */
  /* il tratto che si riscrive: per le formule senza delimitatori e senza gli spazi ai bordi (così gli a capo
     intorno a \[ … \] o dentro equation restano com'erano) */
  function trimmed(text, [a, b]){
    while (a < b && /\s/.test(text[a])) a++;
    while (b > a && /\s/.test(text[b - 1])) b--;
    return [a, b];
  }
  function send(app, payload){
    if (!studio()){ toast('Gli altri editor si aprono dentro Tavolo Studio'); return false; }
    window.parent.postMessage({ type: 'studio:open', app, hash: '#editortex=' + b64(payload) }, location.origin);
    return true;
  }
  /* i colori e gli stili che la figura usa ma che sono definiti fuori (nel preambolo del documento principale, nei file che
     legge con \input, nel file prima della figura): TikZ li riceve a parte (pre) e ci disegna senza metterli nel codice,
     altrimenti un colore definito con \definecolor gli è sconosciuto e la figura viene nera */
  function tikzDefs(rel, text, at){
    const items = [], seen = new Set();
    const add = (t, end, base, depth) => {
      if (t == null) return;
      const d = TexIndex.defs(t, end);
      for (const x of d.list) items.push({ k: base + x.at / 1e9, text: x.text });
      if (depth) for (const i of d.inputs){
        const r = Project.resolve(i.target); if (!r || r === rel || seen.has(r)) continue;
        seen.add(r); const it = Project.text(r); if (it != null) add(it, null, base + i.at / 1e9, depth - 1);
      }
    };
    const main = typeof Compile !== 'undefined' ? Compile.target() : null;
    if (main && main !== rel){
      seen.add(main);
      const mt = Project.text(main);
      if (mt != null){ const b = TexIndex.blank(mt).search(/\\begin\s*\{document\}/); add(mt, b < 0 ? null : b, 0, 1); }
    }
    seen.add(rel);
    add(text, at, 1, 1);
    items.sort((a, b) => a.k - b.k);
    const out = []; for (const x of items) if (!out.includes(x.text)) out.push(x.text);
    return out.join('\n');
  }
  /* per una figura TikZ si aspetta di aver letto i file del progetto (per i colori definiti negli altri file) */
  function sendLater(app, payload, id, rel, text, at){
    if (app !== 'tikz'){ if (!send(app, payload)) drop(id); return; }
    const go = () => { try { payload.pre = tikzDefs(rel, text, at); } catch (e) {} if (!send(app, payload)) drop(id); };
    if (typeof Project === 'undefined' || !studio()){ go(); return; }
    Promise.race([Project.refresh(), new Promise(r => setTimeout(r, 1500))]).catch(() => {}).then(go);
  }
  function openObject(o){
    const rel = Editor.current(), model = Editor.editor().getModel(), text = model.getValue();
    let [a, b] = TexObjects.range(o);
    if (o.kind === 'formula' && o.mode !== 'env') [a, b] = trimmed(text, [a, b]);
    const tex = text.slice(a, b);
    const id = newId();
    const dec = model.deltaDecorations([], [{ range: rangeOf(model, a, b), options: { stickiness: STICK } }])[0];
    const br = { app: o.app, kind: o.kind, rel, model, dec, cur: tex, pending: null };
    bridges.set(id, br); watch(br);
    const line = model.getPositionAt(o.s).lineNumber;
    sendLater(o.app, { id, tex, origin: location.origin, where: rel, line, kind: o.kind, mode: o.mode }, id, rel, text, a);
    return id;
  }
  function openNew(app){
    const rel = Editor.current(), ed = Editor.editor(), model = ed.getModel();
    const kind = KIND[app], pos = ed.getPosition(), at = model.getOffsetAt(pos);
    /* una formula nuova: in display (\[ … \]) su una riga vuota, in linea ($…$) in mezzo al testo */
    const blank = !model.getLineContent(pos.lineNumber).trim();
    const mode = kind !== 'formula' ? null : blank ? 'display' : 'inline';
    const pending = kind !== 'formula' ? { pre: '', post: '' } : blank ? { pre: '\\[ ', post: ' \\]' } : { pre: '$', post: '$' };
    const id = newId();
    const dec = model.deltaDecorations([], [{ range: rangeOf(model, at, at), options: { stickiness: STICK } }])[0];
    const br = { app, kind, rel, model, dec, cur: '', pending, blank: BLANK[kind] };
    bridges.set(id, br); watch(br);
    sendLater(app, { id, tex: BLANK[kind], origin: location.origin, where: rel, line: pos.lineNumber, kind, mode, fresh: true }, id, rel, model.getValue(), at);
    return id;
  }
  /* l'icona di un editor: il suo oggetto sotto il cursore (senza, l'icona è spenta e non fa niente) */
  function tool(app){
    if (!isTex(Editor.current())) return null;
    const o = under().find(x => x.app === app);
    return o ? openObject(o) : null;
  }
  /* Cmd/Ctrl+E: l'oggetto più interno sotto il cursore */
  function openHere(){
    if (!isTex(Editor.current())){ toast('Apri prima un file .tex'); return null; }
    const o = under()[0];
    if (!o){ toast('Nessuna formula, tabella o figura sotto il cursore', 3000); return null; }
    return openObject(o);
  }

  /* ---------- le modifiche che tornano ---------- */
  function drop(id){
    const br = bridges.get(id); if (!br) return;
    try { if (br.sub) br.sub.dispose(); if (!br.model.isDisposed()) br.model.deltaDecorations([br.dec], []); } catch (e) {}
    bridges.delete(id);
  }
  /* quando la scheda si chiude il modello sparisce, e con lui la decorazione: ci si segna dov'era l'oggetto */
  function watch(br){
    const m = br.model;
    br.sub = m.onWillDispose(() => {
      const r = m.getDecorationRange(br.dec);
      br.off = r ? m.getOffsetAt({ lineNumber: r.startLineNumber, column: r.startColumn }) : null;
      br.saved = m.getValue();
    });
  }
  /* il modello e il tratto del ponte, adesso. Se la scheda è stata chiusa si riapre: se il file è com'era l'oggetto
     è dov'era, altrimenti si cerca il suo testo, il più vicino a dove era */
  async function locate(br){
    if (br.model.isDisposed()){
      const t = await Editor.open(br.rel, { focus: false });
      if (!t || br.off == null) return null;
      const text = t.model.getValue();
      let k = -1;
      if (text === br.saved) k = br.off;
      else if (br.cur){
        for (let j = text.indexOf(br.cur); j >= 0; j = text.indexOf(br.cur, j + 1)) if (k < 0 || Math.abs(j - br.off) < Math.abs(k - br.off)) k = j;
      }
      if (k < 0) return null;
      br.model = t.model;
      br.dec = t.model.deltaDecorations([], [{ range: rangeOf(t.model, k, k + br.cur.length), options: { stickiness: STICK } }])[0];
      watch(br);
    }
    const r = br.model.getDecorationRange(br.dec);
    return r ? { model: br.model, range: r } : null;
  }
  async function receive(id, tex){
    const br = bridges.get(id); if (!br) return;
    const at = await locate(br);
    if (!at){ toast(`${ONE[br.kind][0].toUpperCase() + ONE[br.kind].slice(1)} aperta in Tavolo ${NAME[br.app]} non si trova più nel codice`, 3600); return; }
    const { model, range } = at;
    let text = tex, inner = 0;
    /* un oggetto nuovo entra solo quando nell'altro editor si è scritto qualcosa (TikZ con «Fatto» rimanda la figura
       anche se non è cambiata) */
    if (br.pending && (tex.trim() === br.blank.trim() || !tex.trim())) return;
    if (br.pending){ text = br.pending.pre + tex + br.pending.post; inner = br.pending.pre.length; }
    else if (model.getValueInRange(range) === tex) return;
    const start = model.getOffsetAt({ lineNumber: range.startLineNumber, column: range.startColumn });
    model.pushEditOperations([], [{ range, text }], () => null);
    br.dec = model.deltaDecorations([br.dec], [{ range: rangeOf(model, start + inner, start + inner + tex.length), options: { stickiness: STICK } }])[0];
    br.cur = tex; br.pending = null;
  }
  /* «Fatto»: il cursore sull'oggetto, nel suo file */
  async function done(id){
    const br = bridges.get(id); if (!br) return;
    const at = br.pending ? null : await locate(br);
    const t = await Editor.open(br.rel);
    if (t && at && at.model === t.model){
      const ed = Editor.editor(), p = { lineNumber: at.range.startLineNumber, column: at.range.startColumn };
      ed.setPosition(p); ed.revealPositionInCenterIfOutsideViewport(p); ed.focus();
    }
    drop(id);
    schedule();
  }
  window.addEventListener('message', e => {
    const d = e.data; if (!d || typeof d.type !== 'string' || d.id === undefined) return;
    if (d.type !== 'tavolo:snippet' && d.type !== 'tavolo:done') return;
    if (!(e.source === window.parent && window.parent !== window && e.origin === location.origin)) return;
    const id = String(d.id); if (!bridges.has(id)) return;
    if (d.type === 'tavolo:snippet'){ if (typeof d.tex === 'string') receive(id, d.tex); }
    else done(id);
  });

  for (const b of document.querySelectorAll('#act .tool')) b.onclick = () => tool(b.dataset.tool);
  EditorTeX.cmds.object = openHere;
  render();
  return { under, objects: () => objects(Editor.editor() && Editor.editor().getModel()), tool, openHere, openObject, openNew, bridges, render };
})();
