/* ============ OGGETTI INCORPORATI NELLA SLIDE: formule, tabelle, figure TikZ; selezione ============
   - formule: MathJax 4 in SVG, memorizzate per testo (MJ in 01-core.js)
   - tabelle: resa booktabs/siunitx adattata da Tavolo TableTeX (spec delle colonne, regole, \multicolumn, colonne S)
   - figure TikZ: l'interprete di Tavolo TikZ gira in un iframe nascosto (tikz.html) e rimanda l'SVG con postMessage;
     le figure si memorizzano per testo (preambolo compreso). Se l'interprete non risponde resta il riquadro «figura TikZ».
   Ogni oggetto nella slide si seleziona: contorno tratteggiato al passaggio, contorno --sel quando è selezionato,
   etichetta di vetro con «Apri in Tavolo …»; nel codice si evidenzia lo stesso tratto, e viceversa. */

/* ---------- tabelle ---------- */
const Table = (()=>{
  const RULE = /^\\(toprule|midrule|bottomrule|hline|cmidrule|cline|addlinespace|specialrule|morecmidrules|rowcolor|endhead|endfirsthead|endfoot|endlastfoot)\b/;
  /* parti di primo livello separate da sep (& o \\), senza entrare nelle graffe */
  function splitTop(t, sep){
    const out=[]; let d=0, p=0;
    for (let i=0;i<t.length;i++){
      const c=t[i];
      if (c==='%'){ const k=t.indexOf('\n',i); i = k<0 ? t.length : k; continue; }
      if (c==='\\'){ if (sep==='\\\\' && t[i+1]==='\\' && !d){ out.push(t.slice(p,i)); i+=2; if (t[i]==='*') i++; const m=/^\s*\[[^\]]*\]/.exec(t.slice(i)); if (m) i+=m[0].length; p=i; i--; continue; } i++; continue; }
      if (c==='{') d++; else if (c==='}') d--;
      else if (sep==='&' && c==='&' && !d){ out.push(t.slice(p,i)); p=i+1; }
    }
    out.push(t.slice(p)); return out;
  }
  function parseSpec(spec){
    const cols=[]; let i=0; let pendL=false;
    const grp = () => { while (spec[i]===' ') i++; if (spec[i]!=='{') return ''; const k=Scan.matchClose(spec,i); const v=spec.slice(i+1,k); i=k+1; return v; };
    while (i<spec.length){
      const c=spec[i++];
      if (c==='|'){ if (cols.length) cols[cols.length-1].br=true; else pendL=true; continue; }
      if (c==='@'||c==='!'||c==='>'||c==='<'){ grp(); continue; }
      if (c==='*'){ const n=parseInt(grp())||1; const inner=grp(); for (let k=0;k<n;k++) cols.push(...parseSpec(inner)); continue; }
      if ('lcr'.includes(c)){ cols.push({a:c}); }
      else if ('pmb'.includes(c)){ grp(); cols.push({a:'l', p:true}); }
      else if (c==='X'){ cols.push({a:'l', x:true}); }
      else if (c==='S'){ if (spec[i]==='['){ const k=Scan.matchClose(spec,i); i=k+1; } cols.push({a:'S'}); }
      else continue;
      if (pendL){ cols[cols.length-1].bl=true; pendL=false; }
    }
    return cols;
  }
  function siCell(t, doc){
    const s=t.trim();
    if (!s || /^\{.*\}$/s.test(s) || !/^[<>~]?[+-]?\d*([.,]\d+)?([eE][+-]?\d+)?(\s*(\\pm|\+-)\s*\d*([.,]\d+)?)?$/.test(s)) return {txt:TeX.group(s.replace(/^\{(.*)\}$/s,'$1'), doc), center:true};
    const m=/^([<>~]?[+-]?\d*)([.,]\d*)?(.*)$/.exec(s);
    return {i:m[1].replace(/^-/,'−'), f:((m[2]||'').replace('.',',')+(m[3]||'').replace(/\\pm|\+-/,' ± ')).replace(/([0-9])[eE]([+-]?\d+)/,'$1×10^$2')};
  }
  function html(text, doc){
    const loc = findTab(text); if (!loc) return null;
    const {env, specText, body} = loc;
    const cols = parseSpec(specText);
    const rows=[]; let pending=[];
    const parts = splitTop(body, '\\\\');
    parts.forEach((raw, ri)=>{
      let t=raw;
      /* regole e comandi in testa alla riga */
      for(;;){
        const tt=t.replace(/^(\s|%[^\n]*\n)*/,''); const m=RULE.exec(tt);
        if (!m){ t=tt; break; }
        let j=m[0].length; let range=null;
        if (m[1]==='cmidrule'){ const mm=/^\s*(\([^)]*\))?\s*\{(\d+)-(\d+)\}/.exec(tt.slice(j)); if (mm){ range=[+mm[2],+mm[3]]; j+=mm[0].length; } }
        else if (m[1]==='cline'){ const mm=/^\s*\{(\d+)-(\d+)\}/.exec(tt.slice(j)); if (mm){ range=[+mm[1],+mm[2]]; j+=mm[0].length; } }
        else if (m[1]==='rowcolor'){ const mm=/^\s*(\[[^\]]*\])?\s*\{[^}]*\}/.exec(tt.slice(j)); if (mm) j+=mm[0].length; }
        else { const mm=/^\s*(\[[^\]]*\]|\{[^}]*\}\{[^}]*\}\{[^}]*\})?/.exec(tt.slice(j)); if (mm) j+=mm[0].length; }
        if (/rule|hline|cline/.test(m[1])) pending.push({k:m[1], range});
        t=tt.slice(j);
      }
      if (!t.trim() && ri===parts.length-1){ if (pending.length && rows.length) rows[rows.length-1].after=pending; return; }
      if (!t.trim() && !pending.length) return;
      rows.push({cells:splitTop(t,'&'), before:pending}); pending=[];
    });
    const ncol = Math.max(cols.length, ...rows.map(r=>r.cells.length));
    const rcls = rs => rs.map(r=>r.k==='toprule'||r.k==='bottomrule' ? 'heavy' : r.k==='midrule'||r.k==='hline' ? 'mid' : r.range ? '' : '').filter(Boolean)[0]||'';
    let h='<table class="tab">';
    rows.forEach((r, ri)=>{
      const top=rcls(r.before), bot=r.after?rcls(r.after):'';
      const partial = r.before.filter(x=>x.range);
      h+=`<tr class="${top?'t-'+top:''} ${bot?'b-'+bot:''}">`;
      let c=0;
      for (const cell of r.cells){
        const ct=cell.trim(); let span=1, al=(cols[c]||{a:'l'}).a, inner=ct;
        const mc=/^\\multicolumn\s*\{(\d+)\}\s*\{([^}]*)\}\s*\{/.exec(ct);
        if (mc){ span=+mc[1]; const sp=parseSpec(mc[2]); al=sp[0]?sp[0].a:'c'; const k=Scan.matchClose(ct, mc[0].length-1); inner=ct.slice(mc[0].length, k<0?ct.length:k); }
        const col=cols[c]||{};
        const cmr = partial.some(x=>c+1>=x.range[0] && c+1<=x.range[1]) ? ' cmr' : '';
        const bord = (col.bl?' bl':'')+(cols[c+span-1]&&cols[c+span-1].br?' br':'');
        let content, cls='';
        if (al==='S' && !mc){ const s=siCell(inner, doc); if (s.center){ content=s.txt; cls='c'; } else { content=`<span class="si-i">${esc(s.i)}</span><span class="si-f">${s.f.includes('^') ? esc(s.f).replace(/\^(-?\d+)/,'<sup>$1</sup>') : esc(s.f)}</span>`; cls='si'; } }
        else { content=TeX.group(inner, doc); cls = al==='S' ? 'c' : al; }
        h+=`<td class="${cls}${cmr}${bord}${col.p?' par':''}"${span>1?` colspan="${span}"`:''}>${content}</td>`;
        c+=span;
      }
      for (;c<ncol;c++) h+='<td></td>';
      h+='</tr>';
    });
    h+='</table>';
    const cap=/\\caption\s*(?:\[[^\]]*\])?\s*\{/.exec(text);
    if (cap){ const k=Scan.matchClose(text, cap.index+cap[0].length-1); const ct=text.slice(cap.index+cap[0].length, k<0?text.length:k);
      const capHTML=`<div class="cap"><span class="cap-l">${TeX.lang(doc)==='it'?'Tabella':'Table'}:</span> ${TeX.group(ct, doc)}</div>`;
      h = text.indexOf('\\caption') < text.indexOf('\\begin{'+env) ? capHTML+h : h+capHTML; }
    return h;
  }
  /* la prima tabella nel testo, con la specifica delle colonne e il corpo */
  function findTab(text){
    const re=/\\begin\s*\{(tabular\*?|tabularx|tabulary|longtable\*?|NiceTabular\*?|NiceTabularX|tblr|longtblr|talltblr)\}/g; const m=re.exec(text); if (!m) return null;
    const env=m[1]; let p=m.index+m[0].length;
    const sk=()=>{ while (/\s/.test(text[p]||'')) p++; };
    const take=()=>{ sk(); if (text[p]==='['){ const k=Scan.matchClose(text,p); p=k+1; sk(); } if (text[p]!=='{') return ''; const k=Scan.matchClose(text,p); const v=text.slice(p+1,k); p=k+1; return v; };
    if (/\*|x|y|X$/.test(env) && !/^longtable$/.test(env)) take();   /* larghezza di tabular*, tabularx, tabulary */
    let specText = take();
    if (/tblr/.test(env)){ const cm=/colspec\s*=\s*\{([^}]*)\}/.exec(specText); specText = cm ? cm[1] : specText; }
    const e=text.indexOf('\\end{'+env+'}', p);
    return {env, specText, body:text.slice(p, e<0?text.length:e)};
  }
  return {html, parseSpec, splitTop};
})();

/* ---------- figure TikZ: l'interprete di Tavolo TikZ in un iframe nascosto ---------- */
const Tikz = (()=>{
  let frame=null, ready=false, failed=false, nextId=1;
  const queue=[], pending=new Map(), cache=new Map();
  function ensure(){
    if (frame) return;
    frame=document.createElement('iframe');
    frame.src='tikz.html'+VQ; frame.title='Interprete TikZ'; frame.tabIndex=-1; frame.setAttribute('aria-hidden','true');
    frame.style.cssText='position:fixed;left:-10000px;top:0;width:900px;height:700px;border:0;visibility:hidden;pointer-events:none';
    document.body.appendChild(frame);
    setTimeout(()=>{ if (!ready){ failed=true; for (const [,p] of pending) p.reject(new Error('interprete TikZ non disponibile')); pending.clear(); queue.length=0; } }, 20000);
  }
  window.addEventListener('message', e=>{
    if (!frame || e.source!==frame.contentWindow) return;
    const d=e.data; if (!d) return;
    if (d.type==='tikz:ready'){ ready=true; while (queue.length) frame.contentWindow.postMessage(queue.shift(), '*'); return; }
    if (d.type==='tikz:svg'){ const p=pending.get(d.id); if (!p) return; pending.delete(d.id); cache.set(p.key, d); if (cache.size>200) cache.delete(cache.keys().next().value); p.resolve(d); }
  });
  const preOf = doc => doc.pre ? doc.src.slice(doc.pre.s, doc.pre.e) : '';
  /* i dati (CSV) contano: si passano all'interprete e fanno parte della chiave */
  const dataOf = () => typeof Files!=='undefined' ? Files.allData() : {};
  const keyOf = (o, doc) => preOf(doc)+'\u0001'+o.tex+'\u0001'+Object.entries(dataOf()).map(([k,v])=>k+':'+v.length).join(',');
  function peek(o, doc){ return cache.get(keyOf(o, doc)) || null; }
  /* ---------- miniature salvate da Tavolo TikZ (ponte): per testo della figura, in bm-tikz-thumbs ----------
     Si mostrano subito, mentre l'interprete carica, e restano se l'interprete non risponde. */
  const TH_KEY='bm-tikz-thumbs', TH_MAX=30;
  const hash = t => { let h=5381; for (let i=0;i<t.length;i++) h=((h<<5)+h+t.charCodeAt(i))|0; return (h>>>0).toString(36)+':'+t.length; };
  let thumbs=null;
  const loadThumbs = () => { if (!thumbs){ try { thumbs=JSON.parse(store.get(TH_KEY)||'{}')||{}; } catch(e){ thumbs={}; } } return thumbs; };
  function remember(tex, svg){
    if (!svg || svg.length>250000) return;
    svg=svg.replace(/<script[\s\S]*?<\/script>/gi,'').replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi,'').replace(/\son\w+\s*=\s*("[^"]*"|'[^']*')/gi,'');
    /* l'SVG di TikZ è in punti: qui la slide va a 40 px per cm */
    const px = v => (parseFloat(v)*40/28.4528).toFixed(1);
    svg=svg.replace(/^<svg([^>]*)\swidth="([\d.]+)pt"\s+height="([\d.]+)pt"/, (m,a,w,h)=>`<svg${a} width="${px(w)}" height="${px(h)}"`).replace(/<svg /, '<svg overflow="visible" ');
    const T=loadThumbs(); const k=hash(tex.trim()); delete T[k]; T[k]={svg, at:Date.now()};
    const keys=Object.keys(T); if (keys.length>TH_MAX) keys.sort((a,b)=>T[a].at-T[b].at).slice(0, keys.length-TH_MAX).forEach(x=>delete T[x]);
    try { store.set(TH_KEY, JSON.stringify(T)); } catch(e){}
  }
  function saved(o){ const T=loadThumbs(); const x=T[hash(o.tex.trim())]; return x ? {svg:x.svg, saved:true, warns:[]} : null; }
  function get(o, doc){
    const key=keyOf(o, doc);
    if (cache.has(key)) return Promise.resolve(cache.get(key));
    for (const p of pending.values()) if (p.key===key) return p.promise;
    if (failed) return Promise.reject(new Error('interprete TikZ non disponibile'));
    ensure();
    const id=nextId++; const pre=preOf(doc);
    const msg={type:'tikz:render', id, src:pre+'\n'+o.tex, at:pre.length+1, data:dataOf()};
    let resolve, reject; const promise=new Promise((a,b)=>{ resolve=a; reject=b; });
    pending.set(id, {key, resolve, reject, promise});
    if (ready) frame.contentWindow.postMessage(msg, '*'); else queue.push(msg);
    return promise;
  }
  return {get, peek, ensure, remember, saved, ready:()=>ready};
})();

/* ---------- riempimento dei segnaposto ---------- */
const Embed = (()=>{
  const ENV_WHOLE = /^(align|gather|multline|flalign|alignat|eqnarray)\*?$/;
  function mathOf(o){
    if (ENV_WHOLE.test(o.name)) return {tex:o.text, display:true};
    return {tex:o.tex, display:o.display};
  }
  function tikzBox(r){
    if (!r || !r.svg) return `<span class="tikz-ph"><b>figura TikZ</b>${r && r.warns && r.warns.length ? `<small>${esc(r.warns[0])}</small>` : ''}</span>`;
    return r.svg;
  }
  /* contenuto iniziale (subito, se è già in memoria) */
  function placeholder(o, ctx){
    if (o.kind==='formula'){ const m=mathOf(o); const c=MJ.peek(m.tex, m.display); return c!==null ? c : `<span class="m-wait">${esc(m.tex)}</span>`; }
    if (o.kind==='tabella'){ return Table.html(o.tex, ctx.doc) || `<span class="tikz-ph"><b>tabella</b></span>`; }
    if (o.kind==='tikz'){
      const r=Tikz.peek(o, ctx.doc); if (r) return tikzBox(r);
      /* intanto la miniatura salvata da Tavolo TikZ, se c'è (con il segno «wait»: arriverà quella dell'interprete) */
      const sv=Tikz.saved(o); if (sv) return `<span class="wait tz-saved">${sv.svg}</span>`;
      return `<span class="tikz-ph wait"><b>figura TikZ</b><small>${esc(Model.LABEL[o.sub]||'')}</small></span>`;
    }
    return '';
  }
  /* completa i segnaposto di el (formule, figure, formule nel testo); scarta i risultati se el nel frattempo è cambiato */
  function fill(el, doc, fi){
    const f=doc.frames[fi]; if (!f) return;
    const stamp = el.dataset.stamp = String((+el.dataset.stamp||0)+1);
    const alive = () => el.dataset.stamp===stamp;
    el.querySelectorAll('.bobj').forEach(b=>{
      const o=f.objects[+b.dataset.k]; if (!o) return;
      if (o.kind==='formula' && b.querySelector('.m-wait')){ const m=mathOf(o); MJ.svg(m.tex, m.display).then(s=>{ if (alive()) b.innerHTML=s; }); }
      if (o.kind==='tikz' && b.querySelector('.wait')) Tikz.get(o, doc).then(r=>{ if (alive()){ b.innerHTML = r && r.svg ? tikzBox(r) : tikzBox(Tikz.saved(o) || r); if (el.id==='slide') Select.place(); } }, ()=>{ if (alive()) b.innerHTML=tikzBox(Tikz.saved(o)); });
    });
    el.querySelectorAll('.m[data-tex]').forEach(s=>{ const tex=s.dataset.tex, d=s.classList.contains('md'); const c=MJ.peek(tex, d); if (c!==null) s.innerHTML=c; else MJ.svg(tex, d).then(x=>{ if (alive()) s.innerHTML=x; }); });
  }
  return {placeholder, fill, mathOf};
})();

/* ---------- selezione: un oggetto della slide ↔ il suo tratto nel codice ----------
   St.sel = {frame, k}: l'oggetto k del frame (resta valido anche se il testo prima cambia) */
const Select = (()=>{
  const APPN = {tikz:'TikZ', mathtex:'MathTeX', tabletex:'TableTeX'};
  const cur = () => { const s=St.sel; if (!s || !St.doc) return null; const f=St.doc.frames[s.frame]; return f ? f.objects[s.k]||null : null; };
  /* il tratto del codice da evidenziare: le righe intere dell'oggetto */
  function markOf(o){
    const src=St.src; const a=src.lastIndexOf('\n', o.s-1)+1; let b=src.indexOf('\n', o.e); if (b<0) b=src.length;
    return o.kind==='formula' && !o.display ? [o.s, o.e] : [a, b];
  }
  function set(sel, {scroll=true}={}){
    St.sel=sel; const o=cur();
    St.mark = o ? markOf(o) : null;
    updateHL();
    if (o && scroll) scrollEdTo(o.s, true);
    restore();
  }
  /* rimette contorno ed etichetta dopo ogni ridisegno */
  function restore(){
    const slide=$('slide');
    slide.querySelectorAll('.bobj.on').forEach(b=>b.classList.remove('on'));
    $('objtag')?.remove();
    const o=cur();
    if (!o || St.sel.frame!==St.cur){ if (St.mark && !o){ St.mark=null; updateHL(); } return; }
    const b=slide.querySelector(`.bobj[data-k="${St.sel.k}"]`); if (!b) return;
    b.classList.add('on');
    /* l'etichetta sta nel banco, fuori dalla slide (che taglia quello che sporge), sopra l'oggetto */
    const tag=document.createElement('div'); tag.id='objtag'; tag.className='glass';
    tag.innerHTML=`<span>${esc(o.label)}</span><button type="button" class="objopen" title="Apri in Tavolo ${APPN[o.app]} (doppio clic sull'oggetto)">Apri in Tavolo ${APPN[o.app]} ↗</button>`;
    $('stage').appendChild(tag);
    tag.querySelector('.objopen').onclick=e=>{ e.stopPropagation(); open(o); };
    St.mark = markOf(o);
    place();
    if (typeof PdfView!=='undefined') PdfView.placeBoxes();
  }
  function place(){
    const tag=$('objtag'); const b=$('slide').querySelector('.bobj.on'); if (!tag || !b) return;
    const pdf = St.view==='pdf' && typeof PdfView!=='undefined';
    const r = pdf ? PdfView.objRect(cur()) : b.getBoundingClientRect();
    tag.hidden = !r; if (!r) return;
    const st=$('stage'), sr=st.getBoundingClientRect();
    let top=r.top-sr.top+st.scrollTop-tag.offsetHeight-8;
    if (top<st.scrollTop+2) top=r.bottom-sr.top+st.scrollTop+8;
    const left=clamp(r.left-sr.left+st.scrollLeft-4, st.scrollLeft+2, st.scrollLeft+st.clientWidth-tag.offsetWidth-2);
    tag.style.left=left+'px'; tag.style.top=top+'px';
  }
  onLayout(()=>requestAnimationFrame(place));
  $('stage').addEventListener('scroll', place);
  function open(o){
    if (typeof Ponte!=='undefined') Ponte.open(o);
    else toast(`Apertura in Tavolo ${APPN[o.app]} non ancora disponibile`);
  }
  const slide=$('slide');
  slide.addEventListener('click', e=>{
    const b=e.target.closest('.bobj');
    if (b) set({frame:St.cur, k:+b.dataset.k});
    else if (St.sel) set(null);
  });
  slide.addEventListener('dblclick', e=>{ const b=e.target.closest('.bobj'); if (!b) return; set({frame:St.cur, k:+b.dataset.k}); const o=cur(); if (o) open(o); });
  slide.addEventListener('keydown', e=>{
    const b=e.target.closest('.bobj'); if (!b) return;
    if (e.key==='Enter' || e.key===' '){ e.preventDefault(); const k=+b.dataset.k; if (St.sel && St.sel.frame===St.cur && St.sel.k===k){ const o=cur(); if (o) open(o); } else { set({frame:St.cur, k}); slide.querySelector(`.bobj[data-k="${k}"]`)?.focus(); } }
    if (e.key==='Escape' && St.sel){ set(null); }
  });
  /* il cursore nel codice seleziona l'oggetto che lo contiene */
  function follow(){
    const p=ed.selectionStart; const o=Model.objectAt(St.doc, p);
    if (o){ const f=St.doc.frames[o.frame]; const k=f.objects.indexOf(o); if (!St.sel || St.sel.frame!==o.frame || St.sel.k!==k) set({frame:o.frame, k}, {scroll:false}); }
    else if (St.sel) set(null, {scroll:false});
  }
  return {set, restore, follow, cur, open, place};
})();
