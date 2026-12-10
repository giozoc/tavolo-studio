/* ============ PONTE CON TAVOLO EDITORTEX ============
   Quando Tavolo EditorTeX apre una figura del codice (icona ∿ o Cmd/Ctrl+E), l'indirizzo porta la figura nel
   frammento: #editortex=<base64 di {id, tex, origin, where (il file), line, kind:'tikz', pre}>; pre sono i colori e gli stili
   definiti nel documento fuori dalla figura (\definecolor, \colorlet, \tikzset…): valgono per il disegno (EXT_PRE, 09-render.js). La figura entra nell'editor come un sorgente
   qualsiasi; ogni modifica torna all'editor che l'ha aperta come {type:'tavolo:snippet', id, kind:'tikz', tex, svg}.
   Il resto (frammento, invio ogni 350 ms, barra con «Fatto») è il ponte comune, ../../js/ponte.js.
   Torna la prima figura del sorgente (tikzpicture, tikzcd o circuitikz), così le righe aggiunte fuori dalla figura
   non finiscono nel codice; con la figura viaggia anche il suo SVG. Il lavoro salvato di TikZ (tz-src) non viene toccato: finché il ponte è aperto quella
   chiave non si scrive. Senza il frammento il file non fa nulla. */
(()=>{
  const p=Ponte.incoming(['editortex']); if (!p) return;
  const d=p.d;
  store.keep('tz-src');

  /* i colori e gli stili definiti nel documento fuori dalla figura: si disegna con questi, ma nel codice non entrano */
  if (typeof d.pre==='string') EXT_PRE=d.pre;
  hist.length=0; fut.length=0;
  setSource(d.tex.replace(/\s+$/,'')+'\n', {record:false});
  requestAnimationFrame(()=>{ try { fitView(); } catch(e){} });

  /* con la figura viaggia anche il disegno di TikZ, per chi lo volesse mostrare come miniatura */
  const svg = () => { try { return exportSVG(); } catch(e){ return ''; } };
  Ponte.connect(p, {
    body: () => { const f=findFigures(src)[0]; return (f && !f.open ? src.slice(f.s, f.e) : src).replace(/\s+$/,''); },
    message: tex => ({type:'tavolo:snippet', id:d.id, kind:'tikz', tex, svg:svg()}),
    bar: `${d.fresh ? 'Nuova figura per' : 'Figura di'} <b>${esc(d.where||'')}</b> in Tavolo EditorTeX${d.line ? ', riga '+(+d.line) : ''}: ogni modifica torna nel codice.`,
    /* «Fatto»: il disegno parte anche se la figura non è cambiata */
    onDone: (tex, post) => post({type:'tavolo:snippet', id:d.id, kind:'tikz', tex, svg:svg()}),
  });
})();
