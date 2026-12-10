/* ============ PONTE CON TAVOLO EDITORTEX, TAVOLO TABLETEX E TAVOLO TIKZ ============
   Quando Tavolo TableTeX apre una formula di una cella, Tavolo TikZ quella di un nodo o Tavolo EditorTeX una formula
   del codice («Apri in Tavolo MathTeX»), l'indirizzo porta la formula nel frammento: #tabletex=<base64 di {id, tex, origin,
   where}> (#tikz=… da TikZ; #editortex=… da EditorTeX, con il file in where, la riga in line e mode: inline, display o env).
   A TableTeX e TikZ le modifiche tornano come tavolo:formula, a EditorTeX come tavolo:snippet {id, kind:'formula', tex}.
   La formula entra nell'editor come un sorgente qualsiasi e ogni modifica torna alla tabella o alla figura con
   postMessage, solo verso l'origine che l'ha aperta. L'altra app è la finestra che ha aperto questa (window.opener)
   oppure, dentro Tavolo Studio, la pagina che contiene questa scheda (window.parent), che inoltra i messaggi.
   Il resto (frammento, invio ogni 350 ms, barra con «Fatto») è il ponte comune, ../../js/ponte.js.
   Senza quel frammento il file non fa nulla. Il lavoro già salvato in Tavolo MathTeX (formula e documento: tl-src,
   tl-doc) non viene toccato: finché il ponte è aperto quelle chiavi non si scrivono. */
(()=>{
  const p=Ponte.incoming(['tabletex','tikz','editortex']); if (!p) return;
  const d=p.d, whole = p.from==='editortex';
  const from = p.from==='tikz' ? {app:'Tavolo TikZ', what:'del', of:'in', back:'nella figura'}
    : whole ? {app:'Tavolo EditorTeX', what:'di', of:'in', back:'nel codice'}
    : {app:'Tavolo TableTeX', what:'della cella', of:'di', back:'nella tabella'};

  /* ciò che Tavolo MathTeX aveva salvato resta com'era: la formula arrivata non lo sostituisce */
  store.keep('tl-src', 'tl-doc');
  if (Formulas.active()) Formulas.close(false);
  hist=[]; fut=[];
  St.lastPane='mf';
  setSource(d.tex, {record:false}); updateUndoBtns();

  /* formula da rimandare: senza delimitatori esterni e senza commenti, che in una cella, in un nodo o in una formula
     in linea del testo romperebbero la riga. Da EditorTeX una formula in display torna com'è (a capo e commenti
     compresi), un ambiente come align torna intero. */
  const body = () => {
    const doc=parseDoc(St.src);
    const inner=St.src.slice(doc.bs, doc.be);
    if (whole && d.mode==='env') return St.src.trim();
    if (whole && d.mode==='display') return inner.trim();
    return inner.replace(/(^|[^\\])%[^\n]*/g, '$1').replace(/\s*\n\s*/g, ' ').trim();
  };
  const line = whole && d.line ? ', riga '+(+d.line) : '';
  const head = whole && d.fresh ? 'Nuova formula per' : 'Formula '+from.what;
  window.__ponteTableTeX = Ponte.connect(p, {
    body,
    message: tex => whole ? {type:'tavolo:snippet', id:d.id, kind:'formula', tex} : {type:'tavolo:formula', id:d.id, tex},
    bar: `${head} <b>${esc(d.where||'')}</b> ${from.of} ${from.app}${line}: ogni modifica torna ${from.back}.`,
    rounded: false,
  });
})();
