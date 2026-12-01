/* ============ PANNELLO «INSERISCI NEL FRAME» ============
   Tre schede (Figure TikZ · Formule · Tabelle) con quello che gli altri editor hanno salvato in questo browser e con
   gli oggetti degli altri frame della presentazione. Chiavi lette (verificate negli altri editor):
     tz-src   il file di Tavolo TikZ (anche con più figure; da qui anche le righe \usetikzlibrary)
     tl-src   la formula di Tavolo MathTeX;   tl-doc  {name, gaps, fs}: le formule del file aperto in MathTeX
     tt-src   la tabella di Tavolo TableTeX;  tt-doc  {name, gaps, items}: le tabelle del file aperto in TableTeX
   Si trascina un elemento sulla slide (dopo l'elemento su cui lo si lascia) oppure lo si inserisce con Invio, al
   cursore del codice o in fondo al frame. Si aggiungono al preambolo i pacchetti che mancano (tikz, pgfplots con
   \pgfplotsset{compat=…}, booktabs, siunitx, amsmath, tikz-cd, circuitikz, tikz-uml…) e lo si dice.
   «Nuova … in Tavolo …» inserisce un oggetto vuoto e lo apre subito nell'altro editor, con il ponte attivo.
   Il pannello si aggiorna da solo quando un altro editor salva (evento storage, anche dentro lo Studio). */
const Insert = (()=>{
  const KINDS = {tikz:{label:'Figure TikZ', short:'Figure', one:'figura', app:'TikZ'}, formula:{label:'Formule', short:'Formule', one:'formula', app:'MathTeX'}, tabella:{label:'Tabelle', short:'Tabelle', one:'tabella', app:'TableTeX'}};
  const TIKZ_RE = /\\begin\s*\{(tikzpicture|tikzcd|circuitikz)\}/g;
  const TAB_RE = /\\begin\s*\{(table\*?|tabular\*?|tabularx|tabulary|longtable\*?|NiceTabular\*?|NiceTabularX|tblr|longtblr|talltblr)\}/g;
  const read = k => { const v=store.get(k); return v && v.trim() ? v : null; };
  const readJSON = k => { try { return JSON.parse(store.get(k)||'null'); } catch(e){ return null; } };
  /* ambienti di primo livello del testo (fuori dai commenti), con il loro testo */
  function envs(text, re){
    const out=[]; re.lastIndex=0; let m;
    while ((m=re.exec(text))){
      const ls=text.lastIndexOf('\n', m.index-1)+1; if (/(^|[^\\])%/.test(text.slice(ls, m.index))) continue;
      const f=Scan.findEnd(text, m.index+m[0].length, m[1]); if (!f) continue;
      out.push(text.slice(m.index, f.e)); re.lastIndex=f.e;
    }
    return out;
  }
  /* togli il rientro comune, così lo si può rimettere con quello del frame */
  function dedent(t){
    const lines=t.replace(/\s+$/,'').split('\n');
    const ind=Math.min(...lines.slice(1).filter(l=>l.trim()).map(l=>/^[ \t]*/.exec(l)[0].length), Infinity);
    return [lines[0].trimStart(), ...lines.slice(1).map(l=>l.slice(Math.min(isFinite(ind)?ind:0, /^[ \t]*/.exec(l)[0].length)))].join('\n');
  }
  /* una formula salvata: se non ha delimitatori va in display, tra \[ e \] */
  function asFormula(t){
    t=t.trim(); if (!t) return null;
    if (/^(\\\[|\$\$|\\\(|\$|\\begin\s*\{)/.test(t)) return t;
    return '\\[ '+t+' \\]';
  }
  /* ---------- l'elenco: dagli altri editor e dagli altri frame ---------- */
  function items(doc){
    const out={tikz:[], formula:[], tabella:[]};
    const add=(kind, tex, from, extra={})=>{ if (tex && !out[kind].some(x=>x.tex===tex)) out[kind].push({kind, tex, from, id:kind+out[kind].length, ...extra}); };
    const tz=read('tz-src');
    if (tz){ const libs=[...tz.matchAll(/\\usetikzlibrary\s*\{([^}]*)\}/g)].flatMap(m=>m[1].split(',').map(x=>x.trim()).filter(Boolean));
      envs(tz, TIKZ_RE).forEach((t,k,a)=>add('tikz', dedent(t), a.length>1 ? `Tavolo TikZ · figura ${k+1}` : 'Tavolo TikZ', {libs})); }
    const tl=read('tl-src'); if (tl) add('formula', asFormula(tl), 'Tavolo MathTeX');
    const tld=readJSON('tl-doc'); if (tld && Array.isArray(tld.fs)) tld.fs.forEach((f,k)=>add('formula', asFormula(String(f)), `MathTeX · ${tld.name||'documento'} · ${k+1}`));
    const tt=read('tt-src'); if (tt){ const t=envs(tt, TAB_RE); (t.length ? t : []).forEach((x,k,a)=>add('tabella', dedent(x), a.length>1 ? `Tavolo TableTeX · ${k+1}` : 'Tavolo TableTeX')); }
    const ttd=readJSON('tt-doc'); if (ttd && Array.isArray(ttd.items)) ttd.items.forEach((x,k)=>add('tabella', dedent(String(x)), `TableTeX · ${ttd.name||'documento'} · ${k+1}`));
    /* gli oggetti degli altri frame (le formule in display) */
    for (const o of doc.objects){
      if (o.frame===St.cur || (o.kind==='formula' && !o.display)) continue;
      const f=doc.frames[o.frame]; const tex = o.kind==='formula' ? doc.src.slice(o.s, o.e) : o.text;
      add(o.kind, dedent(tex), `frame ${o.frame+1}${f.title?' · '+Model.plain(f.title):''}`, {libs:[]});
    }
    return out;
  }
  /* ---------- pacchetti che servono ---------- */
  function needs(item){
    const t=item.tex; const p=[];
    if (item.kind==='tikz'){
      p.push('tikz');
      if (/\\begin\{(axis|semilogxaxis|semilogyaxis|loglogaxis|polaraxis)\}|\\addplot/.test(t)) p.push('pgfplots');
      if (/\\begin\{tikzcd\}/.test(t)) p.push('tikz-cd');
      if (/\\begin\{circuitikz\}|\bto\s*\[(R|C|L|V|I|battery|lamp|D|short)\b/.test(t)) p.push('circuitikz');
      if (/\\uml(class|note|assoc|inherit|actor|usecase|state)|\\begin\{umlseqdiag\}/.test(t)) p.push('tikz-uml');
    }
    if (item.kind==='formula') p.push('amsmath');
    if (item.kind==='tabella'){
      if (/\\(toprule|midrule|bottomrule|cmidrule|addlinespace)/.test(t)) p.push('booktabs');
      if (/\\(num|SI|si|qty|unit|ang)\b|\{[^}]*\bS(\[|[^a-zA-Z])/.test(t) || /\\begin\{tabular\}\s*\{[^}]*S/.test(t)) p.push('siunitx');
      if (/\\begin\{tabularx\}/.test(t)) p.push('tabularx');
      if (/\\begin\{longtable/.test(t)) p.push('longtable');
      if (/\\multirow/.test(t)) p.push('multirow');
      if (/\\makecell/.test(t)) p.push('makecell');
      if (/\\(rowcolor|cellcolor|rowcolors)/.test(t)) p.push('colortbl');
      if (/\\(begin\{(NiceTabular|tblr))/.test(t)) p.push(/NiceTabular/.test(t) ? 'nicematrix' : 'tabularray');
      if (/\$/.test(t)) p.push('amsmath');
    }
    return [...new Set(p)];
  }
  /* righe del preambolo che mancano; restituisce le modifiche e i nomi aggiunti */
  function preambleEdits(doc, item){
    if (!doc.pre) return {edits:[], added:[]};
    const have=new Set(doc.packages.map(p=>p.name));
    if (have.has('pgfplots')) have.add('tikz');            /* pgfplots carica tikz */
    if (have.has('circuitikz')) have.add('tikz');
    const want=needs(item).filter(p=>!have.has(p) && !(p==='tikz' && needs(item).includes('pgfplots')));
    const lines=[]; const added=[];
    for (const p of want){ lines.push(`\\usepackage{${p}}`); added.push(p); if (p==='pgfplots' && !/\\pgfplotsset\s*\{[^}]*compat/.test(doc.src)) lines.push('\\pgfplotsset{compat=1.18}'); }
    if (have.has('pgfplots') && needs(item).includes('pgfplots') && !/\\pgfplotsset\s*\{[^}]*compat/.test(doc.src)) lines.push('\\pgfplotsset{compat=1.18}');
    /* librerie TikZ della figura che il documento non carica */
    const docLibs=new Set([...doc.src.matchAll(/\\usetikzlibrary\s*\{([^}]*)\}/g)].flatMap(m=>m[1].split(',').map(x=>x.trim())));
    const libs=(item.libs||[]).filter(l=>!docLibs.has(l));
    if (libs.length){ lines.push(`\\usetikzlibrary{${libs.join(',')}}`); added.push('librerie '+libs.join(', ')); }
    if (!lines.length) return {edits:[], added:[]};
    const src=doc.src; const last=[...doc.packages].pop();
    let pos;
    if (last) pos=Model.lineEnd(src, last.node.e)+1;
    else if (doc.cls.node) pos=Model.lineEnd(src, doc.cls.node.e)+1;
    else pos=Model.lineStart(src, doc.pre.e);
    pos=Math.min(pos, src.length);
    return {edits:[{s:pos, e:pos, text:lines.join('\n')+'\n'}], added};
  }
  /* ---------- inserire: al cursore o nel frame (o dopo un elemento, se lo si lascia lì) ---------- */
  function insert(doc, item, opts={}){
    let w;
    if (opts.after){
      const src=doc.src; const f=doc.frames[opts.cur ?? St.cur]; const n=opts.after;
      /* una voce di elenco arriva fino al \item dopo: conta la fine del suo testo */
      const end = n.type==='item' ? Model.trim(src, n.cs, n.ce)[1] : n.e;
      const le=Model.lineEnd(src, end);
      if (!f || le>=f.node.ce) w=Ins.where(doc, {...opts, sel:null});
      else w={fi:opts.cur ?? St.cur, pos:le+1, del:le+1, indent:Model.indentAt(src, n.s), pre:'', post:'\n'};
    } else w=Ins.where(doc, opts);
    if (!w) return null;
    const body=dedent(item.tex).split('\n').map((l,k)=>(l.trim() ? w.indent : (k===0?w.indent:''))+l).join('\n');
    const text=w.pre+body+w.post;
    const pe=preambleEdits(doc, item);
    const r=Blocks.multi(doc.src, [...pe.edits, {s:w.pos, e:w.del, text}]);
    let s0=w.pos+pe.edits.reduce((a,x)=>a+x.text.length-(x.e-x.s), 0);
    let out=r.src; const added=[...pe.added];
    /* una figura con & (tikz-cd, matrici) in un frame di beamer vuole [fragile] */
    if (item.kind==='tikz' && /&/.test(item.tex)){
      const d2=Model.build(out); const f2=d2.frames[w.fi];
      if (f2 && !f2.fragile){ const o=Opts.toggle(d2, w.fi, 'fragile', true); if (o){ s0+=o.src.length-out.length; out=o.src; added.push('[fragile] al frame'); } }
    }
    return {src:out, flash:[s0+w.pre.length, s0+w.pre.length+body.length], cur:w.fi, added, multi:true};
  }
  /* oggetto nuovo e vuoto, da aprire subito nell'altro editor */
  const BLANK = {tikz:'\\begin{tikzpicture}\n\\end{tikzpicture}', formula:'\\[  \\]', tabella:'\\begin{tabular}{ll}\n  A & B \\\\\n\\end{tabular}'};
  function newObject(doc, kind, opts={}){ return insert(doc, {kind, tex:BLANK[kind], libs:[]}, opts); }

  /* ---------- il pannello ---------- */
  const box=$('insert');
  let tab='tikz', list={tikz:[], formula:[], tabella:[]};
  function show(v, k=null){
    if (k) tab=k;
    box.hidden=!v;
    for (const b of document.querySelectorAll('[data-ins]')){ const on=v && b.dataset.ins===tab; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
    store.set('bm-insert', v ? tab : '');
    if (v) render();
    fireLayout();
  }
  function render(){
    if (box.hidden || !St.doc) return;
    list=items(St.doc);
    const L=list[tab]; const K=KINDS[tab];
    let h=`<div class="pane-h"><span>Inserisci nel frame</span><span class="sp"></span><button class="pmin" id="ins-x" title="Chiudi il pannello" aria-label="Chiudi il pannello «Inserisci»">×</button></div>`;
    h+='<div class="ins-tabs" role="tablist" aria-label="Che cosa inserire">'+Object.entries(KINDS).map(([k,x])=>`<button role="tab" type="button" class="ins-tab" data-tab="${k}" aria-selected="${k===tab}" tabindex="${k===tab?0:-1}" title="${x.label}">${x.short}<span class="tag">${list[k].length}</span></button>`).join('')+'</div>';
    /* dove andrà: al cursore del codice (se l'ultimo clic è stato lì) o in fondo al frame / dopo l'oggetto scelto */
    const where = St.lastPane==='src' ? 'al cursore del codice' : St.sel && St.sel.frame===St.cur ? `dopo l'oggetto scelto nel frame ${St.cur+1}` : `in fondo al frame ${St.cur+1}`;
    h+=`<p class="ins-where">Clic o Invio: ${where} · oppure trascina sulla slide</p>`;
    h+=`<div class="ins-list" role="tabpanel" aria-label="${K.label}">`;
    h+=`<button type="button" class="ins-new" data-new="${tab}">+ Nuova ${K.one} in Tavolo ${K.app}</button>`;
    if (!L.length) h+=`<p class="empty">Niente di salvato: le ${K.label.toLowerCase()} fatte in Tavolo ${K.app} compaiono qui.</p>`;
    L.forEach((it,k)=>{
      h+=`<button type="button" class="ins-it" data-k="${k}" draggable="true" title="Trascinalo sulla slide, oppure Invio per inserirlo" aria-label="${esc(K.one)} da ${esc(it.from)}: Invio per inserirla nel frame">`+
        `<span class="ins-pv slide-ink" data-k="${k}"></span><span class="ins-from">${esc(it.from)}</span></button>`;
    });
    h+='</div>';
    box.innerHTML=h;
    fillPreviews();
  }
  /* anteprime: le stesse rese della slide (interprete TikZ, MathJax, tabelle booktabs) */
  function fillPreviews(){
    const doc=St.doc; const L=list[tab];
    box.querySelectorAll('.ins-pv').forEach(pv=>{
      const it=L[+pv.dataset.k]; if (!it) return;
      if (it.kind==='tabella'){ pv.innerHTML=`<span class="slide mini-pv">${Table.html(it.tex, doc)||'<i>tabella</i>'}</span>`; pv.querySelectorAll('.m[data-tex]').forEach(s=>MJ.svg(s.dataset.tex).then(x=>{ s.innerHTML=x; })); return; }
      if (it.kind==='formula'){
        const m=/^\\\[([\s\S]*)\\\]$/.exec(it.tex.trim()) || /^\$\$([\s\S]*)\$\$$/.exec(it.tex.trim()) || /^\\begin\{(?:equation|displaymath)\*?\}([\s\S]*)\\end\{(?:equation|displaymath)\*?\}$/.exec(it.tex.trim());
        const tex = m ? m[1] : it.tex; pv.innerHTML=`<code>${esc(tex.slice(0,80))}</code>`;
        MJ.svg(tex, true).then(x=>{ if (pv.isConnected) pv.innerHTML=x; }); return;
      }
      const o={tex:it.tex}; const r=Tikz.peek(o, doc);
      if (r && r.svg){ pv.innerHTML=r.svg; return; }
      pv.innerHTML='<span class="tikz-ph wait"><b>figura TikZ</b></span>';
      Tikz.get(o, doc).then(x=>{ if (pv.isConnected) pv.innerHTML = x && x.svg ? x.svg : '<span class="tikz-ph"><b>figura TikZ</b></span>'; }, ()=>{});
    });
  }
  function done(res, it){
    if (!applyOp(res)){ toast('Nessun frame dove inserire'); return false; }
    toast(`${it.kind==='tikz'?'Figura':it.kind==='formula'?'Formula':'Tabella'} inserita`+(res.added.length ? ' · aggiunti al preambolo: '+res.added.join(', ') : ''), 3200);
    return true;
  }
  function insertAt(k, opts={}){
    const it=list[tab][k]; if (!it) return;
    done(insert(St.doc, it, {fromCode: St.lastPane==='src', ...opts}), it);
  }
  box.addEventListener('click', e=>{
    if (e.target.closest('#ins-x')){ show(false); return; }
    const t=e.target.closest('.ins-tab'); if (t){ tab=t.dataset.tab; show(true); box.querySelector(`.ins-tab[data-tab="${tab}"]`)?.focus(); return; }
    const n=e.target.closest('.ins-new'); if (n){ openNew(n.dataset.new); return; }
    const it=e.target.closest('.ins-it'); if (it) insertAt(+it.dataset.k);
  });
  box.addEventListener('keydown', e=>{
    const t=e.target.closest('.ins-tab');
    if (t && (e.key==='ArrowLeft'||e.key==='ArrowRight')){ const ks=Object.keys(KINDS); tab=ks[(ks.indexOf(tab)+(e.key==='ArrowRight'?1:ks.length-1))%ks.length]; show(true); box.querySelector(`.ins-tab[data-tab="${tab}"]`)?.focus(); e.preventDefault(); }
  });
  /* oggetto nuovo: si inserisce vuoto e si apre nell'altro editor */
  function openNew(kind){
    const res=newObject(St.doc, kind, {fromCode: St.lastPane==='src'});
    if (!applyOp(res)){ toast('Nessun frame dove inserire'); return; }
    const o=St.doc.objects.find(o=>o.kind===kind && o.s>=res.flash[0]-1 && o.s<=res.flash[1]);
    if (o) Ponte.open(o);
  }
  /* ---------- trascinare sulla slide ---------- */
  let drag=null;
  const zone=$('dropzone');
  box.addEventListener('dragstart', e=>{ const it=e.target.closest('.ins-it'); if (!it) return; drag=list[tab][+it.dataset.k]; e.dataTransfer.effectAllowed='copy'; try { e.dataTransfer.setData('text/plain', drag.tex); } catch(err){} });
  box.addEventListener('dragend', ()=>{ drag=null; zone.hidden=true; clearMark(); });
  const stage=$('stage');
  const clearMark=()=>$('slide').querySelectorAll('.drop-after').forEach(x=>x.classList.remove('drop-after'));
  /* l'elemento della slide dopo cui inserire: voce, blocco, oggetto */
  function targetAt(x, y){
    const el=document.elementFromPoint(x, y); if (!el || !$('slide').contains(el)) return null;
    const b=el.closest('.bobj, li[data-s], .di[data-s], .blk[data-s], .tcb[data-s]'); if (!b) return null;
    const f=St.doc.frames[St.cur]; if (!f) return null;
    let node=null;
    if (b.classList.contains('bobj')){ const o=f.objects[+b.dataset.k]; node=o && o.node; }
    else Scan.walk(f.node, n=>{ if (n.s===+b.dataset.s && (n.type==='item'||n.type==='env')) node=n; });
    return node ? {el:b, node} : null;
  }
  stage.addEventListener('dragover', e=>{
    if (!drag) return;
    e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect='copy';
    zone.hidden=false; $('dz-t').textContent=`Rilascia per inserire nel frame ${St.cur+1}`;
    clearMark(); const t=targetAt(e.clientX, e.clientY); if (t) t.el.classList.add('drop-after');
  });
  stage.addEventListener('dragleave', e=>{ if (!stage.contains(e.relatedTarget)){ zone.hidden=true; clearMark(); } });
  stage.addEventListener('drop', e=>{
    if (!drag) return;
    e.preventDefault(); e.stopPropagation();
    const t=targetAt(e.clientX, e.clientY); zone.hidden=true; clearMark();
    const it=drag; drag=null;
    done(insert(St.doc, it, {fromCode:false, sel:null, after: t ? t.node : null}), it);
  });

  /* pulsanti della barra: aprono il pannello sulla scheda giusta (di nuovo: lo chiudono) */
  document.querySelectorAll('[data-ins]').forEach(b=>b.onclick=()=>{ const k=b.dataset.ins; if (!box.hidden && tab===k) show(false); else show(true, k); });
  /* la riga «dove andrà» segue l'ultimo pannello usato */
  ed.addEventListener('focus', ()=>{ if (!box.hidden) requestAnimationFrame(render); });
  $('stage').addEventListener('pointerdown', ()=>{ if (!box.hidden) requestAnimationFrame(render); });
  window.addEventListener('storage', e=>{ if (/^(tz|tl|tt)-(src|doc)$/.test(e.key||'')) render(); });
  onSource(({from})=>{ if (from!=='flash' && !box.hidden) render(); });
  Frames.onFrame(()=>{ if (!box.hidden) render(); });
  { const v=store.get('bm-insert'); if (v && KINDS[v]){ tab=v; requestAnimationFrame(()=>show(true)); } }
  return {items, insert, needs, preambleEdits, newObject, show, render};
})();
