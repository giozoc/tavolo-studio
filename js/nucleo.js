/* ============ NUCLEO COMUNE degli editor del browser (TikZ, MathTeX, TableTeX) ============
   Le utilità che prima ogni editor teneva nel suo js/01-core.js, uguali o quasi: si carica per primo, prima degli
   script dell'editor, da ../../js/nucleo.js. Qui non c'è nulla di un editor in particolare: le chiavi di localStorage
   (con il prefisso dell'editor: tz-, tl-, tt-) e gli id dei pulsanti del menu del telefono li passa l'editor.
   Gli elementi della pagina che servono: #toast, #hint, la modale (#modal, #m-t, #m-b, #m-x), #b-theme, #split e
   #left, #b-code e #b-code-hide, #b-more e #more-m. */
const $ = id => document.getElementById(id);
const clamp = (v,a,b)=>Math.max(a,Math.min(b,v));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c]);
/* la memoria nel browser. store.keep(chiavi): quelle chiavi da qui in poi non si scrivono più, così il lavoro salvato
   resta com'era (il ponte: l'oggetto arrivato da un altro editor non prende il posto del lavoro dell'editor) */
const store = (()=>{
  const kept = new Set();
  return {
    get(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } },
    set(k,v){ if (kept.has(k)) return; try{ localStorage.setItem(k,v); }catch(e){} },
    keep(...keys){ for (const k of keys) kept.add(k); },
  };
})();

/* ---------- messaggi brevi ---------- */
let toastT=null;
/* quanto resta il messaggio, in ms: un editor può cambiarlo (toast.ms=1600 in TikZ) */
function toast(msg, ms=toast.ms){ const t=$('toast'); t.textContent=msg; t.classList.add('on'); clearTimeout(toastT); toastT=setTimeout(()=>t.classList.remove('on'),ms); }
toast.ms=1700;
let hintT=null;
function hint(msg, ms=2200){ const h=$('hint'); h.textContent=msg; h.classList.add('on'); clearTimeout(hintT); if(ms) hintT=setTimeout(()=>h.classList.remove('on'),ms); }
async function copyText(t, okMsg='Copiato negli appunti'){
  try { await navigator.clipboard.writeText(t); toast(okMsg); return true; }
  catch(e){
    /* ripiego per i contesti senza Clipboard API (iframe, http) */
    try { const ta=document.createElement('textarea'); ta.value=t; ta.style.cssText='position:fixed;left:-9999px'; document.body.appendChild(ta); ta.select(); const ok=document.execCommand('copy'); ta.remove(); if(ok){ toast(okMsg); return true; } } catch(e2){}
    toast('Copia non disponibile: seleziona il testo e usa Ctrl+C'); return false;
  }
}
function download(name, data, type='text/plain'){
  const blob = data instanceof Blob ? data : new Blob([data],{type});
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=name; document.body.appendChild(a); a.click();
  setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); }, 400);
}

/* ---------- modale ---------- */
function modal(title, html){ $('m-t').textContent=title; $('m-b').innerHTML=html; $('modal').hidden=false; }
function closeModal(){ $('modal').hidden=true; }
$('m-x').onclick=closeModal;
$('modal').addEventListener('click', e=>{ if (e.target.id==='modal') closeModal(); });
document.addEventListener('keydown', e=>{ if (e.key==='Escape' && !$('modal').hidden){ closeModal(); e.stopImmediatePropagation(); } }, true);

/* ---------- tema: il pulsante e il tema salvato (key: 'tl-theme', …) ---------- */
function themeButton(key){
  $('b-theme').onclick=()=>{
    const r=document.documentElement; const cur=r.getAttribute('data-theme');
    const dark = cur ? cur==='dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    r.setAttribute('data-theme', dark?'light':'dark'); store.set(key, dark?'light':'dark');
  };
  const t=store.get(key); if (t) document.documentElement.setAttribute('data-theme', t);
}

/* ---------- divisore tra le due ante: la larghezza del codice resta in key; a destra almeno reserve pixel ---------- */
function splitter(key, reserve, onMove){
  const sp=$('split'); let on=false;
  sp.addEventListener('pointerdown', e=>{ on=true; sp.setPointerCapture(e.pointerId); });
  sp.addEventListener('pointermove', e=>{ if(!on) return; const x0=$('left').getBoundingClientRect().left; const w=clamp(e.clientX-x0,240,window.innerWidth-x0-reserve); $('left').style.width=w+'px'; if (onMove) onMove(); });
  sp.addEventListener('pointerup', ()=>{ on=false; store.set(key,$('left').style.width); });
  const w=store.get(key); if (w) $('left').style.width=w;
}

/* ---------- mostra/nascondi il codice: il pulsante Codice nella barra e la freccia nell'intestazione del sorgente.
   Lo stato resta in key; after(v) è quello che l'editor fa in più. Restituisce setCode(v). ---------- */
function codePane(key, after){
  function setCode(v){
    $('left').hidden = !v; $('split').hidden = !v;
    const b = $('b-code'); b.classList.toggle('on', v); b.setAttribute('aria-pressed', String(v));
    store.set(key, v ? '' : '0');
    if (after) after(v);
  }
  $('b-code').onclick = () => setCode($('left').hidden);
  $('b-code-hide').onclick = () => { setCode(false); $('b-code').focus(); };
  setCode(store.get(key) !== '0');
  return setCode;
}

/* ---------- telefono: il menu «…» ----------
   Sotto i 760px i comandi con gli id dati passano nel menu «…» della barra. Si spostano gli elementi stessi (stessi id
   e ascoltatori) e tornano al loro posto, segnato da un commento, quando la finestra si allarga. place(phone), se c'è,
   sposta il resto che l'editor vuole spostare. */
const PHONE = matchMedia('(max-width:760px)');
function phoneMenu(ids, place){
  const menu=$('more-m'), btn=$('b-more');
  const home=new Map(ids.map(id=>{ const m=document.createComment(id); $(id).before(m); return [id,m]; }));
  const close=()=>{ menu.hidden=true; btn.setAttribute('aria-expanded','false'); };
  const layout=()=>{
    for (const id of ids){ if (PHONE.matches) menu.appendChild($(id)); else home.get(id).after($(id)); }
    if (place) place(PHONE.matches, menu);
    if (!PHONE.matches) close();
  };
  btn.onclick=()=>{ const open=menu.hidden; menu.hidden=!open; btn.setAttribute('aria-expanded', String(open)); if (open) menu.querySelector('button:not(:disabled),select')?.focus(); };
  menu.addEventListener('click', e=>{ if (e.target.closest('button')) close(); });
  document.addEventListener('pointerdown', e=>{ if (!menu.hidden && !menu.contains(e.target) && !btn.contains(e.target)) close(); });
  document.addEventListener('keydown', e=>{ if (e.key==='Escape' && !menu.hidden){ close(); btn.focus(); } });
  PHONE.addEventListener('change', layout); layout();
}

/* ---------- MathJax: rendering SVG delle anteprime, delle icone e delle gallerie ----------
   MathJax arriva dal CDN; lo script in linea dell'index.html dell'editor mette window.__mjReady e chiama __onMJ. */
const MJ = (()=>{
  let ready = null;
  const cache = new Map();
  function whenReady(){
    if (!ready) ready = new Promise(res=>{ if (window.__mjReady) res(); else { const prev=window.__onMJ; window.__onMJ=()=>{ prev&&prev(); res(); }; } });
    return ready;
  }
  /* restituisce il markup SVG (stringa) di una formula; display=true per lo stile display */
  async function svg(tex, display=false){
    const key=(display?'D':'T')+tex;
    if (cache.has(key)) return cache.get(key);
    await whenReady();
    let out='';
    try {
      const node = await MathJax.tex2svgPromise(tex, {display});
      const s = node.querySelector('svg');
      if (node.querySelector('[data-mjx-error]')) out = '<span class="tx">'+esc(tex)+'</span>';
      else out = s ? s.outerHTML : '';
    } catch(e){ out = '<span class="tx">'+esc(tex)+'</span>'; }
    cache.set(key, out);
    return out;
  }
  /* riempie gli elementi [data-tex] dentro root, a gruppi per non bloccare l'interfaccia */
  async function fill(root){
    const els=[...root.querySelectorAll('[data-tex]:not([data-done])')];
    for (let k=0;k<els.length;k++){
      const el=els[k]; el.dataset.done='1';
      el.innerHTML = await svg(el.dataset.tex, el.dataset.disp==='1');
      if (k%24===23) await new Promise(r=>setTimeout(r,0));
    }
  }
  return {whenReady, svg, fill};
})();
