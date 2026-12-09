/* ============ TAVOLO EDITORTEX: il nucleo (PIANO-EDITORTEX.md) ============
   L'app per PC (window.tavoloDesktop, nella cornice dello Studio), la memoria nel browser (chiavi et-), gli avvisi,
   il tema, i divisori dei pannelli (si ricordano le misure), la barra delle attività e i comandi del menu dell'app
   (EditorTeX.command, chiamato dal guscio: desktop/main.js). Gli altri script aggiungono i loro comandi a EditorTeX.cmds. */
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const baseName = rel => String(rel || '').split('/').pop();
const dirName = rel => { const k = String(rel || '').lastIndexOf('/'); return k < 0 ? '' : rel.slice(0, k); };

/* l'app: il preload espone tavoloDesktop nella finestra principale; l'EditorTeX gira nell'iframe dello Studio */
const D = (() => { try { return window.tavoloDesktop || (parent !== window && parent.tavoloDesktop) || null; } catch (e) { return null; } })();

const store = {
  get(k){ try { return localStorage.getItem('et-' + k); } catch (e) { return null; } },
  set(k, v){ try { localStorage.setItem('et-' + k, v); } catch (e) {} },
  json(k, d){ try { const v = JSON.parse(localStorage.getItem('et-' + k)); return v == null ? d : v; } catch (e) { return d; } },
  setJson(k, v){ try { localStorage.setItem('et-' + k, JSON.stringify(v)); } catch (e) {} },
};

/* un piccolo bus di eventi tra gli script: 'theme', 'folder', 'active', 'edit', 'cursor' */
const Bus = (() => {
  const h = {};
  return {
    on(ev, fn){ (h[ev] = h[ev] || []).push(fn); },
    emit(ev, ...a){ for (const fn of h[ev] || []) { try { fn(...a); } catch (e) { console.error(e); } } },
  };
})();

let toastT = null;
function toast(msg, ms = 2400){
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms);
}
function status(msg){ $('st-msg').textContent = msg || ''; }

/* ---------- tema: lo decide lo Studio (data-theme sulla radice) o il sistema ---------- */
const Theme = (() => {
  const mq = matchMedia('(prefers-color-scheme: dark)');
  const dark = () => { const t = document.documentElement.getAttribute('data-theme'); return t ? t === 'dark' : mq.matches; };
  let last = null;
  const check = () => { const d = dark(); if (d !== last){ last = d; Bus.emit('theme', d); } };
  new MutationObserver(check).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  mq.addEventListener('change', check);
  return { dark, check };
})();

/* ---------- i comandi (menu dell'app, scorciatoie, pulsanti) ---------- */
const EditorTeX = {
  ready: false,
  cmds: {},
  last: {},
  /* lo stesso comando due volte di fila in un attimo (menu dell'app e scorciatoia dell'editor) vale una volta */
  command(cmd){
    const fn = this.cmds[cmd]; if (!fn) return false;
    const now = Date.now();
    if (this.last[cmd] && now - this.last[cmd] < 200) return true;
    this.last[cmd] = now;
    fn();
    return true;
  },
};
window.EditorTeX = EditorTeX;
/* fuori da Monaco (barra dei file, PDF) le scorciatoie arrivano qui; nell'app di solito le prende prima il menu */
document.addEventListener('keydown', e => {
  if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
  if (e.target.closest && e.target.closest('#ed')) return;   /* Monaco ha le sue (03-editor.js) */
  const k = e.key;
  /* Cmd/Ctrl+E (l'oggetto sotto il cursore negli altri editor) non è nel menu dell'app: lì toglierebbe a TableTeX la sua */
  const cmd = k === 's' ? 'save' : k === 'Enter' ? 'compile' : k === ',' ? 'preferences' : (k === 'n' && !e.shiftKey) ? 'newfile' : (k === 'e' && !e.shiftKey) ? 'object' : null;
  if (cmd && EditorTeX.command(cmd)) e.preventDefault();
});

/* ---------- divisori: trascinare o frecce; le misure restano ---------- */
const Layout = (() => {
  const app = $('app');
  const lim = (v, a, b) => Math.max(a, Math.min(b, v));
  function apply(){
    const sw = +store.get('side-w') || 250, pw = +store.get('pdf-w') || 0;
    app.style.setProperty('--side-w', lim(sw, 160, 480) + 'px');
    if (pw) app.style.setProperty('--pdf-w', lim(pw, 220, Math.max(240, innerWidth - 420)) + 'px');
  }
  function drag(el, key, sign, get){
    el.addEventListener('pointerdown', e => {
      e.preventDefault(); el.setPointerCapture(e.pointerId); el.classList.add('drag'); document.body.classList.add('resizing');
      const x0 = e.clientX, w0 = get();
      const move = ev => { store.set(key, Math.round(w0 + sign * (ev.clientX - x0))); apply(); };
      const up = () => { el.classList.remove('drag'); document.body.classList.remove('resizing'); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); };
      el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    });
    el.addEventListener('keydown', e => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      store.set(key, Math.round(get() + sign * (e.key === 'ArrowRight' ? 16 : -16))); apply(); e.preventDefault();
    });
  }
  drag($('split-side'), 'side-w', 1, () => $('side').getBoundingClientRect().width);
  drag($('split-pdf'), 'pdf-w', -1, () => $('right').getBoundingClientRect().width);
  addEventListener('resize', apply);
  apply();
  return { apply };
})();

/* ---------- il menu del tasto destro ----------
   Nell'app per PC è quello del sistema (macOS, Windows), come in Visual Studio Code; senza l'app uno disegnato qui (#ctx).
   items: [{label, run, key, role, enabled} | '-']. key è la scorciatoia da mostrare (formato Electron: CmdOrCtrl+E);
   role 'cut' | 'copy' | 'paste' | 'selectAll' fa la voce del sistema (senza l'app si usa run). */
const Ctx = (() => {
  const box = $('ctx');
  let back = null;   /* dove torna il fuoco chiudendo il menu disegnato */
  function hide(){ if (box.hidden) return; box.hidden = true; if (back && back.isConnected) back.focus(); back = null; }
  function drawn(x, y, items){
    back = document.activeElement;
    box.innerHTML = items.map((it, i) => it === '-' ? '<hr>'
      : `<button type="button" role="menuitem" data-i="${i}"${it.enabled === false ? ' disabled' : ''}><span>${esc(it.label)}</span>${it.key ? `<kbd>${esc(keyText(it.key))}</kbd>` : ''}</button>`).join('');
    box.hidden = false;
    const r = box.getBoundingClientRect();
    box.style.left = Math.max(4, Math.min(x, innerWidth - r.width - 6)) + 'px';
    box.style.top = Math.max(4, Math.min(y, innerHeight - r.height - 6)) + 'px';
    box.onclick = e => { const b = e.target.closest('button'); if (!b || b.disabled) return; hide(); const it = items[+b.dataset.i]; it.run && it.run(); };
    box.querySelector('button:not([disabled])')?.focus();
  }
  const mac = navigator.platform.startsWith('Mac');
  const keyText = k => mac ? k.replace(/CmdOrCtrl\+/g, '⌘').replace(/Shift\+/g, '⇧').replace(/Alt\+/g, '⌥') : k.replace(/CmdOrCtrl/g, 'Ctrl').replace(/Shift/g, 'Maiusc');
  box.addEventListener('keydown', e => {
    const bs = [...box.querySelectorAll('button:not([disabled])')]; const k = bs.indexOf(document.activeElement);
    if (e.key === 'Escape') hide();
    else if (e.key === 'ArrowDown') bs[(k + 1) % bs.length].focus();
    else if (e.key === 'ArrowUp') bs[(k + bs.length - 1) % bs.length].focus();
    else return;
    e.preventDefault();
  });
  addEventListener('pointerdown', e => { if (!box.hidden && !box.contains(e.target)) hide(); }, true);
  addEventListener('blur', hide);
  /* x, y: dove si è cliccato (per il menu disegnato; quello del sistema si apre sotto il puntatore) */
  async function show(x, y, items){
    items = items.filter((it, i, a) => it !== '-' || (i > 0 && a[i - 1] !== '-' && i < a.length - 1));
    EditorTeX.lastMenu = items.map(it => it === '-' ? '-' : it.label);   /* per le prove */
    if (D && D.menu){
      const k = await D.menu(items.map(it => it === '-' ? { type: 'separator' } : { label: it.label, enabled: it.enabled !== false, accelerator: it.key, role: it.role }));
      const it = items[k];
      if (it && it !== '-' && it.run) it.run();
      return;
    }
    drawn(x, y, items);
  }
  return { show, hide };
})();

/* ---------- barra delle attività ---------- */
const Activity = (() => {
  let panel = store.get('panel');
  if (panel !== 'files' && panel !== 'outline' && panel !== '') panel = 'files';
  function show(p){
    panel = p; store.set('panel', p);
    $('app').classList.toggle('noside', !p);
    for (const b of document.querySelectorAll('#act [data-panel]')) b.setAttribute('aria-pressed', String(b.dataset.panel === p));
    for (const s of document.querySelectorAll('#side [data-panel]')) s.hidden = s.dataset.panel !== p;
  }
  /* un clic sull'icona del pannello aperto lo chiude, come in Visual Studio Code */
  for (const b of document.querySelectorAll('#act [data-panel]')) b.onclick = () => show(panel === b.dataset.panel ? '' : b.dataset.panel);
  /* TikZ, MathTeX, TableTeX: si accendono con l'oggetto sotto il cursore e solo allora lo aprono (08-ponte.js) */
  /* frecce su e giù tra le icone */
  $('act').addEventListener('keydown', e => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const bs = [...document.querySelectorAll('#act .ab:not(:disabled)')]; const k = bs.indexOf(document.activeElement); if (k < 0) return;
    bs[(k + (e.key === 'ArrowDown' ? 1 : bs.length - 1)) % bs.length].focus(); e.preventDefault();
  });
  show(panel);
  return { show, panel: () => panel };
})();
