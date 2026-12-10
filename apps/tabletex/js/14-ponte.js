/* ============ PONTE CON TAVOLO EDITORTEX ============
   Quando Tavolo EditorTeX apre una tabella del codice (icona ▦ o Cmd/Ctrl+E), l'indirizzo porta la tabella nel
   frammento: #editortex=<base64 di {id, tex, origin, where (il file), line, kind:'tabella'}>. La tabella entra
   nell'editor come un sorgente qualsiasi; ogni modifica torna all'editor che l'ha aperta come
   {type:'tavolo:snippet', id, kind:'tabella', tex}. Il resto (frammento, invio ogni 350 ms, barra con «Fatto») è il
   ponte comune, ../../js/ponte.js. Dentro questo ponte le formule delle celle si aprono ancora in Tavolo MathTeX (un
   ponte dentro l'altro). Il lavoro salvato di TableTeX (tt-src, tt-doc) non viene toccato: finché il ponte è aperto
   quelle chiavi non si scrivono. Senza il frammento il file non fa nulla. */
(()=>{
  const p=Ponte.incoming(['editortex']); if (!p) return;
  const d=p.d;
  store.keep('tt-src', 'tt-doc');

  if (Docs.active()) Docs.close(false);
  hist=[]; fut=[];
  St.ti=0; St.sel={r:0,c:0,r2:0,c2:0};
  setSource(d.tex.replace(/\s+$/,'')+'\n', {record:false}); updateUndoBtns();

  Ponte.connect(p, {
    body: () => St.src.replace(/\s+$/,''),
    message: tex => ({type:'tavolo:snippet', id:d.id, kind:'tabella', tex}),
    bar: `${d.fresh ? 'Nuova tabella per' : 'Tabella di'} <b>${esc(d.where||'')}</b> in Tavolo EditorTeX${d.line ? ', riga '+(+d.line) : ''}: ogni modifica torna nel codice.`,
  });
})();
