/* ============ PRESENTA: schermo intero, frecce, passi di overlay, vista relatore ============
   La presentazione scorre per passi: ogni frame con i suoi passi di overlay (10-overlay.js), uno dopo l'altro.
   Avanti: freccia destra o giù, spazio, PagGiù, Invio, clic. Indietro: freccia sinistra o su, PagSu, Backspace.
   Inizio e fine: Home e Fine. Esc esce (anche uscendo dallo schermo intero). In basso a destra il numero del frame.
   «Note» (o il tasto N) apre la vista relatore in un'altra finestra: la slide di adesso e la successiva, le \note{} del
   frame, l'orologio e il tempo passato. La vista relatore segue la presentazione. */
const Present = (()=>{
  const box=$('present'), slide=$('pr-slide');
  let seq=[], pos=0, doc=null, t0=0, notesWin=null, timer=null, ptrT=null;
  /* tutti i passi di tutti i frame, con il frame e il passo */
  function build(){
    doc=St.doc; seq=[];
    const tmp=document.createElement('div');
    doc.frames.forEach((f,i)=>{ const T=Render.paint(tmp, doc, i, {thumb:true}); const steps=T.steps||[1]; for (const s of steps) seq.push({fi:i, step:s, n:steps.length}); });
  }
  function fit(){
    const k=Math.min(innerWidth/slide.offsetWidth, innerHeight/slide.offsetHeight);
    slide.style.transform=`scale(${k})`;
  }
  let shownFrame=-1;
  function show(){
    const x=seq[pos]; if (!x) return;
    if (x.fi!==shownFrame){ Render.paint(slide, doc, x.fi, {thumb:true}); shownFrame=x.fi; fit(); }
    Overlay.apply(slide, x.step, seq.filter(y=>y.fi===x.fi).map(y=>y.step));
    $('pr-n').textContent = `${x.fi+1} / ${doc.frames.length}` + (x.n>1 ? ` · ${seq.filter(y=>y.fi===x.fi).findIndex(y=>y.step===x.step)+1}/${x.n}` : '');
    updateNotes();
  }
  function go(d){ const n=clamp(pos+d, 0, seq.length-1); if (n!==pos){ pos=n; show(); } }
  function to(p){ pos=clamp(p, 0, seq.length-1); show(); }
  function start(from=St.cur){
    if (!St.doc.frames.length){ toast('Nessun frame da presentare'); return; }
    build(); shownFrame=-1;
    /* si parte dal frame corrente, dal passo mostrato nel banco (o dal primo) */
    const k=seq.findIndex(x=>x.fi===from && (St.step==='all' || x.step===St.step)); pos=k>=0?k:0;
    box.hidden=false; box.focus(); t0=Date.now();
    show();
    try { if (box.requestFullscreen && !document.fullscreenElement) box.requestFullscreen().catch(()=>{}); } catch(e){}
  }
  function stop(){
    if (box.hidden) return;
    const x=seq[pos]; box.hidden=true;
    try { if (document.fullscreenElement) document.exitFullscreen().catch(()=>{}); } catch(e){}
    /* si torna al frame dove si era arrivati */
    if (x){ Frames.go(x.fi, {caret:false}); }
    if (notesWin && !notesWin.closed) notesWin.close(); notesWin=null; clearInterval(timer);
  }
  box.addEventListener('keydown', e=>{
    const k=e.key;
    if (k==='Escape'){ e.preventDefault(); stop(); return; }
    if (['ArrowRight','ArrowDown',' ','PageDown','Enter'].includes(k)){ e.preventDefault(); go(1); return; }
    if (['ArrowLeft','ArrowUp','PageUp','Backspace'].includes(k)){ e.preventDefault(); go(-1); return; }
    if (k==='Home'){ e.preventDefault(); to(0); return; }
    if (k==='End'){ e.preventDefault(); to(seq.length-1); return; }
    if (k==='n' || k==='N'){ e.preventDefault(); openNotes(); }
  });
  box.addEventListener('click', e=>{ if (e.target.closest('#pr-bar')) return; go(1); });
  box.addEventListener('contextmenu', e=>{ e.preventDefault(); go(-1); });
  box.addEventListener('pointermove', ()=>{ box.classList.add('ptr'); clearTimeout(ptrT); ptrT=setTimeout(()=>box.classList.remove('ptr'), 1800); });
  $('pr-x').onclick=stop;
  $('pr-notes').onclick=e=>{ e.stopPropagation(); openNotes(); box.focus(); };
  /* uscire dallo schermo intero (Esc, che il browser tiene per sé) chiude la presentazione; non quando l'uscita viene
     dall'apertura della vista relatore, che in un'altra finestra fa uscire il browser dallo schermo intero */
  let notesAt=0;
  document.addEventListener('fullscreenchange', ()=>{
    if (!document.fullscreenElement && !box.hidden && box.dataset.fs==='1' && Date.now()-notesAt>1500) stop();
    box.dataset.fs = document.fullscreenElement ? '1' : '';
  });
  window.addEventListener('resize', ()=>{ if (!box.hidden) fit(); });
  $('b-present').onclick=()=>start();
  document.addEventListener('keydown', e=>{ if (e.key==='F5' && box.hidden && !e.ctrlKey && !e.metaKey){ e.preventDefault(); start(e.shiftKey ? St.cur : 0); } });

  /* ---------- vista relatore ---------- */
  function notesOf(fi){
    const f=doc.frames[fi]; if (!f) return [];
    const out=[]; Scan.walk(f.node, n=>{ if (n.type==='cmd' && n.name==='note' && n.args[2]) out.push(TeX.group(n.args[2].t, doc)); });
    return out;
  }
  function openNotes(){
    notesAt=Date.now();
    if (notesWin && !notesWin.closed){ notesWin.focus(); return; }
    const w=window.open('', 'tavolo-relatore', 'width=960,height=640');
    if (!w){ toast('Il browser ha bloccato la finestra: consenti i popup per questo sito'); return; }
    notesWin=w;
    const base=new URL('.', location.href).href;
    w.document.open();
    w.document.write(`<!doctype html><html lang="it"><head><meta charset="utf-8"><title>Vista relatore · Tavolo Beamer</title><base href="${base}">
      <link rel="stylesheet" href="../../css/glass.css"><link rel="stylesheet" href="css/style.css">
      <style>body{background:#111;color:#eee;font:15px var(--f-ui);margin:0;padding:18px;overflow:auto;height:auto}
      .rv{display:grid;grid-template-columns:3fr 2fr;gap:18px}.rv h2{font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#999;margin:0 0 8px}
      .pv{position:relative;overflow:hidden;background:#fff;border-radius:6px}.pv>.slide{position:absolute;left:0;top:0;transform-origin:0 0;box-shadow:none}
      #rv-notes{font-size:18px;line-height:1.45}#rv-notes p{margin:0 0 10px}.clock{font:28px var(--f-code);margin-top:14px}.muted{color:#999}</style></head>
      <body><div class="rv"><div><h2>Adesso · <span id="rv-n"></span></h2><div class="pv" id="rv-cur"></div><div class="clock"><span id="rv-t">0:00</span> <span class="muted" id="rv-c"></span></div></div>
      <div><h2>Dopo</h2><div class="pv" id="rv-next"></div><h2 style="margin-top:16px">Note</h2><div id="rv-notes"></div></div></div></body></html>`);
    w.document.close();
    clearInterval(timer); timer=setInterval(tick, 1000);
    setTimeout(updateNotes, 50);
  }
  function paintIn(win, id, fi, step){
    const host=win.document.getElementById(id); if (!host) return;
    host.innerHTML='';
    if (fi===null){ host.style.height='60px'; host.textContent='Fine della presentazione'; host.style.color='#555'; host.style.padding='18px'; return; }
    const el=win.document.createElement('div'); host.appendChild(el);
    Render.paint(el, doc, fi, {thumb:true});
    Overlay.apply(el, step, seq.filter(y=>y.fi===fi).map(y=>y.step));
    const k=host.clientWidth/el.offsetWidth; el.style.transform=`scale(${k})`; host.style.height=(el.offsetHeight*k)+'px';
  }
  function updateNotes(){
    const w=notesWin; if (!w || w.closed || !w.document.getElementById('rv-cur')) return;
    const x=seq[pos], y=seq[pos+1];
    paintIn(w, 'rv-cur', x.fi, x.step);
    paintIn(w, 'rv-next', y ? y.fi : null, y ? y.step : null);
    w.document.getElementById('rv-n').textContent = `frame ${x.fi+1} / ${doc.frames.length}`;
    const ns=notesOf(x.fi);
    w.document.getElementById('rv-notes').innerHTML = ns.length ? ns.map(n=>`<p>${n}</p>`).join('') : '<p class="muted">Nessuna \\note in questo frame.</p>';
    tick();
  }
  function tick(){
    const w=notesWin; if (!w || w.closed){ clearInterval(timer); return; }
    const s=Math.floor((Date.now()-t0)/1000); const t=w.document.getElementById('rv-t'); if (!t) return;
    t.textContent=`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;
    w.document.getElementById('rv-c').textContent=new Date().toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'});
  }
  return {start, stop, go, to, state:()=>({pos, seq, open:!box.hidden}), notesOf, openNotes, notesWin:()=>notesWin};
})();
