/* ============ COMPILAZIONE VERA: interfaccia Compiler (PIANO-COMPILAZIONE.md, parte comune) ============
   L'anteprima HTML resta la vista predefinita; il PDF vero è un'aggiunta che compare solo se c'è un compilatore.
   Gli editor parlano solo con Compiler e non sanno chi compila. Due fornitori, in quest'ordine:
   - desktop: l'app per PC (Electron) espone window.tavoloDesktop = {info, compile} dal suo preload (fase A2);
   - server:  un servizio HTTP con TeX Live (strada B, per ora non c'è): GET /health e POST /compile.
   Senza fornitore Tavolo funziona esattamente come prima: l'interruttore HTML · PDF non compare e non ci sono errori.

   Compiler.available()  → Promise di null | {kind:'desktop'|'server', version}
   Compiler.compile({tex, files, synctex, timeout, passes, job})
                         → Promise di {ok, pdf (ArrayBuffer|null), synctex (testo|null), log, ms, error?}
   passes: quante volte compilare nella stessa cartella (2 per il documento intero: indice e totale dei frame si
   leggono dall'.aux del passaggio prima). job: 'frame' (la vista PDF: una nuova sostituisce quella in coda) o
   'documento' (Esporta: non si scarta mai).
   files: [{name, data}] come le voci dello .zip (data: testo o Uint8Array); Compiler.files(doc) li ricava dal documento.

   Contratto del fornitore desktop: info() → {version, engine:{path, version}|null}; compile(req) → {ok, pdf, synctex, log}
   con pdf ArrayBuffer/Uint8Array e synctex testo, oppure byte compressi con gzip (si aprono qui).
   Contratto del server: GET /health → {version}; POST /compile (multipart: main.tex e i file, ciascuno col suo nome)
   → JSON {ok, pdf (base64), synctex, log}. */
const Compiler = (()=>{
  /* strada B: l'indirizzo del server di compilazione. Vuoto = nessun server (decisione 1: per ora solo l'app per PC).
     window.TAVOLO_SERVER, se c'è prima di questo script, lo sostituisce (serve alle prove). */
  const SERVER_URL = String(window.TAVOLO_SERVER || '').replace(/\/+$/,'');
  const PROBE_MS = 3000;          /* un server che non risponde entro questo tempo si considera assente */
  const TIMEOUT = 60000;          /* limite di una compilazione; chi compila ha il suo, questo è il paracadute */

  const toBuf = x => x==null ? null
    : x instanceof ArrayBuffer ? x
    : ArrayBuffer.isView(x) ? x.buffer.slice(x.byteOffset, x.byteOffset+x.byteLength)
    : null;
  function b64ToBuf(s){ const t=atob(String(s)); const a=new Uint8Array(t.length); for (let i=0;i<t.length;i++) a[i]=t.charCodeAt(i); return a.buffer; }
  /* il .synctex arriva come testo, oppure come byte (compressi con gzip se iniziano con 1f 8b) */
  async function synctexText(x){
    if (x==null) return null;
    if (typeof x==='string') return x;
    const buf=toBuf(x); if (!buf) return null;
    const u=new Uint8Array(buf);
    if (u[0]===0x1f && u[1]===0x8b){
      const ds=new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'));
      return await new Response(ds).text();
    }
    return new TextDecoder().decode(u);
  }
  /* nomi dei file: solo relativi, senza «..», senza caratteri strani. Il fornitore controlla di nuovo per conto suo. */
  function safeName(n){
    n=String(n||'');
    if (!n || n.length>200) return false;
    if (/^[\\/]|^[a-z]:/i.test(n) || /\\/.test(n)) return false;
    if (n.split('/').some(p=>p==='' || p==='.' || p==='..')) return false;
    return /^[\w.\-+ /]+$/.test(n);
  }
  function withTimeout(p, ms, what){
    let t; return Promise.race([p, new Promise((_,rej)=>{ t=setTimeout(()=>rej(new Error(what)), ms); })]).finally(()=>clearTimeout(t));
  }

  /* il ponte dell'app: nella pagina stessa (un editor da solo nella sua finestra) o nella cornice dello Studio, della
     stessa origine (il preload dell'app gira solo nella finestra principale, non negli iframe degli editor) */
  function desk(){
    if (window.tavoloDesktop) return window.tavoloDesktop;
    try { if (window.parent!==window && window.parent.location.origin===location.origin) return window.parent.tavoloDesktop || null; } catch(e){}
    return null;
  }
  const providers = [
    { kind:'desktop',
      async info(){
        const d=desk();
        if (!d || typeof d.compile!=='function') return null;
        let i={}; try { i=(typeof d.info==='function' ? await d.info() : {})||{}; } catch(e){ i={}; }
        if (i.engine===null){ missing='desktop-no-tex'; return null; }
        return {kind:'desktop', version:String((i.engine&&i.engine.version)||i.version||'')};
      },
      /* con un file della cartella aperto (19-cartella.js) l'app compila nella cartella, accanto al .tex */
      compile(req){ const f=typeof Cartella!=='undefined' ? Cartella.rel() : null; return desk().compile(f ? {...req, file:f} : req); } },
    { kind:'server',
      async info(){
        if (!SERVER_URL) return null;
        const ac=new AbortController(); const t=setTimeout(()=>ac.abort(), PROBE_MS);
        try {
          const r=await fetch(SERVER_URL+'/health', {signal:ac.signal, cache:'no-store'});
          if (!r.ok) return null;
          const j=await r.json().catch(()=>({}));
          return {kind:'server', version:String(j.version||'')};
        } catch(e){ return null; } finally { clearTimeout(t); }
      },
      async compile(req){
        const fd=new FormData();
        fd.append('main.tex', new Blob([req.tex], {type:'application/x-tex'}), 'main.tex');
        for (const f of req.files) fd.append(f.name, new Blob([f.data]), f.name);
        fd.append('synctex', req.synctex ? '1' : '0'); fd.append('passes', String(req.passes)); fd.append('job', req.job);
        const ac=new AbortController(); const t=setTimeout(()=>ac.abort(), req.timeout+5000);
        try {
          const r=await fetch(SERVER_URL+'/compile', {method:'POST', body:fd, signal:ac.signal});
          const j=await r.json().catch(()=>null);
          if (!j) return {ok:false, log:'', error:r.status===429 ? 'Troppe compilazioni: riprova tra poco' : 'Risposta del server non valida ('+r.status+')'};
          return {ok:!!j.ok, pdf:j.pdf ? b64ToBuf(j.pdf) : null, synctex:j.synctex||null, log:j.log||'', error:j.error};
        } finally { clearTimeout(t); }
      } },
  ];

  let probe=null, active=null, missing=null;
  const fns=[];
  /* chi deve comparire o sparire quando un compilatore c'è (l'interruttore HTML · PDF) si iscrive qui */
  function onChange(fn){ fns.push(fn); }
  function available(){
    if (!probe) probe=(async()=>{
      missing=null; active=null;
      for (const p of providers){ const i=await p.info(); if (i){ active={p, info:i}; break; } }
      const info=active ? active.info : null;
      for (const f of fns) f(info);
      return info;
    })();
    return probe;
  }
  /* di nuovo da capo (per esempio dopo aver scelto pdflatex a mano nelle impostazioni dell'app) */
  function refresh(){ probe=null; return available(); }

  async function compile({tex, files=[], synctex=true, timeout=TIMEOUT, passes=1, job='frame'}={}){
    const t0=performance.now();
    const fail = error => ({ok:false, pdf:null, synctex:null, log:'', error, ms:Math.round(performance.now()-t0)});
    const info=await available();
    if (!info) return fail('Nessun compilatore disponibile');
    if (typeof tex!=='string' || !tex.trim()) return fail('Niente da compilare');
    const bad=files.filter(f=>!safeName(f.name)).map(f=>String(f.name));
    if (bad.length) return fail('Nomi di file non ammessi: '+bad.join(', '));
    const req={tex, files:files.map(f=>({name:f.name, data:f.data})), synctex:!!synctex, timeout, passes:clamp(passes|0, 1, 3), job};
    try {
      const r=await withTimeout(Promise.resolve(active.p.compile(req)), timeout+10000, 'Compilazione troppo lunga') || {};
      const pdf=toBuf(r.pdf);
      return { ok:!!r.ok && !!pdf, pdf, synctex:await synctexText(r.synctex).catch(()=>null), log:String(r.log||''),
               ms:Math.round(performance.now()-t0), ...(r.error ? {error:String(r.error)} : (!r.ok ? {error:'Compilazione non riuscita'} : {})),
               ...(r.superseded ? {superseded:true} : {}), ...(r.hint ? {hint:String(r.hint)} : {}),
               /* nella cartella di lavoro (app per PC, fase A2+): il PDF salvato accanto al .tex */
               ...(r.saved ? {saved:String(r.saved)} : {}), ...(r.saveError ? {saveError:String(r.saveError)} : {}) };
    } catch(e){ return fail(String(e && e.message || e)); }
  }

  /* i file che servono al documento: i CSV delle figure e le immagini caricate (gli stessi dello .zip di Esporta) */
  function files(doc=St.doc){
    const n=Export.needed(doc);
    return [...n.data.map(d=>({name:d.name, data:d.text})), ...n.images.map(i=>({name:i.name, data:Zip.fromDataURL(i.url)}))];
  }

  return {available, refresh, compile, files, onChange, safeName,
          kind:()=>active ? active.info.kind : null, reason:()=>missing};
})();

/* ---------- pdf.js (decisione 2): da jsDelivr, versione fissa, controllato con SRI ----------
   pdf.js esiste solo come modulo ES: si scarica con fetch + integrity (il browser rifiuta un file diverso), poi si
   importa da un indirizzo blob:, e così anche il worker. L'app per PC può indicare i suoi file con window.TAVOLO_PDFJS
   = {lib, worker}: devono essere gli stessi byte, perché l'SRI si controlla comunque. */
const PdfJs = (()=>{
  const V='6.5.438', CDN=`https://cdn.jsdelivr.net/npm/pdfjs-dist@${V}/build/`;
  const SRI = { lib:'sha384-6MTG6VynDVMfHzijur0VKc9BdrA6HaXHZd+pK6iGWh2acDj3CibR0CRwHizMoy1N',
                worker:'sha384-/+r9qqXFj/8aZJ0d2yiuf6sqAR9T1UyN6NdZoI8cMvzccicdUNx62wDS8JsPedce' };
  const URLS = Object.assign({lib:CDN+'pdf.min.mjs', worker:CDN+'pdf.worker.min.mjs'}, window.TAVOLO_PDFJS||{});
  let p=null;
  async function blobURL(u, sri){
    const r=await fetch(u, {integrity:sri, mode:'cors', credentials:'omit'});
    if (!r.ok) throw new Error('pdf.js: '+r.status);
    return URL.createObjectURL(new Blob([await r.arrayBuffer()], {type:'text/javascript'}));
  }
  function load(){
    if (!p) p=(async()=>{
      const [lib, worker]=await Promise.all([blobURL(URLS.lib, SRI.lib), blobURL(URLS.worker, SRI.worker)]);
      const m=await import(lib);
      m.GlobalWorkerOptions.workerSrc=worker;
      return m;
    })().catch(e=>{ p=null; throw e; });
    return p;
  }
  return {load, version:V};
})();

/* ---------- SyncTeX (fase C3): dal PDF al codice e ritorno ----------
   Il file .synctex (testo) elenca, pagina per pagina, le scatole che TeX ha messo nel PDF con il file e la riga da cui
   vengono: ( ) scatole orizzontali, [ ] verticali, h v vuote, x k g $ punti fini (caratteri, crenature, colla,
   matematica), tutte con x, y (linea di base, dall'angolo in alto a sinistra) e, le scatole, larghezza, altezza e
   profondità. Le unità sono sp: qui diventano punti PDF. Il lettore non sa nulla di beamer: chi lo usa gli passa
   una funzione (file, riga) → riga del documento, o null per i file da ignorare (i pacchetti). */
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

/* ---------- vista PDF della slide (fase C2) ----------
   Si compila solo il frame corrente. Il file temporaneo ha LE STESSE RIGHE del documento: tutto fino al frame resta
   com'è (preambolo, \section, comandi tra i frame), gli altri frame diventano righe vuote, dopo il frame c'è solo
   \end{document}. Così una riga del log o del .synctex è già la riga del documento. Sulla riga di \begin{frame} si
   aggiungono, prima del frame, il totale dei frame, il numero del frame e un segno nel log con la pagina da cui
   comincia (prima possono esserci pagine di \AtBeginSection): le pagine da lì in poi sono i passi del frame. */
const sig = files => files.map(f=>f.name+':'+(f.data.length||0)).join('|');
const PdfView = (()=>{
  const DELAY=600;
  const cache=new Map();          /* chiave (testo + file) → risultato */
  let shown=null;                 /* risultato mostrato: {fi, key, pdf, start, pages, issues, ms, ok} */
  let busy=false, queued=null, timer=null, drawn='', lastIssues=[], lastMsg=null, renderSeq=0;
  let curPage=null;               /* pagina disegnata: {res, page, w, h} (w, h in punti PDF) */
  const box=()=>$('pdfslide');

  function frameTex(doc, fi){
    const f=doc.frames[fi];
    if (!f || !doc.body || doc.body.bare || !doc.cls.node) return null;
    const src=doc.src;
    let out='', p=0;
    for (const g of doc.frames){
      if (g.idx>=fi) break;
      out+=src.slice(p, g.s)+src.slice(g.s, g.e).replace(/[^\n]/g,'');
      p=g.e;
    }
    out+=src.slice(p, f.s);
    out+=`\\def\\inserttotalframenumber{${doc.frames.length}}\\setcounter{framenumber}{${fi}}\\message{[tavolo:a=\\number\\value{page}]}`;
    let fr=src.slice(f.s, f.e);
    /* fragile: beamer scrive il corpo in main.vrb e lo rilegge, così SyncTeX conosce le righe vere dentro il frame
       (senza, tutto risulta alla riga di \end{frame}). Si aggiunge solo dove beamer lo permette. */
    if (fragileOK(doc, fi) && !f.fragile){
      const n=f.node;
      if (n.opt) fr=fr.slice(0, n.opt.cs-f.s)+'fragile,'+fr.slice(n.opt.cs-f.s);
      else { const at=(n.dov ? n.dov.e : n.ov ? n.ov.e : f.s+/^\\begin\s*\{frame\}/.exec(fr)[0].length)-f.s; fr=fr.slice(0, at)+'[fragile]'+fr.slice(at); }
    }
    out+=fr+'\n\\end{document}\n';
    return out;
  }
  /* fragile vuole \end{frame} all'inizio della sua riga (spazi ammessi) e la forma ambiente */
  function fragileOK(doc, fi){
    const f=doc.frames[fi]; if (!f) return false; const n=f.node;
    if (n.kind!=='env' || !n.closed || !/^\\begin\s*\{frame\}/.test(doc.src.slice(f.s, f.s+20))) return false;
    if (doc.src.slice(Model.lineStart(doc.src, n.ce), n.ce).trim()!=='') return false;
    /* beamer non regge un frame fragile vuoto (solo spazi o commenti): «File ended while scanning use of \next».
       Senza contenuto non serve la precisione di SyncTeX: si compila normale */
    return doc.src.slice(n.cs, n.ce).replace(/(^|[^\\])%[^\n]*/g, '$1').trim()!=='';
  }
  /* (file, riga) del .synctex o del .log → riga del documento. main.tex ha le righe del documento; main.vrb è il corpo
     del frame fragile: una riga di intestazione se il frame ha titolo o sottotitolo tra gli argomenti, poi l'eventuale
     resto della riga di \begin{frame}, poi le righe del corpo una per una. I pacchetti: null. */
  function lineMap(doc, fi){
    const f=doc.frames[fi], n=f.node, src=doc.src;
    const B=lineOf(src, f.s), E=lineOf(src, f.e), H=lineOf(src, n.cs);
    const rest=n.kind==='env' && src.slice(n.cs, Model.lineEnd(src, n.cs)).trim()!=='';
    const hdr=!!(n.title||n.sub), frag=fragileOK(doc, fi);
    return (path, line)=>{
      if (/\.vrb$/i.test(path)){ if (!frag) return null; const k=line-(hdr?1:0); if (k<=0) return B; return Math.min(rest ? H+k-1 : H+k, E); }
      if (/(^|[\\/])main\.tex$/i.test(path)) return Math.min(line, E);
      return null;
    };
  }

  /* ---------- errori dal .log: «! messaggio» … «l.<n> …»; riga del file temporaneo = riga del documento ----------
     Dentro un frame beamer TeX legge il frame tutto insieme, quindi dice la riga di \end{frame}: allora si cerca
     nel frame il testo che il log mostra subito prima del punto dell'errore. */
  /* fi: il frame compilato da solo, oppure null per il documento intero (Esporta): allora ogni errore va al frame che
     contiene la sua riga */
  function parseLog(log, doc, fi=null){
    const one=fi!=null; const src=doc.src; const L=log.split(/\r?\n/); const out=[];
    const base=one ? doc.frames[fi].s : 0;
    const lineStartOf = n => { let p=0; for (let k=1;k<n;k++){ const q=src.indexOf('\n',p); if (q<0) return src.length; p=q+1; } return p; };
    const map=one ? lineMap(doc, fi) : null;
    const frameOf = n => one ? doc.frames[fi] : doc.frames.find(g=>lineOf(src, g.s)<=n && n<=lineOf(src, g.e)) || null;
    let pos=0; const at=[]; for (const l of L){ at.push(pos); pos+=l.length+1; }
    for (let i=0;i<L.length;i++){
      if (!L[i].startsWith('! ')) continue;
      const msg=L[i].slice(2).trim();
      if (/^Emergency stop|^==> Fatal error/.test(msg)) continue;
      let n=null, ctx='', ltext='', j=i+1;
      for (; j<Math.min(L.length, i+14); j++){
        const m=/^l\.(\d+) ?(.*)$/.exec(L[j]); if (m){ n=+m[1]; ltext=m[2]; break; }
        if (!ctx && L[j].trim() && !/^(See the|Type|  \.\.\.|You're|Try typing)/.test(L[j])) ctx=L[j];
      }
      let s;
      const vrb=n!=null && inVrb(log, at[i]);
      if (vrb && one) n=map('main.vrb', n);
      if (n==null) s=base;
      else if (vrb && !one){
        /* un frame fragile del documento: la riga è del suo .vrb; si cerca il testo del contesto nei frame fragile */
        const t=ctx || ltext;
        s=base; for (const g of doc.frames){ if (!g.fragile) continue; const hit=t ? findCtx(src, g, t) : null; if (hit!=null){ s=Model.lineStart(src, hit); break; } }
      }
      else {
        const f=frameOf(n);
        s=lineStartOf(n);
        if (f){ s=Math.min(s, f.e); if (n>=lineOf(src, f.e) && ctx){ const hit=findCtx(src, f, ctx); if (hit!=null) s=Model.lineStart(src, hit); } }
      }
      if (!out.some(x=>x.s===s && x.msg===msg)) out.push({kind:'e', s, e:Model.lineEnd(src, s), msg:'PDF: '+msg, pdf:true});
      i=j;
    }
    if (!out.length && /Fatal error|no output PDF/i.test(log)) out.push({kind:'e', s:base, e:base, msg:'PDF: compilazione non riuscita', pdf:true});
    if (/MiKTeX.*(install|package)|The required file .* is missing|could not find the package/i.test(log) && !out.length)
      out.push({kind:'e', s:base, e:base, msg:'PDF: MiKTeX deve scaricare dei pacchetti: attiva «installa i pacchetti mancanti» nella sua console', pdf:true});
    return out;
  }
  /* l'errore è avvenuto leggendo main.vrb? (l'ultimo «main.vrb» aperto prima dell'errore e non ancora chiuso) */
  function inVrb(log, p){
    const k=log.lastIndexOf('main.vrb', p); if (k<0) return false;
    const seg=log.slice(k, p); let d=0; for (const c of seg){ if (c==='(') d++; else if (c===')') d--; }
    return d>=0;
  }
  /* il testo del contesto (tolti gli spazi, che TeX aggiunge dopo i comandi) cercato nel frame: l'ultima occorrenza
     della coda più lunga che si trova */
  function findCtx(src, f, ctx){
    const tail=ctx.replace(/^\S*\s*->|^<[^>]*>\s*/,'').replace(/^\.\.\./,'').replace(/\s+/g,'');
    let t='', map=[];
    for (let k=f.s;k<f.e;k++) if (!/\s/.test(src[k])){ t+=src[k]; map.push(k); }
    for (let len=Math.min(40, tail.length); len>=3; len--){
      const k=t.lastIndexOf(tail.slice(-len)); if (k>=0) return map[k+len-1];
    }
    return null;
  }

  /* ---------- compilazione: una alla volta; quella in coda è sempre l'ultima chiesta ---------- */
  function request(now=false){
    clearTimeout(timer);
    if (St.view!=='pdf') return;
    const doc=St.doc, fi=St.cur;
    const tex=doc && frameTex(doc, fi);
    if (!tex){ showIssues([], doc && doc.frames.length ? 'PDF · serve un documento completo (\\documentclass … \\begin{document})' : null); sync(); return; }
    let files=[]; try { files=Compiler.files(doc); } catch(e){}
    const key=tex+'\u0000'+sig(files);
    const hit=cache.get(key);
    if (hit){ show(hit); return; }
    const job={fi, key, tex, files, doc};
    if (now) start(job); else { queued=null; markBusy(true); timer=setTimeout(()=>start(job), DELAY); }
  }
  async function start(job){
    timer=null;
    if (busy){ queued=job; return; }
    busy=true; markBusy(true);
    const r=await Compiler.compile({tex:job.tex, files:job.files, synctex:true});
    /* l'app l'ha sostituita con una più recente (la sua coda): non c'è niente da mostrare */
    if (r.superseded){ busy=false; const nx=queued; queued=null; if (nx) start(nx); else if (!timer) markBusy(false); return; }
    let res={fi:job.fi, key:job.key, ok:false, pdf:null, start:1, pages:0, ms:r.ms, issues:[], synctex:r.synctex, log:r.log};
    const m=[...String(r.log).matchAll(/\[tavolo:a=(\d+)\]/g)].pop();
    if (m) res.start=+m[1];
    if (r.ok && r.pdf){
      try {
        const lib=await PdfJs.load();
        res.pdf=await lib.getDocument({data:new Uint8Array(r.pdf), isEvalSupported:false}).promise;
        res.pages=Math.max(0, res.pdf.numPages-res.start+1);
        res.sync=SyncTeX.parse(r.synctex||'', lineMap(job.doc, job.fi));
        if (!res.pages){ res.start=1; res.pages=res.pdf.numPages; }
        res.ok=true;
      } catch(e){ res.issues=[{kind:'e', s:job.doc.frames[job.fi].s, e:job.doc.frames[job.fi].s, msg:'PDF: non si riesce a disegnare ('+(e.message||e)+')', pdf:true}]; }
    }
    if (!res.ok && !res.issues.length){
      res.issues=parseLog(String(r.log||''), job.doc, job.fi);
      if (!res.issues.length) res.issues=[{kind:'e', s:job.doc.frames[job.fi].s, e:job.doc.frames[job.fi].s, msg:'PDF: '+(r.error||'compilazione non riuscita'), pdf:true}];
      /* il consiglio dell'app (per esempio MiKTeX che deve scaricare dei pacchetti) va per primo */
      if (r.hint) res.issues.unshift({kind:'e', s:job.doc.frames[job.fi].s, e:job.doc.frames[job.fi].s, msg:'PDF: '+r.hint, pdf:true});
    }
    if (res.ok){ cache.set(job.key, res); if (cache.size>40){ const k0=cache.keys().next().value; const old=cache.get(k0); cache.delete(k0); if (old!==shown) old.pdf?.destroy?.(); } }
    busy=false;
    const next=queued; queued=null;
    /* il risultato serve solo se è ancora del frame mostrato e del testo attuale */
    if (St.view==='pdf' && job.fi===St.cur && job.doc===St.doc) show(res);
    if (next) start(next); else if (!timer) markBusy(false);
  }
  function show(res){
    if (res.ok){ shown=res; showIssues([], `PDF · compilato in ${Math.max(1,Math.round(res.ms))} ms`); }
    else showIssues(res.issues, `PDF · ${res.issues.length} ${res.issues.length===1?'errore':'errori'}`, 'err');
    markBusy(busy || !!timer);
    sync();
  }
  function showIssues(list, msg, cls='ok'){
    lastIssues=list; lastMsg=msg ? [msg, cls] : null;
    if (typeof showMsgs==='function') showMsgs();
    if (typeof updateHL==='function') updateHL();
  }
  function markBusy(on){
    const b=box(); if (!b) return;
    b.classList.toggle('busy', !!on && St.view==='pdf');
    if (on && St.view==='pdf' && !lastIssues.length) setStatus('PDF · in compilazione…', 'wrn');
    else if (!on && lastMsg) setStatus(lastMsg[0], lastMsg[1]);
  }

  /* ---------- disegno: la pagina del passo scelto, sulla stessa misura e con lo stesso zoom della slide ---------- */
  function pageFor(res){
    const steps=Overlay.info().steps||[1];
    const idx = St.step==='all' ? res.pages-1 : clamp(steps.indexOf(St.step), 0, res.pages-1);
    return res.start+Math.max(0, idx);
  }
  async function sync(){
    const b=box(), sl=$('slide'); if (!b || !sl) return;
    const on = St.view==='pdf';
    const res = on && shown && shown.fi===St.cur && shown.pdf ? shown : null;
    $('stage').classList.toggle('pdf', on);
    b.hidden = !on;
    b.classList.toggle('nopdf', on && !res);
    sl.classList.toggle('under', !!res);
    /* stessa misura, stesso zoom e stesso spazio della slide HTML che sta sotto */
    b.style.width=sl.style.width; b.style.height=sl.style.height; b.style.transform=sl.style.transform; b.style.margin=sl.style.margin;
    if (!on){ drawn=''; curPage=null; placeBoxes(); return; }
    if (lastMsg && !busy && !timer) setStatus(lastMsg[0], lastMsg[1]);
    if (!res){ curPage=null; placeBoxes(); return; }
    const page=pageFor(res);
    const k=Zoom.get(), dpr=window.devicePixelRatio||1;
    const w=sl.offsetWidth, h=sl.offsetHeight;
    const tag=res.key.length+':'+res.key.slice(-64)+'|'+page+'|'+w+'x'+h+'|'+k.toFixed(3)+'|'+dpr;
    if (tag===drawn){ placeBoxes(); return; }
    drawn=tag; const seq=++renderSeq;
    try {
      const pg=await res.pdf.getPage(page);
      const vp0=pg.getViewport({scale:1});
      const scale=Math.min(4, w*k*dpr/vp0.width);
      const vp=pg.getViewport({scale});
      const c=document.createElement('canvas'); c.width=Math.round(vp.width); c.height=Math.round(vp.height);
      c.setAttribute('aria-hidden','true');
      await pg.render({canvas:c, canvasContext:c.getContext('2d'), viewport:vp}).promise;
      if (seq!==renderSeq) return;
      b.querySelector('canvas')?.remove(); b.prepend(c);
      b.dataset.page=String(page-res.start+1); b.dataset.pages=String(res.pages);
      curPage={res, page, w:vp0.width, h:vp0.height};
      placeBoxes();
    } catch(e){ if (seq===renderSeq) drawn=''; }
  }

  /* ---------- SyncTeX nei due versi (fase C3) ---------- */
  /* punto dello schermo → punto della pagina, in punti PDF */
  function toPage(cx, cy){
    const c=box().querySelector('canvas'); if (!c || !curPage) return null;
    const r=c.getBoundingClientRect();
    return {x:(cx-r.left)/r.width*curPage.w, y:(cy-r.top)/r.height*curPage.h};
  }
  /* riga del documento nel punto (x, y) della pagina mostrata, o null */
  function lineAt(x, y){ return curPage && curPage.res.sync ? SyncTeX.lineAt(curPage.res.sync, curPage.page, x, y) : null; }
  function boxesOf(line){ return curPage && curPage.res.sync && line ? SyncTeX.boxes(curPage.res.sync, curPage.page, line) : []; }
  /* il riquadro della riga del cursore, sopra il PDF (in percentuale della pagina: lo zoom non lo sposta) */
  function placeBoxes(){
    const b=box(); if (!b) return;
    b.querySelectorAll('.sync-box').forEach(x=>x.remove());
    if (!curPage || St.view!=='pdf') return;
    const ed=$('ed'); const line=lineOf(St.src, ed.selectionStart);
    const add=(r, cls)=>{ const d=document.createElement('div'); d.className='sync-box '+cls;
      d.style.cssText=`left:${r.x/curPage.w*100}%;top:${r.y/curPage.h*100}%;width:${r.w/curPage.w*100}%;height:${r.h/curPage.h*100}%`; b.appendChild(d); };
    /* l'oggetto scelto (figura, formula, tabella): un contorno solo, intorno a tutte le sue righe */
    const o=typeof Select!=='undefined' ? Select.cur() : null;
    const ob=o && St.sel.frame===St.cur ? objBox(o) : null;
    if (ob) add(ob, 'sel');
    else for (const r of boxesOf(line)) add(r, 'line');
    if (typeof Select!=='undefined' && o) Select.place();
  }
  /* il riquadro (punti PDF) che copre tutte le righe di un oggetto, o null se nella pagina non c'è */
  function objBox(o){
    if (!o || !curPage) return null;
    const a=lineOf(St.src, o.s), z=lineOf(St.src, o.e); let u=null;
    for (let l=a;l<=z;l++) for (const r of boxesOf(l)){
      if (!u) u={...r}; else { const x1=Math.max(u.x+u.w, r.x+r.w), y1=Math.max(u.y+u.h, r.y+r.h); u.x=Math.min(u.x, r.x); u.y=Math.min(u.y, r.y); u.w=x1-u.x; u.h=y1-u.y; }
    }
    return u;
  }
  /* punti PDF → rettangolo sullo schermo (come getBoundingClientRect) */
  function toScreen(r){
    const c=box()?.querySelector('canvas'); if (!c || !curPage || !r) return null;
    const cr=c.getBoundingClientRect(), kx=cr.width/curPage.w, ky=cr.height/curPage.h;
    const left=cr.left+r.x*kx, top=cr.top+r.y*ky, width=r.w*kx, height=r.h*ky;
    return {left, top, width, height, right:left+width, bottom:top+height, x:left, y:top};
  }
  const objRect = o => toScreen(objBox(o));
  /* clic sul PDF → il cursore va alla riga nel codice (e la riga si evidenzia nel PDF) */
  function clickAt(cx, cy){
    const pt=toPage(cx, cy); if (!pt) return null;
    const line=lineAt(pt.x, pt.y); if (!line) return null;
    let p=0; for (let k=1;k<line;k++){ const q=St.src.indexOf('\n', p); if (q<0) break; p=q+1; }
    const ed=$('ed');
    if ($('left').hidden) setCode(true);
    ed.setSelectionRange(p, p);
    scrollEdTo(p);
    updatePos();
    placeBoxes();
    return line;
  }
  box()?.addEventListener('click', e=>{ if (St.view==='pdf' && !e.target.closest('.pdf-busy')) clickAt(e.clientX, e.clientY); });
  document.addEventListener('selectionchange', ()=>{ if (St.view==='pdf' && document.activeElement===$('ed')) placeBoxes(); });
  $('ed').addEventListener('keyup', ()=>{ if (St.view==='pdf') placeBoxes(); });

  /* ---------- cosa fa ricompilare: il sorgente (con ritardo), il frame (subito, o dalla cache), la vista ---------- */
  onSource(({from})=>{ if (from==='flash' || St.view!=='pdf') return; request(false); });
  Frames.onFrame(()=>{ if (St.view==='pdf') request(true); });
  onLayout(()=>sync());
  return {request, sync, frameTex, parseLog, fragileOK, lineMap, lineAt, boxesOf, clickAt, placeBoxes, page:()=>curPage,
          toPage, toScreen, objBox, objRect,
          issues:()=>St.view==='pdf' ? lastIssues : [], status:()=>St.view==='pdf' ? lastMsg : null,
          shown:()=>shown, busy:()=>busy || !!timer, cacheSize:()=>cache.size, clear(){ cache.clear(); shown=null; drawn=''; }};
})();

/* ---------- PDF compilato del documento intero, da «Esporta» (fase C5) ----------
   Il .tex così com'è, con le sue immagini e i suoi dati, in due passaggi (indice, totale dei frame, riferimenti).
   Tornando a esportare senza modifiche si scarica di nuovo lo stesso PDF, senza ricompilare. Gli errori si vedono in
   una finestra, ciascuno con la sua riga: un clic porta lì nel codice. */
const PdfExport = (()=>{
  let busy=false, last=null;
  const ok = doc => doc && doc.body && !doc.body.bare && doc.cls.node && doc.frames.length;
  async function run(){
    if (busy){ toast('Il PDF del documento è già in compilazione'); return null; }
    if (!Compiler.kind()){ toast('Per il PDF compilato serve l\'app per PC con LaTeX'); return null; }
    const doc=St.doc;
    if (!ok(doc)){ toast('Per il PDF serve un documento completo: \\documentclass … \\begin{document} … \\end{document}', 3200); return null; }
    let files=[]; try { files=Compiler.files(doc); } catch(e){}
    const key=doc.src+'\u0000'+sig(files), name=Export.stem()+'.pdf';
    const inFolder = typeof Cartella!=='undefined' && Cartella.active();
    if (last && last.key===key && !inFolder){ download(name, new Blob([last.pdf], {type:'application/pdf'})); toast('Scaricato '+name); return {ok:true, cached:true}; }
    busy=true; setStatus('PDF · compilazione del documento…', 'wrn'); hint('Compilazione del documento intero con pdfLaTeX: due passaggi', 0);
    const r=await Compiler.compile({tex:doc.src, files, synctex:false, passes:2, job:'documento', timeout:180000});
    busy=false; $('hint').classList.remove('on');
    if (r.ok){
      last={key, pdf:r.pdf};
      const t=r.ms<1000 ? r.ms+' ms' : (r.ms/1000).toFixed(1).replace('.', ',')+' s';
      /* nella cartella di lavoro l'app l'ha già salvato accanto al .tex */
      if (r.saved) toast(`Salvato ${r.saved} accanto al .tex · compilato in ${t}`, 3200);
      else {
        if (r.saveError) toast(r.saveError, 4000);
        download(name, new Blob([r.pdf], {type:'application/pdf'}));
        if (!r.saveError) toast(`Scaricato ${name} · compilato in ${t}`, 2600);
      }
      setStatus(`PDF · documento compilato in ${t}`, 'ok');
      return {ok:true};
    }
    const issues=PdfView.parseLog(String(r.log||''), doc, null);
    if (!issues.length) issues.push({kind:'e', s:0, e:0, msg:'PDF: '+(r.error||'compilazione non riuscita')});
    if (r.hint) issues.unshift({kind:'e', s:0, e:0, msg:'PDF: '+r.hint});
    setStatus(`PDF · ${issues.length} ${issues.length===1?'errore':'errori'} nel documento`, 'err');
    errors(issues, doc.src);
    return {ok:false, issues};
  }
  function errors(list, src){
    modal('PDF non compilato', `<p>pdfLaTeX si è fermato. Un clic su un errore porta alla sua riga nel codice.</p>
      <div class="pdferr">${list.map((x,k)=>`<button type="button" class="linkbtn" data-k="${k}">r ${lineOf(src, x.s)} · ${esc(x.msg.replace(/^PDF: /,''))}</button>`).join('')}</div>`);
    $('m-b').querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{
      const x=list[+b.dataset.k]; closeModal();
      if (St.src!==src) return;
      setCode(true); const ed=$('ed'); ed.focus(); ed.setSelectionRange(x.s, x.e); scrollEdTo(x.s);
    });
  }
  return {run, busy:()=>busy};
})();

/* ---------- interruttore HTML · PDF sopra la slide: compare solo con un compilatore ---------- */
(()=>{
  const sw=$('viewsw'); if (!sw) return;
  St.view='html';
  function set(v){
    const prev=St.view;
    St.view = v==='pdf' && Compiler.kind() ? 'pdf' : 'html';
    for (const b of sw.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.view===St.view));
    store.set('bm-view', St.view);
    if (St.view==='pdf' && prev!=='pdf') PdfView.request(true);
    if (St.view!=='pdf' && prev==='pdf'){ PdfView.sync(); showMsgs(); updateHL(); }
    PdfView.sync();
  }
  sw.addEventListener('click', e=>{ const b=e.target.closest('button[data-view]'); if (b) set(b.dataset.view); });
  let told=false;
  Compiler.onChange(info=>{
    sw.hidden=!info;
    /* l'app per PC c'è ma non trova LaTeX: lo si dice una volta, con garbo; l'anteprima HTML funziona come sempre */
    if (!info && Compiler.reason()==='desktop-no-tex' && !told){ told=true; hint('LaTeX non trovato: c\'è l\'anteprima HTML, il PDF vero no. Menu File → Compilatore LaTeX…', 5000); }
    sw.title = info ? `Compilatore: ${info.kind==='desktop'?'pdfLaTeX dell\'app':'server di Tavolo'}${info.version?' · '+info.version:''}` : '';
    set(info ? (store.get('bm-view')||'html') : 'html');
  });
  Compiler.available();
})();
