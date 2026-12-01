/* ============ PONTE CON GLI ALTRI EDITOR: TikZ, MathTeX, TableTeX ============
   Doppio clic su un oggetto della slide (o «Apri in Tavolo …» nell'etichetta) lo apre nell'editor che lo sa
   modificare. Dentro Tavolo Studio la richiesta va alla cornice (studio:open), che apre la scheda giusta e inoltra
   le risposte; fuori dallo Studio si apre una finestra (window.open) e si parla con lei.
   Protocollo (lo stesso del ponte TableTeX → MathTeX, generalizzato):
     Beamer → Studio   {type:'studio:open', app:'tikz'|'mathtex'|'tabletex', hash:'#beamer=<base64 di {id, tex, origin, where, kind, mode}>'}
     editor → Beamer   {type:'tavolo:snippet', id, kind:'tikz'|'formula'|'tabella', tex}   (inoltrato dallo Studio)
     editor → Beamer   {type:'tavolo:done', id}   («Fatto»: si torna al frame con l'oggetto selezionato)
   Ogni tavolo:snippet sostituisce solo il tratto dell'oggetto nel sorgente. L'oggetto si ritrova a ogni modifica
   (frame e posizione nel frame, poi il testo che ha adesso), anche se nel frattempo il sorgente intorno è cambiato.
   Si accettano solo messaggi della propria origine, dalla cornice dello Studio o dalla finestra aperta, con un id noto. */
const Ponte = (()=>{
  const URL_OF = {tikz:'../tikz/index.html', mathtex:'../mathtex/index.html', tabletex:'../tabletex/index.html'};
  const NAME = {tikz:'TikZ', mathtex:'MathTeX', tabletex:'TableTeX'};
  const ENV_WHOLE = /^(align|gather|multline|flalign|alignat|eqnarray)\*?$/;
  const bridges = new Map();   /* id → {app, frame, k, cur (testo attuale del tratto), whole, win} */
  const studio = () => { try { return window.parent!==window && window.parent.location.origin===location.origin && !!window.parent.TavoloStudio; } catch(e){ return false; } };
  const newId = () => (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'b'+Date.now().toString(36)+Math.random().toString(36).slice(2);
  /* il tratto che il ponte riscrive: la formula senza delimitatori (o l'ambiente intero, per align e simili), la figura,
     la tabella (con table intorno, se c'è) */
  function range(o){
    if (o.kind==='formula'){ if (ENV_WHOLE.test(o.name)) return [o.s, o.e]; return [o.inner.s, o.inner.e]; }
    return [o.s, o.e];
  }
  function open(o){
    const f=St.doc.frames[o.frame]; const k=f.objects.indexOf(o);
    const [a,b]=range(o); const tex=St.src.slice(a,b);
    const id=newId();
    const mode = o.kind!=='formula' ? null : ENV_WHOLE.test(o.name) ? 'env' : o.display ? 'display' : 'inline';
    const where = `${o.frame+1}${f.title ? ' · '+Model.plain(f.title) : ''}`;
    /* a MathTeX la formula arriva senza spazi ai bordi; il tratto che si riscrive resta quello del sorgente */
    const payload={id, tex: o.kind==='formula' && mode!=='env' ? tex.trim() : tex, origin:location.origin, where, kind:o.kind, mode};
    const b64=btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
    const br={app:o.app, frame:o.frame, k, cur:tex, win:null};
    bridges.set(id, br);
    if (studio()){
      window.parent.postMessage({type:'studio:open', app:o.app, hash:'#beamer='+b64}, location.origin);
      return id;
    }
    const w=window.open(URL_OF[o.app]+VQ+'#beamer='+b64, 'tavolo-'+o.app);
    if (!w){ bridges.delete(id); toast('Il browser ha bloccato la nuova finestra: consenti i popup per questo sito'); return null; }
    br.win=w;
    hint(`${o.label} aperta in Tavolo ${NAME[o.app]}: le modifiche tornano qui`, 3200);
    return id;
  }
  /* ritrova l'oggetto del ponte nel sorgente di adesso */
  function locate(br){
    const doc=St.doc; const f=doc.frames[br.frame];
    const same = o => o && o.app===br.app && St.src.slice(...range(o))===br.cur;
    if (f && same(f.objects[br.k])) return f.objects[br.k];
    /* frame cambiati o oggetti aggiunti prima: si cerca per testo, prima nel frame, poi ovunque */
    const found = (f && f.objects.find(same)) || doc.objects.find(same);
    if (found){ br.frame=found.frame; br.k=doc.frames[found.frame].objects.indexOf(found); }
    return found || null;
  }
  function receive(br, tex){
    tex=String(tex);
    const o=locate(br); if (!o){ toast(`L'oggetto aperto in Tavolo ${NAME[br.app]} non si trova più nel sorgente`); return; }
    const [a,b]=range(o);
    if (St.src.slice(a,b)===tex) return;
    br.cur=tex;
    St.cur=br.frame;
    applyOp({src:Model.replace(St.src, a, b, tex), flash:[a, a+tex.length]}, {coalesce:true, keepSel:true});
    St.sel={frame:br.frame, k:br.k}; Select.restore();
  }
  function done(br){
    const o=locate(br);
    if (o){ Frames.go(br.frame, {caret:false}); Select.set({frame:br.frame, k:br.k}); $('slide').querySelector(`.bobj[data-k="${br.k}"]`)?.focus({preventScroll:true}); }
  }
  window.addEventListener('message', e=>{
    const d=e.data; if (!d || typeof d.type!=='string' || d.id===undefined) return;
    if (d.type!=='tavolo:snippet' && d.type!=='tavolo:done') return;
    const br=bridges.get(String(d.id)); if (!br) return;
    const fromStudio = e.source===window.parent && window.parent!==window && e.origin===location.origin;
    const fromWin = br.win && e.source===br.win && e.origin===location.origin;
    if (!fromStudio && !fromWin) return;
    if (d.type==='tavolo:snippet'){
      if (typeof d.tex!=='string') return;
      /* la miniatura disegnata da Tavolo TikZ si conserva per il testo della figura */
      if (br.app==='tikz' && typeof d.svg==='string' && /^<svg[\s>]/.test(d.svg)) Tikz.remember(d.tex, d.svg);
      receive(br, d.tex);
    }
    else { done(br); bridges.delete(String(d.id)); }
  });
  return {open, bridges, range};
})();
