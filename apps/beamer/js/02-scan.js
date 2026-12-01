/* ============ LETTORE BEAMER: preambolo, frame, ambienti, oggetti incorporati, overlay ============
   Come negli altri editor della famiglia: il SORGENTE è l'unica fonte di verità, il lettore ne ricava un ALBERO di nodi
   e la vista si disegna dall'albero. Ogni nodo si porta dietro le sue posizioni nel sorgente:
     s, e    inizio e fine del nodo
     cs, ce  inizio e fine del contenuto (dopo \begin{…}<…>[…]{…} e prima di \end{…}); per i nodi foglia cs=ce=e
   I figli di un nodo coprono esattamente [cs, ce), uno dopo l'altro, con nodi «text» negli spazi tra un elemento e
   l'altro: così l'albero riscritto (Scan.write) è il sorgente identico, byte per byte, e ogni modifica può toccare
   solo il tratto di un nodo. Quello che il lettore non capisce diventa un nodo «raw»: resta com'è e nella slide si vede
   come un riquadro «codice non mostrato».
   Tipi di nodo: text · pre (preambolo) · body (documento) · frame · section · cmd · group ({…}) · env (strutture:
   elenchi, colonne, blocchi, teoremi…) · item · col (\column) · obj (figura TikZ, formula, tabella) · verb · raw */
const Scan = (()=>{

/* ---------- utilità di lettura (riprese dal lettore di Tavolo TableTeX) ---------- */
const isLetter = c => /[a-zA-Z@]/.test(c||'');
const isWS = c => c===' '||c==='\t'||c==='\n'||c==='\r';
function commentEnd(s, i, to=s.length){ const j=s.indexOf('\n', i); return (j<0||j>=to) ? to : j+1; }
function readCs(s, i){
  if (isLetter(s[i+1])){ let j=i+2; while (isLetter(s[j])) j++; return {name:s.slice(i+1,j), e:j}; }
  const cc=s.charCodeAt(i+1); const j = (cc>=0xD800 && cc<=0xDBFF) ? i+3 : i+2;
  return {name:s.slice(i+1, Math.min(j, s.length)), e:Math.min(j, s.length)};
}
/* salta spazi e commenti; non salta mai una riga vuota (fine paragrafo, che chiude gli argomenti).
   com=false lascia i commenti, nl=false si ferma anche al primo a capo */
function skipWS(s, i, to=s.length, {com=true, nl=true}={}){
  for(;;){
    const i0=i;
    while (i<to && (s[i]===' '||s[i]==='\t'||s[i]==='\r')) i++;
    if (nl && i<to && s[i]==='\n'){
      let k=i+1; while (k<to && (s[k]===' '||s[k]==='\t'||s[k]==='\r')) k++;
      if (s[k]==='\n') return i;
      i=k; continue;
    }
    if (com && nl && i<to && s[i]==='%'){ i=commentEnd(s,i,to); continue; }
    if (i===i0) return i;
  }
}
/* chiusura corrispondente: s[i] è { [ ( oppure <. Dentro [ ( < le graffe contano come un blocco unico */
function matchClose(s, i, to=s.length){
  const o=s[i], c={'{':'}','[':']','(':')','<':'>'}[o]; if (!c) return -1;
  let d=0;
  for (let j=i;j<to;j++){
    const ch=s[j];
    if (ch==='\\'){ j++; continue; }
    if (ch==='%'){ j=commentEnd(s,j,to)-1; continue; }
    if (o!=='{' && ch==='{'){ const k=matchClose(s,j,to); if (k<0) return -1; j=k; continue; }
    if (ch===o) d++;
    else if (ch===c){ d--; if (!d) return j; }
  }
  return -1;
}
function envName(s, i){
  let j=i; while (s[j]===' '||s[j]==='\t') j++;
  if (s[j]!=='{') return null;
  const k=s.indexOf('}', j); if (k<0) return null;
  const name=s.slice(j+1,k).trim();
  return /^[a-zA-Z@]+\*?$/.test(name) ? {name, e:k+1} : null;
}
/* \end{name} corrispondente a partire da i (dopo il \begin{name}); con verb=true si cerca il testo letterale */
function findEnd(s, i, name, to=s.length, verb=false){
  const tag='\\end{'+name+'}';
  if (verb){ const k=s.indexOf(tag, i); return (k<0||k+tag.length>to) ? null : {s:k, e:k+tag.length}; }
  let d=1;
  for (let j=i;j<to;j++){
    const ch=s[j];
    if (ch==='%'){ j=commentEnd(s,j,to)-1; continue; }
    if (ch!=='\\') continue;
    const cs=readCs(s,j);
    if (cs.name==='begin' || cs.name==='end'){
      const en=envName(s, cs.e);
      if (en && en.name===name){
        if (cs.name==='begin') d++;
        else if (--d===0) return {s:j, e:en.e};
      }
      if (en) { j=en.e-1; continue; }
    }
    if (cs.name==='verb'){ const dl=s[cs.e]; if (dl && !isLetter(dl) && !isWS(dl)){ const k=s.indexOf(dl, cs.e+1); if (k>0 && k<to && s.slice(cs.e+1,k).indexOf('\n')<0){ j=k; continue; } } }
    j=cs.e-1;
  }
  return null;
}

/* ---------- argomenti secondo una specifica ----------
   v = <overlay> facoltativo · o = [opzione] facoltativa · m = {argomento} obbligatorio · c = {\nome} oppure \nome
   s = asterisco facoltativo · d = <> letterale di \newenvironment<> · M = {argomento} facoltativo (titolo del frame)
   Restituisce le parti trovate (null se mancano) e la fine; per o, v e M non si salta una riga vuota. */
function readArgs(src, i, spec, to=src.length){
  const out=[]; let p=i;
  for (const k of spec){
    if (k==='s'){ if (src[p]==='*'){ out.push({s:p,e:p+1,t:'*'}); p++; } else out.push(null); continue; }
    if (k==='d'){ const q=skipWS(src,p,to,{com:false,nl:false}); if (src.startsWith('<>',q)){ out.push({s:q,e:q+2,t:'<>'}); p=q+2; } else out.push(null); continue; }
    const q = (k==='m'||k==='c') ? skipWS(src,p,to) : skipWS(src,p,to,{com:k==='M', nl:k==='M'});
    const open = k==='v' ? '<' : k==='o' ? '[' : '{';
    if (k==='c' && src[q]==='\\'){ const cs=readCs(src,q); out.push({s:q, e:cs.e, cs:q, ce:cs.e, t:src.slice(q,cs.e)}); p=cs.e; continue; }
    if (src[q]!==open){ out.push(null); if (k==='m'||k==='c') return {args:out, e:p, missing:true}; continue; }
    const c=matchClose(src,q,to);
    if (c<0){ out.push(null); return {args:out, e:p, missing:true}; }
    out.push({s:q, e:c+1, cs:q+1, ce:c, t:src.slice(q+1,c)});
    p=c+1;
  }
  return {args:out, e:p};
}

/* ---------- dizionari ---------- */
const TIKZ_ENVS = new Set(['tikzpicture','tikzcd','circuitikz']);
const TABLE_ENVS = new Set(['tabular','tabular*','tabularx','tabulary','longtable','longtable*','NiceTabular','NiceTabular*','NiceTabularX','tblr','longtblr','talltblr']);
const MATH_ENVS = new Set(['equation','equation*','align','align*','gather','gather*','multline','multline*','flalign','flalign*','alignat','alignat*','displaymath','math','eqnarray','eqnarray*']);
const VERB_ENVS = new Set(['verbatim','verbatim*','Verbatim','semiverbatim','lstlisting','minted','comment','filecontents','filecontents*']);
const LIST_ENVS = new Set(['itemize','enumerate','description']);
const BLOCK_ENVS = new Set(['block','alertblock','exampleblock']);
/* ambienti tipo teorema che beamer definisce da sé (con amsthm) */
const THM_ENVS = new Set(['definition','definitions','theorem','lemma','corollary','fact','example','examples','proof','problem','solution']);
/* contenitori che si attraversano: il loro contenuto si legge come quello del frame */
const WRAP_ENVS = {center:'', flushleft:'', flushright:'', minipage:'oom', quote:'', quotation:'', verse:'', onlyenv:'v', altenv:'v', overprint:'o', overlayarea:'mm', uncoverenv:'v', visibleenv:'v', invisibleenv:'v', actionenv:'v', figure:'o', 'figure*':'o', table:'o', small:'', footnotesize:'', scriptsize:'', large:'', Large:''};
/* intestazioni degli ambienti strutturali */
const ENV_SPEC = {itemize:'vo', enumerate:'vo', description:'vo', columns:'o', column:'vom', block:'vmv', alertblock:'vmv', exampleblock:'vmv', tcolorbox:'o'};
/* comandi che definiscono qualcosa: i loro argomenti non si interpretano (dentro ci sono frame e ambienti finti) */
const DEF_SPEC = {newcommand:'scoom', renewcommand:'scoom', providecommand:'scoom', DeclareRobustCommand:'scoom', newenvironment:'sdmoomm', renewenvironment:'sdmoomm',
  newtheorem:'smomo', theoremstyle:'m', newtcbtheorem:'ommmm', renewtcbtheorem:'ommmm', newtcolorbox:'omoom', renewtcolorbox:'omoom', tcbset:'m', tcbuselibrary:'m',
  AtBeginSection:'om', AtBeginSubsection:'om', AtBeginSubsubsection:'om', AtBeginPart:'m', AtBeginLecture:'m', AtBeginDocument:'m', AtEndDocument:'m', AtBeginNote:'m', AtEndNote:'m',
  setbeamertemplate:'svmoo', defbeamertemplate:'svmmom', addtobeamertemplate:'mmm', setbeamercolor:'svmm', setbeamerfont:'svmm', setbeamersize:'m', setbeamercovered:'m', usebackgroundtemplate:'m',
  pgfplotsset:'m', tikzset:'m', usetikzlibrary:'m', usepgfplotslibrary:'m', lstset:'m', hypersetup:'m', sisetup:'m', definecolor:'ommm', colorlet:'omm', DeclareMathOperator:'smm',
  newcounter:'mo', setcounter:'mm', setlength:'cm', addtolength:'cm', logo:'m', titlegraphic:'m', mode:'v', includeonlyframes:'m', includeonlylecture:'m', graphicspath:'m', bibliographystyle:'m', bibliography:'m', input:'m', include:'m'};
/* metadati del documento (preambolo o corpo, fuori dai frame) */
const META_SPEC = {documentclass:'om', usepackage:'om', RequirePackage:'om', usetheme:'om', usecolortheme:'om', usefonttheme:'om', useinnertheme:'om', useoutertheme:'om',
  title:'om', subtitle:'om', author:'om', institute:'om', date:'om', subject:'om', keywords:'om'};
/* comandi riconosciuti dentro i frame: gli argomenti si leggono e il loro contenuto, se è testo, si attraversa */
const FRAME_CMD = {frametitle:'vom', framesubtitle:'vm', pause:'o', includegraphics:'vom', titlepage:'', maketitle:'', tableofcontents:'o',
  only:'vmv', uncover:'vm', visible:'vm', invisible:'vm', onslide:'sv', alert:'vm', alt:'vmm', temporal:'vmmm', structure:'vm',
  textbf:'vm', textit:'vm', emph:'vm', textsc:'vm', texttt:'vm', underline:'m', textcolor:'vmm', color:'vom', note:'vom', footnote:'vom',
  column:'om', item:'vo', hfill:'', vfill:'', vspace:'sm', hspace:'sm', centering:'', newline:'', par:'', medskip:'', bigskip:'', smallskip:'', framebreak:'', noframenumbering:''};
/* argomenti che contengono testo da leggere (gli altri, come larghezze e opzioni, restano testo) */
const TEXT_ARGS = {frametitle:[2], framesubtitle:[1], only:[1], uncover:[1], visible:[1], invisible:[1], alert:[1], alt:[1,2], temporal:[1,2,3], structure:[1],
  textbf:[1], textit:[1], emph:[1], textsc:[1], texttt:[1], underline:[0], textcolor:[2], note:[2], footnote:[2]};

/* ---------- costruzione dei nodi ---------- */
const node = (type, s, e, extra={}) => ({type, s, e, cs:extra.cs??e, ce:extra.ce??e, children:[], ...extra});
/* riempie con nodi text gli spazi tra i figli dentro [a,b) */
function tile(kids, a, b){
  const out=[]; let p=a;
  for (const k of kids){ if (k.s>p) out.push(node('text',p,k.s)); out.push(k); p=k.e; }
  if (b>p) out.push(node('text',p,b));
  return out;
}

/* ---------- lettura ---------- */
function parse(src, defs=null){
  const D = defs || collectDefs(src);
  const issues=[];
  const ctx = {src, D, issues};
  const root = node('root', 0, src.length, {cs:0, ce:src.length});
  const bd = findTop(src, 'begin', 'document');
  let kids=[];
  if (bd){
    const pre = node('pre', 0, bd.s, {cs:0, ce:bd.s}); pre.children = tile(parseTop(ctx, 0, bd.s), 0, bd.s);
    const ed = findEnd(src, bd.e, 'document');
    const be = ed ? ed.s : src.length;
    const body = node('body', bd.s, ed ? ed.e : src.length, {cs:bd.e, ce:be});
    body.children = tile(parseTop(ctx, bd.e, be), bd.e, be);
    if (!ed) issues.push({kind:'e', s:bd.s, e:bd.e, msg:'manca \\end{document}'});
    kids=[pre, body];
  } else {
    /* senza \begin{document}: un file con i soli frame (per esempio incluso con \input) */
    const body = node('body', 0, src.length, {cs:0, ce:src.length, bare:true});
    body.children = tile(parseTop(ctx, 0, src.length), 0, src.length);
    kids=[body];
  }
  root.children = tile(kids, 0, src.length);
  return {root, issues, defs:D};
}
/* \begin{document} o \end{document} fuori dai commenti */
function findTop(src, kind, name){
  const tag='\\'+kind+'{'+name+'}';
  let i=0;
  while ((i=src.indexOf(tag,i))>=0){
    const ls=src.lastIndexOf('\n', i-1)+1; let com=false;
    for (let k=ls;k<i;k++){ if (src[k]==='\\'){ k++; continue; } if (src[k]==='%'){ com=true; break; } }
    if (!com) return {s:i, e:i+tag.length};
    i+=tag.length;
  }
  return null;
}

/* ---------- definizioni del documento: \newtheorem, \newenvironment, \newtcbtheorem, \newtcolorbox ----------
   Si leggono prima di tutto il resto, perché decidono come leggere gli ambienti dentro i frame. */
function collectDefs(src){
  const D = {thm:new Map(), env:new Map(), tcb:new Map(), box:new Map(), cmds:[]};
  let style='plain';
  for (let i=0;i<src.length;i++){
    const ch=src[i];
    if (ch==='%'){ i=commentEnd(src,i)-1; continue; }
    if (ch!=='\\') continue;
    const cs=readCs(src,i); const nm=cs.name;
    if (nm==='begin'){ const en=envName(src,cs.e); if (en && VERB_ENVS.has(en.name)){ const f=findEnd(src,en.e,en.name,src.length,true); if (f){ i=f.e-1; continue; } } }
    const spec = DEF_SPEC[nm];
    if (!spec){ i=cs.e-1; continue; }
    const r = readArgs(src, cs.e, spec);
    const a = r.args;
    const t = x => x ? x.t.trim() : null;
    if (nm==='theoremstyle' && a[0]) style=t(a[0]);
    else if (nm==='newtheorem' && a[1] && a[3]) D.thm.set(t(a[1]), {name:t(a[3]), star:!!a[0], style, s:i, e:r.e});
    else if ((nm==='newenvironment'||nm==='renewenvironment') && a[2] && a[5]){
      D.env.set(t(a[2]), {n: a[3] ? parseInt(a[3].t)||0 : 0, opt: !!a[4], ov: !!a[1], begin:a[5].t, end:a[6]?a[6].t:'', s:i, e:r.e, renew:nm==='renewenvironment'});
    }
    else if ((nm==='newtcbtheorem'||nm==='renewtcbtheorem') && a[1] && a[2]) D.tcb.set(t(a[1]), {name:t(a[2]), opts:a[3]?a[3].t:'', prefix:a[4]?t(a[4]):'', s:i, e:r.e});
    else if ((nm==='newtcolorbox'||nm==='renewtcolorbox') && a[1]) D.box.set(t(a[1]), {n: a[2] ? parseInt(a[2].t)||0 : 0, opt: !!a[3], opts:a[4]?a[4].t:'', s:i, e:r.e});
    i = Math.max(i, r.e-1);
  }
  return D;
}
/* specifica dell'intestazione per un ambiente definito nel file */
function userEnvSpec(D, name){
  if (D.tcb.has(name)) return 'omm';         /* \begin{definizione}[opzioni]{titolo}{etichetta} */
  if (D.box.has(name)){ const b=D.box.get(name); return (b.opt?'o':'')+'m'.repeat(Math.max(0,b.n-(b.opt?1:0))); }
  if (D.env.has(name)){ const b=D.env.get(name); return (b.ov?'v':'')+(b.opt?'o':'')+'m'.repeat(Math.max(0,b.n-(b.opt?1:0))); }
  if (D.thm.has(name) || THM_ENVS.has(name)) return 'vov';
  return null;
}

/* ---------- livello superiore: preambolo e corpo, fuori dai frame ---------- */
function parseTop(ctx, a, b){
  const {src}=ctx; const out=[];
  for (let i=a;i<b;i++){
    const ch=src[i];
    if (ch==='%'){ i=commentEnd(src,i,b)-1; continue; }
    if (ch==='{'){
      const c=matchClose(src,i,b); if (c<0) continue;
      const g=node('group', i, c+1, {cs:i+1, ce:c}); g.children=tile(parseTop(ctx, i+1, c), i+1, c);
      out.push(g); i=c; continue;
    }
    if (ch!=='\\') continue;
    const cs=readCs(src,i); const nm=cs.name;
    if (nm==='begin'){
      const en=envName(src,cs.e); if (!en){ i=cs.e-1; continue; }
      if (en.name==='frame'){ const f=parseFrameEnv(ctx, i, en, b); out.push(f); i=f.e-1; continue; }
      /* qualunque altro ambiente fuori dai frame resta com'è */
      const f=findEnd(src, en.e, en.name, b, VERB_ENVS.has(en.name));
      const n=node('raw', i, f?f.e:b, {name:en.name}); out.push(n); i=n.e-1;
      if (!f) ctx.issues.push({kind:'e', s:i, e:en.e, msg:`manca \\end{${en.name}}`});
      continue;
    }
    if (nm==='frame' && !isLetter(src[cs.e])){
      const f=parseFrameCmd(ctx, i, cs.e, b); if (f){ out.push(f); i=f.e-1; continue; }
    }
    if (nm==='maketitle'){ out.push(node('frame', i, cs.e, {kind:'maketitle', name:'maketitle'})); i=cs.e-1; continue; }
    if (/^(part|section|subsection|subsubsection)$/.test(nm)){
      const r=readArgs(src, cs.e, 'svom', b);
      out.push(node('section', i, r.e, {name:nm, star:!!r.args[0], ov:r.args[1], short:r.args[2], title:r.args[3]})); i=r.e-1; continue;
    }
    if (nm==='appendix' || nm==='againframe' || nm==='lecture'){
      const r = nm==='againframe' ? readArgs(src, cs.e, 'vom', b) : nm==='lecture' ? readArgs(src, cs.e, 'omm', b) : {args:[], e:cs.e};
      out.push(node('cmd', i, r.e, {name:nm, args:r.args})); i=r.e-1; continue;
    }
    if (META_SPEC[nm] || DEF_SPEC[nm]){
      const r=readArgs(src, cs.e, META_SPEC[nm]||DEF_SPEC[nm], b);
      const n=node('cmd', i, r.e, {name:nm, args:r.args, def:!!DEF_SPEC[nm]});
      /* \mode<presentation>{…}: dentro il gruppo ci possono essere frame */
      if (nm==='mode'){ const q=skipWS(src,r.e,b); if (src[q]==='{'){ const c=matchClose(src,q,b); if (c>0){ const g=node('group',q,c+1,{cs:q+1,ce:c}); g.children=tile(parseTop(ctx,q+1,c),q+1,c); n.e=c+1; n.cs=r.e; n.ce=c+1; n.children=tile([g], r.e, c+1); } } }
      out.push(n); i=n.e-1; continue;
    }
    if (nm==='verb'){ i=skipVerb(src, i, cs.e, b)-1; continue; }
    if (DEF_PRIM.has(nm)){ const e=skipDef(src, nm, cs.e, b); out.push(node('cmd', i, e, {name:nm, args:[], def:true})); i=e-1; continue; }
    i=cs.e-1;
  }
  return out;
}
/* \def\nome#1#2{…} e \let\a\b: si salta tutto, senza interpretare */
const DEF_PRIM = new Set(['def','gdef','edef','xdef','let','newcommand*','futurelet']);
function skipDef(src, nm, p, b){
  let q=skipWS(src,p,b);
  if (src[q]==='\\') q=readCs(src,q).e;
  if (nm==='let'){ q=skipWS(src,q,b); if (src[q]==='=') q=skipWS(src,q+1,b); return src[q]==='\\' ? readCs(src,q).e : Math.min(b,q+1); }
  while (q<b && src[q]!=='{' && src[q]!=='\n') q++;
  if (src[q]!=='{') return q;
  const c=matchClose(src,q,b); return c<0 ? q : c+1;
}
function skipVerb(src, i, p, b){
  if (src[p]==='*') p++;
  const dl=src[p]; if (!dl || isLetter(dl) || isWS(dl)) return p;
  const k=src.indexOf(dl, p+1); return (k<0||k>=b) ? p : k+1;
}

/* ---------- frame ----------
   \begin{frame}<overlay>[<overlay predefinito>][opzioni]{titolo}{sottotitolo} … \end{frame}
   \frame<overlay>[opzioni]{contenuto} (la forma vecchia) e \maketitle fuori dai frame, che ne crea uno. */
function frameHeader(src, p, b){
  const h={}; let q=p;
  for (;;){
    const r=skipWS(src,q,b,{com:false,nl:false});
    if (src[r]==='<' && !h.ov && !h.opt){ const c=matchClose(src,r,b); if (c<0) break; h.ov={s:r,e:c+1,cs:r+1,ce:c,t:src.slice(r+1,c)}; q=c+1; continue; }
    if (src[r]==='['){
      const c=matchClose(src,r,b); if (c<0) break;
      const part={s:r,e:c+1,cs:r+1,ce:c,t:src.slice(r+1,c)};
      if (/^\s*</.test(part.t) && !h.dov && !h.opt) h.dov=part; else if (!h.opt) h.opt=part; else if (!h.env) h.env=part; else break;
      q=c+1; continue;
    }
    break;
  }
  return {h, e:q};
}
function frameOpts(t){
  const o={}; if (!t) return o;
  for (const x of splitTop(t)){ const m=/^\s*([^=]+?)\s*(?:=\s*(.*?))?\s*$/.exec(x); if (m && m[1]) o[m[1]] = m[2]===undefined ? true : m[2]; }
  return o;
}
function splitTop(t){ const out=[]; let d=0, p=0; for (let i=0;i<t.length;i++){ const c=t[i]; if (c==='{') d++; else if (c==='}') d--; else if (c===',' && !d){ out.push(t.slice(p,i)); p=i+1; } } out.push(t.slice(p)); return out.filter(x=>x.trim()); }
function parseFrameEnv(ctx, i, en, b){
  const {src}=ctx;
  const hd=frameHeader(src, en.e, b); const h=hd.h;
  const opts=frameOpts(h.opt && h.opt.t);
  const fragile = !!opts.fragile;
  const f=findEnd(src, hd.e, 'frame', b, fragile);
  if (!f) ctx.issues.push({kind:'e', s:i, e:en.e, msg:'manca \\end{frame}'});
  const ce=f?f.s:b, e=f?f.e:b;
  /* titolo e sottotitolo tra graffe, subito dopo le opzioni (non oltre una riga vuota) */
  let q=hd.e; let title=null, sub=null;
  const r1=readArgs(src, q, 'M', ce); if (r1.args[0]){ title=r1.args[0]; q=r1.e; const r2=readArgs(src, q, 'M', ce); if (r2.args[0]){ sub=r2.args[0]; q=r2.e; } }
  const n=node('frame', i, e, {kind:'env', name:'frame', cs:q, ce, ov:h.ov||null, dov:h.dov||null, opt:h.opt||null, opts, title, sub, fragile, closed:!!f});
  n.children = tile(parseBlock(ctx, q, ce), q, ce);
  return n;
}
function parseFrameCmd(ctx, i, p, b){
  const {src}=ctx;
  const hd=frameHeader(src, p, b);
  const q=skipWS(src, hd.e, b);
  if (src[q]!=='{') return null;
  const c=matchClose(src, q, b); if (c<0) return null;
  const n=node('frame', i, c+1, {kind:'cmd', name:'frame', cs:q+1, ce:c, ov:hd.h.ov||null, dov:hd.h.dov||null, opt:hd.h.opt||null, opts:frameOpts(hd.h.opt&&hd.h.opt.t), title:null, sub:null, closed:true});
  n.children = tile(parseBlock(ctx, q+1, c), q+1, c);
  return n;
}

/* ---------- contenuto di un frame (e di blocchi, elenchi, colonne, gruppi) ----------
   split: 'item' negli elenchi e 'column' nelle colonne: ogni \item o \column apre un nodo che arriva al successivo. */
function parseBlock(ctx, a, b, split=null){
  const {src, D}=ctx; const out=[];
  let seg=null;   /* il nodo item/col aperto */
  const push = n => { if (seg) seg.kids.push(n); else out.push(n); };
  const closeSeg = at => { if (!seg) return; const n=seg.node; n.e=at; n.ce=at; n.children=tile(seg.kids, n.cs, at); out.push(n); seg=null; };
  for (let i=a;i<b;i++){
    const ch=src[i];
    if (ch==='%'){ i=commentEnd(src,i,b)-1; continue; }
    if (ch==='{'){
      const c=matchClose(src,i,b); if (c<0) continue;
      const g=node('group', i, c+1, {cs:i+1, ce:c}); g.children=tile(parseBlock(ctx, i+1, c), i+1, c);
      push(g); i=c; continue;
    }
    if (ch==='$'){
      const m=readDollar(src, i, b); if (m){ push(m); i=m.e-1; continue; }
      continue;
    }
    if (ch!=='\\') continue;
    const cs=readCs(src,i); const nm=cs.name;
    if (nm==='[' || nm==='('){
      const close = nm==='[' ? '\\]' : '\\)';
      const k=findClose(src, cs.e, close, b);
      if (k>=0){ push(node('obj', i, k+2, {kind:'formula', name:nm==='['?'\\[':'\\(', display:nm==='[', cs:cs.e, ce:k, inner:{s:cs.e,e:k}})); i=k+1; continue; }
      i=cs.e-1; continue;
    }
    if (nm==='verb'){ i=skipVerb(src, i, cs.e, b)-1; continue; }
    if (DEF_PRIM.has(nm)){ const e=skipDef(src, nm, cs.e, b); push(node('cmd', i, e, {name:nm, args:[], def:true})); i=e-1; continue; }
    if (nm==='begin'){
      const en=envName(src,cs.e); if (!en){ i=cs.e-1; continue; }
      const n=parseEnv(ctx, i, en, b); push(n); i=n.e-1; continue;
    }
    if (split && nm===split && !isLetter(src[cs.e])){
      closeSeg(i);
      const r=readArgs(src, cs.e, FRAME_CMD[nm], b);
      const n=node(nm==='item'?'item':'col', i, b, {name:nm, cs:r.e, args:r.args, ov: nm==='item' ? r.args[0] : null, label: nm==='item' ? r.args[1] : null, width: nm==='column' ? r.args[1] : null, place: nm==='column' ? r.args[0] : null});
      seg={node:n, kids:[]}; i=r.e-1; continue;
    }
    if (DEF_SPEC[nm] && nm!=='input' && nm!=='include'){
      const r=readArgs(src, cs.e, DEF_SPEC[nm], b);
      push(node('cmd', i, r.e, {name:nm, args:r.args, def:true})); i=r.e-1; continue;
    }
    if (FRAME_CMD[nm]!==undefined && !(nm==='item'||nm==='column')){
      const n=readCmd(ctx, i, cs, nm, b); push(n); i=n.e-1; continue;
    }
    i=cs.e-1;
  }
  closeSeg(b);
  return out;
}
/* un comando riconosciuto: gli argomenti di testo diventano gruppi letti a loro volta */
function readCmd(ctx, i, cs, nm, b){
  const {src}=ctx;
  const r=readArgs(src, cs.e, FRAME_CMD[nm], b);
  /* \onslide e \pause senza graffe non hanno contenuto; \onslide<2>{…} sì */
  let e=r.e;
  const n=node('cmd', i, e, {name:nm, args:r.args, ov: FRAME_CMD[nm].includes('v') ? r.args[FRAME_CMD[nm].indexOf('v')] : null, cs:cs.e, ce:e});
  if (nm==='onslide'){ const q=skipWS(src,e,b,{com:false,nl:false}); if (src[q]==='{'){ const c=matchClose(src,q,b); if (c>0){ r.args.push({s:q,e:c+1,cs:q+1,ce:c,t:src.slice(q+1,c)}); e=n.e=n.ce=c+1; n.textArgs=[r.args.length-1]; } } }
  const ta = n.textArgs || TEXT_ARGS[nm] || [];
  const kids=[];
  for (const k of ta){ const x=r.args[k]; if (!x || src[x.s]!=='{') continue; const g=node('group', x.s, x.e, {cs:x.cs, ce:x.ce, arg:k}); g.children=tile(parseBlock(ctx, x.cs, x.ce), x.cs, x.ce); kids.push(g); }
  n.children = tile(kids, n.cs, n.ce);
  return n;
}
function findClose(src, p, tag, b){
  for (let j=p;j<b;j++){ if (src[j]==='%'){ j=commentEnd(src,j,b)-1; continue; } if (src.startsWith(tag,j)) return j; if (src[j]==='\\') j++; }
  return -1;
}
/* $…$ e $$…$$ (si ignora \$) */
function readDollar(src, i, b){
  const dbl = src[i+1]==='$';
  const st = i + (dbl?2:1);
  for (let j=st;j<b;j++){
    const c=src[j];
    if (c==='\\'){ j++; continue; }
    if (c==='%'){ j=commentEnd(src,j,b)-1; continue; }
    if (c==='$'){
      if (dbl){ if (src[j+1]==='$') return node('obj', i, j+2, {kind:'formula', name:'$$', display:true, cs:st, ce:j, inner:{s:st,e:j}}); return null; }
      if (j===st) return null;
      return node('obj', i, j+1, {kind:'formula', name:'$', display:false, cs:st, ce:j, inner:{s:st,e:j}});
    }
    if (!dbl && c==='\n' && /^\s*\n/.test(src.slice(j+1, j+40))) return null;   /* una riga vuota chiude il paragrafo */
  }
  return null;
}

/* ---------- ambienti dentro i frame ---------- */
function parseEnv(ctx, i, en, b){
  const {src, D, issues}=ctx; const name=en.name;
  const verb = VERB_ENVS.has(name);
  const f=findEnd(src, en.e, name, b, verb);
  if (!f) issues.push({kind:'e', s:i, e:en.e, msg:`manca \\end{${name}}`});
  const ce=f?f.s:b, e=f?f.e:b;
  if (verb) return node('verb', i, e, {name, cs:en.e, ce});
  if (TIKZ_ENVS.has(name)){
    const inner=src.slice(en.e, ce);
    const sub = name==='tikzcd' ? 'tikzcd' : name==='circuitikz' || /\\begin\{circuitikz\}|\bto\s*\[/.test(inner) && /\\draw/.test(inner) && /\b(R|C|L|battery|american|european)\b/.test(inner) ? 'circuitikz' : /\\begin\{(axis|semilogxaxis|semilogyaxis|loglogaxis|polaraxis)\}/.test(inner) ? 'pgfplots' : /\\umlclass|\\umlnote|\\begin\{umlseqdiag\}/.test(inner) ? 'uml' : 'tikz';
    return node('obj', i, e, {kind:'tikz', sub, name, cs:en.e, ce});
  }
  if (TABLE_ENVS.has(name)) return node('obj', i, e, {kind:'tabella', name, cs:en.e, ce, inner:{s:i, e}});
  if (MATH_ENVS.has(name)) return node('obj', i, e, {kind:'formula', name, display:true, cs:en.e, ce, inner:{s:en.e, e:ce}});
  /* table intorno a una tabella: l'oggetto è tutto l'ambiente, con la didascalia */
  if (name==='table' || name==='table*'){
    const tab = findInner(src, en.e, ce, TABLE_ENVS);
    if (tab) return node('obj', i, e, {kind:'tabella', name, cs:en.e, ce, inner:tab, wrap:true});
  }
  let spec=null, role=null;
  if (LIST_ENVS.has(name)){ spec=ENV_SPEC[name]; role='list'; }
  else if (name==='columns'){ spec='o'; role='columns'; }
  else if (name==='column'){ spec='om'; role='column'; }
  else if (BLOCK_ENVS.has(name)){ spec='vmv'; role='block'; }
  else if (name==='tcolorbox'){ spec='o'; role='box'; }
  else if (D.tcb.has(name)){ spec=userEnvSpec(D,name); role='tcb'; }
  else if (D.box.has(name)){ spec=userEnvSpec(D,name); role='box'; }
  else if (D.thm.has(name) || THM_ENVS.has(name) && !D.env.has(name)){ spec='vov'; role='thm'; }
  else if (D.env.has(name)){ spec=userEnvSpec(D,name); role='custom'; }
  else if (WRAP_ENVS[name]!==undefined){ spec=WRAP_ENVS[name]; role='wrap'; }
  if (role===null) return node('raw', i, e, {name, cs:en.e, ce});
  const r=readArgs(src, en.e, spec, ce);
  /* gli argomenti mancanti non sono un errore del lettore: l'ambiente resta, con quello che c'è */
  const args=r.args; const cs=r.e;
  const n=node('env', i, e, {name, role, cs, ce, args, spec, closed:!!f});
  const vi=spec.indexOf('v'); n.ov = vi>=0 ? args[vi] : null;
  if (role==='block') n.title=args[1]||null;
  if (role==='thm') n.title=args[1]||null;
  if (role==='tcb') n.title=args[1]||null;
  if (role==='column'){ n.place=args[0]; n.width=args[1]; }
  if (role==='list'){ n.dov = args[1] && /^\s*</.test(args[1].t) ? args[1] : null; }
  n.children = tile(parseBlock(ctx, cs, ce, role==='list' ? 'item' : role==='columns' ? 'column' : null), cs, ce);
  return n;
}
function findInner(src, a, b, set){
  for (let j=a;j<b;j++){
    if (src[j]==='%'){ j=commentEnd(src,j,b)-1; continue; }
    if (src.startsWith('\\begin',j)){ const en=envName(src,j+6); if (en && set.has(en.name)){ const f=findEnd(src,en.e,en.name,b); if (f) return {s:j, e:f.e}; } }
  }
  return null;
}

/* ---------- riscrittura: l'albero torna testo, pezzo per pezzo ---------- */
function write(src, n){
  if (!n.children.length) return src.slice(n.s, n.e);
  let out=src.slice(n.s, n.cs);
  for (const k of n.children) out+=write(src, k);
  return out+src.slice(n.ce, n.e);
}
/* controllo delle posizioni: i figli coprono [cs,ce) senza buchi né sovrapposizioni */
function check(n, errs=[]){
  if (!(n.s<=n.cs && n.cs<=n.ce && n.ce<=n.e)) errs.push(`${n.type} ${n.name||''} @${n.s}: posizioni ${n.s},${n.cs},${n.ce},${n.e}`);
  if (n.children.length){
    let p=n.cs;
    for (const k of n.children){ if (k.s!==p) errs.push(`${n.type} ${n.name||''} @${n.s}: figlio ${k.type} a ${k.s} invece di ${p}`); p=k.e; check(k, errs); }
    if (p!==n.ce) errs.push(`${n.type} ${n.name||''} @${n.s}: i figli finiscono a ${p} invece di ${n.ce}`);
  }
  return errs;
}
function walk(n, fn, parent=null){ if (fn(n, parent)===false) return; for (const k of n.children) walk(k, fn, n); }

return {parse, write, check, walk, readArgs, matchClose, findEnd, readCs, skipWS, splitTop, frameOpts, collectDefs,
  TIKZ_ENVS, TABLE_ENVS, MATH_ENVS, THM_ENVS, BLOCK_ENVS, LIST_ENVS};
})();
