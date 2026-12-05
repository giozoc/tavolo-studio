/* ============ BARRA DEGLI STRUMENTI, TESTO NELLA SLIDE, PANNELLO DELLE PROPRIETÀ ============
   Ribbon: Frame, Titolo, Elenco, Colonne, Blocco (normale, attenzione, esempio), Immagine. Si inserisce al cursore del
   codice (se l'ultimo clic è stato lì) o nel frame corrente, dopo l'oggetto selezionato o in fondo al frame, con il
   rientro del file. Testo nella slide: doppio clic (o Invio) sul titolo del frame, su una voce di elenco, sul titolo o sul
   corpo di un blocco; si riscrive solo quel testo. Proprietà: opzioni del frame, allineamento, colonne.
   Come in FrameOps, le operazioni (Ins, Opts) sono funzioni pure: sorgente → nuovo sorgente con il tratto toccato. */

/* ---------- inserimento di strutture ---------- */
const Ins = (()=>{
  const {lineStart, lineEnd, indentAt} = Model;
  /* modelli: \t è un'unità di rientro, | è dove resta il cursore */
  const T = {
    list:   ['\\begin{itemize}', '\t\\item |Prima voce', '\t\\item Seconda voce', '\\end{itemize}'],
    enum:   ['\\begin{enumerate}', '\t\\item |Prima voce', '\t\\item Seconda voce', '\\end{enumerate}'],
    cols:   ['\\begin{columns}[T]', '\t\\column{.48\\textwidth}', '\t|Colonna di sinistra', '\t\\column{.48\\textwidth}', '\tColonna di destra', '\\end{columns}'],
    block:  ['\\begin{block}{Titolo}', '\t|Testo del blocco', '\\end{block}'],
    alertblock:   ['\\begin{alertblock}{Attenzione}', '\t|Testo del blocco', '\\end{alertblock}'],
    exampleblock: ['\\begin{exampleblock}{Esempio}', '\t|Testo del blocco', '\\end{exampleblock}'],
    image:  ['\\begin{center}', '\t\\includegraphics[width=.6\\textwidth]{|immagine}', '\\end{center}'],
    pause:  ['\\pause|'],
  };
  const opensEnv = line => { const m=/^\s*\\begin\{([^}]+)\}/.exec(line); return m && !line.includes('\\end{'+m[1]+'}'); };
  /* dove inserire: {pos, del (fine del tratto sostituito), indent, pre, post, fi} */
  function where(doc, {fromCode=St.lastPane==='src', caret=ed.selectionStart, sel=St.sel, cur=St.cur}={}){
    const src=doc.src; const unit=Model.indentUnit(doc);
    if (fromCode){
      const fi=Model.frameAt(doc, caret); const f=doc.frames[fi];
      if (f && f.node.kind!=='maketitle' && caret>=f.node.cs && caret<=f.node.ce){
        const ls=lineStart(src, caret), le=lineEnd(src, caret); const line=src.slice(ls, le);
        if (!line.trim()) return {fi, pos:ls, del:le, indent: line.length ? line : indentAt(src, f.s)+unit, pre:'', post:''};
        const ind = indentAt(src, caret) + (opensEnv(line) || ls===lineStart(src, f.s) ? unit : '');
        if (le>=f.node.ce) return {fi, pos:f.node.ce, del:f.node.ce, indent:indentAt(src,f.s)+unit, pre:'\n', post:'\n'+indentAt(src, f.s)};
        return {fi, pos:le+1, del:le+1, indent:ind, pre:'', post:'\n'};
      }
    }
    const f=doc.frames[cur]; if (!f || f.node.kind==='maketitle') return null;
    if (sel && sel.frame===cur){
      const o=f.objects[sel.k];
      if (o){ const le=lineEnd(src, o.e); if (le<f.node.ce) return {fi:cur, pos:le+1, del:le+1, indent:indentAt(src, o.s), pre:'', post:'\n'}; }
    }
    const ce=f.node.ce; const els=lineStart(src, ce);
    const fInd=indentAt(src, f.s);
    if (!src.slice(els, ce).trim() && els>f.node.cs){
      /* l'ultima riga vuota (ma rientrata) del frame si usa invece di aggiungerne un'altra */
      const ps=lineStart(src, els-1); const prev=src.slice(ps, els-1);
      if (ps>=f.node.cs && ps>lineStart(src, f.s) && !prev.trim() && prev.length) return {fi:cur, pos:ps, del:els-1, indent:prev, pre:'', post:''};
      return {fi:cur, pos:els, del:els, indent:fInd+unit, pre:'', post:'\n'};
    }
    return {fi:cur, pos:ce, del:ce, indent:fInd+unit, pre:'\n', post:'\n'+fInd};
  }
  function insert(doc, kind, opts={}){
    const w=where(doc, opts); if (!w) return null;
    const unit=Model.indentUnit(doc);
    const lines=T[kind].map(l=>w.indent+l.replace(/^\t+/, m=>unit.repeat(m.length)));
    let body=lines.join('\n'); const c=body.indexOf('|'); body=body.replace('|','');
    const text=w.pre+body+w.post;
    const src=doc.src.slice(0,w.pos)+text+doc.src.slice(w.del);
    return {src, flash:[w.pos+w.pre.length, w.pos+w.pre.length+body.length], caret:w.pos+w.pre.length+c, cur:w.fi, cut:[w.pos, w.del]};
  }
  /* titolo: se manca si aggiunge {Titolo} dopo le opzioni del frame (o \frametitle nella forma \frame{…}) */
  function title(doc, fi, text='Titolo'){
    const f=doc.frames[fi]; if (!f || f.titleRange || f.node.kind==='maketitle') return null;
    const n=f.node; const src=doc.src;
    if (n.kind==='env'){ const p=n.cs; return {src:src.slice(0,p)+'{'+text+'}'+src.slice(p), flash:[p, p+text.length+2], cur:fi, cut:[p,p]}; }
    const p=n.cs; const ins='\\frametitle{'+text+'}';
    return {src:src.slice(0,p)+ins+src.slice(p), flash:[p, p+ins.length], cur:fi, cut:[p,p]};
  }
  return {insert, title, where, T};
})();

/* ---------- opzioni: frame, colonne ---------- */
const Opts = (()=>{
  const keyOf = x => x.split('=')[0].trim();
  /* le voci tra parentesi quadre con le loro posizioni (le virgole dentro le graffe non contano) */
  function items(t){ const out=[]; let d=0, p=0; for (let i=0;i<=t.length;i++){ const c=t[i]; if (c==='{') d++; else if (c==='}') d--; else if ((c===',' && !d) || i===t.length){ if (t.slice(p,i).trim()) out.push({s:p, e:i, text:t.slice(p,i)}); p=i+1; } } return out; }
  /* toglie le chiavi del e aggiunge add (in fondo); riscrive solo il contenuto delle parentesi, o le aggiunge/toglie */
  function edit(src, opt, insertAt, del=[], add=[]){
    let t = opt ? opt.t : '';
    const its=items(t);
    const keep=its.filter(x=>!del.includes(keyOf(x.text)) && !add.some(a=>keyOf(a)===keyOf(x.text)));
    let nt = keep.map(x=>x.text).join(',').replace(/^\s+/, '');
    for (const a of add) nt += (nt.trim() ? ',' : '') + a;
    if (opt && nt===t) return null;
    if (!opt && !nt) return null;
    if (opt && !nt.trim()) return {src:src.slice(0,opt.s)+src.slice(opt.e), flash:null, cut:[opt.s, opt.e]};
    if (opt) return {src:src.slice(0,opt.cs)+nt+src.slice(opt.ce), flash:[opt.cs, opt.cs+nt.length], cut:[opt.cs, opt.ce]};
    return {src:src.slice(0,insertAt)+'['+nt+']'+src.slice(insertAt), flash:[insertAt, insertAt+nt.length+2], cut:[insertAt, insertAt]};
  }
  function frameInsertAt(n){ const base = n.s + (n.kind==='env' ? '\\begin{frame}'.length : '\\frame'.length); return n.dov ? n.dov.e : n.ov ? n.ov.e : base; }
  function frame(doc, fi, {del=[], add=[]}){
    const f=doc.frames[fi]; if (!f || f.node.kind==='maketitle') return null;
    const r=edit(doc.src, f.node.opt, frameInsertAt(f.node), del, add); if (r) r.cur=fi; return r;
  }
  const toggle = (doc, fi, key, on) => frame(doc, fi, on ? {add:[key]} : {del:[key]});
  /* allineamento verticale: t, c o b (c è il predefinito di beamer, se la classe non ha l'opzione t) */
  function valign(doc, fi, v){
    const def = doc.cls.opts.t ? 't' : 'c';
    return frame(doc, fi, {del:['t','c','b'], add: v===def ? [] : [v]});
  }
  /* gli ambienti columns del frame, ciascuno con le sue colonne (\column o \begin{column}) */
  function columns(f){
    const out=[];
    Scan.walk(f.node, n=>{ if (n.type==='env' && n.role==='columns'){ const cols=n.children.filter(c=>c.type==='col' || (c.type==='env' && c.role==='column')); out.push({node:n, cols}); } if (n.type==='obj') return false; });
    return out;
  }
  function placement(doc, fi, ci, v){
    const f=doc.frames[fi]; const C=columns(f)[ci]; if (!C) return null;
    const n=C.node; const r=edit(doc.src, n.args[0], n.s+'\\begin{columns}'.length, ['T','t','c','b'], v==='c' ? [] : [v]); if (r) r.cur=fi; return r;
  }
  const W_RE = /^(\s*)(\d*\.?\d*)\s*(\\(?:textwidth|linewidth|columnwidth|paperwidth))(\s*)$/;
  function widthOf(col){ const w=col.width; if (!w) return null; const m=W_RE.exec(w.t); return m ? {frac:parseFloat(m[2]||'1'), unit:m[3], m} : {raw:w.t}; }
  function fmt(v, like){ let s=String(+v.toFixed(3)); if (/^\./.test(like) && s.startsWith('0.')) s=s.slice(1); return s; }
  function width(doc, fi, ci, k, frac){
    const f=doc.frames[fi]; const C=columns(f)[ci]; if (!C) return null; const col=C.cols[k]; if (!col || !col.width) return null;
    const w=widthOf(col); if (!w || w.raw!==undefined) return null;
    const nt = w.m[1]+fmt(clamp(frac,.05,1), w.m[2])+w.m[3]+w.m[4];
    if (nt===col.width.t) return null;
    const a=col.width;
    return {src:doc.src.slice(0,a.cs)+nt+doc.src.slice(a.ce), flash:[a.cs, a.cs+nt.length], cur:fi, cut:[a.cs, a.ce]};
  }
  return {frame, toggle, valign, columns, placement, width, widthOf, items};
})();

/* ---------- testo modificabile direttamente nella slide ----------
   Gli elementi .ed della slide portano il tratto del sorgente (data-es, data-ee). Se il testo è semplice (niente
   comandi né caratteri speciali) si scrive direttamente nella slide; altrimenti compare un campo con il LaTeX di quel
   tratto, sopra l'elemento. In tutti e due i casi si riscrive solo quel tratto. */
const TextEdit = (()=>{
  let cur=null;
  const SPECIAL=/[\\{}$%&#_^~]/;
  const escPlain = t => t.replace(/[\\{}$%&#_^~]/g, c=>({'\\':'\\textbackslash{}','~':'\\textasciitilde{}','^':'\\textasciicircum{}'})[c] || '\\'+c);
  function dedent(t){ const lines=t.split('\n'); if (lines.length<2) return t; const ind=Math.min(...lines.slice(1).filter(l=>l.trim()).map(l=>/^[ \t]*/.exec(l)[0].length)); return [lines[0], ...lines.slice(1).map(l=>l.slice(Math.min(ind, /^[ \t]*/.exec(l)[0].length)))].join('\n'); }
  /* anchor: un rettangolo sullo schermo dove appoggiare il campo (la vista PDF, 18-pdfedit.js); allora si modifica
     sempre il LaTeX del tratto, perché l'elemento della slide HTML sotto il PDF non si vede. Sul PDF il campo copre
     tutte le righe del testo, va a capo da solo, è opaco e ha i caratteri grandi circa come la slide (font, in px);
     Invio conferma come sempre (Ctrl+Invio per i testi su più righe del codice) */
  function start(el, {anchor=null, font=null}={}){
    if (cur) finish(true);
    const s=+el.dataset.es, e=+el.dataset.ee; if (!(e>=s)) return;
    const text=St.src.slice(s,e); const multi=el.dataset.ml==='1';
    const indent=Model.indentAt(St.src, s);
    cur={el, s, e, text, multi, indent, orig:St.src};
    if (!anchor && !SPECIAL.test(text) && (multi || !text.includes('\n'))){
      cur.mode='plain';
      el.textContent = multi ? dedent(text) : text;
      el.classList.add('editing');
      try { el.contentEditable='plaintext-only'; } catch(err){ el.contentEditable='true'; }
      if (el.contentEditable!=='plaintext-only') el.contentEditable='true';
      el.focus();
      const r=document.createRange(); r.selectNodeContents(el); const s2=getSelection(); s2.removeAllRanges(); s2.addRange(r);
      el.addEventListener('keydown', onKey); el.addEventListener('blur', onBlur);
    } else {
      cur.mode='code';
      const wrap=!!anchor;
      const box=document.createElement(multi||wrap?'textarea':'input'); box.id='inl'; box.className=wrap ? 'on-pdf' : 'glass'; box.spellcheck=false;
      if (wrap) box.rows=1;
      if (wrap && font) box.style.fontSize=Math.round(Math.min(22, Math.max(13, font)))+'px';
      box.setAttribute('aria-label', 'LaTeX del testo'+(multi?' (Ctrl+Invio per confermare)':' (Invio per confermare)'));
      box.value = multi ? dedent(text) : text;
      $('stage').appendChild(box); place(box, el, anchor);
      if (wrap){ const grow=()=>{ box.style.height='auto'; box.style.height=Math.max(anchor.height+12, box.scrollHeight+2)+'px'; }; grow(); box.addEventListener('input', grow); }
      box.focus(); box.select();
      box.addEventListener('keydown', onKey); box.addEventListener('blur', onBlur);
      cur.box=box;
    }
    hint(multi ? 'Ctrl+Invio per confermare, Esc per annullare' : 'Invio per confermare, Esc per annullare', 2600);
  }
  function place(box, el, anchor=null){
    const st=$('stage'), sr=st.getBoundingClientRect(), r=anchor || el.getBoundingClientRect();
    const w=Math.max(r.width, 260);
    /* dentro la zona visibile: un testo vicino al bordo destro non fa uscire il campo */
    const left=Math.max(st.scrollLeft+4, Math.min(r.left-sr.left+st.scrollLeft, st.scrollLeft+st.clientWidth-w-8));
    box.style.left=left+'px'; box.style.top=(r.top-sr.top+st.scrollTop)+'px';
    box.style.width=w+'px';
    if (box.tagName==='TEXTAREA' && !anchor) box.style.height=Math.max(r.height, 80)+'px';
  }
  function onKey(e){
    e.stopPropagation();
    if (e.key==='Escape'){ e.preventDefault(); finish(false); return; }
    if (e.key==='Enter' && (!cur.multi || e.ctrlKey || e.metaKey)){ e.preventDefault(); finish(true); return; }
  }
  function onBlur(){ setTimeout(()=>{ if (cur) finish(true); }, 0); }
  function finish(commit){
    const c=cur; if (!c) return; cur=null;
    const node=c.box||c.el;
    node.removeEventListener('keydown', onKey); node.removeEventListener('blur', onBlur);
    let val = c.box ? c.box.value : c.el.innerText.replace(/ /g,' ');
    c.box?.remove();
    c.el.contentEditable='false'; c.el.classList.remove('editing');
    if (!commit || St.src!==c.orig){ Render.draw(); return; }
    if (!c.multi) val=val.replace(/\s*\n\s*/g,' ');
    val=val.replace(/\s+$/,'');
    if (c.mode==='plain') val=escPlain(val);
    if (c.multi) val=val.replace(/\n/g, '\n'+c.indent);
    const plainSame = c.mode==='plain' && val===c.text;
    if (val===c.text || plainSame || (!val.trim() && !c.text.trim())){ Render.draw(); refocus(c.s); return; }
    applyOp({src:Model.replace(St.src, c.s, c.e, val), flash:[c.s, c.s+val.length]}, {keepSel:true});
    refocus(c.s);
  }
  function refocus(s){ requestAnimationFrame(()=>$('slide').querySelector(`.ed[data-es="${s}"]`)?.focus({preventScroll:true})); }
  const slide=$('slide');
  slide.addEventListener('dblclick', e=>{ if (e.target.closest('.bobj')) return; const el=e.target.closest('.ed'); if (el){ e.preventDefault(); start(el); } });
  slide.addEventListener('keydown', e=>{
    const el=e.target.closest('.ed'); if (!el || cur || e.defaultPrevented || !el.isConnected) return;
    if (e.key==='Enter' || e.key==='F2'){ e.preventDefault(); start(el); }
  });
  return {start, finish, active:()=>!!cur, escPlain};
})();

/* ---------- la barra ---------- */
(()=>{
  const where = () => ({fromCode: St.lastPane==='src'});
  const run = (res, msg) => { if (applyOp(res)){ if (msg) toast(msg); return true; } toast('Nessun frame dove inserire'); return false; };
  $('r-frame').onclick=()=>{ applyOp(FrameOps.add(St.doc, St.doc.frames.length ? St.cur : -1)); toast('Nuovo frame'); };
  $('r-title').onclick=()=>{
    const f=St.doc.frames[St.cur]; if (!f){ toast('Nessun frame'); return; }
    if (f.node.kind==='maketitle'){ toast('Il frontespizio non ha un titolo di frame'); return; }
    if (!f.titleRange) applyOp(Ins.title(St.doc, St.cur));
    const el=$('slide').querySelector('.ft-t.ed'); if (el) TextEdit.start(el);
  };
  $('r-list').onclick=()=>run(Ins.insert(St.doc, 'list', where()), 'Elenco inserito');
  $('r-cols').onclick=()=>run(Ins.insert(St.doc, 'cols', where()), 'Colonne inserite');
  $('r-img').onclick=()=>run(Ins.insert(St.doc, 'image', where()), 'Immagine inserita: scrivi il nome del file nel codice');
  /* menu Blocco, con l'anteprima colorata di ogni voce */
  const menu=$('blockmenu'), btn=$('r-block');
  const close=()=>{ menu.hidden=true; btn.setAttribute('aria-expanded','false'); };
  btn.onclick=()=>{
    if (!menu.hidden){ close(); return; }
    const r=btn.getBoundingClientRect(), pr=$('right').getBoundingClientRect();
    menu.style.left=(r.left-pr.left)+'px'; menu.style.top=(r.bottom-pr.top+6)+'px';
    menu.hidden=false; btn.setAttribute('aria-expanded','true'); menu.querySelector('[role=menuitem]').focus();
  };
  menu.addEventListener('keydown', e=>{
    const items=[...menu.querySelectorAll('[role=menuitem]')]; const k=items.indexOf(document.activeElement);
    if (e.key==='ArrowDown'||e.key==='ArrowUp'){ e.preventDefault(); items[(k+(e.key==='ArrowDown'?1:items.length-1))%items.length].focus(); }
    if (e.key==='Escape'){ e.preventDefault(); close(); btn.focus(); }
  });
  document.addEventListener('pointerdown', e=>{ if (!menu.hidden && !menu.contains(e.target) && !btn.contains(e.target)) close(); });
  /* chi ha usato la slide o la barra per ultimo: si inserisce nel frame corrente, non al cursore del codice */
  $('stage').addEventListener('pointerdown', ()=>{ St.lastPane='view'; });
  $('frames').addEventListener('pointerdown', ()=>{ St.lastPane='view'; });
})();

/* ---------- pannello delle proprietà (di vetro) ---------- */
const Props = (()=>{
  const box=$('props');
  let sig='';
  function show(v){
    box.hidden=!v; const b=$('b-props'); b.classList.toggle('on', v); b.setAttribute('aria-pressed', String(v));
    store.set('bm-props', v?'1':''); if (v) render(); fireLayout();
    if (typeof narrow==='function') narrow();
  }
  $('b-props').onclick=()=>show(box.hidden);
  function render(){
    if (box.hidden || !St.doc) return;
    const doc=St.doc; const f=doc.frames[St.cur];
    const bh = typeof BlockProps!=='undefined' ? BlockProps.html(doc) : '';
    if (!f){ box.innerHTML=head('Proprietà')+'<p class="pnote">Nessun frame.</p>'+bh; sig=''; return; }
    if (f.node.kind==='maketitle'){ box.innerHTML=head(`Frame ${St.cur+1}`)+'<p class="pnote">\\maketitle fuori da un frame: non ha opzioni.</p>'+bh; sig=''; return; }
    const cols=Opts.columns(f);
    const s2=St.cur+'|'+cols.map(c=>c.cols.length).join(',')+'|'+bh;
    const def = doc.cls.opts.t ? 't' : 'c';
    const va = f.opts.t ? 't' : f.opts.b ? 'b' : f.opts.c ? 'c' : def;
    /* durante il trascinamento di un cursore non si ricostruisce il pannello: si aggiornano solo i valori */
    if (s2===sig && box.contains(document.activeElement)){ sync(f, cols, va); return; }
    sig=s2;
    let h=head(`Frame ${St.cur+1}`);
    h+='<div class="sub">Opzioni del frame</div><div class="pr chks">'+
      [['fragile','fragile','per verbatim e codice'],['plain','plain','senza intestazione né piè di pagina'],['allowframebreaks','allowframebreaks','divide il frame se è troppo lungo']]
        .map(([k,l,d])=>`<label class="fld chk" title="${d}"><input type="checkbox" data-opt="${k}"${f.opts[k]?' checked':''}> <code>${l}</code></label>`).join('')+'</div>';
    h+='<div class="sub">Allineamento verticale</div><div class="seg" role="group" aria-label="Allineamento verticale del frame">'+
      [['t','Alto'],['c','Centro'],['b','Basso']].map(([v,l])=>`<button type="button" data-va="${v}" aria-pressed="${va===v}" title="[${v}]">${l}</button>`).join('')+'</div>';
    cols.forEach((C, ci)=>{
      const pl=C.node.args[0]&&C.node.args[0].t||''; const pv=/\bT\b/.test(pl)?'T':/\bt\b/.test(pl)?'t':/\bb\b/.test(pl)?'b':'c';
      h+=`<div class="sub">Colonne${cols.length>1?' '+(ci+1):''}</div><div class="seg" role="group" aria-label="Allineamento delle colonne">`+
        [['T','Prima riga','le prime righe allineate [T]'],['t','Alto','[t]'],['c','Centro','[c]'],['b','Basso','[b]']].map(([v,l,d])=>`<button type="button" data-ci="${ci}" data-pl="${v}" aria-pressed="${pv===v}" title="${d}">${l}</button>`).join('')+'</div>';
      h+='<div class="pr cw">';
      C.cols.forEach((col,k)=>{
        const w=Opts.widthOf(col);
        if (w && w.frac!==undefined) h+=`<label class="cwl" for="cw-${ci}-${k}">Colonna ${k+1}</label><input type="range" id="cw-${ci}-${k}" data-ci="${ci}" data-k="${k}" min="0.05" max="1" step="0.01" value="${w.frac}"><input type="number" data-ci="${ci}" data-k="${k}" min="0.05" max="1" step="0.01" value="${w.frac}" aria-label="Larghezza della colonna ${k+1} in frazioni di ${esc(w.unit)}"><span class="unit">${esc(w.unit)}</span>`;
        else h+=`<span class="cwl">Colonna ${k+1}</span><span class="pnote" style="grid-column:2/-1">${w?esc(w.raw):'senza larghezza'}</span>`;
      });
      const sum=C.cols.reduce((a,c)=>{ const w=Opts.widthOf(c); return a+(w&&w.frac||0); }, 0);
      h+=`</div><p class="pnote" data-sum="${ci}">${sum>1.001?'⚠ ':''}Somma: ${sum.toFixed(2)}${sum>1.001?' (più della larghezza del testo)':''}</p>`;
    });
    if (!cols.length) h+='<p class="pnote">Nessun ambiente columns in questo frame: inseriscilo con «Colonne».</p>';
    box.innerHTML=h+bh;
  }
  function sync(f, cols, va){
    box.querySelectorAll('[data-opt]').forEach(c=>{ c.checked=!!f.opts[c.dataset.opt]; });
    box.querySelectorAll('[data-va]').forEach(b=>b.setAttribute('aria-pressed', String(b.dataset.va===va)));
    box.querySelectorAll('input[data-k]').forEach(inp=>{ if (inp===document.activeElement) return; const col=cols[+inp.dataset.ci]?.cols[+inp.dataset.k]; const w=col&&Opts.widthOf(col); if (w && w.frac!==undefined) inp.value=w.frac; });
    cols.forEach((C,ci)=>{ const p=box.querySelector(`[data-sum="${ci}"]`); if (!p) return; const sum=C.cols.reduce((a,c)=>{ const w=Opts.widthOf(c); return a+(w&&w.frac||0); }, 0); p.textContent=`${sum>1.001?'⚠ ':''}Somma: ${sum.toFixed(2)}${sum>1.001?' (più della larghezza del testo)':''}`; });
  }
  const head = t => `<h3><span>${esc(t)}</span><button class="pmin" id="props-x" title="Chiudi le proprietà" aria-label="Chiudi le proprietà">×</button></h3>`;
  box.addEventListener('click', e=>{
    if (e.target.closest('#props-x')){ show(false); $('b-props').focus(); return; }
    if (typeof BlockProps!=='undefined' && BlockProps.onClick(e)) return;
    const va=e.target.closest('[data-va]'); if (va){ applyOp(Opts.valign(St.doc, St.cur, va.dataset.va)); return; }
    const pl=e.target.closest('[data-pl]'); if (pl){ applyOp(Opts.placement(St.doc, St.cur, +pl.dataset.ci, pl.dataset.pl)); return; }
  });
  box.addEventListener('change', e=>{ if (typeof BlockProps!=='undefined' && BlockProps.onChange(e)) return; const c=e.target.closest('[data-opt]'); if (c) applyOp(Opts.toggle(St.doc, St.cur, c.dataset.opt, c.checked)); });
  box.addEventListener('input', e=>{
    const inp=e.target.closest('input[data-k]'); if (!inp) return;
    const v=parseFloat(inp.value); if (!(v>0)) return;
    const twin=box.querySelector(`input[data-ci="${inp.dataset.ci}"][data-k="${inp.dataset.k}"]:not([type="${inp.type}"])`); if (twin) twin.value=v;
    applyOp(Opts.width(St.doc, St.cur, +inp.dataset.ci, +inp.dataset.k, v), {coalesce:true});
  });
  /* telefono: il pannello è un foglio che sale dal basso; la maniglia ne cambia l'altezza */
  (()=>{ let y0=null, h0=0;
    box.addEventListener('pointerdown', e=>{ if (!PHONE.matches || e.offsetY>24 || e.target!==box) return; y0=e.clientY; h0=box.offsetHeight; box.setPointerCapture(e.pointerId); });
    box.addEventListener('pointermove', e=>{ if (y0===null) return; const h=clamp(h0+(y0-e.clientY), 120, $('right').clientHeight-40); box.style.setProperty('--sheet-h', h+'px'); });
    box.addEventListener('pointerup', ()=>{ y0=null; });
  })();
  onSource(({from})=>{ if (from!=='flash') render(); });
  Frames.onFrame(render);
  /* banco stretto: sotto i 640 px (più le proprietà, se aperte) il pannello va sopra la slide */
  const right=$('right');
  const narrow=()=>{ if (PHONE.matches){ right.classList.remove('narrow'); return; } const w=right.clientWidth; right.classList.toggle('narrow', !box.hidden && w < 640+266); };
  if (window.ResizeObserver) new ResizeObserver(()=>{ narrow(); }).observe(right);
  onLayout(narrow);
  if (store.get('bm-props')==='1') show(true);
  return {show, render};
})();
