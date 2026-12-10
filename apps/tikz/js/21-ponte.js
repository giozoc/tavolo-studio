/* ============ PONTE CON TAVOLO EDITORTEX ============
   Quando Tavolo EditorTeX apre una figura del codice (icona ∿ o Cmd/Ctrl+E), l'indirizzo porta la figura nel
   frammento: #editortex=<base64 di {id, tex, origin, where (il file), line, kind:'tikz', pre}>; pre sono i colori e gli stili
   definiti nel documento fuori dalla figura (\definecolor, \colorlet, \tikzset…): valgono per il disegno (EXT_PRE, 09-render.js). La figura entra nell'editor come un sorgente
   qualsiasi; ogni 350 ms, se il testo è cambiato, torna all'editor che l'ha aperta con postMessage ({type:'tavolo:snippet', id,
   kind:'tikz', tex}), solo verso l'origine che l'ha aperta: la finestra che ha aperto questa (window.opener) oppure,
   dentro Tavolo Studio, la pagina che contiene questa scheda, che inoltra i messaggi.
   Torna la prima figura del sorgente (tikzpicture, tikzcd o circuitikz), così le righe aggiunte fuori dalla figura
   non finiscono nel codice; con la figura viaggia anche il suo SVG. Il lavoro salvato di TikZ (tz-src) non viene toccato: finché il ponte è aperto quella
   chiave non si scrive. Senza il frammento il file non fa nulla. */
(()=>{
  const m=/[#&](editortex)=([^&]+)/.exec(location.hash); if (!m) return;
  const peer = window.opener || (window.parent!==window ? window.parent : null);
  const inStudio = !window.opener;
  let d=null;
  try { d=JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(m[2]))))); } catch(e){ return; }
  if (!d || typeof d.tex!=='string' || typeof d.origin!=='string' || !peer) return;
  history.replaceState(null, '', location.pathname+location.search);

  const KEEP=new Set(['tz-src']);
  const setItem0=Storage.prototype.setItem, removeItem0=Storage.prototype.removeItem;
  Storage.prototype.setItem=function(k,v){ if (this===localStorage && KEEP.has(k)) return; return setItem0.call(this,k,v); };
  Storage.prototype.removeItem=function(k){ if (this===localStorage && KEEP.has(k)) return; return removeItem0.call(this,k); };

  /* i colori e gli stili definiti nel documento fuori dalla figura: si disegna con questi, ma nel codice non entrano */
  if (typeof d.pre==='string') EXT_PRE=d.pre;
  hist.length=0; fut.length=0;
  setSource(d.tex.replace(/\s+$/,'')+'\n', {record:false});
  requestAnimationFrame(()=>{ try { fitView(); } catch(e){} });

  const body = () => { const f=findFigures(src)[0]; return (f && !f.open ? src.slice(f.s, f.e) : src).replace(/\s+$/,''); };
  let last=body();
  const send = () => {
    const tex=body(); if (tex===last) return; last=tex;
    /* con la figura viaggia anche il disegno di TikZ, per chi lo volesse mostrare come miniatura */
    let svg=''; try { svg=exportSVG(); } catch(e){}
    try { peer.postMessage({type:'tavolo:snippet', id:d.id, kind:'tikz', tex, svg}, d.origin); } catch(e){}
  };
  setInterval(send, 350);

  const bar=document.createElement('div');
  bar.id='ponte';
  bar.style.cssText='display:flex;align-items:center;gap:10px;padding:6px 14px;background:color-mix(in srgb,var(--accent) 12%,var(--panel));border-bottom:1px solid var(--line);font-size:13px;border-radius:14px';
  const what = `${d.fresh ? 'Nuova figura per' : 'Figura di'} <b>${esc(d.where||'')}</b> in Tavolo EditorTeX${d.line ? ', riga '+(+d.line) : ''}: ogni modifica torna nel codice.`;
  bar.innerHTML=`<span>${what}</span><span style="flex:1"></span><button class="btn pri" id="pt-done">Fatto</button>`;
  $('top').after(bar);
  $('pt-done').onclick=()=>{
    send();
    /* il disegno parte anche se la figura non è cambiata */
    try { peer.postMessage({type:'tavolo:snippet', id:d.id, kind:'tikz', tex:last, svg:exportSVG()}, d.origin); } catch(e){}
    if (inStudio) peer.postMessage({type:'studio:done', id:d.id, app:m[1]}, d.origin);
    else { try { peer.postMessage({type:'tavolo:done', id:d.id}, d.origin); } catch(e){} window.close(); }
  };
  window.addEventListener('pagehide', send);
  window.__ponte = {id:d.id, send, from:m[1]};
})();
