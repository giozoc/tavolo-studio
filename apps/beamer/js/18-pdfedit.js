/* ============ MODIFICA DIRETTA SUL PDF (PIANO-COMPILAZIONE.md, fase C4; rifatta prima di A3) ============
   Dal punto del PDF al tratto del codice, con il testo che si vede, non solo con la riga di SyncTeX:
     1. il testo sotto il mouse: la «corsa» di pezzi di pdf.js sulla stessa linea di base e vicini fra loro (un
        «2.» di enumerate e la sua voce, «Prima voce con», «grassetto» e «dentro» sono una corsa sola);
     2. la corsa si cerca nel codice confrontando le sole lettere e cifre (senza comandi, accenti, legature fi/fl/ff,
        che pdf.js perde, né spazi), prima vicino alla riga che dà SyncTeX, poi nel frame, poi nel preambolo (titolo,
        autore, data, titolo breve del piè di pagina); dove non c'è uguale esatto, la sottostringa comune più lunga;
     3. il punto cliccato diventa un carattere del codice: se sta in un oggetto (formula, figura, tabella) si
        seleziona l'oggetto; se sta in un elemento della slide HTML (.ed) si usa quello; altrimenti si crea un elemento
        «virtuale» con il tratto giusto: l'argomento che lo contiene (\title[…], \item[…], [titolo del teorema]) o le
        righe del paragrafo, senza i comandi di struttura all'inizio (\item, \centering, \column{…}).
   Così si modificano anche i testi che nella slide HTML non hanno una casella: paragrafi, colonne, testo centrato,
   titoli dei teoremi, termini di description, titolo breve. Il testo generato da LaTeX (numeri di pagina, «Proof.»)
   non è nel codice: lo si dice.
   - doppio clic: testo → lo stesso campo di TextEdit, appoggiato sul testo nel PDF; oggetto → ponte
   - clic: seleziona l'oggetto (contorno nel PDF, tratto nel codice) o la voce/il blocco per i comandi di overlay */
const PdfEdit = (()=>{
  /* ---------- confronto: solo lettere e cifre, senza accenti, senza legature ---------- */
  const keep = c => { const d=c.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase(); return /^[a-z0-9]$/.test(d) ? d : ''; };
  function unlig(t, map){
    /* pdf.js perde spesso le legature (fi, fl, ff, ffi, ffl): si tolgono da tutte e due le parti */
    let o='', m=[];
    for (let k=0;k<t.length;){
      const n = /^ff[il]/.test(t.slice(k,k+3)) ? 3 : /^f[fil]/.test(t.slice(k,k+2)) ? 2 : 0;
      if (n){ k+=n; continue; }
      o+=t[k]; m.push(map[k]); k++;
    }
    return {t:o, map:m};
  }
  const normText = s => { let t=''; for (const c of String(s||'')) t+=keep(c); return unlig(t, [...t].map((_,i)=>i)).t; };
  function normItems(strs){
    /* i pezzi di una corsa: il testo confrontabile e, per ogni pezzo, dove comincia e finisce */
    let t='', map=[];
    strs.forEach((s, j)=>{ for (const c of String(s||'')){ const d=keep(c); if (d){ t+=d; map.push(j); } } });
    const u=unlig(t, map); const spans=strs.map(()=>[Infinity, -1]);
    u.map.forEach((j, k)=>{ spans[j][0]=Math.min(spans[j][0], k); spans[j][1]=Math.max(spans[j][1], k+1); });
    return {t:u.t, spans};
  }
  /* comandi i cui argomenti non si vedono (o non sono testo da cercare) e comandi di formato (si guarda oltre) */
  const SKIPARGS=new Set(['begin','end','label','column','usetheme','usecolortheme','usefonttheme','useinnertheme','useoutertheme',
    'usepackage','documentclass','vspace','hspace','setlength','includegraphics','input','include','setbeamercolor','setbeamerfont',
    'setbeamertemplate','definecolor','newcommand','renewcommand','pgfplotsset','tikzset','usetikzlibrary','graphicspath','newtheorem','tcbset',
    'newtcolorbox','newenvironment','renewenvironment']);
  const COLORARG=new Set(['textcolor','color','colorbox']);
  const FMT=new Set(['textbf','textit','emph','alert','underline','textsc','textsf','texttt','textrm','textmd','textup','textsl','structure',
    'textcolor','color','colorbox','mbox','hbox','uline','only','uncover','visible','invisible','alt','onslide','footnotesize','small','large','Large']);
  function skipGroup(src, i, open, close){
    let d=0;
    for (let k=i;k<src.length;k++){ const c=src[k]; if (c==='\\'){ k++; continue; } if (c===open) d++; else if (c===close && --d===0) return k+1; }
    return src.length;
  }
  /* il testo confrontabile di src[a, b) e, per ogni carattere, la sua posizione nel codice */
  function normSrc(src, a, b){
    let t='', map=[];
    const re=/\\([A-Za-z@]+)\*?/y;
    for (let i=a;i<b;){
      const c=src[i];
      if (c==='%'){ const n=src.indexOf('\n', i); i = n<0 ? b : n; continue; }
      if (c==='\\'){
        re.lastIndex=i; const m=re.exec(src);
        if (!m){ i+=2; continue; }               /* \' \& \\ …: l'eventuale lettera accentata dopo resta */
        const name=m[1]; i+=m[0].length;
        if (src[i]==='<'){ const j=src.indexOf('>', i); if (j>0 && j-i<24) i=j+1; }
        if (SKIPARGS.has(name)){
          let k=i; while (src[k]===' ') k++;
          while (src[k]==='[') { k=skipGroup(src, k, '[', ']'); while (src[k]===' ') k++; }
          if (src[k]==='{') k=skipGroup(src, k, '{', '}');
          if (src[k]==='<'){ const j=src.indexOf('>', k); if (j>0 && j-k<24) k=j+1; }   /* \begin{definition}<3->[…] */
          if (name==='newcommand' || name==='renewcommand' || name==='newtheorem' || name==='newenvironment' || name==='newtcolorbox'){
            /* le definizioni: tutto fino alla fine della riga */
            const n=src.indexOf('\n', k); k = n<0 ? b : n;
          }
          i=k;
        } else if (COLORARG.has(name)){ let k=i; while (src[k]===' ') k++; if (src[k]==='{') i=skipGroup(src, k, '{', '}'); }
        continue;
      }
      const d=keep(c); if (d){ t+=d; map.push(i); }
      i++;
    }
    return unlig(t, map);
  }

  /* ---------- il testo della pagina mostrata, letto da pdf.js una volta per pagina ---------- */
  const texts = new WeakMap();
  async function items(cp){
    let m=texts.get(cp.res); if (!m){ m=new Map(); texts.set(cp.res, m); }
    if (!m.has(cp.page)) m.set(cp.page, cp.res.pdf.getPage(cp.page).then(pg=>pg.getTextContent()).then(tc=>tc.items.filter(i=>i.str && i.str.trim()).map(i=>{
      const x=i.transform[4], base=cp.h-i.transform[5], h=Math.abs(i.height||i.transform[3]||8);
      return {str:i.str, x, base, w:i.width, y:base-h, h:h*1.3, fs:h};
    })).catch(()=>[]));
    return m.get(cp.page);
  }
  /* il pezzo sotto il punto (x, y) della pagina, in punti PDF: quello che lo contiene, o il più vicino sulla stessa linea */
  function itemAt(list, x, y){
    let best=null, d0=Infinity;
    for (const it of list){
      const dx = x<it.x ? it.x-x : x>it.x+it.w ? x-it.x-it.w : 0;
      const dy = y<it.y ? it.y-y : y>it.y+it.h ? y-it.y-it.h : 0;
      const d=dx+dy*4; if (d<d0){ d0=d; best=it; }
    }
    return best && d0<=8 ? best : null;
  }
  /* la corsa: i pezzi sulla stessa linea di base, vicini (meno di un quadratone circa) */
  function runOf(list, it){
    const row=list.filter(o=>Math.abs(o.base-it.base)<Math.max(1.5, it.fs*0.25)).sort((a,b)=>a.x-b.x);
    let k=row.indexOf(it), a=k, z=k;
    const near=(l, r)=>r.x-(l.x+l.w) < Math.max(4, Math.min(l.fs, r.fs)*0.9) && r.x+1 > l.x;
    while (a>0 && near(row[a-1], row[a])) a--;
    while (z<row.length-1 && near(row[z], row[z+1])) z++;
    return row.slice(a, z+1);
  }
  const boxOf = run => { const x=Math.min(...run.map(o=>o.x)), y=Math.min(...run.map(o=>o.y)), r=Math.max(...run.map(o=>o.x+o.w)), b=Math.max(...run.map(o=>o.y+o.h));
    return {x, y, w:r-x, h:b-y}; };

  /* ---------- dove sta nel codice ---------- */
  function lineStart(src, line){ let p=0; for (let k=1;k<line;k++){ const q=src.indexOf('\n', p); if (q<0) return src.length; p=q+1; } return p; }
  function lineEnd(src, p){ const e=src.indexOf('\n', p); return e<0 ? src.length : e; }
  function lcs(a, b){
    /* la sottostringa comune più lunga: [inizio in a, inizio in b, lunghezza] */
    let best=[0, 0, 0]; const prev=new Array(b.length+1).fill(0);
    for (let i=1;i<=a.length;i++){ let diag=0; for (let j=1;j<=b.length;j++){ const t=prev[j]; prev[j]= a[i-1]===b[j-1] ? diag+1 : 0; if (prev[j]>best[2]) best=[i-prev[j], j-prev[j], prev[j]]; diag=t; } }
    return best;
  }
  /* la corsa (testo q) nel codice: → {at(k): posizione nel codice del carattere k di q, s, e} oppure null */
  function locate(src, q, line, frame, mode='both'){
    if (!q) return null;
    const docStart=src.search(/\\begin\{document\}/);
    const wins=[];
    if (line){ const a=lineStart(src, Math.max(1, line-2)); wins.push({a, b:lineEnd(src, lineStart(src, line+2)), near:true}); }
    if (frame) wins.push({a:frame.s, b:frame.e});
    if (docStart>0) wins.push({a:0, b:docStart});
    const lineAt = p => lineOf(src, p);
    for (const w of mode==='fuzzy' ? [] : wins){
      if (q.length<(w.near ? 2 : 3)) continue;
      const ns=normSrc(src, w.a, w.b);
      let hits=[], k=ns.t.indexOf(q);
      while (k>=0){ hits.push(k); k=ns.t.indexOf(q, k+1); }
      if (hits.length){
        /* più uguali: il più vicino alla riga di SyncTeX */
        if (line) hits.sort((x, y)=>Math.abs(lineAt(ns.map[x])-line)-Math.abs(lineAt(ns.map[y])-line));
        const i0=hits[0];
        return {at:k=>ns.map[i0+Math.min(Math.max(k, 0), q.length-1)], s:ns.map[i0], e:ns.map[i0+q.length-1]+1, exact:true};
      }
    }
    /* niente di uguale: la sottostringa comune più lunga, solo vicino alla riga (lontano sarebbe un azzardo) */
    for (const w of mode==='exact' ? [] : wins.filter(w=>w.near)){
      const ns=normSrc(src, w.a, w.b);
      const [qi, si, n]=lcs(q, ns.t);
      if (n>=Math.max(3, Math.ceil(q.length*0.5)))
        return {at:k=>ns.map[si+Math.min(Math.max(k-qi, 0), n-1)], s:ns.map[si], e:ns.map[si+n-1]+1, exact:false, qi, n};
    }
    return null;
  }

  /* ---------- il tratto da modificare quando la slide HTML non ha una casella ---------- */
  /* i gruppi {…} e [ … ] (questi solo dopo un comando o un altro argomento) di src[a, b), con il comando a cui
     appartengono */
  function groups(src, a, b){
    const out=[], st=[]; let pend=null;
    const re=/\\([A-Za-z@]+)\*?/y;
    for (let i=a;i<b;i++){
      const c=src[i];
      if (c==='%'){ const n=src.indexOf('\n', i); i = n<0 ? b : n; continue; }
      if (c==='\\'){ re.lastIndex=i; const m=re.exec(src); if (m){ pend=m[1]; i+=m[0].length-1; if (src[i+1]==='<'){ const j=src.indexOf('>', i+1); if (j>0 && j-i<24) i=j; } } else { i++; pend=null; } continue; }
      if (c==='<' && pend){ const j=src.indexOf('>', i); if (j>0 && j-i<24){ i=j; continue; } }
      if (c==='{' || (c==='[' && pend)){ st.push({open:i, cmd:pend, ch:c}); pend=null; continue; }
      if ((c==='}' || c===']') && st.length && st[st.length-1].ch===(c==='}' ? '{' : '[')){
        const g=st.pop(); g.close=i; out.push(g); pend=g.cmd; continue;
      }
      if (!/\s/.test(c)) pend=null;
    }
    return out;
  }
  const STRUCT=/^[ \t]*(?:\\(?:item|centering|raggedright|raggedleft|noindent|pause|par|column|onslide|medskip|smallskip|bigskip|framesubtitle)\b\*?(?:<[^>]*>)?(?:\[[^\]]*\])?(?:\{[^{}]*\})?\s*)+/;
  function spanAround(src, off, occ, frame){
    const docStart=src.search(/\\begin\{document\}/);
    const [a, b] = off<docStart || !frame ? [0, Math.max(docStart, 0)] : [frame.s, frame.e];
    const gs=groups(src, a, b).filter(g=>g.open<off && off<=g.close && !FMT.has(g.cmd||'')).sort((x, y)=>(x.close-x.open)-(y.close-y.open));
    const g=gs[0];
    /* in un argomento (non di formato) che sta su una riga sola o è il titolo di qualcosa: il suo interno */
    if (g && (g.cmd || g.ch==='[')){
      let s=g.open+1, e=g.close;
      while (s<e && /\s/.test(src[s])) s++; while (e>s && /\s/.test(src[e-1])) e--;
      return [s, e];
    }
    /* testo libero nel frame: le righe del tratto trovato, senza i comandi di struttura all'inizio né il commento alla fine */
    let s=src.lastIndexOf('\n', occ.s-1)+1, e=lineEnd(src, Math.max(occ.e-1, occ.s));
    const m=STRUCT.exec(src.slice(s, e)); if (m) s+=m[0].length; else while (s<e && /[ \t]/.test(src[s])) s++;
    const tail=src.slice(s, e).search(/(?<!\\)%|\\\\\s*$/); if (tail>=0) e=s+tail;
    while (e>s && /\s/.test(src[e-1])) e--;
    if (s>=e || /\\(begin|end)\{/.test(src.slice(s, e))) return null;
    return [s, e];
  }
  function virtualEd(s, e){
    const el=document.createElement('span'); el.className='ed';
    el.dataset.es=String(s); el.dataset.ee=String(e); el.dataset.ml=St.src.slice(s, e).includes('\n') ? '1' : '0';
    el.textContent=St.src.slice(s, e); return el;
  }
  const visibleEds = () => [...$('slide').querySelectorAll('.ed[data-es]')].filter(el=>+el.dataset.ee>=+el.dataset.es);
  /* i testi del frontespizio e del piè di pagina vengono dal preambolo (\title, \author…), che nella slide HTML non è
     modificabile: per il PDF diventano elementi «virtuali» con il loro tratto */
  function metaEds(){
    const out=[];
    for (const k of ['title','subtitle','author','institute','date']){
      const m=St.doc.meta[k]; if (!m || !m.range || m.range.cs==null) continue;
      const el=document.createElement('span'); el.className='ed';
      el.dataset.es=String(m.range.cs); el.dataset.ee=String(m.range.ce); el.dataset.ml='0';
      el.textContent=Model.plain(m.t); out.push(el);
    }
    return out;
  }
  function objectAt(f, off){
    const objs=f.objects.filter(o=>o.s<=off && off<o.e).sort((a,b)=>(a.e-a.s)-(b.e-b.s));
    return objs[0] || null;
  }
  function edAt(off){
    const eds=[...visibleEds(), ...metaEds()].filter(el=>+el.dataset.es<=off && off<+el.dataset.ee).sort((a,b)=>(+a.dataset.ee-+a.dataset.es)-(+b.dataset.ee-+b.dataset.es));
    return eds[0] || null;
  }

  /* che cosa c'è nel punto dello schermo (cx, cy):
     {kind:'obj', o} | {kind:'text', el, line, box} | {kind:'gen', line, box} (testo di LaTeX) | {kind:'line', line} | null */
  async function hit(cx, cy){
    const pt=PdfView.toPage(cx, cy), cp=PdfView.page(); if (!pt || !cp) return null;
    const doc=St.doc, src=doc.src, f=doc.frames[St.cur]; if (!f) return null;
    const line=PdfView.lineAt(pt.x, pt.y);
    const list=await items(cp);
    const it=itemAt(list, pt.x, pt.y);
    if (!it){
      /* niente testo nel punto: una figura, un grafico… l'oggetto che copre la riga di SyncTeX */
      const endLine=lineOf(src, f.e);
      if (line && line!==endLine){
        const objs=f.objects.filter(o=>lineOf(src, o.s)<=line && line<=lineOf(src, o.e)).sort((a,b)=>(a.e-a.s)-(b.e-b.s));
        if (objs.length) return {kind:'obj', o:objs[0], line};
      }
      return line ? {kind:'line', line} : null;
    }
    /* la corsa del pezzo cliccato; se è solo un numero o un segno (il «2.» di un enumerate staccato dalla voce) si
       prova anche con la corsa subito a destra */
    let run=runOf(list, it), ni=normItems(run.map(o=>o.str)), j=run.indexOf(it), occ=locate(src, ni.t, line, f, 'exact');
    /* la corsa intera non c'è tale e quale (il piè di pagina unisce autore e istituto): il solo pezzo cliccato */
    if (!occ && run.length>1){ const n1=normItems([it.str]), o1=locate(src, n1.t, line, f, 'exact'); if (o1){ run=[it]; ni=n1; occ=o1; j=0; } }
    if (!occ) occ=locate(src, ni.t, line, f, 'fuzzy');
    if (!occ && run.length>1){ const n1=normItems([it.str]), o1=locate(src, n1.t, line, f, 'fuzzy'); if (o1){ run=[it]; ni=n1; occ=o1; j=0; } }
    if (!occ && ni.t.length<=3){
      /* il numero sta in un pallino, più piccolo: la linea di base è un po' diversa */
      const row=list.filter(o=>Math.abs(o.base-it.base)<Math.max(it.fs, o.fs)*0.5 && o.x>it.x+it.w && o.x-it.x-it.w<40).sort((a,b)=>a.x-b.x);
      if (row.length){ const r2=runOf(list, row[0]), n2=normItems(r2.map(o=>o.str)), o2=locate(src, n2.t, line, f); if (o2){ run=r2; ni=n2; occ=o2; j=0; } }
    }
    const box=boxOf(run);
    if (!occ){
      /* non è nel codice: i simboli di una formula (∆, √, =) o un grafico stanno nell'oggetto della riga di SyncTeX;
         il resto lo scrive LaTeX (numeri di pagina, «Proof.», \today) */
      const endLine=lineOf(src, f.e);
      if (line && line!==endLine){
        const objs=f.objects.filter(o=>lineOf(src, o.s)<=line && line<=lineOf(src, o.e)).sort((a,b)=>(a.e-a.s)-(b.e-b.s));
        if (objs.length) return {kind:'obj', o:objs[0], line};
      }
      /* la data di \date{\today}: si apre \date */
      const dm=St.doc.meta.date;
      if (dm && dm.range && dm.range.cs!=null && /\b(19|20)\d\d\b/.test(it.str)){ const el=metaEds().find(e=>+e.dataset.es===dm.range.cs); if (el) return {kind:'text', el, line, box:boxOf([it]), fs:it.fs}; }
      return {kind:'gen', line, box};
    }
    /* il carattere cliccato: la proporzione dentro il pezzo */
    const [k0, k1]=ni.spans[j]; let k=k0;
    if (k1>k0 && run[j]===it && it.w>0) k=k0+Math.min(k1-k0-1, Math.max(0, Math.floor((pt.x-it.x)/it.w*(k1-k0))));
    if (!occ.exact && (k<occ.qi || k>=occ.qi+occ.n)) k=Math.min(Math.max(k, occ.qi), occ.qi+occ.n-1);
    const off=occ.at(k), at=lineOf(src, off);
    const o=objectAt(f, off); if (o) return {kind:'obj', o, line:at};
    const el=edAt(off); if (el) return {kind:'text', el, line:at, box, fs:it.fs};
    const sp=spanAround(src, off, occ, f);
    if (sp) return {kind:'text', el:virtualEd(...sp), line:at, box, fs:it.fs, virtual:true};
    return {kind:'line', line:at};
  }
  /* tutte le corse della pagina, una volta sola */
  function allRuns(list){
    const seen=new Set(), out=[];
    for (const it of list){ if (seen.has(it)) continue; const r=runOf(list, it); r.forEach(o=>seen.add(o)); out.push(r); }
    return out;
  }
  /* dove sta nel PDF il tratto [es, ee) del codice: l'unione delle corse che vi si trovano (un testo che va a capo ne ha
     più d'una), con la corsa cliccata; senza la corsa cliccata non si allarga oltre (un testo uguale altrove non conta):
     si tengono solo le corse vicine in verticale, una sotto l'altra */
  async function extentOf(h){
    const cp=PdfView.page(); if (!cp || !h.box) return h.box;
    const list=await items(cp), src=St.src, f=St.doc.frames[St.cur];
    const es=+h.el.dataset.es, ee=+h.el.dataset.ee, line=lineOf(src, es);
    const boxes=[];
    for (const run of allRuns(list)){
      const q=normItems(run.map(o=>o.str)).t;
      const occ=locate(src, q, line, f, 'exact') || locate(src, q, line, f, 'fuzzy');
      if (occ && occ.s<ee && occ.e>es) boxes.push(boxOf(run));
    }
    /* a partire dalla corsa cliccata, le corse che la toccano in verticale (meno di una riga e mezza di distanza) */
    let ext={...h.box}; const left=boxes.slice(); let grew=true;
    while (grew){ grew=false;
      for (let i=left.length-1;i>=0;i--){ const b=left[i];
        const gap=Math.max(b.y-(ext.y+ext.h), ext.y-(b.y+b.h));
        if (gap<Math.max(6, h.box.h*0.6)){ const x=Math.min(ext.x, b.x), y=Math.min(ext.y, b.y); ext={x, y, w:Math.max(ext.x+ext.w, b.x+b.w)-x, h:Math.max(ext.y+ext.h, b.y+b.h)-y}; left.splice(i, 1); grew=true; }
      }
    }
    return ext;
  }
  /* il rettangolo sullo schermo dove appoggiare il campo e la grandezza dei caratteri (px) del testo nel PDF */
  async function anchorFor(h, cx, cy){
    if (!h.box) return {anchor:{left:cx-20, top:cy-14, width:260, height:28, right:cx+240, bottom:cy+14}, font:null};
    const b=await extentOf(h);
    const r=PdfView.toScreen({x:b.x-3, y:b.y-2, w:b.w+6, h:b.h+4});
    const cp=PdfView.page(), c=document.querySelector('#pdfslide canvas')?.getBoundingClientRect();
    const k = cp && c ? c.width/cp.w : 1;
    return {anchor:r, font:(h.fs||10)*k*0.95};
  }

  async function dbl(cx, cy){
    const h=await hit(cx, cy);
    if (!h){ hint('Qui non c\'è niente da modificare'); return null; }
    if (h.kind==='obj'){
      const f=St.doc.frames[St.cur]; Select.set({frame:St.cur, k:f.objects.indexOf(h.o)});
      Select.open(h.o); return h;
    }
    if (h.kind==='text'){ const {anchor, font}=await anchorFor(h, cx, cy); TextEdit.start(h.el, {anchor, font}); return h; }
    if (h.kind==='gen'){ hint('Questo testo lo scrive LaTeX (numero di pagina, «Teorema», «Dimostrazione»…): non è nel codice', 3000); return h; }
    hint('Questo testo non si modifica dal PDF: il cursore è sulla sua riga nel codice', 2600);
    return h;
  }
  async function click(cx, cy){
    const h=await hit(cx, cy);
    if (h && h.kind==='obj'){ const f=St.doc.frames[St.cur]; Select.set({frame:St.cur, k:f.objects.indexOf(h.o)}); St.esel=null; Overlay.markEsel(); return h; }
    if (St.sel) Select.set(null, {scroll:false});
    /* la voce o il blocco che contiene il testo: è l'elemento scelto per «\pause qui» e «Da questo passo» */
    const host=h && h.kind==='text' && h.el.isConnected ? h.el.closest('li[data-s], .di[data-s], .blk[data-s], .tcb[data-s]') : null;
    St.esel = host ? {frame:St.cur, s:+host.dataset.s} : null;
    Overlay.markEsel();
    if (h && h.kind==='text'){ const [s, e]=[+h.el.dataset.es, +h.el.dataset.ee]; St.mark=[s, e]; updateHL(); }
    return h;
  }
  /* il testo nel punto (x, y) della pagina (per le prove) */
  async function textAt(x, y){ const cp=PdfView.page(); if (!cp) return ''; const it=itemAt(await items(cp), x, y); return it ? it.str : ''; }

  const box=$('pdfslide');
  /* il clic semplice aspetta un attimo: se arriva il secondo è un doppio clic */
  let clickT=null;
  box.addEventListener('click', e=>{
    if (St.view!=='pdf' || e.detail>1) return;
    const {clientX:x, clientY:y}=e; clearTimeout(clickT); clickT=setTimeout(()=>click(x, y), 220);
  });
  box.addEventListener('dblclick', e=>{ if (St.view!=='pdf') return; clearTimeout(clickT); e.preventDefault(); dbl(e.clientX, e.clientY); });
  return {hit, dbl, click, textAt, normText, normSrc, locate};
})();
