/* ============ MODELLO DEL DOCUMENTO: frame, sezioni, blocchi e oggetti incorporati ============
   Dall'albero del lettore (02-scan.js) si ricava una descrizione comoda per la vista: frontespizio e tema dal preambolo,
   l'elenco dei frame con titolo, opzioni e sezione, gli oggetti incorporati (figure TikZ, formule, tabelle) con le loro
   posizioni, gli ambienti definiti nel file. Come l'albero, il modello non si conserva: si ricava di nuovo dal sorgente
   dopo ogni modifica. Le modifiche passano da Model.replace, che cambia solo il tratto indicato. */
const Model = (()=>{
  /* tipo dell'oggetto per il ponte: quale editor lo apre */
  const APP_OF = {tikz:'tikz', formula:'mathtex', tabella:'tabletex'};
  const LABEL = {tikz:'TikZ', pgfplots:'pgfplots', tikzcd:'tikz-cd', circuitikz:'circuitikz', uml:'UML', formula:'Formula', tabella:'Tabella'};

  function build(src){
    const t0=performance.now();
    const {root, issues, defs} = Scan.parse(src);
    const doc = {src, root, issues, defs, meta:{}, theme:{}, cls:{opts:{}, aspect:'43'}, packages:[], frames:[], sections:[], objects:[], raws:[], pre:null, body:null};
    for (const k of root.children){ if (k.type==='pre') doc.pre=k; if (k.type==='body') doc.body=k; }
    /* metadati: dal preambolo e dal corpo, fuori dai frame (l'ultimo vince, come in LaTeX) */
    const topCmds=[];
    for (const part of [doc.pre, doc.body]) if (part) Scan.walk(part, n=>{ if (n.type==='frame') return false; if (n.type==='cmd') topCmds.push(n); });
    for (const n of topCmds){
      const a=n.args||[];
      switch(n.name){
        case 'documentclass': {
          doc.cls = {node:n, name:a[1]&&a[1].t.trim(), opts:Scan.frameOpts(a[0]&&a[0].t), optRange:a[0]||null};
          const ar = doc.cls.opts.aspectratio;
          doc.cls.aspect = ar ? String(ar) : '43';
          doc.cls.handout = !!doc.cls.opts.handout;
          break; }
        case 'usepackage': case 'RequirePackage':
          if (a[1]) for (const p of a[1].t.split(',')) doc.packages.push({name:p.trim(), opts:a[0]?a[0].t:'', node:n});
          break;
        case 'usetheme': case 'usecolortheme': case 'usefonttheme': case 'useinnertheme': case 'useoutertheme':
          doc.theme[n.name.slice(3).replace('theme','')||'main'] = {name:a[1]?a[1].t.trim():'', opts:a[0]?a[0].t:'', node:n};
          break;
        case 'title': case 'subtitle': case 'author': case 'institute': case 'date': case 'subject':
          doc.meta[n.name] = {t:a[1]?a[1].t:'', short:a[0]?a[0].t:null, range:a[1]||null, node:n};
          break;
        case 'titlegraphic': case 'logo':
          doc.meta[n.name] = {t:a[0]?a[0].t:'', range:a[0]||null, node:n};
          break;
      }
    }
    if (doc.theme.main) doc.theme.main.name = doc.theme.main.name.split(',')[0];
    /* frame e sezioni, nell'ordine del sorgente */
    let sec=null, sub=null;
    const body = doc.body || root;
    Scan.walk(body, n=>{
      if (n.type==='section'){
        if (n.name==='section' || n.name==='part'){ sec = {title:n.title?n.title.t:'', short:n.short?n.short.t:null, node:n, name:n.name, frame:doc.frames.length, subs:[]}; sub=null; doc.sections.push(sec); }
        else if (sec){ sub = {title:n.title?n.title.t:'', node:n, name:n.name, frame:doc.frames.length}; sec.subs.push(sub); }
        else { sub=null; doc.sections.push(sec={title:n.title?n.title.t:'', node:n, name:n.name, frame:doc.frames.length, subs:[]}); }
        return;
      }
      if (n.type!=='frame') return;
      doc.frames.push(frameInfo(src, n, doc.frames.length, sec, sub));
      return false;
    });
    /* oggetti e codice non capito, con il frame che li contiene */
    doc.frames.forEach((f, fi)=>{
      Scan.walk(f.node, (n, parent)=>{
        if (n.type==='obj'){
          const o = {kind:n.kind, sub:n.sub||n.kind, app:APP_OF[n.kind], s:n.s, e:n.e, name:n.name, display:n.display!==false, frame:fi, node:n, inner:n.inner||null};
          o.label = LABEL[o.sub] || LABEL[o.kind];
          o.tex = n.kind==='formula' ? src.slice(n.inner.s, n.inner.e) : src.slice(n.s, n.e);
          o.text = src.slice(n.s, n.e);
          o.id = fi+':'+n.s;
          f.objects.push(o); doc.objects.push(o);
          return false;
        }
        if (n.type==='raw'){ doc.raws.push({frame:fi, node:n, name:n.name}); return false; }
        if (n.type==='env') f.envs.push(n);
        if (n.type==='cmd' && n.name==='frametitle' && !f.title){ const a=n.args[2]; if (a){ f.title=a.t; f.titleRange=a; } }
        if (n.type==='cmd' && n.name==='framesubtitle' && !f.subtitle){ const a=n.args[1]; if (a){ f.subtitle=a.t; f.subRange=a; } }
        if (n.type==='cmd' && n.name==='titlepage') f.titlepage=true;
        if (n.type==='cmd' && n.name==='maketitle') f.titlepage=true;
        if (n.type==='cmd' && n.name==='tableofcontents') f.toc=n;
      });
    });
    doc.ms = performance.now()-t0;
    return doc;
  }

  function frameInfo(src, n, idx, sec, sub){
    const f = {idx, node:n, s:n.s, e:n.e, kind:n.kind, opts:n.opts||{}, ov:n.ov?n.ov.t:null,
      title:n.title?n.title.t:null, titleRange:n.title||null, subtitle:n.sub?n.sub.t:null, subRange:n.sub||null,
      section:sec?sec.title:null, subsection:sub?sub.title:null, objects:[], envs:[], titlepage:n.kind==='maketitle', toc:null};
    f.fragile=!!f.opts.fragile; f.plain=!!f.opts.plain; f.breaks=!!f.opts.allowframebreaks;
    f.lead = leadStart(src, n.s);
    return f;
  }
  /* inizio del blocco del frame «commenti compresi»: le righe di commento subito sopra (senza righe vuote in mezzo) */
  function leadStart(src, s){
    let ls = src.lastIndexOf('\n', s-1)+1;
    if (src.slice(ls, s).trim()) return s;     /* qualcosa prima sulla stessa riga */
    let lead = ls;
    for (;;){
      if (lead===0) break;
      const ps = src.lastIndexOf('\n', lead-2)+1;
      const line = src.slice(ps, lead-1);
      if (/^\s*%/.test(line)) lead = ps; else break;
    }
    return lead;
  }

  /* ---------- ricerche per posizione ---------- */
  const frameAt = (doc, p) => doc.frames.findIndex(f=>p>=f.lead && p<=f.e);
  const objectAt = (doc, p) => { let best=null; for (const o of doc.objects) if (p>=o.s && p<=o.e && (!best || o.e-o.s<best.e-best.s)) best=o; return best; };
  /* il nodo più interno che contiene p */
  function nodeAt(doc, p){
    let best=doc.root;
    Scan.walk(doc.root, n=>{ if (p<n.s || p>n.e) return false; if (n.type!=='text') best=n; });
    return best;
  }
  /* sostituisce solo [s,e) con text: è la sola via per cambiare il sorgente dalla vista */
  const replace = (src, s, e, text) => src.slice(0,s) + text + src.slice(e);

  /* testo semplice di un titolo LaTeX, per le miniature e gli elenchi */
  function plain(t){
    if (!t) return '';
    return t.replace(/%[^\n]*/g,'').replace(/\\\\/g,' ').replace(/~/g,' ')
      .replace(/\\(?:textbf|textit|emph|textsc|texttt|alert|structure|mathrm|text|underline)\s*(?:<[^>]*>)?\s*\{/g,'{')
      .replace(/\\(?:LaTeX)\b/g,'LaTeX').replace(/\\(?:TeX)\b/g,'TeX').replace(/\\today\b/g, new Date().toLocaleDateString('it-IT',{day:'numeric',month:'long',year:'numeric'}))
      .replace(/\\[a-zA-Z@]+\*?/g,'').replace(/\\(.)/g,'$1').replace(/[{}]/g,'').replace(/\s+/g,' ').trim();
  }

  /* ---------- righe e rientro: le strutture nuove seguono il rientro del file ---------- */
  const lineStart = (src, p) => src.lastIndexOf('\n', p-1)+1;
  const lineEnd = (src, p) => { const k=src.indexOf('\n', p); return k<0 ? src.length : k; };
  const indentAt = (src, p) => /^[ \t]*/.exec(src.slice(lineStart(src,p)))[0];
  /* unità di rientro del file: il rientro più piccolo delle righe dentro i frame, rispetto al loro \begin{frame} */
  function indentUnit(doc){
    const src=doc.src; let best=null;
    for (const f of doc.frames){
      const base=indentAt(src, f.s);
      let p=src.indexOf('\n', f.node.cs);
      while (p>=0 && p<f.node.ce){
        const m=/^[ \t]*/.exec(src.slice(p+1, p+40))[0];
        const next=src[p+1+m.length];
        if (next && next!=='\n' && m.length>base.length && m.startsWith(base)){ const u=m.slice(base.length); if (!best || u.length<best.length) best=u; }
        p=src.indexOf('\n', p+1);
      }
      if (best) break;
    }
    return best && best.length<=8 ? best : '  ';
  }
  /* il tratto [s,e) senza spazi ai bordi */
  function trim(src, s, e){ while (s<e && /\s/.test(src[s])) s++; while (e>s && /\s/.test(src[e-1])) e--; return [s,e]; }

  /* il tratto di testo modificabile dalla slide: senza spazi né righe di commento ai bordi; com=true se dentro
     resta un commento (allora va modificato su più righe, perché un a capo tolto lo farebbe mangiare il resto) */
  function textRange(src, s, e){
    for(;;){ [s,e]=trim(src, s, e); if (src[s]==='%'){ const k=src.indexOf('\n', s); if (k<0||k>=e) return [s,s,false]; s=k+1; continue; } break; }
    for(;;){ const ls=lineStart(src, e-1); if (e>s && ls>=s && /^\s*%/.test(src.slice(ls, e))){ e=ls; [s,e]=trim(src, s, e); continue; }
      /* commento in fondo all'ultima riga */
      const m=/(^|[^\\])%[^\n]*$/.exec(src.slice(ls>=s?ls:s, e)); if (m && e>s){ e=(ls>=s?ls:s)+m.index+m[1].length; [s,e]=trim(src, s, e); continue; }
      break; }
    const com=/(^|[^\\])%/.test(src.slice(s,e));
    return [s, e, com];
  }

  return {build, frameAt, objectAt, nodeAt, replace, leadStart, plain, lineStart, lineEnd, indentAt, indentUnit, trim, textRange, APP_OF, LABEL};
})();

/* a ogni cambio del sorgente si ricava di nuovo il modello (prima di chi ridisegna, che si iscrive dopo) */
onSource(({from})=>{ if (from==='flash') return; St.doc = Model.build(St.src); St.issues = St.doc.issues; });
