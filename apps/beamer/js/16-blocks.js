/* ============ BLOCCHI COLORATI: definizioni, teoremi, esempi… ============
   Beamer ha già gli ambienti con il titolo colorato (block, alertblock, exampleblock e i teoremi di amsthm). Qui si
   aggiungono blocchi con un colore per tipo, scritti in LaTeX pulito, in uno di due modi:
     beamer (predefinito, nessun pacchetto in più): un ambiente che avvolge il teorema di beamer
       \colorlet{defcolor}{blue}
       \newenvironment<>{defblock}[1][]{%
         \setbeamercolor{block title}{bg=defcolor!70!black,fg=white}%
         \setbeamercolor{block body}{bg=defcolor!8}%
         \begin{definition}#2[#1]}{\end{definition}}
       uso: \begin{defblock}[Velocità] … \end{defblock}   (nomi in italiano da babel, overlay con <…>)
     tcolorbox: \usepackage[most]{tcolorbox} e
       \colorlet{defcolor}{blue}
       \newtcbtheorem{defblock}{Definizione}{enhanced,colback=defcolor!5,colframe=defcolor!70!black,fonttitle=\bfseries}{def}
       uso: \begin{defblock}{Velocità}{}
   Il colore di ogni tipo sta in una sola riga (\colorlet o \definecolor): cambiarlo riscrive solo quella riga.
   Le definizioni vanno nel preambolo, nel gruppo «% Tavolo Beamer: blocchi colorati», solo quando servono. */
const Blocks = (()=>{
  const MARK = '% Tavolo Beamer: blocchi colorati';
  const LOCAL = '% Tavolo Beamer: colore solo per questo blocco';
  const SWATCHES = [['Blu','blue','#1f4fd1'],['Verde','green!50!black','#007f00'],['Arancio','orange','#ff8000'],['Rosso','red!80!black','#cc0000'],
                    ['Viola','violet','#800080'],['Grigio','gray','#808080'],['Azzurro','cyan!60!black','#009999'],['Marrone','brown','#bf8040']];
  /* tipi pronti: env = ambiente colorato, base = ambiente di beamer o creato con \newtheorem (thm:true), name = nome in italiano */
  const TYPES = {
    def:   {env:'defblock',   base:'definition',   name:'Definizione',   col:'blue'},
    thm:   {env:'thmblock',   base:'theorem',      name:'Teorema',       col:'red!80!black'},
    lem:   {env:'lemblock',   base:'lemma',        name:'Lemma',         col:'violet'},
    cor:   {env:'corblock',   base:'corollary',    name:'Corollario',    col:'orange'},
    ex:    {env:'exblock',    base:'example',      name:'Esempio',       col:'green!50!black'},
    proof: {env:'proofblock', base:'proof',        name:'Dimostrazione', col:'gray'},
    oss:   {env:'ossblock',   base:'osservazione', name:'Osservazione',  col:'cyan!60!black', thm:true},
    eser:  {env:'eserblock',  base:'esercizio',    name:'Esercizio',     col:'orange',        thm:true},
    prop:  {env:'propblock',  base:'proposizione', name:'Proposizione',  col:'red!80!black',  thm:true},
    legge: {env:'leggeblock', base:'legge',        name:'Legge',         col:'blue',          thm:true},
    esper: {env:'esperblock', base:'esperimento',  name:'Esperimento',   col:'orange',        thm:true},
  };
  const COLLECTIONS = {
    matematica: {label:'Matematica', types:[['def','blue'],['thm','red!80!black'],['ex','green!50!black'],['proof','gray']]},
    fisica:     {label:'Fisica',     types:[['legge','blue'],['esper','orange'],['oss','green!50!black']]},
    neutra:     {label:'Neutra',     types:[['def','gray'],['thm','darkgray'],['ex','gray']]},
  };
  /* voci del menu Blocco: nativi di beamer e tipi colorati (se il documento li ha già, si usano quelli) */
  const MENU = [['block','Blocco'],['alertblock','Attenzione'],['exampleblock','Esempio'],['def','Definizione'],['thm','Teorema'],['lem','Lemma'],['cor','Corollario'],['proof','Dimostrazione'],['oss','Osservazione'],['eser','Esercizio']];
  const NATIVE_BASES = new Set(['definition','theorem','lemma','corollary','example','proof','fact','definitions','examples','problem','solution']);
  const prefixOf = env => env.replace(/block$/,'');
  const colorName = env => prefixOf(env)+'color';
  const slug = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z]/g,'');

  /* ---------- che cosa c'è già nel documento ---------- */
  function defined(doc){
    /* tipi colorati: ambienti del file che finiscono in «block» e hanno il loro colore (\colorlet{…color}) */
    const out=[]; const cols=colorCmds(doc);
    for (const [env, d] of doc.defs.env) if (/block$/.test(env) && !/^(alert|example)?block$/.test(env)){ const m=/\\begin\{([^}]+)\}/.exec(d.begin); out.push({env, mode:'beamer', base:m?m[1]:null, def:d, color:cols.get(colorName(env))||null}); }
    for (const [env, d] of doc.defs.tcb) if (/block$/.test(env)) out.push({env, mode:'tcb', name:d.name, def:d, color:cols.get(colorName(env))||null});
    for (const x of out){ const t=Object.values(TYPES).find(t=>t.env===x.env); x.type=t||null; x.label = x.name || (t && t.name) || thmName(doc, x.base) || x.env; }
    return out;
  }
  function thmName(doc, base){ if (!base) return null; const d=doc.defs.thm.get(base); if (d) return d.name; return Render.THM_NAMES.it[base]||null; }
  /* \colorlet{X}{…} e \definecolor{X}{…}{…} del preambolo, per nome */
  function colorCmds(doc){
    const m=new Map(); if (!doc.pre) return m;
    Scan.walk(doc.pre, n=>{ if (n.type==='cmd' && (n.name==='colorlet'||n.name==='definecolor') && n.args[1]) m.set(n.args[1].t.trim(), n); });
    return m;
  }
  function mode(doc){
    const d=defined(doc);
    if (d.some(x=>x.mode==='tcb')) return 'tcb';
    if (d.some(x=>x.mode==='beamer')) return 'beamer';
    return store.get('bm-blockmode')==='tcb' ? 'tcb' : 'beamer';
  }
  const hasBabelIt = doc => !!doc.cls.opts.italian || doc.packages.some(p=>/^(babel|polyglossia)$/.test(p.name) && /italian/.test(p.opts));
  const TRANSLATOR = '\\uselanguage{Italian}\\languagepath{Italian}';
  /* i nomi dei teoremi di beamer sono in italiano? (vedi TeX.thmLang: serve la classe con italian o \uselanguage) */
  const thmItalian = doc => TeX.thmLang(doc)==='it';
  /* righe per avere i nomi in italiano: babel se manca, e l'avviso a translator */
  function italianEdits(doc){
    const out=[];
    if (thmItalian(doc)) return out;
    const babel=doc.packages.find(p=>/^(babel|polyglossia)$/.test(p.name));
    if (!babel){ const e=pkgEdit(doc, '\\usepackage[italian]{babel}\n'+TRANSLATOR); out.push(e); }
    else if (hasBabelIt(doc)){ const le=Model.lineEnd(doc.src, babel.node.e); out.push({s:le, e:le, text:'\n'+TRANSLATOR}); }
    return out;
  }
  const hasBabel = doc => doc.packages.some(p=>/^(babel|polyglossia)$/.test(p.name));
  const hasPkg = (doc, name) => doc.packages.some(p=>p.name===name);

  /* ---------- testo delle definizioni ---------- */
  function colorLine(env, col){
    const cn=colorName(env);
    if (/^#[0-9a-fA-F]{6}$/.test(col)) return `\\definecolor{${cn}}{HTML}{${col.slice(1).toUpperCase()}}`;
    return `\\colorlet{${cn}}{${col}}`;
  }
  function defText(t, m, unit='  '){
    const cn=colorName(t.env);
    if (m==='tcb') return `\\newtcbtheorem{${t.env}}{${t.name}}{enhanced,colback=${cn}!5,colframe=${cn}!70!black,fonttitle=\\bfseries}{${prefixOf(t.env)}}`;
    const open = t.base==='proof' ? `\\begin{proof}#2[#1]` : `\\begin{${t.base}}#2[#1]`;
    return `\\newenvironment<>{${t.env}}[1][${t.base==='proof'?'\\proofname':''}]{%\n${unit}\\setbeamercolor{block title}{bg=${cn}!70!black,fg=white}%\n${unit}\\setbeamercolor{block body}{bg=${cn}!8}%\n${unit}${open}}{\\end{${t.base}}}`;
  }
  /* il tipo di un ambiente colorato già nel documento, o di un tipo pronto */
  function typeOf(doc, key){
    if (TYPES[key]) return TYPES[key];
    const d=defined(doc).find(x=>x.env===key); if (d) return {env:d.env, base:d.base||slug(d.label), name:d.label, col:'blue', thm:!!(d.base && !NATIVE_BASES.has(d.base))};
    return null;
  }

  /* ---------- più modifiche insieme (dalla fine all'inizio), con le posizioni nuove ---------- */
  function multi(src, edits){
    edits=edits.filter(Boolean).sort((a,b)=>b.s-a.s || b.e-a.e);
    let out=src; for (const x of edits) out=out.slice(0,x.s)+x.text+out.slice(x.e);
    /* posizione nuova di una posizione vecchia p */
    const map = p => { let d=0; for (const x of edits) if (x.e<=p) d+=x.text.length-(x.e-x.s); return p+d; };
    return {src:out, map};
  }
  /* dove aggiungere righe al preambolo: in fondo al gruppo dei blocchi colorati, o subito prima di \begin{document} */
  function preAnchor(doc){
    if (!doc.pre) return null;   /* un file con i soli frame non ha preambolo */
    const src=doc.src; const k=src.indexOf(MARK);
    const pe = doc.pre ? doc.pre.e : 0;
    if (k>=0 && k<pe){
      let p=Model.lineEnd(src, k)+1;
      /* le righe del gruppo continuano finché non c'è una riga vuota */
      while (p<pe){ const le=Model.lineEnd(src, p); if (!src.slice(p, le).trim()) break; p=le+1; }
      return {pos:p, head:''};
    }
    let p=Model.lineStart(src, pe);
    const head = (p>=2 && src[p-1]==='\n' && src[p-2]!=='\n' ? '\n' : '') + MARK + '\n';
    return {pos:p, head, tail:'\n'};
  }
  /* \usepackage aggiunto dopo l'ultimo \usepackage del preambolo */
  function pkgEdit(doc, line){
    const last=[...doc.packages].pop();
    const src=doc.src;
    if (last){ const le=Model.lineEnd(src, last.node.e); return {s:le+1>src.length?le:le+1, e:le+1>src.length?le:le+1, text:line+'\n'}; }
    const dc=doc.cls.node; if (dc){ const le=Model.lineEnd(src, dc.e); return {s:le+1, e:le+1, text:line+'\n'}; }
    return {s:0, e:0, text:line+'\n'};
  }
  /* righe del preambolo che servono per i tipi dati (solo quelle che mancano) */
  function preEdits(doc, types, m){
    const have=new Set([...doc.defs.env.keys(), ...doc.defs.tcb.keys()]);
    const cols=colorCmds(doc);
    let lines=[]; const edits=[];
    for (const [t, col] of types){
      if (m==='beamer' && t.thm && !doc.defs.thm.has(t.base) && !lines.some(l=>l.includes(`{${t.base}}`))) lines.push(`\\newtheorem{${t.base}}{${t.name}}`);
      if (!cols.has(colorName(t.env))) lines.push(colorLine(t.env, col||t.col));
      if (!have.has(t.env)) lines.push(defText(t, m, Model.indentUnit(doc)));
    }
    if (m==='tcb' && !hasPkg(doc, 'tcolorbox') && lines.length) edits.push(pkgEdit(doc, '\\usepackage[most]{tcolorbox}'));
    if (lines.length){ const a=preAnchor(doc); if (!a) return null; edits.push({s:a.pos, e:a.pos, text:a.head+lines.join('\n')+'\n'+(a.tail||'')}); }
    return edits;
  }

  /* ---------- inserire un blocco ---------- */
  function usage(env, m, title, unit, kind){
    if (kind==='native') return [`\\begin{${env}}${title!==null?`[${title}]`:''}`, '\t|Testo', `\\end{${env}}`];
    if (m==='tcb') return [`\\begin{${env}}{${title||''}}{}`, '\t|Testo', `\\end{${env}}`];
    return [`\\begin{${env}}${title?`[${title}]`:''}`, '\t|Testo', `\\end{${env}}`];
  }
  /* key: un tipo (def, thm, …), un ambiente colorato del documento, o block/alertblock/exampleblock.
     opts.babel=true aggiunge \usepackage[italian]{babel} */
  function insert(doc, key, opts={}){
    const w=Ins.where(doc, opts); if (!w) return null;
    const unit=Model.indentUnit(doc);
    let lines, pre=[];
    if (key==='block'||key==='alertblock'||key==='exampleblock'){ lines=Ins.T[key]; }
    else {
      const d=defined(doc);
      const t=typeOf(doc, key); if (!t) return null;
      const colored=d.find(x=>x.env===t.env);
      if (colored){ lines=usage(t.env, colored.mode, opts.title??'', unit); }
      else if (opts.color || opts.colored){ const m=opts.mode||mode(doc); pre=preEdits(doc, [[t, opts.color]], m); if (!pre) return null; lines=usage(t.env, m, opts.title??'', unit); }
      else {
        /* blocco di beamer senza colori propri; i tipi che beamer non ha passano da \newtheorem */
        if (t.thm && !doc.defs.thm.has(t.base)){ const a=preAnchor(doc); if (!a) return null; pre.push({s:a.pos, e:a.pos, text:a.head+`\\newtheorem{${t.base}}{${t.name}}\n`+(a.tail||'')}); }
        lines=usage(t.base, null, opts.title===undefined ? null : opts.title, unit, 'native');
      }
    }
    if (opts.babel) pre.push(...italianEdits(doc));
    let body=lines.map(l=>w.indent+l.replace(/^\t+/, m=>unit.repeat(m.length))).join('\n');
    const c=body.indexOf('|'); body=body.replace('|','');
    const text=w.pre+body+w.post;
    const r=multi(doc.src, [...pre, {s:w.pos, e:w.del, text}]);
    const s0 = w.pos + pre.reduce((a,x)=>a+x.text.length-(x.e-x.s), 0);   /* le righe del preambolo vengono prima */
    return {src:r.src, flash:[s0+w.pre.length, s0+w.pre.length+body.length], caret:s0+w.pre.length+c, cur:w.fi, multi:true};
  }
  /* serve chiedere babel? (teoremi di beamer o blocchi colorati nel modo beamer, in un documento senza babel) */
  function needsBabel(doc, key){
    if (thmItalian(doc) || key==='block'||key==='alertblock'||key==='exampleblock') return false;
    /* babel in un'altra lingua: è una scelta del documento */
    if (hasBabel(doc) && !hasBabelIt(doc)) return false;
    const t=typeOf(doc, key); if (!t) return false;
    const colored=defined(doc).find(x=>x.env===t.env);
    if (colored && colored.mode==='tcb') return false;   /* tcolorbox scrive il nome dato nella definizione */
    return NATIVE_BASES.has(t.base);
  }

  /* ---------- colori ---------- */
  /* cambia il colore di un tipo: si riscrive solo la sua riga \colorlet/\definecolor */
  function setColor(doc, env, col){
    const n=colorCmds(doc).get(colorName(env)); if (!n) return null;
    const line=colorLine(env, col);
    if (doc.src.slice(n.s, n.e)===line) return null;
    return {src:doc.src.slice(0,n.s)+line+doc.src.slice(n.e), flash:[n.s, n.s+line.length], cut:[n.s, n.e]};
  }
  /* colore di un solo blocco: un gruppo intorno al blocco, con il suo \colorlet e un commento */
  function localGroup(doc, node){
    const f=doc.frames.find(f=>node.s>=f.s && node.e<=f.e); if (!f) return null;
    let g=null; Scan.walk(f.node, (n,parent)=>{ if (n===node && parent && parent.type==='group') g=parent; });
    if (g && doc.src.slice(g.cs, g.ce).trimStart().startsWith(LOCAL)) return g;
    return null;
  }
  function localColor(doc, node, col){
    const env=node.name; const src=doc.src;
    const g=localGroup(doc, node);
    if (g){
      if (col===null){
        /* tornare al colore del tipo: si toglie il gruppo (le righe del commento, del colore e la graffa) */
        const s1=Model.lineStart(src, g.s), e1=Model.lineStart(src, node.s);
        const s2=node.e, e2=g.e;
        return {src:multi(src, [{s:s1, e:e1, text:''}, {s:s2, e:e2, text:''}]).src, flash:null};
      }
      let cl=null; Scan.walk(g, n=>{ if (n.type==='cmd' && (n.name==='colorlet'||n.name==='definecolor') && !cl) cl=n; });
      if (!cl) return null;
      const line=colorLine(env, col); if (src.slice(cl.s, cl.e)===line) return null;
      return {src:src.slice(0,cl.s)+line+src.slice(cl.e), flash:[cl.s, cl.s+line.length]};
    }
    if (col===null) return null;
    const ls=Model.lineStart(src, node.s); const ind=Model.indentAt(src, node.s);
    if (src.slice(ls, node.s).trim()) return null;
    const head=`${ind}{${LOCAL}\n${ind}${colorLine(env, col)}\n`;
    const r=multi(src, [{s:ls, e:ls, text:head}, {s:node.e, e:node.e, text:`\n${ind}}`}]);
    return {src:r.src, flash:[ls, ls+head.length]};
  }
  /* \setbeamertemplate{blocks}[rounded][shadow=true] o [default] */
  function setStyle(doc, rounded){
    const line = rounded ? '\\setbeamertemplate{blocks}[rounded][shadow=true]' : '\\setbeamertemplate{blocks}[default]';
    let n=null; if (doc.pre) Scan.walk(doc.pre, x=>{ if (x.type==='cmd' && x.name==='setbeamertemplate' && x.args[2] && x.args[2].t.trim()==='blocks') n=x; });
    if (n){ if (doc.src.slice(n.s, n.e)===line) return null; return {src:doc.src.slice(0,n.s)+line+doc.src.slice(n.e), flash:[n.s, n.s+line.length]}; }
    const a=preAnchor(doc); if (!a) return null;
    const text=a.head+line+'\n'+(a.tail||'');
    return {src:doc.src.slice(0,a.pos)+text+doc.src.slice(a.pos), flash:[a.pos, a.pos+text.length]};
  }
  /* aggiunge colori a un tipo già usato senza: definizione nel preambolo e \begin/\end degli usi rinominati */
  function colorize(doc, key, col){
    const t=typeOf(doc, key); if (!t) return null;
    const m=mode(doc);
    const edits=preEdits(doc, [[t, col]], m); if (!edits) return null;
    for (const f of doc.frames) Scan.walk(f.node, n=>{
      if (n.type!=='env' || n.name!==t.base) return;
      const src=doc.src;
      if (m==='tcb'){ if (n.ov) return; const title=n.title?n.title.t:''; edits.push({s:n.s, e:n.cs, text:`\\begin{${t.env}}{${title}}{}`}); }
      else edits.push({s:n.s, e:n.s+('\\begin{'+n.name+'}').length, text:`\\begin{${t.env}}`});
      if (n.closed) edits.push({s:n.ce, e:n.e, text:`\\end{${t.env}}`});
    });
    if (!edits.length) return null;
    return {src:multi(doc.src, edits).src, flash:null};
  }
  /* ---------- modo: beamer ↔ tcolorbox (definizioni nel preambolo e argomenti degli usi) ---------- */
  function setMode(doc, m){
    store.set('bm-blockmode', m);
    const d=defined(doc).filter(x=>x.mode!==m);
    if (!d.length) return null;
    const edits=[]; const unit=Model.indentUnit(doc); let lost=0;
    for (const x of d){
      const t = x.type || {env:x.env, base:x.base||slug(x.label), name:x.label, thm:true};
      edits.push({s:x.def.s, e:x.def.e, text:defText(t, m, unit)});
      if (m==='beamer' && !NATIVE_BASES.has(t.base) && !doc.defs.thm.has(t.base)) edits.push({s:x.def.s, e:x.def.s, text:`\\newtheorem{${t.base}}{${t.name}}\n`});
      for (const f of doc.frames) Scan.walk(f.node, n=>{
        if (n.type!=='env' || n.name!==x.env) return;
        if (m==='tcb'){ if (n.ov){ lost++; return; } const title=n.args[1]?n.args[1].t:''; edits.push({s:n.s, e:n.cs, text:`\\begin{${x.env}}{${title}}{}`}); }
        else { const title=n.args.find((a,k)=>a && n.spec[k]==='m'); edits.push({s:n.s, e:n.cs, text:`\\begin{${x.env}}${title && title.t.trim()?`[${title.t}]`:''}`}); }
      });
    }
    if (lost) return {error:`${lost} ${lost===1?'blocco ha':'blocchi hanno'} un overlay (<…>), che tcolorbox non ha: si resta nel modo beamer`};
    if (m==='tcb' && !hasPkg(doc,'tcolorbox')) edits.push(pkgEdit(doc, '\\usepackage[most]{tcolorbox}'));
    return {src:multi(doc.src, edits).src, flash:null};
  }
  /* ---------- raccolte di blocchi pronti ---------- */
  function addCollection(doc, name, m=mode(doc)){
    const C=COLLECTIONS[name]; if (!C) return null;
    const edits=preEdits(doc, C.types.map(([k,col])=>[TYPES[k], col]), m);
    if (!edits || !edits.length) return null;
    return {src:multi(doc.src, edits).src, flash:null};
  }
  /* testo del preambolo per «Nuova presentazione» */
  function collectionPreamble(name, m, unit='  '){
    const C=COLLECTIONS[name]; if (!C) return '';
    const lines=[MARK];
    for (const [k,col] of C.types){ const t=TYPES[k]; if (m==='beamer' && t.thm) lines.push(`\\newtheorem{${t.base}}{${t.name}}`); lines.push(colorLine(t.env, col)); lines.push(defText(t, m, unit)); }
    return (m==='tcb' ? '\\usepackage[most]{tcolorbox}\n' : '') + lines.join('\n') + '\n';
  }
  /* un tipo nuovo («Personalizzato…»): nome libero, colore */
  function custom(doc, label, col, opts={}){
    const b=slug(label); if (!b) return {error:'Serve un nome con delle lettere'};
    const env=b+'block';
    if (doc.defs.env.has(env)||doc.defs.tcb.has(env)) return insert(doc, env, opts);
    const t={env, base:b, name:label.trim(), col, thm:true};
    if (NATIVE_BASES.has(b) || doc.defs.thm.has(b)) t.thm=false;
    const m=opts.mode||mode(doc);
    const w=Ins.where(doc, opts); if (!w) return null;
    const unit=Model.indentUnit(doc);
    const pre=preEdits(doc, [[t, col]], m); if (!pre) return {error:'Il file non ha un preambolo dove definire il blocco'};
    let body=usage(env, m, '', unit).map(l=>w.indent+l.replace(/^\t+/, x=>unit.repeat(x.length))).join('\n');
    const c=body.indexOf('|'); body=body.replace('|','');
    const text=w.pre+body+w.post;
    const r=multi(doc.src, [...pre, {s:w.pos, e:w.del, text}]);
    const s0 = w.pos + pre.reduce((a,x)=>a+x.text.length-(x.e-x.s), 0);
    return {src:r.src, flash:[s0+w.pre.length, s0+w.pre.length+body.length], caret:s0+w.pre.length+c, cur:w.fi, multi:true};
  }
  /* colore CSS di un tipo nel documento (per le anteprime del menu e del pannello) */
  function cssColor(doc, env){ const n=colorCmds(doc).get(colorName(env)); if (!n) return null; return Color.css(n.name==='colorlet' ? n.args[2]&&n.args[2].t : `[${n.args[2].t}]{${n.args[3]&&n.args[3].t}}`, doc); }
  const swatchCss = col => (SWATCHES.find(s=>s[1]===col)||[])[2] || Color.css(col) || col;

  return {TYPES, COLLECTIONS, SWATCHES, MENU, MARK, LOCAL, defined, mode, typeOf, insert, needsBabel, setColor, localColor, localGroup, setStyle, colorize, setMode,
    addCollection, collectionPreamble, custom, cssColor, swatchCss, colorName, colorLine, defText, hasBabelIt, thmItalian, italianEdits, TRANSLATOR, multi};
})();

/* ---------- menu «Blocco» con tutte le voci, e «Personalizzato…» ---------- */
(()=>{
  const menu=$('blockmenu');
  function build(){
    const doc=St.doc; const d=Blocks.defined(doc);
    const T=Theme.resolve(doc); const sv=T.vars['--bm-structure'];
    let h='';
    for (let [k,l] of Blocks.MENU){
      /* «Esempio»: se il documento ha l'esempio colorato, la voce usa quello */
      if (k==='exampleblock' && d.some(x=>x.env===Blocks.TYPES.ex.env)) k='ex';
      let c=sv;
      if (k==='alertblock') c=T.vars['--bm-alert']; else if (k==='exampleblock') c=T.vars['--bm-example'];
      else if (Blocks.TYPES[k]){ const x=d.find(x=>x.env===Blocks.TYPES[k].env); if (x) c=Blocks.cssColor(doc, x.env)||c; else if (k==='ex') c=T.vars['--bm-example']; }
      h+=`<button role="menuitem" data-blk="${k}"><span class="bprev" style="--c:${c}"><i></i></span>${esc(l)}</button>`;
    }
    /* i tipi colorati del documento che non sono tra le voci (per esempio quelli personalizzati) */
    for (const x of d) if (x.env!==Blocks.TYPES.ex.env && !Blocks.MENU.some(([k])=>Blocks.TYPES[k] && Blocks.TYPES[k].env===x.env)) h+=`<button role="menuitem" data-blk="${x.env}"><span class="bprev" style="--c:${Blocks.cssColor(doc, x.env)||sv}"><i></i></span>${esc(Model.plain(x.label))}</button>`;
    h+=`<button role="menuitem" data-blk="__custom"><span class="bprev plus" aria-hidden="true"></span>Personalizzato…</button>`;
    menu.innerHTML=h;
  }
  $('r-block').addEventListener('click', build, true);
  let babelNo=false;
  function doInsert(key, extra={}){
    const go = babel => { const r=Blocks.insert(St.doc, key, {fromCode:St.lastPane==='src', babel, ...extra}); if (applyOp(r)) toast('Blocco inserito'); else toast('Nessun frame dove inserire'); };
    if (!babelNo && Blocks.needsBabel(St.doc, key)){
      const withBabel = Blocks.hasBabelIt(St.doc);
      modal('Nomi dei blocchi in italiano', withBabel
        ? `<p>Il documento carica babel in italiano, ma beamer scrive i nomi dei teoremi con il pacchetto <code>translator</code>, che la lingua di babel non la vede: nel PDF comparirebbero «Definition», «Theorem», «Proof». Aggiungo <code>${esc(Blocks.TRANSLATOR)}</code> dopo babel?</p><div class="pbtns"><button class="btn pri" id="bb-yes">Aggiungi</button><button class="btn" id="bb-no">Lascia in inglese</button></div>`
        : `<p>Il documento non carica <code>babel</code>: beamer scriverà «Definition», «Theorem», «Proof». Aggiungo <code>\\usepackage[italian]{babel}</code> e <code>${esc(Blocks.TRANSLATOR)}</code> al preambolo, così diventano «Definizione», «Teorema», «Dimostrazione»?</p><div class="pbtns"><button class="btn pri" id="bb-yes">Aggiungi babel</button><button class="btn" id="bb-no">Lascia in inglese</button></div>`);
      $('bb-yes').onclick=()=>{ closeModal(); go(true); };
      $('bb-no').onclick=()=>{ babelNo=true; closeModal(); go(false); };
      return;
    }
    go(false);
  }
  /* il menu ora ha voci nuove: lo gestisce questo file (il clic di 09-ribbon.js vale solo per i blocchi di beamer) */
  menu.addEventListener('click', e=>{
    const b=e.target.closest('[data-blk]'); if (!b) return;
    e.stopImmediatePropagation();
    menu.hidden=true; $('r-block').setAttribute('aria-expanded','false');
    const k=b.dataset.blk;
    if (k==='__custom'){ customDialog(); return; }
    doInsert(k);
  }, true);
  function customDialog(){
    const sw=Blocks.SWATCHES.map(([l,c,h],k)=>`<button type="button" class="swb${k===0?' on':''}" data-c="${c}" style="background:${h}" title="${l}" aria-label="${l}" aria-pressed="${k===0}"></button>`).join('');
    modal('Blocco personalizzato', `<p>Un tipo di blocco nuovo, con il suo nome e il suo colore. Si aggiunge al preambolo (${Blocks.mode(St.doc)==='tcb'?'tcolorbox':'solo beamer'}) e poi si inserisce nel frame.</p>
      <div class="pr"><label class="fld wide">Nome<input type="text" id="cb-name" value="Legge" autocomplete="off"></label></div>
      <div class="swrow" role="group" aria-label="Colore">${sw}<label class="swfree" title="Colore libero"><input type="color" id="cb-free" value="#1f4fd1" aria-label="Colore libero"></label></div>
      <div class="pbtns"><button class="btn pri" id="cb-ok">Crea e inserisci</button></div>`);
    let col=Blocks.SWATCHES[0][1];
    const box=$('m-b');
    box.querySelectorAll('.swb').forEach(b=>b.onclick=()=>{ col=b.dataset.c; box.querySelectorAll('.swb').forEach(x=>{ x.classList.toggle('on', x===b); x.setAttribute('aria-pressed', String(x===b)); }); });
    $('cb-free').oninput=e=>{ col=e.target.value; box.querySelectorAll('.swb').forEach(x=>{ x.classList.remove('on'); x.setAttribute('aria-pressed','false'); }); };
    $('cb-ok').onclick=()=>{
      const r=Blocks.custom(St.doc, $('cb-name').value, col, {fromCode:St.lastPane==='src'});
      if (r && r.error){ toast(r.error); return; }
      closeModal(); if (applyOp(r)) toast('Blocco «'+$('cb-name')?.value+'» creato'); else toast('Nessun frame dove inserire');
    };
    $('cb-name').select();
  }
})();

/* ---------- pannello delle proprietà: i blocchi colorati ---------- */
const BlockProps = (()=>{
  function html(doc){
    const d=Blocks.defined(doc); const m=Blocks.mode(doc);
    const T=Theme.resolve(doc); const rounded = T.blocks==='rounded' || T.blocks==='shadow';
    const sw = (attrs, cur) => Blocks.SWATCHES.map(([l,c,h])=>`<button type="button" class="swb${cur===c?' on':''}" ${attrs} data-c="${c}" style="background:${h}" title="${l}" aria-label="${l}" aria-pressed="${cur===c}"></button>`).join('');
    let h='<div class="sub">Blocchi colorati</div>';
    h+=`<div class="seg" role="group" aria-label="Come si scrivono i blocchi colorati"><button type="button" data-bmode="beamer" aria-pressed="${m==='beamer'}" title="Nessun pacchetto in più: \\newenvironment con \\setbeamercolor">Solo beamer</button><button type="button" data-bmode="tcb" aria-pressed="${m==='tcb'}" title="\\usepackage[most]{tcolorbox} e \\newtcbtheorem: bordi, numerazione">tcolorbox</button></div>`;
    h+=`<div class="pr chks"><label class="fld chk" title="\\setbeamertemplate{blocks}[rounded][shadow=true]"><input type="checkbox" id="bp-round"${rounded?' checked':''}> Arrotondati, con ombra</label></div>`;
    if (d.length){
      h+='<div class="btypes">';
      for (const x of d){
        const n=Model.plain(x.label);
        const curCol = x.color && x.color.name==='colorlet' ? x.color.args[2].t.trim() : null;
        const hex = x.color && x.color.name==='definecolor' && x.color.args[3] ? '#'+x.color.args[3].t.trim() : (Blocks.swatchCss(curCol||'')||'#1f4fd1');
        h+=`<div class="bt"><span class="bt-n"><span class="bprev" style="--c:${Blocks.cssColor(doc, x.env)||'#888'}"><i></i></span>${esc(n)} <code>${esc(x.env)}</code></span>`+
          (x.color ? `<div class="swrow" role="group" aria-label="Colore di ${esc(n)}">${sw(`data-env="${esc(x.env)}"`, curCol)}<label class="swfree" title="Colore libero"><input type="color" data-env="${esc(x.env)}" value="${/^#[0-9a-f]{6}$/i.test(hex)?hex:'#1f4fd1'}" aria-label="Colore libero di ${esc(n)}"></label></div>` : `<p class="pnote">Senza \\colorlet{${esc(Blocks.colorName(x.env))}}: il colore si cambia nella definizione.</p>`)+
          '</div>';
      }
      h+='</div>';
    }
    /* teoremi di beamer usati senza colori propri: si possono colorare */
    const used=new Set(); for (const f of doc.frames) Scan.walk(f.node, n=>{ if (n.type==='env' && n.role==='thm') used.add(n.name); });
    const plainTypes=Object.entries(Blocks.TYPES).filter(([k,t])=>used.has(t.base) && !d.some(x=>x.env===t.env));
    if (plainTypes.length) h+='<p class="pnote">Usati con i colori del tema: '+plainTypes.map(([k,t])=>`<button type="button" class="linkbtn" data-colorize="${k}">${t.name} → colora</button>`).join(' ')+'</p>';
    /* i blocchi colorati di questo frame: colore solo per uno */
    const f=doc.frames[St.cur]; const here=[];
    if (f) Scan.walk(f.node, n=>{ if (n.type==='env' && d.some(x=>x.env===n.name)) here.push(n); });
    if (here.length){
      h+='<div class="sub">In questo frame</div><div class="btypes">';
      here.forEach((n,k)=>{
        const x=d.find(x=>x.env===n.name); const g=Blocks.localGroup(doc, n);
        let cur=null; if (g) Scan.walk(g, c=>{ if (c.type==='cmd' && c.name==='colorlet' && !cur) cur=c.args[2]&&c.args[2].t.trim(); });
        const tt = n.title && n.title.t ? ' · '+Model.plain(n.title.t) : (n.args.find(a=>a&&a.t&&a!==n.ov) ? ' · '+Model.plain(n.args.find(a=>a&&a.t&&a!==n.ov).t) : '');
        h+=`<div class="bt"><span class="bt-n">${esc(Model.plain(x.label)+tt)}</span><div class="swrow" role="group" aria-label="Colore solo per questo blocco">${sw(`data-local="${n.s}"`, cur)}${g?`<button type="button" class="linkbtn" data-local="${n.s}" data-c="">come gli altri</button>`:''}</div></div>`;
      });
      h+='</div>';
    }
    h+='<div class="sub">Raccolte di blocchi</div><div class="pbtns" style="padding:0 12px 12px">'+Object.entries(Blocks.COLLECTIONS).map(([k,c])=>`<button type="button" class="btn" data-coll="${k}" title="${c.types.map(([t,col])=>Blocks.TYPES[t].name).join(', ')}">${c.label}</button>`).join('')+'</div>';
    return h;
  }
  function onClick(e){
    const doc=St.doc;
    const bm=e.target.closest('[data-bmode]'); if (bm){ const r=Blocks.setMode(doc, bm.dataset.bmode); if (r && r.error){ toast(r.error); store.set('bm-blockmode','beamer'); return; } if (!applyOp(r)) Props.render(); else toast(bm.dataset.bmode==='tcb'?'Blocchi scritti con tcolorbox':'Blocchi scritti solo con beamer'); return true; }
    const sb=e.target.closest('.swb[data-env]'); if (sb){ applyOp(Blocks.setColor(doc, sb.dataset.env, sb.dataset.c)); return true; }
    const lc=e.target.closest('[data-local]'); if (lc){ const s=+lc.dataset.local; let node=null; Scan.walk(doc.root, n=>{ if (n.type==='env' && n.s===s) node=n; }); if (node) applyOp(Blocks.localColor(doc, node, lc.dataset.c||null)); return true; }
    const cz=e.target.closest('[data-colorize]'); if (cz){ applyOp(Blocks.colorize(doc, cz.dataset.colorize, Blocks.TYPES[cz.dataset.colorize].col)); return true; }
    const co=e.target.closest('[data-coll]'); if (co){ if (applyOp(Blocks.addCollection(doc, co.dataset.coll))) toast('Raccolta «'+Blocks.COLLECTIONS[co.dataset.coll].label+'» aggiunta al preambolo'); else toast('Questi blocchi ci sono già'); return true; }
    return false;
  }
  function onChange(e){
    if (e.target.id==='bp-round'){ applyOp(Blocks.setStyle(St.doc, e.target.checked)); return true; }
    if (e.target.matches('input[type=color][data-env]')){ applyOp(Blocks.setColor(St.doc, e.target.dataset.env, e.target.value), {coalesce:true}); return true; }
    return false;
  }
  return {html, onClick, onChange};
})();
