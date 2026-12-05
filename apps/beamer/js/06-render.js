/* ============ ANTEPRIMA DELLA SLIDE IN HTML ============
   Non è un compilatore: disegna il frame dall'albero del lettore con i colori e le forme del tema (05-themes.js).
   Titolo, elenchi, colonne, blocchi, teoremi, immagini (segnaposto), frontespizio e indice; gli oggetti incorporati
   (formule, tabelle, figure TikZ) sono segnaposto [data-obj] che 07-embed.js riempie, anche dopo, senza bloccare.
   Il codice che la vista non capisce si vede come un riquadro grigio «codice non mostrato»: non si perde mai nulla.
   Il testo LaTeX passa da TeX.html, adattato dalla resa delle celle di Tavolo TableTeX (gli editor non condividono
   codice a runtime). */

/* ---------- testo LaTeX in modo testo → HTML ---------- */
const TeX = (()=>{
  const ACC = {"'":{a:'á',e:'é',i:'í',o:'ó',u:'ú',E:'É',A:'Á'}, '`':{a:'à',e:'è',i:'ì',o:'ò',u:'ù',E:'È',A:'À'}, '^':{a:'â',e:'ê',i:'î',o:'ô',u:'û'}, '"':{a:'ä',e:'ë',i:'ï',o:'ö',u:'ü',A:'Ä',O:'Ö',U:'Ü'}, '~':{n:'ñ',a:'ã',o:'õ'}, c:{c:'ç',C:'Ç'}};
  const SYM = {'%':'%','&':'&amp;','#':'#','_':'_','$':'$','{':'{','}':'}',',':'&thinsp;',';':' ',':':' ',' ':' ','!':'','/':'','-':'','\\':'<br>',
    textbackslash:'\\', ldots:'…', dots:'…', textdegree:'°', textpm:'±', texttimes:'×', textasciitilde:'~', textasciicircum:'^',
    textendash:'–', textemdash:'—', textquoteright:'’', textquoteleft:'‘', euro:'€', texteuro:'€', copyright:'©', S:'§', P:'¶', textbar:'|', textbullet:'•',
    LaTeX:'L<sup class="tx-a">A</sup>T<sub class="tx-e">E</sub>X', TeX:'T<sub class="tx-e">E</sub>X', ss:'ß', ae:'æ', oe:'œ', o:'ø', aa:'å', l:'ł', i:'ı',
    checkmark:'✓', quad:'&emsp;', qquad:'&emsp;&emsp;', enspace:'&ensp;', thinspace:'&thinsp;', noindent:'', relax:'', strut:'', null:'', hfil:'', hfill:'<span class="hfill"></span>',
    newline:'<br>', linebreak:'<br>', par:'<span class="par"></span>', medskip:'<span class="vsk m"></span>', bigskip:'<span class="vsk b"></span>', smallskip:'<span class="vsk s"></span>',
    vfill:'<span class="vfill"></span>', centering:'', raggedright:'', raggedleft:'', and:'<span class="and"></span>', today:'', pause:'', item:'', protect:'', displaystyle:''};
  /* dichiarazioni: valgono fino alla fine del gruppo */
  const DECL = {bfseries:'b', bf:'b', itshape:'i', it:'i', em:'i', slshape:'i', ttfamily:'tt', tt:'tt', scshape:'sc', sffamily:'', rmfamily:'', upshape:'', mdseries:'', normalfont:'',
    tiny:'s5', scriptsize:'s7', footnotesize:'s8', small:'s9', normalsize:'', large:'s12', Large:'s14', LARGE:'s17', huge:'s20', Huge:'s25'};
  /* comandi con argomenti: quanti {…} prendono (dopo le opzioni [..]) */
  const ARGN = {textbf:1,textit:1,emph:1,textsl:1,texttt:1,textsc:1,textsf:1,textrm:1,textup:1,textnormal:1,textmd:1,underline:1,text:1,mbox:1,fbox:1,hbox:1,makebox:1,ensuremath:1,
    textsuperscript:1,textsubscript:1,textcolor:2,colorbox:2,alert:1,structure:1,num:1,si:1,unit:1,SI:2,qty:2,ang:1,href:2,url:1,cite:1,ref:1,eqref:1,label:0,
    footnote:1,caption:1,makecell:1,shortstack:1,parbox:2,raisebox:2,scalebox:2,resizebox:3,hspace:1,vspace:1,phantom:1,hphantom:1,vphantom:1,rule:2,inst:1,insertframenumber:0,
    only:1,uncover:1,visible:1,invisible:1,onslide:0,alt:2,usebeamercolor:1,usebeamerfont:1,color:1,includegraphics:1,index:1,thanks:1};
  const UNITS = {metre:'m',meter:'m',second:'s',gram:'g',kilogram:'kg',ampere:'A',kelvin:'K',mole:'mol',candela:'cd',hertz:'Hz',newton:'N',pascal:'Pa',joule:'J',watt:'W',
    coulomb:'C',volt:'V',farad:'F',ohm:'Ω',siemens:'S',tesla:'T',henry:'H',celsius:'°C',degreeCelsius:'°C',litre:'L',liter:'L',minute:'min',hour:'h',day:'d',percent:'%',degree:'°',
    electronvolt:'eV',kilo:'k',mega:'M',giga:'G',tera:'T',milli:'m',micro:'µ',nano:'n',pico:'p',centi:'c',deci:'d',hecto:'h'};
  function units(u){
    let out='';
    for (const m of u.matchAll(/\\([a-zA-Z]+)|([^\\\s]+)/g)){
      if (m[1]==='per'){ out+='/'; continue; }
      if (m[1]==='squared'||m[1]==='cubed'){ out+= m[1]==='squared'?'²':'³'; continue; }
      if (m[1]==='square'||m[1]==='cubic') continue;
      if (m[1]) out += (UNITS[m[1]]??m[1]); else out+=m[2].replace(/\./g,'·').replace(/\^\{?(-?\d)\}?/g, (x,d)=>d.replace('-','⁻').replace(/\d/g,c=>'⁰¹²³⁴⁵⁶⁷⁸⁹'[c])).replace(/~/g,' ');
    }
    return esc(out);
  }
  const numTxt = n => esc(n.trim().replace(/\+-|\\pm/g,' ± ').replace(/^-/,'−').replace(/\./g, ',')).replace(/([0-9])[eE]([+-]?\d+)$/, (x,a,b)=>a+'×10<sup>'+b.replace('-','−')+'</sup>');
  const mathSpan = (tex, disp=false) => `<span class="m${disp?' md':''}" data-tex="${esc(tex)}">${esc(tex)}</span>`;
  function arg(t, i){
    while (t[i]===' '||t[i]==='\n') i++;
    if (t[i]==='{'){ const k=Scan.matchClose(t,i); if (k<0) return {v:t.slice(i+1), e:t.length}; return {v:t.slice(i+1,k), e:k+1}; }
    if (t[i]==='\\'){ const c=Scan.readCs(t,i); return {v:t.slice(i,c.e), e:c.e}; }
    return {v:t[i]||'', e:Math.min(t.length, i+1)};
  }
  function opt(t, i){ let j=i; while (t[j]===' ') j++; if (t[j]!=='[') return {v:null, e:i}; const k=Scan.matchClose(t,j); if (k<0) return {v:null, e:i}; return {v:t.slice(j+1,k), e:k+1}; }
  function ov(t, i){ if (t[i]!=='<') return i; const k=t.indexOf('>', i); return k<0 ? i : k+1; }
  const wrapOpen = w => w==='b' ? '<b>' : w==='i' ? '<i>' : w==='tt' ? '<span class="tt">' : w==='sc' ? '<span class="sc">' : w[0]==='s' ? `<span class="fs" style="font-size:${(+w.slice(1)/11).toFixed(3)}em">` : w.startsWith('c:') ? `<span style="color:${w.slice(2)}">` : '<span>';
  const wrapClose = w => w==='b' ? '</b>' : w==='i' ? '</i>' : '</span>';
  /* testo → HTML; st.open raccoglie le dichiarazioni ancora aperte (le chiude chi chiama, alla fine del gruppo) */
  function html(t, st={}){
    const doc=st.doc||St.doc;
    let out='', i=0; const open = st.open || (st.open=[]);
    while (i<t.length){
      const ch=t[i];
      if (ch==='%'){ const k=t.indexOf('\n', i); i = k<0 ? t.length : k+1; while (t[i]===' '||t[i]==='\t') i++; continue; }
      if (ch==='$'){
        const dd = t[i+1]==='$'; const k = t.indexOf(dd?'$$':'$', i+(dd?2:1));
        const e = k<0 ? t.length : k; out+=mathSpan(t.slice(i+(dd?2:1), e), dd); i = k<0 ? t.length : e+(dd?2:1); continue;
      }
      if (ch==='{'){ const k=Scan.matchClose(t,i); const inner = k<0 ? t.slice(i+1) : t.slice(i+1,k); out+=group(inner, doc); i = k<0 ? t.length : k+1; continue; }
      if (ch==='}'){ i++; continue; }
      if (ch==='~'){ out+='&nbsp;'; i++; continue; }
      if (ch==='\n'){ /* una riga vuota è un nuovo paragrafo */
        let k=i+1; while (t[k]===' '||t[k]==='\t') k++;
        if (t[k]==='\n'){ out+='<span class="par"></span>'; while (t[k]==='\n'||t[k]===' '||t[k]==='\t') k++; i=k; continue; }
        out+=' '; i++; continue;
      }
      if (ch==='-' && t[i+1]==='-'){ if (t[i+2]==='-'){ out+='—'; i+=3; } else { out+='–'; i+=2; } continue; }
      if (ch==='`' && t[i+1]==='`'){ out+='“'; i+=2; continue; }
      if (ch==="'" && t[i+1]==="'"){ out+='”'; i+=2; continue; }
      if (ch==='`'){ out+='‘'; i++; continue; }
      if (ch==="'"){ out+='’'; i++; continue; }
      if (ch==='<'||ch==='>'||ch==='&'||ch==='"'){ out+=esc(ch); i++; continue; }
      if (ch!=='\\'){ out+=ch; i++; continue; }
      const c=Scan.readCs(t,i); const n=c.name; let j=c.e;
      if (n==='\\'){ out+='<br>'; let q=j; if (t[q]==='*') q++; i=opt(t,q).e; continue; }
      if (n==='(' || n==='['){ const close=n==='('?'\\)':'\\]'; const k=t.indexOf(close, j); out+=mathSpan(t.slice(j, k<0?t.length:k), n==='['); i = k<0 ? t.length : k+2; continue; }
      if (ACC[n] && (Scan.readCs(t,i).e===i+2) && (/[a-zA-Z{]/.test(t[j]||'') || t[j]===' ')){ const a=arg(t,j); out+=(ACC[n][a.v]||a.v); i=a.e; continue; }
      if (n==='verb'){ const dl=t[j]; const k=t.indexOf(dl, j+1); out+=`<span class="tt">${esc(t.slice(j+1, k<0?t.length:k))}</span>`; i = k<0 ? t.length : k+1; continue; }
      if (DECL[n]!==undefined){ if (DECL[n]){ out+=wrapOpen(DECL[n]); open.push(DECL[n]); } i=j; if (t[i]===' ') i++; continue; }
      if (n==='today'){ out+=esc(new Date().toLocaleDateString(lang(doc)==='it'?'it-IT':'en-GB',{day:'numeric',month:'long',year:'numeric'})); i=j; if (t[i]===' ') i++; continue; }
      if (n in SYM){ out+=SYM[n]; i=j; if (/^[a-zA-Z]/.test(n) && t[i]===' ') i++; continue; }
      j = ov(t, j);
      if (n==='textbf'){ const a=arg(t,j); out+='<b>'+group(a.v,doc)+'</b>'; i=a.e; continue; }
      if (n==='textit'||n==='emph'||n==='textsl'){ const a=arg(t,j); out+='<i>'+group(a.v,doc)+'</i>'; i=a.e; continue; }
      if (n==='texttt'){ const a=arg(t,j); out+='<span class="tt">'+group(a.v,doc)+'</span>'; i=a.e; continue; }
      if (n==='textsc'){ const a=arg(t,j); out+='<span class="sc">'+group(a.v,doc)+'</span>'; i=a.e; continue; }
      if (n==='underline'){ const a=arg(t,j); out+='<u>'+group(a.v,doc)+'</u>'; i=a.e; continue; }
      if (n==='alert'){ const a=arg(t,j); out+='<span class="alert">'+group(a.v,doc)+'</span>'; i=a.e; continue; }
      if (n==='structure'){ const a=arg(t,j); out+='<span class="struct">'+group(a.v,doc)+'</span>'; i=a.e; continue; }
      if (n==='textsuperscript'){ const a=arg(t,j); out+='<sup>'+group(a.v,doc)+'</sup>'; i=a.e; continue; }
      if (n==='textsubscript'){ const a=arg(t,j); out+='<sub>'+group(a.v,doc)+'</sub>'; i=a.e; continue; }
      if (n==='textcolor'||n==='colorbox'){ const o=opt(t,j); const a=arg(t,o.e); const b=arg(t,a.e); const col=o.v ? Color.hexOf(o.v,a.v) : Color.css(a.v, doc); out+=`<span style="${n==='colorbox'?'background':'color'}:${col||'inherit'}">${group(b.v,doc)}</span>`; i=b.e; continue; }
      if (n==='color'){ const o=opt(t,j); const a=arg(t,o.e); const col=o.v ? Color.hexOf(o.v,a.v) : Color.css(a.v, doc); if (col){ out+=wrapOpen('c:'+col); open.push('c:'+col); } i=a.e; continue; }
      if (n==='num'){ const o=opt(t,j); const a=arg(t,o.e); out+=numTxt(a.v); i=a.e; continue; }
      if (n==='si'||n==='unit'){ const o=opt(t,j); const a=arg(t,o.e); out+=units(a.v); i=a.e; continue; }
      if (n==='SI'||n==='qty'){ const o=opt(t,j); const a=arg(t,o.e); const b=arg(t,a.e); out+=numTxt(a.v)+'&nbsp;'+units(b.v); i=b.e; continue; }
      if (n==='ang'){ const o=opt(t,j); const a=arg(t,o.e); out+=esc(a.v.replace(/;/g,'° '))+'°'; i=a.e; continue; }
      if (n==='href'){ const a=arg(t,j); const b=arg(t,a.e); out+=`<span class="link">${group(b.v,doc)}</span>`; i=b.e; continue; }
      if (n==='url'){ const a=arg(t,j); out+=`<span class="link tt">${esc(a.v)}</span>`; i=a.e; continue; }
      if (n==='cite'){ const o=opt(t,j); const a=arg(t,o.e); out+='[' + esc(a.v.split(',').map(x=>x.trim()).join(', ')) + (o.v?', '+esc(o.v):'') + ']'; i=a.e; continue; }
      if (n==='ref'||n==='eqref'){ const a=arg(t,j); out+= n==='eqref' ? '(??)' : '??'; i=a.e; continue; }
      if (n==='inst'){ const a=arg(t,j); out+='<sup>'+group(a.v,doc)+'</sup>'; i=a.e; continue; }
      if (n==='insertframenumber'){ out+=String((st.frame??St.cur)+1); i=j; continue; }
      if (n==='inserttotalframenumber'){ out+=String(doc?doc.frames.length:1); i=j; continue; }
      if (n==='alt'){ const a=arg(t,j); const b=arg(t,a.e); out+=group(a.v,doc); i=b.e; continue; }
      if (n==='makecell'||n==='shortstack'){ const o=opt(t,j); const a=arg(t,o.e); out+='<span class="ib">'+group(a.v,doc)+'</span>'; i=a.e; continue; }
      if (n==='parbox'||n==='raisebox'||n==='scalebox'){ let k=opt(t,j).e; const w=arg(t,k); k=opt(t,w.e).e; k=opt(t,k).e; const a=arg(t,k); out+=group(a.v,doc); i=a.e; continue; }
      if (n==='resizebox'){ const a=arg(t,j), b=arg(t,a.e), c3=arg(t,b.e); out+=group(c3.v,doc); i=c3.e; continue; }
      if (/^(h|v)space\*?$/.test(n) || /^(phantom|hphantom|vphantom|label|index|thanks|usebeamercolor|usebeamerfont)$/.test(n)){ const o=opt(t,j); const a=arg(t,o.e); i=a.e; if (n==='hspace') out+=' '; continue; }
      if (n==='rule'){ const o=opt(t,j); const a=arg(t,o.e); const b=arg(t,a.e); out+=`<span class="hrule" style="width:${len(a.v)}"></span>`; i=b.e; continue; }
      if (ARGN[n]){ const o=opt(t,j); let k=o.e; let inner=''; for (let q=0;q<ARGN[n];q++){ const a=arg(t,k); inner=a.v; k=a.e; } out+=group(inner,doc); i=k; continue; }
      /* comando sconosciuto: non si mostra; gli argomenti che seguono si leggono come testo */
      i=j; if (/^[a-zA-Z@]/.test(n) && t[i]===' ') i++;
    }
    return out;
  }
  function group(t, doc){ const st={doc}; let h=html(t, st); for (const w of st.open.reverse()) h+=wrapClose(w); return h; }
  /* una lunghezza LaTeX in em o percentuale (per colonne, immagini, regole) */
  function len(v, ref='%'){
    v=(v||'').trim();
    let m=/^([\d.]*)\s*\\(textwidth|linewidth|columnwidth|paperwidth|hsize)$/.exec(v); if (m) return (parseFloat(m[1]||'1')*100).toFixed(1)+'%';
    m=/^([\d.]+)\s*(cm|mm|pt|em|ex|in|bp)$/.exec(v); if (m){ const k={cm:40, mm:4, pt:1.4, bp:1.41, em:15.5, ex:6.7, in:101.6}[m[2]]; return (parseFloat(m[1])*k).toFixed(1)+'px'; }
    return 'auto';
  }
  /* lingua di babel (data, «Tabella»): babel o polyglossia con italian, nelle opzioni del pacchetto o della classe */
  function lang(doc){ return doc && (doc.cls.opts.italian || doc.packages.some(p=>/babel|polyglossia/.test(p.name) && /italian/.test(p.opts))) ? 'it' : 'en'; }
  /* lingua dei nomi dei teoremi: beamer li traduce con il pacchetto translator, che vede la lingua solo se è
     un'opzione della classe (\documentclass[italian]{beamer}) o se c'è \uselanguage{Italian}; babel da solo non basta */
  function thmLang(doc){ return doc && (doc.cls.opts.italian || /\\uselanguage\s*\{Italian\}/.test(doc.pre ? doc.src.slice(doc.pre.s, doc.pre.e) : '')) ? 'it' : 'en'; }
  return {html, group, len, lang, thmLang, mathSpan, ARGN};
})();

const Render = (()=>{
  const THM_NAMES = {
    it:{definition:'Definizione', definitions:'Definizioni', theorem:'Teorema', lemma:'Lemma', corollary:'Corollario', fact:'Fatto', example:'Esempio', examples:'Esempi', proof:'Dimostrazione', problem:'Problema', solution:'Soluzione'},
    en:{definition:'Definition', definitions:'Definitions', theorem:'Theorem', lemma:'Lemma', corollary:'Corollary', fact:'Fact', example:'Example', examples:'Examples', proof:'Proof', problem:'Problem', solution:'Solution'}};
  const RATIO = {'169':[160,90], '1610':[160,100], '149':[140,90], '141':[148.5,105], '54':[125,100], '43':[128,96], '32':[135,90]};
  const PX=4;   /* pixel per millimetro */

  /* ---------- il contenuto del frame, dall'albero ---------- */
  function seq(kids, ctx){
    let out=''; const open=[];
    for (let k=0;k<kids.length;k++){
      const n=kids[k];
      if (n.type==='text'){
        let t=ctx.src.slice(n.s, n.e);
        /* un comando conosciuto da TeX.html in fondo al testo prende come argomenti i gruppi che seguono */
        const m=/\\([a-zA-Z]+)\*?\s*(?:<[^>]*>)?\s*(?:\[[^\]]*\])?\s*$/.exec(t);
        if (m && TeX.ARGN[m[1]]){
          let need=TeX.ARGN[m[1]], q=k+1; let extra='';
          while (need>0 && q<kids.length){ const g=kids[q]; if (g.type==='group'){ extra+=ctx.src.slice(g.s,g.e); need--; q++; } else if (g.type==='text' && !ctx.src.slice(g.s,g.e).trim()){ extra+=ctx.src.slice(g.s,g.e); q++; } else break; }
          if (extra){ t+=extra; k=q-1; }
        }
        const st={doc:ctx.doc, frame:ctx.fi, open};
        out+=Overlay.mark(TeX.html(t, st), Overlay.curAttr(ctx.ov));
        continue;
      }
      /* \pause e \onslide<…> senza graffe: valgono per tutto quello che segue nel frame */
      if (n.type==='cmd' && n.name==='pause'){
        const v=n.args[0] && parseInt(n.args[0].t); ctx.ov.bp = v>0 ? v : ctx.ov.bp+1;
        ctx.ov.cur=[[ctx.ov.bp, Infinity]]; ctx.ov.max=Math.max(ctx.ov.max, ctx.ov.bp); continue;
      }
      if (n.type==='cmd' && n.name==='onslide' && !n.children.some(x=>x.type==='group')){
        const acts = n.ov ? Overlay.resolve(n.ov.t, ctx.ov) : []; ctx.ov.cur = acts[0] ? acts[0].ranges : null; continue;
      }
      const ca=Overlay.curAttr(ctx.ov);
      out+=Overlay.mark(nodeHTML(n, ctx, open), ca);
    }
    for (const w of open.reverse()) out+= w==='b' ? '</b>' : w==='i' ? '</i>' : '</span>';
    return out;
  }
  /* overlay di un elemento, risolto adesso (nell'ordine del sorgente: conta per <+->); mode è l'azione predefinita */
  const ovA = (n, ctx, mode) => n.ov ? Overlay.attr(n.ov.t, ctx.ov, mode) : '';
  /* colore xcolor con i colori definiti nel gruppo corrente (un \colorlet dentro il frame vale fino alla fine del gruppo) */
  const col = (spec, ctx) => Color.css(spec, ctx.doc, ctx.colors ? {...Color.defined(ctx.doc), ...ctx.colors} : null);
  /* testo modificabile nella slide (09-ribbon.js): il tratto del sorgente che riscrive; mai nelle miniature */
  function edAttr(ctx, s, e, ml=false){
    if (ctx.thumb || s===undefined || e===undefined) return '';
    const [a,b,com]=Model.textRange(ctx.src, s, e); if (b<=a && !ml) return '';
    return ` data-es="${a}" data-ee="${b}"${ml||com?' data-ml="1"':''} tabindex="0" title="Doppio clic o Invio per modificare"`;
  }
  function nodeHTML(n, ctx, open){
    const {src, doc}=ctx;
    switch(n.type){
      case 'group': { const save=ctx.colors; const h=seq(n.children, ctx); ctx.colors=save; return h; }
      case 'obj': return objHTML(n, ctx);
      case 'verb': return `<pre class="verb">${esc(src.slice(n.cs, n.ce).replace(/^\n/,''))}</pre>`;
      case 'raw': return rawHTML(n, ctx);
      case 'env': return envHTML(n, ctx);
      case 'cmd':
        if ((n.name==='colorlet'||n.name==='definecolor') && n.args[1]){
          const a=n.args; const v = n.name==='colorlet' ? col(a[2]&&a[2].t, ctx) : Color.hexOf(a[2]&&a[2].t.trim(), a[3]&&a[3].t);
          if (v) ctx.colors={...(ctx.colors||{}), [a[1].t.trim()]:v};
          return '';
        }
        return cmdHTML(n, ctx, open);
      default: return '';
    }
  }
  function rawHTML(n, ctx){
    const lines=ctx.src.slice(n.s, n.e).split('\n');
    return `<div class="raw" data-s="${n.s}" title="Codice che l'anteprima non mostra: resta com'è nel sorgente"><span class="raw-h">codice non mostrato · ${esc(n.name||'')}</span><code>${esc(lines.slice(0,3).join('\n'))}${lines.length>3?'\n…':''}</code></div>`;
  }
  function cmdHTML(n, ctx, open){
    const a=n.args||[]; const g = k => { const c=n.children.find(x=>x.type==='group' && x.arg===k); return c ? seq(c.children, ctx) : ''; };
    switch(n.name){
      case 'frametitle': case 'framesubtitle': return '';
      case 'pause': return `<span class="pause" data-s="${n.s}"></span>`;
      case 'titlepage': case 'maketitle': return titlePage(ctx);
      case 'tableofcontents': return toc(ctx, a[0]?a[0].t:'');
      case 'includegraphics': return imgHTML(n, ctx);
      case 'textbf': { const a=ovA(n, ctx, 'fmt'); return `<b${a}>${g(1)}</b>`; }
      case 'textit': case 'emph': { const a=ovA(n, ctx, 'fmt'); return `<i${a}>${g(1)}</i>`; }
      case 'textsc': return `<span class="sc">${g(1)}</span>`;
      case 'texttt': return `<span class="tt">${g(1)}</span>`;
      case 'underline': return `<u>${g(0)}</u>`;
      case 'alert': { const a=ovA(n, ctx, 'alert'); return `<span${a?'':' class="alert"'}${a}>${g(1)}</span>`; }
      case 'structure': { const a=ovA(n, ctx, 'fmt'); return `<span class="struct"${a}>${g(1)}</span>`; }
      case 'textcolor': { const c=col(a[1]&&a[1].t, ctx); return `<span style="color:${c||'inherit'}">${g(2)}</span>`; }
      case 'color': { const c=a[1]&&a[1].t ? Color.hexOf(a[1].t, a[2]&&a[2].t) : col(a[2]&&a[2].t, ctx); if (c){ open.push('c:'+c); return `<span style="color:${c}">`; } return ''; }
      case 'only': case 'uncover': case 'visible': case 'invisible': { const a=ovA(n, ctx, n.name==='visible'?'uncover':n.name); return `<span class="ovl ${n.name}"${a}>${g(1)}</span>`; }
      case 'onslide': { const c=n.children.find(x=>x.type==='group'); const a=ovA(n, ctx, 'uncover'); return c ? `<span class="ovl onslide"${a}>${seq(c.children, ctx)}</span>` : ''; }
      case 'alt': {
        /* \alt<…>{nel passo}{fuori}: i due testi si alternano */
        const acts = n.ov ? Overlay.resolve(n.ov.t, ctx.ov) : [];
        const r = acts[0] ? acts[0].ranges.map(([x,y])=>x===y?String(x):`${x}-${isFinite(y)?y:''}`).join(',') : '';
        return r ? `<span class="ovl alt" data-ov='[{"m":"only","r":"${r}"}]'>${g(1)}</span><span class="ovl alt" data-ov='[{"m":"onlynot","r":"${r}"}]'>${g(2)}</span>` : g(1);
      }
      case 'temporal': { const a=ovA(n, ctx, 'only'); return `<span class="ovl temporal"${a}>${g(2)}</span>`; }
      case 'note': return '';
      case 'footnote': ctx.notes.push(g(2)); return `<sup class="fnm">${ctx.notes.length}</sup>`;
      case 'hfill': return '<span class="hfill"></span>';
      case 'vfill': return '<span class="vfill"></span>';
      case 'vspace': return `<span class="vsp" style="height:${TeX.len(a[1]&&a[1].t)}"></span>`;
      case 'hspace': return ' ';
      case 'medskip': return '<span class="vsk m"></span>'; case 'bigskip': return '<span class="vsk b"></span>'; case 'smallskip': return '<span class="vsk s"></span>';
      case 'newline': return '<br>'; case 'par': return '<span class="par"></span>';
      case 'centering': return '';
      default: return '';
    }
  }
  function imgHTML(n, ctx){ return imgBox(n.args[2] ? n.args[2].t.trim() : '', n.args[1]&&n.args[1].t, n.s, ovA(n, ctx, 'only')); }
  /* \titlegraphic{…}: un'immagine o del testo */
  function graphic(t, doc){
    const m=/\\includegraphics\s*(?:\[([^\]]*)\])?\s*\{([^}]*)\}/.exec(t);
    return m ? imgBox(m[2].trim(), m[1]||'', -1, '') : TeX.group(t, doc);
  }
  /* immagine: per ora un segnaposto con il nome del file e le dimensioni date */
  function imgBox(file, optText, s, ova){
    const o = Scan.frameOpts(optText);
    const w = o.width ? TeX.len(o.width) : o.height ? 'auto' : '40%';
    const h = o.height ? TeX.len(o.height) : null;
    /* l'immagine vera, se è stata aperta insieme al .tex (Files, in 15-export.js) */
    const im = typeof Files!=='undefined' ? Files.image(file) : null;
    if (im) return `<span class="img has" data-s="${s}"${ova} style="width:${o.width||!o.height?w:'auto'};${h?`height:${h};`:''}" title="${esc(im.name)}"><img src="${esc(im.url)}" alt="${esc(im.name)}"></span>`;
    return `<span class="img" data-s="${s}"${ova} style="width:${w};${h?`height:${h};`:''}" title="${esc(file)}"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="9" cy="10" r="2" fill="currentColor"/><path d="M21 17l-5-5-9 8" fill="none" stroke="currentColor" stroke-width="1.5"/></svg><span>${esc(file)}</span></span>`;
  }
  /* oggetto incorporato: segnaposto che 07-embed.js riempie; data-k è l'indice dell'oggetto nel frame */
  function objHTML(n, ctx){
    const k = ctx.objIndex.get(n.s); const o = ctx.frame.objects[k];
    if (!o) return '';
    const cls = o.kind==='formula' ? (o.display ? 'bobj fdisp' : 'bobj finl') : o.kind==='tabella' ? 'bobj ftab' : 'bobj ftikz';
    const tag = o.kind==='formula' && !o.display ? 'span' : 'div';
    const inner = Embed.placeholder(o, ctx);
    if (ctx.thumb) return `<${tag} class="${cls}" data-k="${k}">${inner}</${tag}>`;
    return `<${tag} class="${cls}" data-k="${k}" tabindex="0" role="button" aria-label="${esc(o.label)}: selezionala, doppio clic per aprirla in Tavolo ${o.app==='tikz'?'TikZ':o.app==='mathtex'?'MathTeX':'TableTeX'}">${inner}</${tag}>`;
  }
  function envHTML(n, ctx){
    const {src, doc}=ctx; const kids=n.children;
    switch(n.role){
      case 'list': {
        const tag = n.name==='itemize' ? 'ul' : n.name==='enumerate' ? 'ol' : 'dl';
        const lvl = ctx.level = (ctx.level||0)+1;
        const la = ovA(n, ctx, 'uncover');
        /* overlay predefinito delle voci: [<+->] dell'elenco o del frame */
        const dov = n.dov ? n.dov.t.trim().replace(/^<|>$/g,'') : ctx.dov;
        let num=0; let body='';
        for (const it of kids){
          if (it.type!=='item'){ const h=seq([it], ctx).trim(); if (h) body+=h; continue; }
          num++;
          /* overlay della voce, risolto prima del suo contenuto; con quello di un \pause precedente */
          const ca = Overlay.curAttr(ctx.ov);
          const ia = it.ov ? Overlay.attr(it.ov.t, ctx.ov, 'uncover') : dov ? Overlay.attr(dov, ctx.ov, 'uncover') : '';
          const lab = it.label ? TeX.group(it.label.t, doc) : null;
          const content = seq(it.children, ctx);
          /* si modifica il testo della voce fino al primo elemento strutturato (sottoelenco, blocco, figura…) */
          const stop = it.children.find(c=>c.type==='env'||c.type==='verb'||c.type==='raw'||(c.type==='obj'&&(c.kind!=='formula'||c.display)));
          const ea = edAttr(ctx, it.cs, stop ? stop.s : it.ce);
          const ds = ctx.thumb ? '' : ` data-s="${it.s}"`;
          const h = tag==='dl' ? `<div class="di"${ds}${ia}><dt>${lab??''}</dt><dd${ea?' class="ed"':''}${ea}>${content}</dd></div>`
            : `<li${ds}${ia}><span class="lab${lab!==null?' custom':''}">${lab!==null ? lab : tag==='ol' ? enumLabel(num, lvl) : ''}</span><div class="li-b${ea?' ed':''}"${ea}>${content}</div></li>`;
          body+=Overlay.mark(h, ca);
        }
        ctx.level=lvl-1;
        return `<${tag==='dl'?'div':tag} class="lst ${n.name} l${lvl}"${la}>${body}</${tag==='dl'?'div':tag}>`;
      }
      case 'columns': {
        const top = /\bT\b|\bt\b/.test(n.args[0]&&n.args[0].t||'') ? 'start' : /\bb\b/.test(n.args[0]&&n.args[0].t||'') ? 'end' : 'center';
        let body=''; let before='';
        for (const c of kids){
          if (c.type==='col') body+=`<div class="col" style="flex:0 0 ${TeX.len(c.width&&c.width.t)}">${seq(c.children, ctx)}</div>`;
          else if (c.type==='env' && c.role==='column') body+=envHTML(c, ctx);
          else before+=seq([c], ctx);
        }
        return `<div class="cols" style="align-items:${top}">${before.trim()?`<div class="col">${before}</div>`:''}${body}</div>`;
      }
      case 'column': return `<div class="col" style="flex:0 0 ${TeX.len(n.width&&n.width.t)}">${seq(kids, ctx)}</div>`;
      case 'block': {
        const kind = n.name==='alertblock' ? 'alert' : n.name==='exampleblock' ? 'example' : 'block';
        const oa = ovA(n, ctx, 'uncover');   /* un blocco <2-> tiene il suo spazio */
        return block(kind, n.title ? TeX.group(n.title.t, doc) : '', seq(kids, ctx), n, '', ctx, true, oa);
      }
      case 'thm': {
        const L=THM_NAMES[TeX.thmLang(doc)];
        const def=doc.defs.thm.get(n.name);
        const nm = def ? TeX.group(def.name, doc) : (L[n.name]||n.name);
        const kind = /^examples?$/.test(n.name) ? 'example' : 'block';
        const t = nm + (n.title ? ` (${TeX.group(n.title.t, doc)})` : '');
        const oa = ovA(n, ctx, 'only');      /* un teorema <2-> no: compare e sposta il resto */
        return block(kind, t, seq(kids, ctx) + (n.name==='proof' ? '<span class="qed">□</span>' : ''), n, n.name==='proof' ? 'proof' : 'thm', ctx, false, oa);
      }
      case 'tcb': {
        const def=doc.defs.tcb.get(n.name); const o=Scan.frameOpts(def.opts);
        /* tcolorbox numera i suoi teoremi: «Definizione 2: Velocità» */
        const num=tcbNumber(doc, n);
        const t = TeX.group(def.name, doc) + (num ? ' '+num : '') + (n.title && n.title.t.trim() ? ': '+TeX.group(n.title.t, doc) : '');
        return tcbox(o, t, seq(kids, ctx), n, ctx);
      }
      case 'box': {
        const def=doc.defs.box.get(n.name);
        const o={...Scan.frameOpts(def?def.opts:''), ...Scan.frameOpts(n.args[0]&&n.args[0].t)};
        return tcbox(o, o.title ? TeX.group(o.title, doc) : '', seq(kids, ctx), n, ctx);
      }
      case 'custom': return customEnv(n, ctx);
      case 'wrap': {
        const al = n.name==='center' ? 'center' : n.name==='flushright' ? 'right' : n.name==='flushleft' ? 'left' : null;
        if (n.name==='minipage') return `<div class="mini" style="width:${TeX.len(n.args[2]&&n.args[2].t)}">${seq(kids, ctx)}</div>`;
        if (/^(quote|quotation|verse)$/.test(n.name)) return `<blockquote>${seq(kids, ctx)}</blockquote>`;
        if (/^(figure|table)\*?$/.test(n.name)) return `<div class="float">${seq(kids, ctx).replace(/<span class="m"/g,'<span class="m"')}</div>`;
        if (/^(small|footnotesize|scriptsize|large|Large)$/.test(n.name)) return `<div style="font-size:${({small:9,footnotesize:8,scriptsize:7,large:12,Large:14})[n.name]/11}em">${seq(kids, ctx)}</div>`;
        const wm = {onlyenv:'only', uncoverenv:'uncover', visibleenv:'uncover', invisibleenv:'invisible'}[n.name];
        const wa = wm ? ovA(n, ctx, wm) : '';
        return `<div class="wrap"${al?` style="text-align:${al}"`:''}${wa}>${seq(kids, ctx)}</div>`;
      }
    }
    return seq(kids, ctx);
  }
  function block(kind, title, body, n, extra='', ctx=null, titleEd=true, oa=''){
    const ta = ctx && titleEd && n.title ? edAttr(ctx, n.title.cs, n.title.ce) : '';
    const ba = ctx ? edAttr(ctx, n.cs, n.ce, true) : '';
    return `<div class="blk ${kind} ${extra}" data-s="${n.s}"${oa}>${title?`<div class="blk-t${ta?' ed':''}"${ta}>${title}</div>`:''}<div class="blk-b${ba?' ed':''}"${ba}>${body}</div></div>`;
  }
  /* tcolorbox e \newtcbtheorem: colori dalle opzioni colback, colframe, coltitle */
  function tcbNumber(doc, node){
    if (!doc._tcbNum){ doc._tcbNum=new Map(); const cnt={}; for (const f of doc.frames) Scan.walk(f.node, n=>{ if (n.type==='env' && n.role==='tcb'){ cnt[n.name]=(cnt[n.name]||0)+1; doc._tcbNum.set(n.s, cnt[n.name]); } }); }
    return doc._tcbNum.get(node.s)||0;
  }
  function tcbox(o, title, body, n, ctx){
    const back=col(o.colback, ctx)||'#f2f2f2', frame=col(o.colframe, ctx)||'#404040', ct=col(o.coltitle, ctx)||'#ffffff';
    return `<div class="tcb" data-s="${n.s}" style="--tcb-back:${back};--tcb-frame:${frame};--tcb-title:${ct}">${title?`<div class="tcb-t">${title}</div>`:''}<div class="tcb-b">${body}</div></div>`;
  }
  /* ambiente di \newenvironment: se dentro c'è un blocco di beamer, si disegna come quel blocco con i colori dati */
  /* ambiente di \newenvironment: se dentro c'è un blocco o un teorema di beamer, si disegna come quello, con i colori
     dati da \setbeamercolor (anche con i colori del file, come defcolor!70!black) */
  function customEnv(n, ctx){
    const doc=ctx.doc; const def=doc.defs.env.get(n.name);
    const m=/\\begin\{([a-zA-Z]+\*?)\}/.exec(def.begin);
    const inner = m && m[1];
    const isBlock = /^(block|alertblock|exampleblock)$/.test(inner||'');
    const isThm = inner && (Scan.THM_ENVS.has(inner) || doc.defs.thm.has(inner));
    const oa = (isBlock||isThm) ? ovA(n, ctx, isBlock ? 'uncover' : 'only') : '';
    const kids=seq(n.children, ctx);
    if (!isBlock && !isThm) return `<div class="wrap">${kids}</div>`;
    const kind = inner==='alertblock' ? 'alert' : inner==='exampleblock' || /^examples?$/.test(inner) ? 'example' : 'block';
    const vals = n.args.filter(x=>x!==null && x.t!==undefined && n.ov!==x);
    const argText = k => { const a=vals[k-1]; return a ? a.t : ''; };
    let title='', extra='';
    if (isBlock){ const tm=/\\begin\{\w+\}\s*(?:#\d)?\s*\{([^}]*)\}/.exec(def.begin.slice(m.index)); title = tm ? TeX.group(tm[1].replace(/#(\d)/g, (x,d)=>argText(+d)), doc) : ''; }
    else {
      const td=doc.defs.thm.get(inner); const nm = td ? TeX.group(td.name, doc) : (THM_NAMES[TeX.thmLang(doc)][inner]||inner);
      const a=(argText(1)||'').trim();
      if (inner==='proof'){ title = a && a!=='\\proofname' ? TeX.group(a, doc) : nm; extra='proof'; }
      else { title = nm + (a ? ` (${TeX.group(a, doc)})` : ''); extra='thm'; }
    }
    let style='';
    for (const sc of def.begin.matchAll(/\\setbeamercolor\{(block title|block body)\}\{([^}]*)\}/g)){
      for (const p of Scan.splitTop(sc[2])){ const mm=/^\s*(fg|bg)\s*=\s*(.+?)\s*$/.exec(p); if (!mm) continue; const c=col(mm[2], ctx); if (!c) continue;
        style += `--bm-${sc[1]==='block title'?'bt':'bb'}-${mm[1]}:${c};`; if (kind!=='block' && sc[1]==='block title') style+=`--bm-${kind[0]}t-${mm[1]}:${c};`; if (kind!=='block' && sc[1]==='block body') style+=`--bm-${kind[0]}b-${mm[1]}:${c};`; }
    }
    /* il titolo da modificare nella slide: l'argomento facoltativo (beamer) */
    const opt=n.args.find((a,k)=>a && n.spec[k]==='o');
    const ta = opt ? edAttr(ctx, opt.cs, opt.ce) : '';
    const ba = edAttr(ctx, n.cs, n.ce, true);
    return `<div class="blk ${kind} ${extra}" data-s="${n.s}"${oa}${style?` style="${style}"`:''}>${title?`<div class="blk-t${ta?' ed':''}"${ta}>${title}</div>`:''}<div class="blk-b${ba?' ed':''}"${ba}>${kids}</div></div>`;
  }
  function enumLabel(k, lvl){ return lvl===1 ? k+'.' : lvl===2 ? String.fromCharCode(96+((k-1)%26)+1)+')' : ['i','ii','iii','iv','v','vi','vii','viii','ix','x'][(k-1)%10]+'.'; }

  /* ---------- frontespizio e indice ---------- */
  function titlePage(ctx){
    const {doc}=ctx; const m=doc.meta; const g = k => m[k] && m[k].t ? TeX.group(m[k].t, doc) : '';
    const authors = m.author ? m.author.t.split(/\\and\b/).map(x=>TeX.group(x.trim(), doc)).join('<span class="and"></span>') : '';
    const date = m.date ? g('date') : TeX.group('\\today', doc);
    return `<div class="tp">`+
      (m.titlegraphic ? `<div class="tp-g">${graphic(m.titlegraphic.t, doc)}</div>` : '')+
      `<div class="tp-tb"><div class="tp-t">${g('title')||'<span class="ph">Titolo</span>'}</div>${m.subtitle?`<div class="tp-s">${g('subtitle')}</div>`:''}</div>`+
      `<div class="tp-a">${authors}</div>${m.institute?`<div class="tp-i">${g('institute')}</div>`:''}<div class="tp-d">${date}</div></div>`;
  }
  function toc(ctx, opts){
    const {doc}=ctx; const cur = ctx.frame.section;
    const o=Scan.frameOpts(opts); const hide = o.currentsection || o.sectionstyle;
    if (!doc.sections.length) return `<div class="toc empty">L'indice si riempie con le \\section</div>`;
    return `<ol class="toc">`+doc.sections.map((s,k)=>`<li class="${hide && s.title!==cur ? 'shaded' : ''}"><span class="toc-n">${k+1}</span><span class="toc-t">${TeX.group(s.short||s.title, doc)}</span>`+
      (s.subs.length && !o.hideallsubsections ? `<ul>${s.subs.map(u=>`<li>${TeX.group(u.title, doc)}</li>`).join('')}</ul>` : '')+`</li>`).join('')+'</ol>';
  }

  /* ---------- la slide intera: intestazione, titolo, corpo, piè di pagina ---------- */
  function slideHTML(doc, fi, T, {thumb=false}={}){
    const f=doc.frames[fi];
    const ctx={src:doc.src, doc, frame:f, fi, notes:[], objIndex:new Map(f.objects.map((o,k)=>[o.s,k])), thumb,
      ov:{bp:1, max:0, cur:null}, dov: f.node.dov ? f.node.dov.t.trim().replace(/^<|>$/g,'') : null};
    let body;
    if (f.kind==='maketitle') body=titlePage(ctx);
    else body=seq(f.node.children, ctx);
    const plain = f.plain || f.kind==='maketitle' && T.key==='metropolis';
    const standout = !!f.opts.standout;
    /* «safe»: se il contenuto non ci sta, esce sotto come in beamer, non sopra */
    const valign = f.opts.t ? 'flex-start' : f.opts.b ? 'safe flex-end' : (doc.cls.opts.t ? 'flex-start' : 'safe center');
    const title = f.title ? TeX.group(f.title, doc) : '';
    const sub = f.subtitle ? TeX.group(f.subtitle, doc) : '';
    const N=doc.frames.length;
    let h='';
    if (!plain && !standout && T.headline==='sections' && doc.sections.length){
      h+=`<div class="hd"><div class="hd-l">${doc.sections.map(s=>`<span class="${s.title===f.section?'on':''}">${TeX.group(s.short||s.title, doc)}</span>`).join('')}</div><div class="hd-r">${f.subsection?TeX.group(f.subsection, doc):''}</div></div>`;
    }
    if (title && !plain && !standout){
      const tr=f.titleRange, sr=f.subRange;
      const ta = tr ? edAttr(ctx, tr.cs, tr.ce) : '', sa = sr ? edAttr(ctx, sr.cs, sr.ce) : '';
      h+=`<div class="ft"><div class="ft-t${ta?' ed':''}"${ta}>${title}</div>${sub?`<div class="ft-s${sa?' ed':''}"${sa}>${sub}</div>`:''}</div>`;
      if (T.progress==='frametitle') h+=`<div class="prog"><i style="width:${((fi+1)/N*100).toFixed(1)}%"></i></div>`;
    }
    h+=`<div class="sb" style="justify-content:${valign}"><div class="sbi">${body}</div>${ctx.notes.length?`<div class="fns">${ctx.notes.map((x,k)=>`<div><sup>${k+1}</sup> ${x}</div>`).join('')}</div>`:''}</div>`;
    if (!plain && !standout) h+=footHTML(doc, fi, T);
    if (!plain && T.progress==='foot') h+=`<div class="prog foot"><i style="width:${((fi+1)/N*100).toFixed(1)}%"></i></div>`;
    const steps = Overlay.stepsOf(ctx.ov.max, f.node.ov && f.node.ov.t);
    return {steps, html:h, cls:`thm-${T.key} ft-${T.frametitle} bl-${T.blocks} it-${T.items} en-${T.enumerate} ti-${T.title} toc-${T.toc}${plain?' plain':''}${standout?' standout':''}${f.kind==='maketitle'||f.titlepage?' is-tp':''}`};
  }
  function footHTML(doc, fi, T){
    const m=doc.meta; const N=doc.frames.length;
    const sh = k => m[k] ? TeX.group(m[k].short||m[k].t, doc).replace(/<span class="and"><\/span>/g, ', ') : '';
    const page = `${fi+1} / ${N}`;
    if (T.footline==='infolines') return `<div class="fl"><span class="f0">${sh('author')}${m.institute?` (${sh('institute')})`:''}</span><span class="f1">${sh('title')}</span><span class="f2"><span>${m.date?sh('date'):TeX.group('\\today',doc)}</span><span>${page}</span></span></div>`;
    if (T.footline==='split') return `<div class="fl split"><span class="f0">${sh('author')}${m.institute?` (${sh('institute')})`:''}</span><span class="f1">${sh('title')}</span></div>`;
    if (T.footline==='number') return `<div class="fl num"><span>${fi+1}</span></div>`;
    return '';
  }

  /* ---------- montaggio nel banco ---------- */
  let lastMs=0;
  function size(doc){ const r=RATIO[doc.cls.aspect]||RATIO['43']; return [r[0]*PX, r[1]*PX]; }
  /* disegna il frame fi dentro el (la slide del banco o una miniatura) */
  function paint(el, doc, fi, opts={}){
    const T=Theme.resolve(doc);
    const [w,h]=size(doc);
    el.style.width=w+'px'; el.style.height=h+'px';
    for (const [k,v] of Object.entries(T.vars)) el.style.setProperty(k, v);
    if (!doc.frames[fi]){ el.className='slide'; el.innerHTML='<p class="slide-empty">Nessun frame da mostrare</p>'; return T; }
    const s=slideHTML(doc, fi, T, opts);
    el.className='slide '+s.cls; el.innerHTML=s.html;
    Embed.fill(el, doc, fi);
    T.steps=s.steps;
    return T;
  }
  let lastFrame=-1;
  function draw(){
    const t0=performance.now();
    const doc=St.doc; const el=$('slide');
    const T=paint(el, doc, St.cur);
    /* passi di overlay: cambiando frame si torna a «Tutti» */
    if (lastFrame!==St.cur){ St.step='all'; lastFrame=St.cur; }
    Overlay.bar(T.steps||[1]);
    Overlay.apply(el, St.step, T.steps||[1]);
    Overlay.markEsel();
    Select.restore();
    Zoom.apply();
    lastMs=performance.now()-t0;
    if (doc.frames.length && !doc.issues.some(x=>x.kind==='e')) setStatus(`ok · anteprima ${Math.max(1,Math.round(lastMs))} ms`, 'ok');
    /* la vista PDF (17-compile.js) segue frame, passo e zoom della slide */
    if (typeof PdfView!=='undefined') PdfView.sync();
  }
  return {draw, paint, slideHTML, size, RATIO, THM_NAMES, ms:()=>lastMs};
})();
