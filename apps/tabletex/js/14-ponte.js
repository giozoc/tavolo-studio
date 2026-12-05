/* ============ PONTE CON TAVOLO EDITORTEX (E TAVOLO BEAMER) ============
   Quando Tavolo EditorTeX apre una tabella del codice (icona ▦ o Cmd/Ctrl+E), l'indirizzo porta la tabella nel
   frammento: #editortex=<base64 di {id, tex, origin, where (il file), line, kind:'tabella'}>; da Tavolo Beamer (finché
   c'è, fase E6 di PIANO-EDITORTEX.md) #beamer=<base64 di {id, tex, origin, where (il frame), kind:'tabella'}>. La tabella entra nell'editor come un sorgente
   qualsiasi; ogni 350 ms, se il testo è cambiato, torna all'editor che l'ha aperta con postMessage ({type:'tavolo:snippet', id,
   kind:'tabella', tex}), solo verso l'origine che l'ha aperta. L'altra app è la finestra che ha aperto questa
   (window.opener) oppure, dentro Tavolo Studio, la pagina che contiene questa scheda, che inoltra i messaggi.
   Dentro questo ponte le formule delle celle si aprono ancora in Tavolo MathTeX (un ponte dentro l'altro).
   Il lavoro salvato di TableTeX (tt-src, tt-doc) non viene toccato: finché il ponte è aperto quelle chiavi non si
   scrivono. Senza il frammento il file non fa nulla. */
(()=>{
  const m=/[#&](editortex|beamer)=([^&]+)/.exec(location.hash); if (!m) return;
  const etx = m[1]==='editortex';
  const peer = window.opener || (window.parent!==window ? window.parent : null);
  const inStudio = !window.opener;
  let d=null;
  try { d=JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(m[2]))))); } catch(e){ return; }
  if (!d || typeof d.tex!=='string' || typeof d.origin!=='string' || !peer) return;
  history.replaceState(null, '', location.pathname+location.search);

  /* il lavoro salvato resta com'era: queste chiavi non si scrivono finché il ponte è aperto */
  const KEEP=new Set(['tt-src','tt-doc']);
  const setItem0=Storage.prototype.setItem, removeItem0=Storage.prototype.removeItem;
  Storage.prototype.setItem=function(k,v){ if (this===localStorage && KEEP.has(k)) return; return setItem0.call(this,k,v); };
  Storage.prototype.removeItem=function(k){ if (this===localStorage && KEEP.has(k)) return; return removeItem0.call(this,k); };

  if (Docs.active()) Docs.close(false);
  hist=[]; fut=[];
  St.ti=0; St.sel={r:0,c:0,r2:0,c2:0};
  setSource(d.tex.replace(/\s+$/,'')+'\n', {record:false}); updateUndoBtns();

  const body = () => St.src.replace(/\s+$/,'');
  let last=body();
  const send = () => {
    const tex=body(); if (tex===last) return; last=tex;
    try { peer.postMessage({type:'tavolo:snippet', id:d.id, kind:'tabella', tex}, d.origin); } catch(e){}
  };
  setInterval(send, 350);

  const bar=document.createElement('div');
  bar.id='ponte';
  bar.style.cssText='display:flex;align-items:center;gap:10px;padding:6px 14px;background:color-mix(in srgb,var(--accent) 12%,var(--panel));border-bottom:1px solid var(--line);font-size:13px;border-radius:14px';
  const what = etx ? `${d.fresh ? 'Nuova tabella per' : 'Tabella di'} <b>${esc(d.where||'')}</b> in Tavolo EditorTeX${d.line ? ', riga '+(+d.line) : ''}: ogni modifica torna nel codice.`
    : `Tabella del frame <b>${esc(d.where||'')}</b> in Tavolo Beamer: ogni modifica torna nella slide.`;
  bar.innerHTML=`<span>${what}</span><span style="flex:1"></span><button class="btn pri" id="pt-done">Fatto</button>`;
  $('top').after(bar);
  $('pt-done').onclick=()=>{
    send();
    if (inStudio) peer.postMessage({type:'studio:done', id:d.id, app:m[1]}, d.origin);
    else { try { peer.postMessage({type:'tavolo:done', id:d.id}, d.origin); } catch(e){} window.close(); }
  };
  window.addEventListener('pagehide', send);
  window.__ponteBeamer = window.__ponte = {id:d.id, send, from:m[1]};
})();
