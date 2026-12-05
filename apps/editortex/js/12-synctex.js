/* ============ SYNCTEX E TESTO DEL PDF (pronti per la fase E3 di PIANO-EDITORTEX.md, rimandata) ============
   Sono le parti delle fasi C3 e C4+ di PIANO-COMPILAZIONE.md che la fase E3 riusa (spostate qui con la fase E6).
   - SyncTeX (fase C3): legge il file .synctex
     (anche con più file: la tabella Input:) e porta da un punto della pagina alla riga, e da una riga ai riquadri.
     SyncTeX.parse(testo, lineMap?) → {inputs, pages}; lineMap(file, riga) → riga, o null per i file da ignorare.
   - PdfText (fase C4+): il testo sotto il mouse cercato nel codice confrontando le
     sole lettere e cifre (senza comandi, accenti, legature che pdf.js perde). itemAt e runOf lavorano sui pezzi di
     getTextContent() di pdf.js già portati in punti della pagina ({str, x, base, w, y, h, fs}); locate(src, q, riga)
     → {at(k), s, e, exact} oppure null.
   Non sono ancora caricati da index.html: lo farà la fase E3. Girano anche in Node (desktop/tests/test_synctex.mjs). */
const SyncTeX = (()=>{
  const SP = 72/72.27/65536;                      /* sp → punti PDF */
  const FINE = new Set(['x','k','g','$']);
  const RE = /^([\[\(hvxkg$])(\d+),(\d+)(?:,(-?\d+))?:(-?\d+),(-?\d+)(?::(-?\d+)(?:,(-?\d+),(-?\d+))?)?/;
  /* → {inputs: Map tag→percorso, pages: Map pagina→[record]}; record = {t, tag, line, col, x, y, W, H, D, sl} */
  function parse(text, lineMap=null){
    const inputs=new Map(), pages=new Map();
    let unit=1, mag=1000, xo=0, yo=0, cur=null, content=false, k=SP;
    for (const l of String(text||'').split('\n')){
      if (l.startsWith('Input:')){ const m=/^Input:(\d+):(.*)$/.exec(l); if (m) inputs.set(+m[1], m[2]); continue; }
      if (!content){
        if (l.startsWith('Unit:')) unit=+l.slice(5)||1;
        else if (l.startsWith('Magnification:')) mag=+l.slice(14)||1000;
        else if (l.startsWith('X Offset:')) xo=+l.slice(9)||0;
        else if (l.startsWith('Y Offset:')) yo=+l.slice(9)||0;
        else if (l.startsWith('Content:')){ content=true; k=SP*unit*mag/1000; }
        continue;
      }
      const c=l[0];
      if (c==='{'){ cur=[]; pages.set(parseInt(l.slice(1)), cur); continue; }
      if (c==='}'){ cur=null; continue; }
      if (!cur) continue;
      const m=RE.exec(l); if (!m) continue;
      const tag=+m[2], line=+m[3];
      const r={t:m[1], tag, line, col:m[4]!=null ? +m[4] : -1, x:(+m[5]+xo)*k, y:(+m[6]+yo)*k,
               W:m[7]!=null ? +m[7]*k : 0, H:m[8]!=null ? +m[8]*k : 0, D:m[9]!=null ? +m[9]*k : 0, sl:null};
      r.sl = lineMap ? lineMap(inputs.get(tag)||'', line) : line;
      cur.push(r);
    }
    return {inputs, pages};
  }
  const near = (a,b) => Math.abs(a-b)<0.05;
  /* la riga di testo (punti fini sulla stessa linea di base) della scatola orizzontale più piccola che contiene il punto */
  function rowAt(recs, X, Y){
    let best=null, area=Infinity;
    for (const r of recs){
      if (r.t!=='(' || X<r.x-1 || X>r.x+r.W+1 || Y<r.y-r.H-1 || Y>r.y+r.D+1) continue;
      const row=recs.filter(q=>FINE.has(q.t) && q.sl!=null && near(q.y, r.y) && q.x>=r.x-.5 && q.x<=r.x+r.W+.5);
      if (!row.length) continue;
      const a=Math.max(r.W,1)*Math.max(r.H+r.D,1); if (a<area){ area=a; best=row; }
    }
    if (best) return best;
    /* fuori da ogni scatola: il punto fine più vicino, e la sua riga di testo */
    let q0=null, d0=Infinity;
    for (const q of recs){ if (!FINE.has(q.t) || q.sl==null) continue; const d=Math.hypot(Math.max(0, Math.abs(q.x-X)-20), (q.y-3-Y)*2); if (d<d0){ d0=d; q0=q; } }
    return q0 ? recs.filter(q=>FINE.has(q.t) && q.sl!=null && near(q.y, q0.y)) : [];
  }
  /* punto della pagina (in punti PDF) → riga del documento: la più frequente tra i punti fini a sinistra del clic
     (le crenature di fine riga appartengono alla riga dopo, che TeX legge per chiudere il paragrafo: contano meno) */
  function lineAt(sync, page, X, Y){
    const recs=sync.pages.get(page)||[]; const row=rowAt(recs, X, Y); if (!row.length) return null;
    let cand=row.filter(q=>q.x<=X+.5); if (!cand.length) cand=row;
    const score=new Map(); for (const q of cand) score.set(q.sl, (score.get(q.sl)||0)+(q.t==='k'?.25:1));
    return [...score].sort((a,b)=>b[1]-a[1])[0][0];
  }
  /* riga del documento → riquadri sulla pagina (punti PDF), uno per riga di testo */
  function boxes(sync, page, sl){
    const recs=sync.pages.get(page)||[]; const out=[];
    const mine=recs.filter(q=>FINE.has(q.t) && q.sl===sl);
    const rows=new Map(); for (const q of mine){ const key=Math.round(q.y*10); if (!rows.has(key)) rows.set(key, []); rows.get(key).push(q); }
    for (const row of rows.values()){
      if (row.every(q=>q.t==='k')) continue;
      const y=row[0].y, x0=Math.min(...row.map(q=>q.x)), x1=Math.max(...row.map(q=>q.x));
      /* le scatole della stessa riga di testo danno altezza, profondità e il limite a destra */
      const hbs=recs.filter(r=>r.t==='(' && r.W>0 && near(r.y, y) && r.x<=x1+.5 && r.x+r.W>=x0-.5);
      /* un punto fine segna l'inizio di un tratto: l'ultimo tratto finisce al punto dopo (di un'altra riga) o, al più,
         dopo lo spazio più largo tra i tratti di questa riga (le parole hanno all'incirca quella misura) */
      const xs=row.filter(q=>q.t!=='k').map(q=>q.x).sort((a,b)=>a-b);
      let gap=6; for (let i=1;i<xs.length;i++) gap=Math.max(gap, xs[i]-xs[i-1]); gap=Math.min(gap, 40);
      const after=recs.filter(q=>FINE.has(q.t) && near(q.y, y) && q.x>x1+.1).map(q=>q.x);
      let right=Math.min(after.length ? Math.min(...after) : Infinity, x1+gap);
      if (hbs.length) right=Math.min(right, Math.max(...hbs.map(r=>r.x+r.W)));
      const H=hbs.length ? Math.max(4, ...hbs.map(r=>r.H)) : 8, D=hbs.length ? Math.max(1, ...hbs.map(r=>r.D)) : 2;
      out.push({x:x0, y:y-H, w:Math.max(2, right-x0), h:H+D});
    }
    return out.sort((a,b)=>a.y-b.y || a.x-b.x);
  }
  return {parse, lineAt, boxes, rowAt};
})();

const PdfText = (()=>{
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
  function locate(src, q, line, frame=null, mode='both'){
    if (!q) return null;
    const docStart=src.search(/\\begin\{document\}/);
    const wins=[];
    if (line){ const a=lineStart(src, Math.max(1, line-2)); wins.push({a, b:lineEnd(src, lineStart(src, line+2)), near:true}); }
    if (frame) wins.push({a:frame.s, b:frame.e});          /* un tratto in più dove cercare (per esempio l'ambiente intorno) */
    if (docStart>0) wins.push({a:0, b:docStart});
    const lineAt = p => { let n=1; for (let k=0;k<p && k<src.length;k++) if (src.charCodeAt(k)===10) n++; return n; };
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

  return {normText, normItems, normSrc, itemAt, runOf, boxOf, lcs, locate};
})();

if (typeof module !== 'undefined' && module.exports) module.exports = { SyncTeX, PdfText };
