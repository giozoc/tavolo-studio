/* ============ LA BARRA DEI FILE (dalla fase A2+ di PIANO-COMPILAZIONE.md, ora dentro l'EditorTeX) ============
   La cartella aperta nella finestra (una per finestra, la tiene il guscio: desktop/main.js), con le sottocartelle che
   si aprono e si chiudono; .tavolo/ e i file nascosti non si vedono. Un clic su un file di testo lo apre nel codice.
   Nuovo file, nuova cartella, rinomina (F2) ed elimina (Canc, nel cestino del sistema, con conferma): dal menu
   contestuale (clic destro), dai pulsanti in alto e dalla tastiera. Si scrive solo dentro la cartella aperta. */
const Files = (() => {
  const F = D && D.folder;
  const tree = $('tree');
  let st = null;                 /* lo stato della cartella: {dir, name, files, dirs, truncated} | null */
  let focus = null;              /* il percorso dell'elemento con il fuoco della tastiera nell'albero */
  let edit = null;               /* il campo aperto: {mode:'new'|'rename', kind:'file'|'dir', parent, rel} */
  const closed = new Set(store.json('closed-dirs', []));
  const TEXT = /\.(tex|ltx|sty|cls|bib|bst|bbx|cbx|lbx|dtx|ins|def|cfg|clo|tikz|pgf|txt|csv|tsv|dat|md)$/i;
  const isText = rel => TEXT.test(rel);
  const kindOf = rel => /\.(tex|ltx)$/i.test(rel) ? 'tex' : /\.(sty|cls|bib|bst)$/i.test(rel) ? 'tex-aux'
    : /\.(png|jpe?g|pdf|eps|svg|gif)$/i.test(rel) ? 'img' : /\.(csv|tsv|dat|txt)$/i.test(rel) ? 'data' : 'other';

  /* ---------- l'albero: cartelle e file in un elenco piatto, con il rientro ---------- */
  function rows(){
    if (!st) return [];
    const kids = new Map();   /* cartella → [{rel, dir}] */
    const add = (rel, dir) => { const p = dirName(rel); if (!kids.has(p)) kids.set(p, []); kids.get(p).push({ rel, dir }); };
    for (const d of st.dirs || []) add(d, true);
    for (const f of st.files) add(f.rel, false);
    const out = [];
    (function walk(p, depth){
      const list = (kids.get(p) || []).sort((a, b) => (b.dir - a.dir) || baseName(a.rel).localeCompare(baseName(b.rel), 'it', { sensitivity: 'base' }));
      if (edit && edit.mode === 'new' && edit.parent === p) out.push({ input: true, depth });
      for (const x of list){
        out.push({ ...x, depth });
        if (x.dir && !closed.has(x.rel)) walk(x.rel, depth + 1);
      }
    })('', 0);
    return out;
  }
  function render(){
    $('nofolder').hidden = !!st;
    tree.hidden = !st;
    $('f-name').textContent = st ? st.name : 'Nessuna cartella';
    $('f-name').title = st ? st.dir : '';
    for (const id of ['f-newfile', 'f-newdir', 'f-close']) $(id).disabled = !st;
    if (!st){ tree.innerHTML = ''; return; }
    const cur = Editor.current();
    let html = '';
    for (const r of rows()){
      const pad = 6 + r.depth * 14;
      if (r.input){
        html += `<div class="ti new" style="padding-left:${pad}px"><span class="tw"></span><i></i><input id="ti-input" aria-label="${edit.kind === 'dir' ? 'Nome della nuova cartella' : 'Nome del nuovo file'}" spellcheck="false" autocomplete="off"></div>`;
        continue;
      }
      const ren = edit && edit.mode === 'rename' && edit.rel === r.rel;
      const cls = r.dir ? 'dir' : kindOf(r.rel) + (isText(r.rel) ? ' text' : '');
      const title = r.dir ? r.rel : isText(r.rel) ? r.rel : kindOf(r.rel) === 'img' ? 'Immagine: LaTeX la prende da qui' : 'LaTeX lo prende da qui';
      const open = r.dir && !closed.has(r.rel);
      html += `<div class="ti ${cls}${focus === r.rel ? ' focus' : ''}" role="treeitem" data-rel="${esc(r.rel)}"${r.dir ? ` data-dir="1" aria-expanded="${open}"` : ''}`
        + ` aria-level="${r.depth + 1}" aria-selected="${focus === r.rel}"${cur === r.rel ? ' aria-current="true"' : ''} title="${esc(title)}" style="padding-left:${pad}px">`
        + `<span class="tw">${r.dir ? `<svg viewBox="0 0 10 10" aria-hidden="true"${open ? ' class="open"' : ''}><path d="M3.5 2l3 3-3 3" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>` : ''}</span><i></i>`
        + (ren ? `<input id="ti-input" value="${esc(baseName(r.rel))}" aria-label="Nuovo nome" spellcheck="false" autocomplete="off">` : `<span class="nm">${esc(baseName(r.rel))}</span>`)
        + '</div>';
    }
    if (st.truncated) html += '<p class="soon">La cartella ha molti file: se ne vede solo una parte.</p>';
    else if (!st.files.length && !(st.dirs || []).length && !edit) html += '<p class="soon">La cartella è vuota: crea un file con il pulsante qui sopra.</p>';
    tree.innerHTML = html;
    const inp = $('ti-input');
    if (inp){
      inp.focus();
      if (edit.mode === 'rename'){ const n = inp.value, k = n.lastIndexOf('.'); inp.setSelectionRange(0, k > 0 && !edit.dir ? k : n.length); }
      inp.addEventListener('keydown', e => {
        if (e.key === 'Enter'){ e.preventDefault(); commit(inp.value); }
        else if (e.key === 'Escape'){ e.preventDefault(); cancel(); }
        e.stopPropagation();
      });
      inp.addEventListener('blur', () => setTimeout(() => { if (edit && $('ti-input') === inp) inp.value.trim() ? commit(inp.value) : cancel(); }, 0));
      inp.addEventListener('input', () => inp.parentElement.classList.remove('err'));
    }
  }

  /* ---------- nuovo, rinomina, elimina ---------- */
  /* dove va un file nuovo: nella cartella selezionata nell'albero, o in quella del file aperto, o in cima */
  function target(){
    if (focus){ const isDir = (st.dirs || []).includes(focus); return isDir ? focus : dirName(focus); }
    const c = Editor.current(); return c ? dirName(c) : '';
  }
  function startNew(kind, parent = st ? target() : ''){
    if (!st){ toast('Apri prima una cartella'); return; }
    Activity.show('files');
    for (let p = parent; p; p = dirName(p)) closed.delete(p);
    edit = { mode: 'new', kind, parent };
    render();
  }
  function startRename(rel){
    if (!st || !rel) return;
    edit = { mode: 'rename', rel, dir: (st.dirs || []).includes(rel) };
    render();
  }
  function cancel(){ edit = null; render(); tree.focus(); }
  function bad(msg){ const inp = $('ti-input'); if (inp){ inp.parentElement.classList.add('err'); inp.focus(); } toast(msg, 3200); }
  async function commit(raw){
    if (!edit) return;
    const e = edit;
    let name = String(raw || '').trim();
    if (!name){ cancel(); return; }
    if (/[\\/:*?"<>|]/.test(name) || name.startsWith('.')) return bad('Il nome non può avere / \\ : * ? " < > | né cominciare con un punto');
    if (e.mode === 'new'){
      if (e.kind === 'file' && !/\.[A-Za-z0-9]+$/.test(name)) name += '.tex';
      if (e.kind === 'file' && !isText(name)) return bad('Qui si creano file di testo: .tex, .bib, .sty, .cls, .csv…');
      const rel = e.parent ? e.parent + '/' + name : name;
      edit = null;
      try { st = await F.create(rel, e.kind); }
      catch (err) { edit = e; render(); $('ti-input').value = name; return bad(msg(err)); }
      focus = rel; render();
      if (e.kind === 'file') Editor.open(rel); else tree.focus();
    } else {
      const to = (dirName(e.rel) ? dirName(e.rel) + '/' : '') + name;
      edit = null;
      if (to === e.rel){ render(); tree.focus(); return; }
      try { await Editor.flush(e.rel); st = await F.rename(e.rel, to); }
      catch (err) { edit = e; render(); $('ti-input').value = name; return bad(msg(err)); }
      Editor.renamed(e.rel, to);
      if (closed.has(e.rel)){ closed.delete(e.rel); closed.add(to); saveClosed(); }
      focus = to; render(); tree.focus();
    }
  }
  async function remove(rel){
    if (!st || !rel) return;
    let r;
    try { r = await F.remove(rel); } catch (err) { toast(msg(err), 3500); return; }
    if (!r || !r.ok) return;   /* «Annulla» nella conferma */
    Editor.removed(rel);
    st = r.state; if (focus === rel || (focus && focus.startsWith(rel + '/'))) focus = null;
    render();
    toast(`«${baseName(rel)}» è nel cestino`);
  }
  const msg = err => String(err && err.message || err).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
  const saveClosed = () => store.setJson('closed-dirs', [...closed].slice(-200));

  /* ---------- mouse e tastiera nell'albero ---------- */
  function toggle(rel){ if (closed.has(rel)) closed.delete(rel); else closed.add(rel); saveClosed(); render(); }
  function activate(rel){
    if ((st.dirs || []).includes(rel)) toggle(rel);
    else if (isText(rel)) Editor.open(rel);
    else toast(kindOf(rel) === 'img' ? `${baseName(rel)}: un'immagine, LaTeX la prende da qui` : `${baseName(rel)}: qui si aprono solo i file di testo`);
  }
  tree.addEventListener('click', e => {
    const it = e.target.closest('.ti[data-rel]'); if (!it || e.target.closest('input')) return;
    focus = it.dataset.rel; activate(focus); render();
  });
  tree.addEventListener('keydown', e => {
    if (e.target.closest('input') || !st) return;
    const list = rows().filter(r => !r.input).map(r => r.rel);
    let k = list.indexOf(focus);
    const go = i => { focus = list[Math.max(0, Math.min(list.length - 1, i))]; render(); tree.querySelector('.ti.focus')?.scrollIntoView({ block: 'nearest' }); };
    const isDir = focus && (st.dirs || []).includes(focus);
    if (e.key === 'ArrowDown') go(k + 1);
    else if (e.key === 'ArrowUp') go(k < 0 ? 0 : k - 1);
    else if (e.key === 'ArrowRight' && isDir){ if (closed.has(focus)) toggle(focus); else go(k + 1); }
    else if (e.key === 'ArrowLeft'){ if (isDir && !closed.has(focus)) toggle(focus); else if (focus && dirName(focus)) { focus = dirName(focus); render(); } }
    else if (e.key === 'Enter' || e.key === ' '){ if (focus) activate(focus); }
    else if (e.key === 'F2'){ if (focus) startRename(focus); }
    else if (e.key === 'Delete' || (e.key === 'Backspace' && (e.metaKey || e.ctrlKey))){ if (focus) remove(focus); }
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(list.length - 1);
    else return;
    e.preventDefault();
  });
  /* col Tab si arriva sul primo elemento; col mouse no (ridisegnare sotto il mouse farebbe perdere il clic) */
  tree.addEventListener('focus', () => { if (!focus && st && tree.matches(':focus-visible')){ const r = rows().find(x => !x.input); if (r){ focus = r.rel; render(); } } });

  /* ---------- menu contestuale ---------- */
  const ctx = $('ctx');
  function menu(x, y, items){
    ctx.innerHTML = items.map((it, i) => it === '-' ? '<hr>' : `<button type="button" role="menuitem" data-i="${i}">${esc(it[0])}</button>`).join('');
    ctx.hidden = false;
    const r = ctx.getBoundingClientRect();
    ctx.style.left = Math.min(x, innerWidth - r.width - 6) + 'px';
    ctx.style.top = Math.min(y, innerHeight - r.height - 6) + 'px';
    ctx.onclick = e => { const b = e.target.closest('button'); if (!b) return; hide(); items[+b.dataset.i][1](); };
    ctx.querySelector('button')?.focus();
  }
  function hide(){ ctx.hidden = true; }
  ctx.addEventListener('keydown', e => {
    const bs = [...ctx.querySelectorAll('button')]; const k = bs.indexOf(document.activeElement);
    if (e.key === 'Escape'){ hide(); tree.focus(); }
    else if (e.key === 'ArrowDown') bs[(k + 1) % bs.length].focus();
    else if (e.key === 'ArrowUp') bs[(k + bs.length - 1) % bs.length].focus();
    else return;
    e.preventDefault();
  });
  addEventListener('pointerdown', e => { if (!ctx.hidden && !ctx.contains(e.target)) hide(); });
  addEventListener('blur', hide);
  tree.addEventListener('contextmenu', e => {
    e.preventDefault(); if (!st) return;
    const it = e.target.closest('.ti[data-rel]');
    if (!it){ menu(e.clientX, e.clientY, [['Nuovo file', () => startNew('file', '')], ['Nuova cartella', () => startNew('dir', '')]]); return; }
    const rel = it.dataset.rel, dir = !!it.dataset.dir;
    focus = rel; render();
    const where = dir ? rel : dirName(rel);
    menu(e.clientX, e.clientY, [
      ...(!dir && isText(rel) ? [['Apri', () => Editor.open(rel)], '-'] : []),
      ['Nuovo file qui', () => startNew('file', where)],
      ['Nuova cartella qui', () => startNew('dir', where)],
      '-',
      ['Rinomina…  (F2)', () => startRename(rel)],
      ['Elimina…', () => remove(rel)],
    ]);
  });

  /* ---------- pulsanti, comandi e la cartella che cambia ---------- */
  $('f-open').onclick = () => F && F.choose();
  $('f-newfile').onclick = () => startNew('file');
  $('f-newdir').onclick = () => startNew('dir');
  $('f-close').onclick = async () => { await Editor.flushAll(); F.close(); };
  EditorTeX.cmds.newfile = () => startNew('file');
  EditorTeX.cmds.newdir = () => startNew('dir');

  function setState(s){
    const was = st && st.dir;
    st = s;
    if (!st || st.dir !== was){ focus = null; edit = null; }
    render();
    Bus.emit('folder', st, was !== (st && st.dir));
  }
  if (F){
    F.on(ev => {
      if (ev.type === 'state') setState(ev.state);
      else if (ev.type === 'changed') Editor.external(ev.rel, ev.text);
      else if (ev.type === 'removed') Editor.gone(ev.rel);
    });
  }
  /* la selezione dell'albero segue il file in primo piano, come in Visual Studio Code */
  Bus.on('active', rel => { if (rel) focus = rel; render(); });

  return {
    start: async () => { if (F) setState(await F.state()); else render(); },
    state: () => st,
    exists: rel => !!st && st.files.some(f => f.rel === rel),
    isText, startNew, startRename, remove, render,
  };
})();
