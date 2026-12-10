/* ============ PONTE COMUNE tra gli editor del browser (TikZ, MathTeX, TableTeX) ============
   Un editor apre un oggetto in un altro mettendolo nel frammento dell'indirizzo: #<da>=<base64 di {id, tex, origin,
   where, …}>, dove <da> è l'editor che lo apre (editortex, tabletex, tikz). L'editor che lo riceve lo modifica e rimanda
   ogni cambiamento con postMessage, solo verso l'origine che l'ha aperto. L'altra app è la finestra che ha aperto questa
   (window.opener) oppure, dentro Tavolo Studio, la pagina che contiene questa scheda (window.parent), che inoltra i
   messaggi. Il protocollo è nel README dello Studio («Il ponte tra gli editor»).
   Qui c'è la parte uguale per tutti; il js/*-ponte.js di ogni editor dice che cosa rimandare e con quale messaggio. */
const Ponte = (()=>{
  /* base64 di un oggetto in JSON, con le lettere accentate (UTF-8) */
  const encode = o => btoa(unescape(encodeURIComponent(JSON.stringify(o))));
  const decode = s => JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(s)))));

  /* l'oggetto arrivato con il frammento, se viene da uno degli editor in apps: {from, d, peer, inStudio}, oppure null.
     Il frammento si toglie subito dall'indirizzo, così ricaricando la pagina l'oggetto non torna. */
  function incoming(apps){
    const m=new RegExp('[#&]('+apps.join('|')+')=([^&]+)').exec(location.hash); if (!m) return null;
    const peer = window.opener || (window.parent!==window ? window.parent : null);
    let d=null;
    try { d=decode(m[2]); } catch(e){ return null; }
    if (!d || typeof d.tex!=='string' || typeof d.origin!=='string' || !peer) return null;
    history.replaceState(null, '', location.pathname+location.search);
    return {from:m[1], d, peer, inStudio:!window.opener};
  }

  /* collega l'editor a chi ha aperto l'oggetto:
     - ogni 350 ms, se body() è cambiato, manda message(tex); e ancora alla chiusura della pagina;
     - la barra sotto quella dell'editor, con bar (HTML, già con esc) e «Fatto»: in una finestra a parte la chiude,
       nello Studio chiede di tornare all'altra scheda. onDone(last, post), se c'è, fa qualcosa in più prima;
     - window.__ponte = {id, send, from}, per le prove. */
  function connect(p, {body, message, bar, rounded=true, onDone}){
    const post = msg => { try { p.peer.postMessage(msg, p.d.origin); } catch(e){} };
    let last=body();
    const send = () => { const tex=body(); if (tex===last) return; last=tex; post(message(tex)); };
    setInterval(send, 350);

    const el=document.createElement('div');
    el.id='ponte';
    el.style.cssText='display:flex;align-items:center;gap:10px;padding:6px 14px;background:color-mix(in srgb,var(--accent) 12%,var(--panel));border-bottom:1px solid var(--line);font-size:13px'+(rounded ? ';border-radius:14px' : '');
    el.innerHTML=`<span>${bar}</span><span style="flex:1"></span><button class="btn pri" id="pt-done">Fatto</button>`;
    $('top').after(el);
    $('pt-done').onclick=()=>{
      send();
      if (onDone) onDone(last, post);
      if (p.inStudio) post({type:'studio:done', id:p.d.id, app:p.from});
      else { post({type:'tavolo:done', id:p.d.id}); window.close(); }
    };
    window.addEventListener('pagehide', send);
    return (window.__ponte = {id:p.d.id, send, from:p.from});
  }

  return {encode, decode, incoming, connect};
})();
