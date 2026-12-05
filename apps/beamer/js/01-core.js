/* ============ NUCLEO: utilità, stato, sorgente e cronologia (come negli altri editor della famiglia Tavolo) ============
   Il sorgente è l'unica fonte di verità: frame, slide e miniature si ricavano da lì a ogni cambio. Chi deve ridisegnare
   qualcosa quando il sorgente cambia si iscrive con onSource(fn). Tutto il salvataggio passa da store, con il prefisso bm-. */
const $ = id => document.getElementById(id);
/* versione dei file (?v=… in index.html): la usano anche le pagine che l'editor apre (tikz.html, gli altri editor),
   così il browser non mescola file nuovi e vecchi dalla cache */
const VQ = ((document.currentScript && document.currentScript.src) || '').replace(/^[^?]*/, '').replace(/#.*$/, '');
const clamp = (v,a,b)=>Math.max(a,Math.min(b,v));
const esc = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const store = { get(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }, set(k,v){ try{ localStorage.setItem(k,v); }catch(e){} }, del(k){ try{ localStorage.removeItem(k); }catch(e){} } };
const lineOf = (s,p) => { let n=1; for (let k=0;k<p && k<s.length;k++) if (s.charCodeAt(k)===10) n++; return n; };

/* ---------- messaggi brevi ---------- */
let toastT=null;
function toast(msg, ms=1900){ const t=$('toast'); t.textContent=msg; t.classList.add('on'); clearTimeout(toastT); toastT=setTimeout(()=>t.classList.remove('on'),ms); }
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

/* ---------- finestra di dialogo ---------- */
let modalBack=null;
/* cls: una classe in più per la finestra (per esempio «wide» per «Nuova presentazione») */
function modal(title, html, {cls=''}={}){ modalBack=document.activeElement; $('m-t').textContent=title; $('m-b').innerHTML=html; const box=$('modal').querySelector('.box'); box.className='box glass'+(cls?' '+cls:''); $('modal').hidden=false; ($('m-b').querySelector('button,input,select,textarea')||$('m-x')).focus(); }
function closeModal(){ $('modal').hidden=true; if (modalBack && modalBack.focus) modalBack.focus(); modalBack=null; }

/* ---------- lavoro «salvato»: il sorgente com'era l'ultima volta che è stato esportato, aperto o creato ----------
   Nel browser si salva tutto da solo; «non salvato» vuol dire che il .tex non è stato ancora scaricato. */
const Clean = (()=>{
  const h = t => { let x=5381; for (let i=0;i<t.length;i++) x=((x<<5)+x+t.charCodeAt(i))|0; return (x>>>0).toString(36)+':'+t.length; };
  return {
    mark(src=St.src){ store.set('bm-clean', h(src)); },
    dirty(src=St.src){ return !!src.trim() && store.get('bm-clean')!==h(src); },
  };
})();
$('m-x').onclick=closeModal;
$('modal').addEventListener('click', e=>{ if (e.target.id==='modal') closeModal(); });
document.addEventListener('keydown', e=>{ if (e.key==='Escape' && !$('modal').hidden){ closeModal(); e.stopImmediatePropagation(); } }, true);

/* ---------- tema: dentro lo Studio lo decide la cornice, che scrive anche bm-theme ---------- */
$('b-theme').onclick=()=>{
  const r=document.documentElement; const cur=r.getAttribute('data-theme');
  const dark = cur ? cur==='dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  r.setAttribute('data-theme', dark?'light':'dark'); store.set('bm-theme', dark?'light':'dark');
};
{ const t=store.get('bm-theme'); if (t) document.documentElement.setAttribute('data-theme', t); }

/* ---------- divisore tra il codice e il banco ---------- */
(()=>{ const sp=$('split'); let on=false;
  sp.addEventListener('pointerdown', e=>{ on=true; sp.setPointerCapture(e.pointerId); });
  sp.addEventListener('pointermove', e=>{ if(!on) return; const x0=$('left').getBoundingClientRect().left; const w=clamp(e.clientX-x0,240,window.innerWidth-x0-360); $('left').style.width=w+'px'; });
  sp.addEventListener('pointerup', ()=>{ on=false; store.set('bm-split',$('left').style.width); fireLayout(); });
  const w=store.get('bm-split'); if (w) $('left').style.width=w;
})();

/* chi dipende dalle dimensioni del banco (lo zoom «Adatta») si iscrive qui */
const layoutFns=[];
function onLayout(fn){ layoutFns.push(fn); }
function fireLayout(){ for (const f of layoutFns) f(); }
window.addEventListener('resize', fireLayout);

/* ---------- mostra/nascondi il codice: il pulsante nella barra e la freccia nell'intestazione; lo stato in bm-code ---------- */
function setCode(v){
  $('left').hidden = !v; $('split').hidden = !v;
  const b = $('b-code'); b.classList.toggle('on', v); b.setAttribute('aria-pressed', String(v));
  store.set('bm-code', v ? '' : '0');
  fireLayout();
}
$('b-code').onclick = () => setCode($('left').hidden);
$('b-code-hide').onclick = () => { setCode(false); $('b-code').focus(); };
setCode(store.get('bm-code') !== '0');

/* ---------- telefono: il menu «…» ----------
   Sotto i 760px i comandi meno usati passano nel menu «…» della barra. Si spostano gli elementi stessi (stessi id e
   ascoltatori) e tornano al loro posto, segnato da un commento, quando la finestra si allarga. */
const PHONE = matchMedia('(max-width:760px)');
(()=>{
  const menu=$('more-m'), btn=$('b-more');
  const ids=['b-new','b-open','b-ex','b-present','b-export','b-theme'];
  const home=new Map(ids.map(id=>{ const m=document.createComment(id); $(id).before(m); return [id,m]; }));
  const close=()=>{ menu.hidden=true; btn.setAttribute('aria-expanded','false'); };
  const place=()=>{
    for (const id of ids){ if (PHONE.matches) menu.appendChild($(id)); else home.get(id).after($(id)); }
    if (!PHONE.matches) close();
    fireLayout();
  };
  btn.onclick=()=>{ const open=menu.hidden; menu.hidden=!open; btn.setAttribute('aria-expanded', String(open)); if (open) menu.querySelector('button:not(:disabled)')?.focus(); };
  menu.addEventListener('click', e=>{ if (e.target.closest('button')) close(); });
  document.addEventListener('pointerdown', e=>{ if (!menu.hidden && !menu.contains(e.target) && !btn.contains(e.target)) close(); });
  document.addEventListener('keydown', e=>{ if (e.key==='Escape' && !menu.hidden){ close(); btn.focus(); } });
  PHONE.addEventListener('change', place); place();
})();

/* ---------- MathJax: le formule della slide in SVG, memorizzate per testo ---------- */
const MJ = (()=>{
  let ready = null;
  const cache = new Map();
  function whenReady(){
    if (!ready) ready = new Promise(res=>{ if (window.__mjReady) res(); else { const prev=window.__onMJ; window.__onMJ=()=>{ prev&&prev(); res(); }; } });
    return ready;
  }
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
  /* già pronta? (null se no): per disegnare subito senza aspettare */
  function peek(tex, display=false){ const k=(display?'D':'T')+tex; return cache.has(k) ? cache.get(k) : null; }
  return {whenReady, svg, peek};
})();

/* ---------- stato, sorgente e cronologia ----------
   cur è il frame mostrato nel banco; sel l'oggetto selezionato nella slide (null se nessuno); esel la voce o il blocco
   scelto per i comandi di overlay; step il passo di overlay mostrato ('all' = tutti, con le parti nascoste attenuate). */
const St = { src:'', cur:0, sel:null, esel:null, step:'all', flash:null, mark:null, issues:[] };
let hist=[], fut=[], histTimer=null, flashTimer=null;
const srcFns=[];
function onSource(fn){ srcFns.push(fn); }
function snap(){ return {src:St.src, cur:St.cur, sel:St.sel}; }
function pushHist(){ hist.push(snap()); if (hist.length>400) hist.shift(); fut=[]; updateUndoBtns(); }
/* from: 'code' se viene dalla tastiera nel codice, 'view' se da un comando o dalla slide */
function setSource(t, {record=true, caret=null, flash=null, coalesce=false, from='view'}={}){
  if (record && t!==St.src){
    if (!coalesce || !histTimer) pushHist();
    clearTimeout(histTimer); histTimer = coalesce ? setTimeout(()=>histTimer=null, 700) : null;
  }
  St.src = t;
  const ed=$('ed');
  if (ed.value!==t){
    const a=ed.selectionStart, b=ed.selectionEnd, sc=ed.scrollTop; ed.value=t;
    if (caret!==null) ed.setSelectionRange(caret,caret); else ed.setSelectionRange(Math.min(a,t.length),Math.min(b,t.length));
    ed.scrollTop=sc;
  } else if (caret!==null) ed.setSelectionRange(caret,caret);
  /* con un file della cartella aperto nell'app (19-cartella.js) il lavoro va sul disco, non nel browser */
  if (!St.file) store.set('bm-src', t);
  St.flash = flash;
  clearTimeout(flashTimer); if (flash) flashTimer=setTimeout(()=>{ St.flash=null; for (const f of srcFns) f({from:'flash'}); }, 1400);
  for (const f of srcFns) f({from});
}
function restore(entry){
  St.cur=entry.cur||0; St.sel=entry.sel||null;
  setSource(entry.src, {record:false});
  updateUndoBtns();
}
function undo(){ if(!hist.length){ toast('Niente da annullare'); return; } clearTimeout(histTimer); histTimer=null; fut.push(snap()); restore(hist.pop()); }
function redo(){ if(!fut.length){ toast('Niente da ripetere'); return; } hist.push(snap()); restore(fut.pop()); }
function updateUndoBtns(){ $('b-undo').disabled=!hist.length; $('b-redo').disabled=!fut.length; }
$('b-undo').onclick=undo; $('b-redo').onclick=redo;
function setStatus(t, cls='ok'){ const s=$('st-msg'); s.textContent=t; s.className=cls; }
