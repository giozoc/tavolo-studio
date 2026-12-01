/* ============ TEMI BEAMER DISEGNATI IN HTML/CSS ============
   Ogni tema è un oggetto: che forma hanno il titolo del frame, il piè di pagina, l'intestazione, i blocchi, i punti degli
   elenchi e il frontespizio, più una tavolozza di colori. I temi di colore (\usecolortheme) cambiano solo la tavolozza.
   Theme.resolve(doc) mette insieme tema, tema di colore, opzioni e colori ridefiniti nel file e restituisce le variabili
   CSS da mettere sulla slide (--bm-…): il foglio di stile della slide (in css/style.css) usa solo quelle. */
const Theme = (()=>{
  const mix = (a, p, b='#ffffff') => `color-mix(in srgb, ${a} ${p}%, ${b})`;
  /* tavolozza di partenza: quella del tema default di beamer (structure = blu 0.2,0.2,0.7) */
  const BASE = {structure:'#3333B3', fg:'#000000', bg:'#ffffff', alert:'#CC0000', example:'#007F00'};
  /* forme: frametitle plain|bar|shade|metro · footline none|infolines|split|number · headline none|sections
     blocks square|rounded|shadow|metro · items triangle|ball|circle|square|metro · title plain|box|metro */
  const THEMES = {
    default:     {label:'default',     frametitle:'plain', footline:'none',      headline:'none',     blocks:'square',  items:'triangle', enumerate:'plain', title:'plain', toc:'plain', colors:{}},
    Madrid:      {label:'Madrid',      frametitle:'bar',   footline:'infolines', headline:'none',     blocks:'shadow',  items:'ball',     enumerate:'ball',  title:'box',   toc:'ball',
                  colors:{structure:'#33338B', ftBg:'#33338B', ftFg:'#ffffff', foot:['#22225E','#33338B','#4A4AB0'], footFg:'#ffffff', btBg:'#33338B', btFg:'#ffffff', bbBg:'#EBEBF5'}},
    Boadilla:    {label:'Boadilla',    frametitle:'plain', footline:'infolines', headline:'none',     blocks:'shadow',  items:'ball',     enumerate:'ball',  title:'box',   toc:'ball',
                  colors:{structure:'#3333B3', foot:['#D6D6F0','#E0E0F4','#EBEBF8'], footFg:'#33338B', btBg:'#D6D6F0', btFg:'#33338B', bbBg:'#F0F0F9', titleBg:'#E0E0F4', titleFg:'#33338B'}},
    CambridgeUS: {label:'CambridgeUS', frametitle:'bar',   footline:'infolines', headline:'none',     blocks:'shadow',  items:'ball',     enumerate:'ball',  title:'box',   toc:'ball',
                  colors:{structure:'#A31F34', ftBg:'#EDEDED', ftFg:'#A31F34', foot:['#A31F34','#8A8B8C','#EDEDED'], footFg:['#ffffff','#ffffff','#000000'], btBg:'#A31F34', btFg:'#ffffff', bbBg:'#F4E4E6', alert:'#A31F34'}},
    Warsaw:      {label:'Warsaw',      frametitle:'shade', footline:'split',     headline:'sections', blocks:'shadow',  items:'ball',     enumerate:'ball',  title:'box',   toc:'ball',
                  colors:{structure:'#3333B3', ftBg:'#262680', ftBg2:'#5A5AC2', ftFg:'#ffffff', head:['#000033','#1A1A66'], headFg:'#ffffff', foot:['#000033','#1A1A66'], footFg:'#ffffff', btBg:'#3333B3', btFg:'#ffffff', bbBg:'#EBEBF5'}},
    metropolis:  {label:'Metropolis',  frametitle:'metro', footline:'number',    headline:'none',     blocks:'metro',   items:'metro',    enumerate:'plain', title:'metro', toc:'metro',
                  colors:{structure:'#23373B', fg:'#23373B', bg:'#FAFAFA', alert:'#EB811B', example:'#14B03D', ftBg:'#23373B', ftFg:'#FAFAFA', btBg:'#E6E9E9', btFg:'#23373B', bbBg:'#EDEFEF', accent:'#EB811B'}},
  };
  /* temi non disegnati: si usa il più simile */
  const ALIAS = {AnnArbor:'Madrid', Antibes:'Warsaw', Bergen:'default', Berkeley:'Warsaw', Berlin:'Warsaw', Copenhagen:'Warsaw', Darmstadt:'Warsaw', Dresden:'Warsaw',
    Frankfurt:'Warsaw', Goettingen:'Madrid', Hannover:'Madrid', Ilmenau:'Warsaw', JuanLesPins:'Warsaw', Luebeck:'Warsaw', Malmoe:'Warsaw', Marburg:'Madrid', Montpellier:'default',
    PaloAlto:'Madrid', Pittsburgh:'default', Rochester:'Madrid', Singapore:'default', Szeged:'Warsaw', boxes:'default', Metropolis:'metropolis', moloch:'metropolis'};
  /* temi di colore: cambiano solo i colori */
  const COLOR = {
    beaver:   {structure:'#990000', ftBg:'#EDEDED', ftFg:'#990000', btBg:'#990000', btFg:'#ffffff', bbBg:'#F5E6E6', foot:['#990000','#7A7A7A','#EDEDED'], footFg:['#ffffff','#ffffff','#000000'], alert:'#990000'},
    crane:    {structure:'#B37400', ftBg:'#FFB000', ftFg:'#000000', btBg:'#FFB000', btFg:'#000000', bbBg:'#FFF3DC', foot:['#CC8C00','#FFB000','#FFD27A'], footFg:'#000000'},
    dolphin:  {structure:'#1A6BB3', ftBg:'#D1E3F2', ftFg:'#1A6BB3', btBg:'#D1E3F2', btFg:'#1A6BB3', bbBg:'#EDF4FA', foot:['#1A6BB3','#4D8FC9','#D1E3F2'], footFg:['#ffffff','#ffffff','#1A6BB3']},
    whale:    {ftBg:'#33338B', ftFg:'#ffffff', btBg:'#33338B', btFg:'#ffffff', foot:['#22225E','#33338B','#4A4AB0'], footFg:'#ffffff'},
    seahorse: {structure:'#4D4D99', ftBg:'#E3E3F2', ftFg:'#33338B', btBg:'#E3E3F2', btFg:'#33338B', bbBg:'#F2F2F9', foot:['#C7C7E6','#D5D5EC','#E3E3F2'], footFg:'#33338B'},
    dove:     {structure:'#000000', ftBg:null, ftFg:'#000000', btBg:'#E6E6E6', btFg:'#000000', bbBg:'#F5F5F5', foot:['#E6E6E6','#EEEEEE','#F5F5F5'], footFg:'#000000', alert:'#000000'},
    albatross:{structure:'#9999D9', fg:'#ffffff', bg:'#0D0D33', ftBg:'#1A1A66', ftFg:'#ffffff', btBg:'#33338B', btFg:'#ffffff', bbBg:'#1A1A4D', foot:['#000033','#1A1A66','#33338B'], footFg:'#ffffff', alert:'#FF8080', example:'#66CC66'},
    beetle:   {structure:'#ffffff', fg:'#ffffff', bg:'#666666', ftBg:'#4D4D4D', ftFg:'#ffffff', btBg:'#4D4D4D', btFg:'#ffffff', bbBg:'#737373'},
    fly:      {structure:'#ffffff', fg:'#ffffff', bg:'#5A5A5A', ftFg:'#ffffff', btBg:'#404040', btFg:'#ffffff', bbBg:'#666666'},
    seagull:  {structure:'#666666', ftBg:'#E6E6E6', ftFg:'#333333', btBg:'#E6E6E6', btFg:'#333333', bbBg:'#F5F5F5', foot:['#CCCCCC','#D9D9D9','#E6E6E6'], footFg:'#333333'},
    wolverine:{structure:'#664D00', ftBg:'#FFCC00', ftFg:'#000000', btBg:'#FFCC00', btFg:'#000000', bbBg:'#FFF5CC', foot:['#4D4D4D','#FFCC00','#FFE680'], footFg:['#FFCC00','#000000','#000000']},
    orchid:   {btBg:'#33338B', btFg:'#ffffff', bbBg:'#EBEBF5'},
    rose:     {btBg:'#D6D6F0', btFg:'#33338B', bbBg:'#F0F0F9'},
    lily:     {btBg:null, btFg:'#3333B3', bbBg:null},
    spruce:   {structure:'#336633', ftBg:'#DCE8DC', ftFg:'#1F4D1F', btBg:'#336633', btFg:'#ffffff', bbBg:'#E8F0E8', foot:['#1F4D1F','#336633','#5C8A5C'], footFg:'#ffffff'},
  };
  const NAMES = Object.keys(THEMES);

  function resolve(doc){
    const req = doc.theme.main ? doc.theme.main.name : 'default';
    const key = THEMES[req] ? req : ALIAS[req] || 'default';
    const T = {...THEMES[key], key, requested:req, known:!!THEMES[req]};
    const c = {...BASE, ...T.colors};
    const ct = doc.theme.color && doc.theme.color.name;
    if (ct && COLOR[ct]) Object.assign(c, COLOR[ct]);
    /* \setbeamercolor{structure}{fg=…}, {frametitle}{bg=…} ecc. nel preambolo */
    for (const [k, v] of Object.entries(beamerColors(doc))){
      if (k==='structure' && v.fg) c.structure=v.fg;
      if (k==='alerted text' && v.fg) c.alert=v.fg;
      if (k==='normal text'){ if (v.fg) c.fg=v.fg; if (v.bg) c.bg=v.bg; }
      if (k==='frametitle'){ if (v.fg) c.ftFg=v.fg; if (v.bg){ c.ftBg=v.bg; c.ftBg2=null; } }
      if (k==='block title'){ if (v.fg) c.btFg=v.fg; if (v.bg) c.btBg=v.bg; }
      if (k==='block body'){ if (v.bg) c.bbBg=v.bg; }
      if (k==='palette primary' && v.bg && c.foot) c.foot=[c.foot[0], v.bg, c.foot[2]];
    }
    /* metropolis: le opzioni del tema */
    const mopts = doc.theme.main ? Scan.frameOpts(doc.theme.main.opts) : {};
    T.progress = key==='metropolis' && mopts.progressbar ? String(mopts.progressbar) : null;
    if (key==='metropolis' && mopts.background==='dark'){ c.bg='#23373B'; c.fg='#FAFAFA'; }
    /* blocchi: \setbeamertemplate{blocks}[rounded][shadow=true] o [default] */
    const bt = blockTemplate(doc);
    if (bt) T.blocks = bt;
    /* colori dei blocchi non dati dal tema: come nel tema default (structure al 20% e al 10%) */
    const btBg = c.btBg===undefined ? mix(c.structure, 20, c.bg) : c.btBg;
    const vars = {
      '--bm-fg':c.fg, '--bm-bg':c.bg, '--bm-structure':c.structure, '--bm-alert':c.alert, '--bm-example':c.example, '--bm-accent':c.accent||c.alert,
      '--bm-ft-bg': c.ftBg ? (c.ftBg2 ? `linear-gradient(${c.ftBg2}, ${c.ftBg})` : c.ftBg) : 'transparent', '--bm-ft-fg': c.ftFg||c.structure,
      '--bm-bt-bg': btBg||'transparent', '--bm-bt-fg': c.btFg||c.structure, '--bm-bb-bg': c.bbBg===undefined ? mix(c.structure, 8, c.bg) : (c.bbBg||'transparent'),
      '--bm-at-bg': c.btBg===null ? 'transparent' : (T.frametitle==='bar'||T.frametitle==='shade'||key==='Madrid' ? c.alert : mix(c.alert, 20, c.bg)), '--bm-at-fg': (T.frametitle==='bar'||T.frametitle==='shade') ? '#ffffff' : c.alert, '--bm-ab-bg': mix(c.alert, 8, c.bg),
      '--bm-et-bg': c.btBg===null ? 'transparent' : (T.frametitle==='bar'||T.frametitle==='shade' ? c.example : mix(c.example, 20, c.bg)), '--bm-et-fg': (T.frametitle==='bar'||T.frametitle==='shade') ? '#ffffff' : c.example, '--bm-eb-bg': mix(c.example, 8, c.bg),
      '--bm-title-bg': c.titleBg || (T.title==='box' ? (c.btBg || c.structure) : 'transparent'), '--bm-title-fg': c.titleFg || (T.title==='box' ? (c.btFg || '#ffffff') : c.structure),
    };
    const foot = c.foot || [c.structure, c.structure, c.structure];
    const ffg = Array.isArray(c.footFg) ? c.footFg : [c.footFg||'#ffffff', c.footFg||'#ffffff', c.footFg||'#ffffff'];
    foot.forEach((x,k)=>{ vars['--bm-foot'+k]=x; vars['--bm-foot-fg'+k]=ffg[k]; });
    const head = c.head || foot;
    vars['--bm-head0']=head[0]; vars['--bm-head1']=head[1]||head[0]; vars['--bm-head-fg']=c.headFg||'#ffffff';
    T.vars = vars;
    T.colorTheme = ct || null;
    return T;
  }
  /* \setbeamercolor{nome}{fg=…,bg=…} (anche \setbeamercolor*) dal preambolo */
  function beamerColors(doc){
    const out={};
    const scan = n => { if (n.type==='frame') return false; if (n.type==='cmd' && n.name==='setbeamercolor'){ const a=n.args; const name=a[2]&&a[2].t.trim(); const v=a[3]&&a[3].t; if (name && v){ const o={}; for (const p of Scan.splitTop(v)){ const m=/^\s*(fg|bg)\s*=\s*(.+?)\s*$/.exec(p); if (m){ const col=Color.css(m[2], doc); if (col) o[m[1]]=col; } } out[name]={...out[name], ...o}; } } };
    if (doc.pre) Scan.walk(doc.pre, scan);
    return out;
  }
  function blockTemplate(doc){
    let r=null;
    const scan = n => { if (n.type==='frame') return false; if (n.type==='cmd' && n.name==='setbeamertemplate' && n.args[2] && n.args[2].t.trim()==='blocks'){ const o=(n.args[3]&&n.args[3].t||'').trim(); const sh=n.args[4]&&/shadow\s*=\s*true/.test(n.args[4].t); r = o==='rounded' ? (sh?'shadow':'rounded') : 'square'; } };
    if (doc.pre) Scan.walk(doc.pre, scan);
    return r;
  }
  return {resolve, THEMES, COLOR, NAMES, ALIAS};
})();

/* ---------- colori xcolor → CSS (ripreso da Tavolo TableTeX, con i colori definiti nel file) ---------- */
const Color = (()=>{
  const NAMED = {red:'#ff0000',green:'#00ff00',blue:'#0000ff',cyan:'#00ffff',magenta:'#ff00ff',yellow:'#ffff00',black:'#000000',white:'#ffffff',gray:'#808080',lightgray:'#bfbfbf',
    darkgray:'#404040',brown:'#bf8040',lime:'#bfff00',olive:'#808000',orange:'#ff8000',pink:'#ffbfbf',purple:'#bf0040',teal:'#008080',violet:'#800080',
    ForestGreen:'#228b22',NavyBlue:'#0076b8',RoyalBlue:'#0070ff',Maroon:'#b03060',BrickRed:'#b81f12',Goldenrod:'#ffe529',SkyBlue:'#61cfff',MidnightBlue:'#007091',OliveGreen:'#3d800a'};
  function hexOf(model, spec){
    spec=(spec||'').trim();
    if (model==='HTML' && /^[0-9a-fA-F]{6}$/.test(spec)) return '#'+spec;
    if (model==='rgb'){ const v=spec.split(',').map(Number); if (v.length===3 && v.every(x=>!isNaN(x))) return '#'+v.map(x=>Math.round(x*255).toString(16).padStart(2,'0')).join(''); }
    if (model==='RGB'){ const v=spec.split(',').map(Number); if (v.length===3) return '#'+v.map(x=>Math.round(x).toString(16).padStart(2,'0')).join(''); }
    if (model==='gray'){ const g=Math.round(Number(spec)*255).toString(16).padStart(2,'0'); return '#'+g+g+g; }
    return null;
  }
  /* i colori definiti nel preambolo con \definecolor e \colorlet */
  let defCache={src:null, map:{}};
  function defined(doc){
    if (!doc) return {};
    if (defCache.src===doc.src) return defCache.map;
    const map={};
    /* solo fuori dai frame: un \colorlet dentro un frame vale nel suo gruppo (lo segue la resa della slide) */
    const scan = n => { if (n.type==='frame') return false; if (n.type!=='cmd') return; const a=n.args;
      if (n.name==='definecolor' && a[1] && a[2] && a[3]){ const h=hexOf(a[2].t.trim(), a[3].t); if (h) map[a[1].t.trim()]=h; }
      if (n.name==='colorlet' && a[1] && a[2]){ map[a[1].t.trim()] = css(a[2].t, null, map) || '#000000'; } };
    Scan.walk(doc.root, scan);
    defCache={src:doc.src, map}; return map;
  }
  /* nome, nome!p, nome!p!altro, [modello]{valore} */
  function css(spec, doc, extra=null){
    if (!spec) return null;
    spec=String(spec).trim().replace(/^\{|\}$/g,'');
    const m=/^\[(\w+)\]\s*\{?([^}]*)\}?$/.exec(spec); if (m) return hexOf(m[1], m[2]);
    const map = extra || defined(doc);
    const p=spec.split('!').map(x=>x.trim());
    const base = x => map[x] || NAMED[x] || null;
    let c=base(p[0]); if (!c) return null;
    for (let i=1;i<p.length;i+=2){ const pc=parseFloat(p[i]); if (isNaN(pc)) break; const o=p[i+1]!==undefined ? base(p[i+1])||'#ffffff' : '#ffffff'; c=`color-mix(in srgb, ${c} ${pc}%, ${o})`; }
    return c;
  }
  return {css, hexOf, defined, NAMED};
})();
