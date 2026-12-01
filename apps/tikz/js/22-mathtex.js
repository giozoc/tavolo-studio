/* ============ «APRI IN TAVOLO MATHTEX» PER IL TESTO DI UN NODO ============
   Nel pannello delle proprietà, sotto il testo di un nodo, un pulsante porta la formula dell'etichetta in Tavolo MathTeX
   (la prima formula $…$ o \(…\); se il testo non ne ha, tutto il testo diventa una formula). Ogni modifica fatta lì
   torna nel nodo e riscrive solo quella formula.
   Dentro Tavolo Studio la richiesta va alla cornice (studio:open con #tikz=<base64 di {id, tex, origin, where}>), che
   apre la scheda di MathTeX e inoltra le risposte (tavolo:formula); fuori dallo Studio si apre una finestra.
   Si accettano solo messaggi della propria origine, dalla cornice o dalla finestra aperta, con un id noto. */
(()=>{
  const MATHTEX='../mathtex/index.html';
  const pending=new Map();   /* id → {kind:'stmt'|'node', start, n, text, seg, win} */
  const studio = () => { try { return window.parent!==window && window.parent.location.origin===location.origin && !!window.parent.TavoloStudio; } catch(e){ return false; } };
  /* tratti di formula nel testo: [inizio, fine, inizio e fine del contenuto] (come le celle di Tavolo TableTeX) */
  function segments(t){
    const out=[];
    for (let i=0;i<t.length;i++){
      const ch=t[i];
      if (ch==='\\'){ if (t[i+1]==='('){ const k=t.indexOf('\\)', i+2); if (k<0) break; out.push({s:i, e:k+2, a:i+2, b:k}); i=k+1; continue; } i++; continue; }
      if (ch==='$'){ let k=i+1; while (k<t.length && !(t[k]==='$' && t[k-1]!=='\\')) k++; if (k>=t.length) break; out.push({s:i, e:k+1, a:i+1, b:k}); i=k; continue; }
    }
    return out;
  }
  const withTex = (text, seg, tex) => seg ? text.slice(0, seg.a)+tex+text.slice(seg.b) : '$'+tex+'$';
  /* il tratto del testo del nodo, adesso */
  function rangeOf(rec){
    if (rec.kind==='stmt'){ const st=lastR && lastR.stmts.find(s=>s.start===rec.start); if (st && st.text && src.slice(st.text.s, st.text.e)===rec.text) return st.text; }
    else { const nd=lastR && lastR.nodes[rec.n]; if (nd && nd.text && src.slice(nd.text.s, nd.text.e)===rec.text) return nd.text; }
    const k=src.indexOf(rec.text); return k>=0 ? {s:k, e:k+rec.text.length} : null;
  }
  function open(kind){
    let r, rec;
    if (kind==='stmt'){ const i=curStmt(); const st=i>=0 ? lastR.stmts[i] : null; if (!st || !st.text) return; r=st.text; rec={kind, start:st.start}; }
    else { const nd=lastR && lastR.nodes[selNode]; if (!nd || !nd.text) return; r=nd.text; rec={kind, n:selNode}; }
    const text=src.slice(r.s, r.e); const seg=segments(text)[0]||null;
    const tex = seg ? text.slice(seg.a, seg.b) : text.replace(/\s+/g,' ').trim();
    const id='n'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
    Object.assign(rec, {text, seg});
    pending.set(id, rec);
    const plain=text.replace(/\s+/g,' ').trim();
    const payload={id, tex, origin:location.origin, where:'nodo «'+(plain.length>28 ? plain.slice(0,27)+'…' : plain)+'»'};
    const hash='#tikz='+btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
    if (studio()){ window.parent.postMessage({type:'studio:open', app:'mathtex', hash}, location.origin); return; }
    const w=window.open(MATHTEX+hash, 'tavolo-mathtex');
    if (!w){ pending.delete(id); toast('Il browser ha bloccato la nuova finestra: consenti i popup per questo sito'); return; }
    rec.win=w; toast('La formula è aperta in Tavolo MathTeX: le modifiche tornano nel nodo');
  }
  window.addEventListener('message', e=>{
    const d=e.data; if (!d || (d.type!=='tavolo:formula' && d.type!=='tavolo:done')) return;
    const rec=pending.get(String(d.id)); if (!rec || e.origin!==location.origin) return;
    if (!((window.parent!==window && e.source===window.parent) || (rec.win && e.source===rec.win))) return;
    if (d.type==='tavolo:done'){ pending.delete(String(d.id)); return; }
    const tex=String(d.tex||'').trim();
    const r=rangeOf(rec); if (!r) return;
    const now=src.slice(r.s, r.e);
    const seg = rec.seg ? segments(now)[segments(rec.text).findIndex(s=>s.s===rec.seg.s)] || null : null;
    const t=withTex(now, seg, tex); if (t===now) return;
    setSource(src.slice(0,r.s)+t+src.slice(r.e));
    rec.text=t; rec.seg=segments(t)[seg ? segments(now).indexOf(seg) : 0]||null;
  });
  /* il pulsante sotto il testo del nodo, ogni volta che il pannello si ridisegna */
  const add = (ta, kind) => {
    if (!ta || ta.nextElementSibling?.classList.contains('to-mathtex')) return;
    const b=document.createElement('button'); b.type='button'; b.className='btn to-mathtex full'; b.textContent='Apri in Tavolo MathTeX ↗';
    b.title='La formula del testo si apre in Tavolo MathTeX: ogni modifica torna nel nodo';
    b.onclick=()=>open(kind); ta.after(b);
  };
  new MutationObserver(()=>{ add($('nd-text'), 'stmt'); add($('nn-text'), 'node'); }).observe($('props'), {childList:true, subtree:true});
  window.__tikzToMathTeX={open, pending};
})();
