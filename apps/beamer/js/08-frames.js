/* ============ COLONNA DEI FRAME: miniature, aggiungi, duplica, sposta, elimina ============
   Ogni voce è un pulsante con la miniatura vera della slide (la stessa resa del banco, ridotta), il numero e i segni
   degli oggetti che il frame contiene. Le miniature si aggiornano dopo, quando il browser è libero, e solo quelle dei
   frame cambiati. Cliccare una voce porta il cursore del codice all'inizio del frame; muovere il cursore nel codice
   cambia il frame corrente (St.cur).
   Le operazioni sui frame (FrameOps) sono funzioni pure: dal modello e dal sorgente danno il nuovo sorgente e il tratto
   toccato. Spostare un frame muove il blocco \begin{frame}…\end{frame} intero, con i commenti subito sopra. */

/* applica il risultato di un'operazione pura: un solo passo di cronologia, il tratto nuovo lampeggia nel codice */
function applyOp(res, {coalesce=false, keepSel=false}={}){
  if (!res) return false;
  if (res.cur!==undefined) St.cur=res.cur;
  if (!keepSel) St.sel=null;
  setSource(res.src, {flash:res.flash||null, caret:res.caret??null, coalesce});
  if (res.flash) scrollEdTo(res.flash[0], true);
  return true;
}

const FrameOps = (()=>{
  const {lineStart, lineEnd} = Model;
  /* righe intere del frame i (commenti sopra compresi) più la riga vuota che lo segue, se c'è */
  function block(doc, i){
    const src=doc.src, f=doc.frames[i];
    let s=lineStart(src, f.lead); if (src.slice(s, f.lead).trim()) s=f.lead;
    let e=f.e; const le=lineEnd(src, f.e); const rest=src.slice(f.e, le);
    if (!rest.trim() || /^\s*%/.test(rest)) e = le<src.length ? le+1 : le;
    let blank=false;
    if (e===le+1){ const ne=lineEnd(src, e); if (e<src.length && !src.slice(e, ne).trim()){ e = ne<src.length ? ne+1 : ne; blank=true; } }
    return {s, e, blank, text:src.slice(s, e)};
  }
  /* inserisce un blocco di righe in pos (inizio riga), con una riga vuota prima e dopo se mancano */
  function insertBlock(src, pos, core){
    core = core.replace(/\n*$/, '\n');
    const before = pos===0 ? '' : src[pos-1]!=='\n' ? '\n\n' : (pos>=2 && src[pos-2]==='\n') ? '' : '\n';
    const after = pos>=src.length || src[pos]==='\n' ? '' : '\n';
    const text = before+core+after;
    return {src:src.slice(0,pos)+text+src.slice(pos), at:pos+before.length, len:core.length, text};
  }
  /* dove va un frame nuovo dopo il frame i (o in fondo al documento se non ce ne sono) */
  function afterPos(doc, i){
    if (doc.frames.length && i>=0) return block(doc, i).e;
    const b=doc.body; const src=doc.src;
    if (b && !b.bare) return lineStart(src, b.ce)===b.ce || !src.slice(lineStart(src,b.ce), b.ce).trim() ? lineStart(src, b.ce) : b.ce;
    return src.length;
  }
  function add(doc, i, title='Nuovo frame'){
    const src=doc.src; const f=doc.frames[i];
    const ind = f ? Model.indentAt(src, f.s) : '';
    const unit = Model.indentUnit(doc);
    const core = `${ind}\\begin{frame}{${title}}\n${ind}${unit}\n${ind}\\end{frame}\n`;
    const r = insertBlock(src, afterPos(doc, i), core);
    const caret = r.at + core.indexOf('\n')+1+ind.length+unit.length;
    return {src:r.src, flash:[r.at, r.at+r.len], caret, cur: doc.frames.length ? i+1 : 0, cut:[r.at - (r.text.length-r.len) , r.at]};
  }
  function duplicate(doc, i){
    const b=block(doc, i); const f=doc.frames[i];
    const core = doc.src.slice(b.s, f.e) + '\n';
    const r = insertBlock(doc.src, b.e, core);
    return {src:r.src, flash:[r.at, r.at+r.len], cur:i+1};
  }
  function remove(doc, i){
    const b=block(doc, i); const src=doc.src;
    let s=b.s, e=b.e;
    /* senza riga vuota dopo, si toglie quella prima (così non restano due righe vuote né frame attaccati) */
    if (!b.blank && s>=2 && src[s-1]==='\n' && src[s-2]==='\n') s-=1;
    else if (!b.blank && s>0 && src[s-1]==='\n'){ const ps=lineStart(src, s-1); if (!src.slice(ps, s-1).trim() && ps<s-1) s=ps; }
    const out = src.slice(0,s)+src.slice(e);
    return {src:out, flash:null, caret:Math.min(s, out.length), cur:Math.max(0, Math.min(i, doc.frames.length-2)), cut:[s,e]};
  }
  /* sposta il frame i prima del frame j (j = numero dei frame: in fondo) */
  function move(doc, i, j){
    const N=doc.frames.length;
    if (i<0 || i>=N || j<0 || j>N || j===i || j===i+1) return null;
    const b=block(doc, i); const src=doc.src;
    const core = src.slice(b.s, doc.frames[i].e) + src.slice(doc.frames[i].e, b.e).replace(/\n\s*$/, '') + '\n';
    let tp = j<N ? block(doc, j).s : block(doc, N-1).e;
    /* si toglie il blocco, poi si inserisce nella posizione corretta del testo accorciato */
    let s=b.s, e=b.e;
    if (!b.blank && s>=2 && src[s-1]==='\n' && src[s-2]==='\n') s-=1;
    const cut = src.slice(0,s)+src.slice(e);
    if (tp>=e) tp-=(e-s); else if (tp>s) tp=s;
    const r = insertBlock(cut, tp, core);
    return {src:r.src, flash:[r.at, r.at+r.len], cur: j>i ? j-1 : j, caret:r.at};
  }
  return {block, add, duplicate, remove, move, insertBlock, afterPos};
})();

const Frames = (()=>{
  const box=$('fr-items');
  const TAG = {tikz:'TikZ', formula:'Σ', tabella:'▦'};
  const TH_W = () => PHONE.matches ? 112 : $('frames').clientWidth > 170 ? 148 : 108;
  function title(f){
    if (f.kind==='maketitle' || (f.titlepage && !f.title)) return 'Frontespizio';
    const t = Model.plain(f.title);
    if (t) return t;
    if (f.toc) return 'Indice';
    return 'Frame senza titolo';
  }
  function tags(f){
    const seen=new Set(); const out=[];
    for (const o of f.objects){ const t=TAG[o.kind]; if (!seen.has(t)){ seen.add(t); out.push(t); } }
    return out.join(' ');
  }
  /* ---------- miniature: si rifanno solo quelle cambiate, quando il browser è libero ---------- */
  const thumbs=new Map();   /* chiave → nodo .slide già disegnato */
  let idleH=null;
  function thumbKey(doc, i){
    const f=doc.frames[i];
    return [doc.pre?doc.src.slice(doc.pre.s, doc.pre.e):'', doc.src.slice(f.s, f.e), i, doc.frames.length, f.section, f.subsection, doc.sections.map(s=>s.title).join('\u0002')].join('\u0001');
  }
  const idle = fn => (window.requestIdleCallback ? requestIdleCallback(fn, {timeout:400}) : setTimeout(fn, 60));
  function paintThumbs(){
    const doc=St.doc; const used=new Set(); const todo=[];
    box.querySelectorAll('.fr-th').forEach(th=>{
      const i=+th.dataset.i; const key=thumbKey(doc, i); used.add(key);
      const old=thumbs.get(key);
      if (old){ if (old.parentNode!==th){ th.textContent=''; th.appendChild(old); } }
      else todo.push([th, i, key]);
    });
    for (const k of [...thumbs.keys()]) if (!used.has(k)) thumbs.delete(k);
    cancelIdle();
    const run = deadline => {
      while (todo.length && (!deadline || deadline.timeRemaining()>4 || deadline.didTimeout)){
        const [th, i, key]=todo.shift(); if (!th.isConnected || St.doc!==doc) return;
        const el=document.createElement('div');
        Render.paint(el, doc, i, {thumb:true});
        th.textContent=''; th.appendChild(el); thumbs.set(key, el);
        scaleThumb(th, el);
        if (!deadline) break;
      }
      if (todo.length) idleH=idle(run);
    };
    idleH=idle(run);
  }
  function cancelIdle(){ if (idleH!==null){ (window.cancelIdleCallback||clearTimeout)(idleH); idleH=null; } }
  function scaleThumb(th, el){
    const [w,h]=Render.size(St.doc); const k=TH_W()/w;
    th.style.width=(w*k)+'px'; th.style.height=(h*k)+'px';
    if (el) el.style.transform=`scale(${k})`;
  }

  function render(){
    const doc=St.doc; const n=doc.frames.length;
    $('fr-n').textContent=n;
    if (!n){ box.innerHTML='<p class="empty">Nessun frame</p><button class="fr-add" type="button">+ Nuovo frame</button>'; updateTools(); $('st-frame').textContent='frame 0 / 0'; return; }
    St.cur = clamp(St.cur, 0, n-1);
    let html='', lastSec=null;
    doc.frames.forEach((f,i)=>{
      if (f.section && f.section!==lastSec){ html+=`<div class="fr-sec">${esc(Model.plain(f.section))}</div>`; lastSec=f.section; }
      const t=tags(f);
      html+=`<button class="fr${i===St.cur?' on':''}" data-i="${i}" draggable="true" aria-current="${i===St.cur?'true':'false'}" aria-label="Frame ${i+1}: ${esc(title(f))}" title="${esc(title(f))} (riga ${lineOf(St.src,f.s)}) · trascina per spostarlo, Alt+frecce per spostarlo da tastiera">`+
        `<span class="fr-th" data-i="${i}" aria-hidden="true"></span>`+
        `<span class="fr-n">${i+1}</span>`+
        (t?`<span class="fr-tags">${esc(t)}</span>`:'')+
        (f.fragile?'<span class="fr-flag">fragile</span>':'')+
        `</button>`;
    });
    html+='<button class="fr-add" type="button" title="Nuovo frame dopo quello corrente">+ Nuovo frame</button>';
    box.innerHTML=html;
    const [w,h]=Render.size(doc); const k=TH_W()/w;
    box.querySelectorAll('.fr-th').forEach(th=>{ th.style.width=(w*k)+'px'; th.style.height=(h*k)+'px'; });
    paintThumbs();
    updateTools();
    $('st-frame').textContent = `frame ${St.cur+1} / ${n}`;
  }
  function go(i, {caret=true, focus=false}={}){
    const f=St.doc.frames[i]; if (!f) return;
    St.cur=i; St.sel=null;
    if (caret){ ed.setSelectionRange(f.s, f.s); scrollEdTo(f.s); updatePos(); }
    render(); fireFrame();
    const b=box.querySelector('.fr.on'); b?.scrollIntoView({block:'nearest', inline:'nearest'}); if (focus) b?.focus();
  }
  box.addEventListener('click', e=>{
    if (e.target.closest('.fr-add')){ applyOp(FrameOps.add(St.doc, St.doc.frames.length ? St.cur : -1)); toast('Nuovo frame'); return; }
    const b=e.target.closest('.fr'); if (b) go(+b.dataset.i);
  });
  box.addEventListener('keydown', e=>{
    const b=e.target.closest('.fr'); if (!b) return;
    const i=+b.dataset.i;
    if (e.altKey && (e.key==='ArrowDown' || e.key==='ArrowUp')){ e.preventDefault(); moveCur(e.key==='ArrowDown'?1:-1, true); return; }
    if (e.key==='ArrowDown' || e.key==='ArrowUp'){ e.preventDefault(); const j=clamp(i+(e.key==='ArrowDown'?1:-1), 0, St.doc.frames.length-1); go(j, {focus:true}); return; }
    if (e.key==='Delete'){ e.preventDefault(); St.cur=i; delCur(true); }
  });
  /* ---------- trascinare per riordinare ---------- */
  let dragI=null;
  const clearMarks=()=>box.querySelectorAll('.drop-b,.drop-a').forEach(x=>x.classList.remove('drop-b','drop-a'));
  box.addEventListener('dragstart', e=>{ const b=e.target.closest('.fr'); if (!b) return; dragI=+b.dataset.i; b.classList.add('dragging'); e.dataTransfer.effectAllowed='move'; try { e.dataTransfer.setData('text/plain', 'frame '+(dragI+1)); } catch(err){} });
  box.addEventListener('dragend', ()=>{ dragI=null; clearMarks(); box.querySelector('.dragging')?.classList.remove('dragging'); });
  function dropTarget(e){
    const b=e.target.closest('.fr'); if (!b) return null;
    const r=b.getBoundingClientRect(); const vertical = getComputedStyle(box).flexDirection!=='row';
    const after = vertical ? e.clientY > r.top+r.height/2 : e.clientX > r.left+r.width/2;
    return {b, j:+b.dataset.i+(after?1:0), after};
  }
  box.addEventListener('dragover', e=>{
    if (dragI===null) return;
    e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect='move';
    clearMarks(); const t=dropTarget(e); if (t) t.b.classList.add(t.after?'drop-a':'drop-b');
  });
  box.addEventListener('drop', e=>{
    if (dragI===null) return;
    e.preventDefault(); e.stopPropagation();
    const t=dropTarget(e); clearMarks();
    if (t && applyOp(FrameOps.move(St.doc, dragI, t.j))) toast(`Frame spostato in posizione ${St.cur+1}`);
    dragI=null;
  });
  /* ---------- comandi dell'intestazione: duplica, su, giù, elimina ---------- */
  function moveCur(d, focus=false){
    const i=St.cur; const j = d>0 ? i+2 : i-1;
    if (applyOp(FrameOps.move(St.doc, i, j))){ if (focus) box.querySelector('.fr.on')?.focus(); }
  }
  function delCur(focus=false){
    const n=St.doc.frames.length; if (!n) return;
    const i=St.cur;
    applyOp(FrameOps.remove(St.doc, i));
    toast(`Frame ${i+1} eliminato · Ctrl+Z per annullare`);
    if (focus) (box.querySelector('.fr.on')||box.querySelector('.fr-add'))?.focus();
  }
  $('fr-dup').onclick=()=>{ if (St.doc.frames.length) applyOp(FrameOps.duplicate(St.doc, St.cur)); };
  $('fr-up').onclick=()=>moveCur(-1);
  $('fr-down').onclick=()=>moveCur(1);
  $('fr-del').onclick=()=>delCur();
  function updateTools(){
    const n=St.doc.frames.length;
    $('fr-dup').disabled=$('fr-del').disabled=!n; $('fr-up').disabled=!n||St.cur===0; $('fr-down').disabled=!n||St.cur>=n-1;
  }

  /* il cursore nel codice sceglie il frame */
  function follow(){
    const i=Model.frameAt(St.doc, ed.selectionStart);
    if (i>=0 && i!==St.cur){ St.cur=i; St.sel=null; render(); fireFrame(); }
  }
  ed.addEventListener('focus', ()=>{ St.lastPane='src'; });
  ed.addEventListener('click', ()=>{ follow(); Select.follow(); });
  ed.addEventListener('keyup', e=>{ if (/^(Arrow|Home|End|Page)/.test(e.key)){ follow(); Select.follow(); } });
  const frameFns=[];
  function fireFrame(){ for (const f of frameFns) f(); }
  onSource(({from})=>{ if (from==='flash') return; if (from==='code') follow(); render(); });
  onLayout(()=>{ if (St.doc && St.doc.frames.length) box.querySelectorAll('.fr-th').forEach(th=>scaleThumb(th, th.firstChild)); });
  return {render, go, title, onFrame:fn=>frameFns.push(fn), follow, moveCur, delCur};
})();

/* il banco si ridisegna dopo l'elenco, che ha già sistemato il frame corrente */
onSource(({from})=>{ if (from!=='flash') Render.draw(); });
Frames.onFrame(Render.draw);

/* ---------- messaggi sotto il codice: errori del lettore e codice che la vista non mostra ---------- */
function showMsgs(){
  const doc=St.doc; const pdf=typeof PdfView!=='undefined' ? PdfView.issues() : [];
  const list=[...pdf, ...doc.issues];
  const raws=new Map(); for (const r of doc.raws) if (!raws.has(r.name)) raws.set(r.name, r);
  for (const [name, r] of raws) list.push({kind:'i', s:r.node.s, e:r.node.s, msg:`\\begin{${name}}: codice non mostrato nella slide (resta com'è)`});
  if (St.src.trim() && !doc.frames.length) list.push({kind:'i', s:0, e:0, msg:'nessun frame: serve \\begin{frame} … \\end{frame}'});
  const box=$('msgs');
  box.innerHTML = list.slice(0,30).map((x,k)=>`<div class="${x.kind}" data-k="${k}">r ${lineOf(St.src,x.s)} · ${esc(x.msg)}</div>`).join('');
  box.onclick = e=>{ const d=e.target.closest('[data-k]'); if (!d) return; const x=list[+d.dataset.k]; setCode(true); ed.focus(); ed.setSelectionRange(x.s, x.e); scrollEdTo(x.s); };
  const ne=doc.issues.filter(x=>x.kind==='e').length;
  const ps=typeof PdfView!=='undefined' ? PdfView.status() : null;
  if (ne) setStatus(`${ne} ${ne===1?'errore':'errori'} nel sorgente`, 'err');
  else if (ps) setStatus(ps[0], ps[1]);
  else setStatus(doc.frames.length ? `ok · anteprima ${Math.max(1,Math.round(doc.ms+Render.ms()))} ms` : 'pronto', 'ok');
}
let msgTimer=null;
onSource(({from})=>{ if (from==='flash') return; clearTimeout(msgTimer); msgTimer=setTimeout(showMsgs, from==='code'?350:0); });
