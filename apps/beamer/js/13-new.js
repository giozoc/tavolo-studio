/* ============ NUOVA PRESENTAZIONE ED ESEMPI ============
   Gli esempi sono anche in esempi/*.tex (le prove controllano che le due copie siano uguali): qui sono scritti nel
   codice perché l'editor funzioni anche aperto dal disco, senza server. Poi la finestra «Nuova presentazione» (con la
   generazione del .tex in NewDoc.generate, una funzione pura) e, in fondo, l'avvio dell'editor: è l'ultimo script, così
   tutti si sono già iscritti a onSource. */
const ESEMPI = [
  {file:'cinematica.tex', name:'Cinematica', desc:'Madrid, 16:9 · sei frame con colonne, grafico pgfplots, tabella booktabs, blocchi con formule e overlay',
   tex:String.raw`\documentclass[aspectratio=169,italian]{beamer}
\usetheme{Madrid}
\usepackage[T1]{fontenc}
\usepackage{babel}
\usepackage{amsmath}
\usepackage{booktabs}
\usepackage{siunitx}
\usepackage{tikz}
\usepackage{pgfplots}
\pgfplotsset{compat=1.18}

\title{Cinematica del punto}
\subtitle{Il moto uniformemente accelerato}
\author[M. Rossi]{Maria Rossi}
\institute{Liceo scientifico}
\date{\today}

\begin{document}

\begin{frame}
  \titlepage
\end{frame}

\begin{frame}{Indice}
  \tableofcontents
\end{frame}

\section{Il modello}

% la definizione compare al terzo passo
\begin{frame}{Moto uniformemente accelerato}
  \begin{itemize}
    \item L'accelerazione $a$ è costante nel tempo
    \item<2-> La velocità cresce linearmente: $v(t) = v_0 + a\,t$
    \item<3-> Lo spazio cresce con il quadrato del tempo
  \end{itemize}
  \begin{definition}<3->[Accelerazione]
    L'accelerazione media è il rapporto
    \[ a = \frac{\Delta v}{\Delta t} \]
  \end{definition}
\end{frame}

\section{Le misure}

\begin{frame}{Risultati sperimentali}
  \begin{columns}[T]
    \column{.52\textwidth}
    \begin{tikzpicture}
      \begin{axis}[width=\linewidth, height=4cm, xlabel=$t$ (s), ylabel=$v$ (m/s), grid=major]
        \addplot[blue, thick, domain=0:4] {2*x + 1};
      \end{axis}
    \end{tikzpicture}
    \column{.44\textwidth}
    \pause
    \begin{tabular}{lS[table-format=2.1]}
      \toprule
      Prova & {$v$ (m/s)} \\
      \midrule
      A & 12.4 \\
      B & 9.8 \\
      \bottomrule
    \end{tabular}
  \end{columns}
  \begin{block}<3->{Legge oraria}
    \[ s(t) = s_0 + v_0\,t + \tfrac12\,a\,t^2 \]
  \end{block}
\end{frame}

\begin{frame}{Confronto}
  \begin{table}
    \centering
    \begin{tabular}{lcc}
      \toprule
      Moto & $a$ & $v(t)$ \\
      \midrule
      Uniforme & $0$ & costante \\
      Uniformemente accelerato & costante & lineare \\
      \bottomrule
    \end{tabular}
    \caption{I due moti a confronto}
  \end{table}
  \begin{exampleblock}{Esempio}
    Un'auto parte da ferma con $a = \SI{2}{m/s^2}$: dopo \SI{5}{s} va a \SI{10}{m/s}.
  \end{exampleblock}
\end{frame}

\section{Conclusioni}

\begin{frame}{Conclusioni}
  \begin{enumerate}[<+->]
    \item Il grafico $v(t)$ è una retta di pendenza $a$
    \item L'area sotto il grafico è lo spazio percorso
    \item Le misure confermano il modello
  \end{enumerate}
  \begin{alertblock}{Attenzione}
    Le misure hanno sempre un'incertezza: va scritta accanto al valore.
  \end{alertblock}
\end{frame}

\end{document}
`},
  {file:'blocchi-colorati.tex', name:'Blocchi colorati', desc:'Madrid, 16:9 · definizione, teorema, esempio e dimostrazione con colori propri (solo beamer)',
   tex:String.raw`\documentclass[aspectratio=169,italian]{beamer}
\usetheme{Madrid}
\usepackage[T1]{fontenc}
\usepackage{babel}
\usepackage{amsmath}

\title{Blocchi colorati}
\subtitle{Definizioni, teoremi, esempi e dimostrazioni}
\author{Tavolo Beamer}
\date{\today}

\setbeamertemplate{blocks}[rounded][shadow=true]
% Tavolo Beamer: blocchi colorati
\colorlet{defcolor}{blue}
\newenvironment<>{defblock}[1][]{%
  \setbeamercolor{block title}{bg=defcolor!70!black,fg=white}%
  \setbeamercolor{block body}{bg=defcolor!8}%
  \begin{definition}#2[#1]}{\end{definition}}
\colorlet{thmcolor}{red!80!black}
\newenvironment<>{thmblock}[1][]{%
  \setbeamercolor{block title}{bg=thmcolor!70!black,fg=white}%
  \setbeamercolor{block body}{bg=thmcolor!8}%
  \begin{theorem}#2[#1]}{\end{theorem}}
\colorlet{excolor}{green!50!black}
\newenvironment<>{exblock}[1][]{%
  \setbeamercolor{block title}{bg=excolor!70!black,fg=white}%
  \setbeamercolor{block body}{bg=excolor!8}%
  \begin{example}#2[#1]}{\end{example}}
\colorlet{proofcolor}{gray}
\newenvironment<>{proofblock}[1][\proofname]{%
  \setbeamercolor{block title}{bg=proofcolor!70!black,fg=white}%
  \setbeamercolor{block body}{bg=proofcolor!8}%
  \begin{proof}#2[#1]}{\end{proof}}
\newtheorem{osservazione}{Osservazione}

\begin{document}

\begin{frame}
  \titlepage
\end{frame}

\begin{frame}{Il teorema di Pitagora}
  \begin{defblock}[Triangolo rettangolo]
    Un triangolo con un angolo retto. I lati che lo formano sono i \emph{cateti}, il terzo è l'\emph{ipotenusa}.
  \end{defblock}
  \begin{thmblock}<2->[Pitagora]
    In un triangolo rettangolo di cateti $a$, $b$ e ipotenusa $c$:
    \[ a^2 + b^2 = c^2 \]
  \end{thmblock}
\end{frame}

\begin{frame}{Esempio e dimostrazione}
  \begin{exblock}
    Con $a = 3$ e $b = 4$ si ha $c = \sqrt{9 + 16} = 5$.
  \end{exblock}
  \begin{proofblock}
    Si confrontano le aree di due quadrati di lato $a + b$.
  \end{proofblock}
  {% Tavolo Beamer: colore solo per questo blocco
  \colorlet{defcolor}{orange}
  \begin{defblock}[Terna pitagorica]
    Tre interi positivi $a$, $b$, $c$ con $a^2 + b^2 = c^2$.
  \end{defblock}
  }
  \begin{osservazione}
    Ogni multiplo di una terna pitagorica è ancora una terna pitagorica.
  \end{osservazione}
\end{frame}

\end{document}
`},
  {file:'vuota-metropolis.tex', name:'Vuota · Metropolis', desc:'Metropolis, 16:9 · frontespizio, una sezione e un frame da cui partire',
   tex:String.raw`\documentclass[aspectratio=169,italian]{beamer}
\usetheme{metropolis}
\usepackage{babel}

\title{Titolo della presentazione}
\subtitle{Sottotitolo}
\author{Nome Cognome}
\institute{Istituto}
\date{\today}

\begin{document}

\maketitle

\section{Introduzione}

\begin{frame}{Primo frame}
  \begin{itemize}
    \item Prima idea
    \item Seconda idea
  \end{itemize}
\end{frame}

\end{document}
`}
];

function showExamples(){
  modal('Esempi', '<p>Carica un esempio: sostituisce la presentazione attuale (puoi annullare con Ctrl+Z).</p><div class="exlist">'+
    ESEMPI.map((x,k)=>`<button class="ex" data-k="${k}"><b>${esc(x.name)}</b><span>${esc(x.desc)}</span><code>${esc(x.file)}</code></button>`).join('')+'</div>');
  $('m-b').querySelector('.exlist').onclick=e=>{ const b=e.target.closest('.ex'); if (!b) return; const x=ESEMPI[+b.dataset.k]; closeModal(); loadText(x.tex, x.file); };
}
$('b-ex').onclick=showExamples;

/* ---------- «Nuova presentazione»: dalle scelte al .tex (funzione pura, la usano anche le prove) ----------
   o = {title, subtitle, author, institute, date ('' = \today), aspect '169'|'43', theme, color ('' = nessuno),
        sections [..], titlepage, toc, italian, pkgs {amsmath, tikz, pgfplots, booktabs, siunitx}, blocks ('' o raccolta), blockmode} */
const NewDoc = (()=>{
  const DEF = {title:'Titolo della presentazione', subtitle:'', author:'', institute:'', date:'', aspect:'169', theme:'Madrid', color:'',
    sections:['Introduzione','Risultati','Conclusioni'], titlepage:true, toc:true, italian:true,
    pkgs:{amsmath:true, tikz:false, pgfplots:false, booktabs:true, siunitx:false}, blocks:'', blockmode:'beamer'};
  const T = t => TextEdit.escPlain(String(t||'').trim());
  function generate(o){
    o={...DEF, ...o, pkgs:{...DEF.pkgs, ...(o&&o.pkgs)}};
    const L=[];
    const copts=[]; if (o.aspect==='169') copts.push('aspectratio=169'); if (o.italian) copts.push('italian');
    L.push(`\\documentclass${copts.length?`[${copts.join(',')}]`:''}{beamer}`);
    L.push(`\\usetheme{${o.theme||'default'}}`);
    if (o.color) L.push(`\\usecolortheme{${o.color}}`);
    if (o.italian){ L.push('\\usepackage[T1]{fontenc}'); L.push('\\usepackage{babel}'); }
    const P=o.pkgs;
    if (P.amsmath) L.push('\\usepackage{amsmath}');
    if (P.pgfplots){ L.push('\\usepackage{pgfplots}'); L.push('\\pgfplotsset{compat=1.18}'); }
    else if (P.tikz) L.push('\\usepackage{tikz}');
    if (P.booktabs) L.push('\\usepackage{booktabs}');
    if (P.siunitx) L.push('\\usepackage{siunitx}');
    if (o.blocks && Blocks.COLLECTIONS[o.blocks]){ L.push(''); L.push(Blocks.collectionPreamble(o.blocks, o.blockmode==='tcb'?'tcb':'beamer', '  ').replace(/\n$/,'')); }
    L.push('');
    L.push(`\\title{${T(o.title)||'Titolo'}}`);
    if (o.subtitle.trim()) L.push(`\\subtitle{${T(o.subtitle)}}`);
    if (o.author.trim()) L.push(`\\author{${T(o.author)}}`);
    if (o.institute.trim()) L.push(`\\institute{${T(o.institute)}}`);
    L.push(`\\date{${o.date.trim() ? T(o.date) : '\\today'}}`);
    L.push('', '\\begin{document}', '');
    if (o.titlepage){ if (o.theme==='metropolis') L.push('\\maketitle', ''); else L.push('\\begin{frame}', '  \\titlepage', '\\end{frame}', ''); }
    const secs=(o.sections||[]).map(x=>String(x).trim()).filter(Boolean);
    if (o.toc && secs.length) L.push(`\\begin{frame}{${o.italian?'Indice':'Outline'}}`, '  \\tableofcontents', '\\end{frame}', '');
    for (const sct of secs) L.push(`\\section{${T(sct)}}`, '', `\\begin{frame}{${T(sct)}}`, '  \\begin{itemize}', `    \\item ${o.italian?'Prima idea':'First point'}`, '  \\end{itemize}', '\\end{frame}', '');
    if (!secs.length && !o.titlepage) L.push('\\begin{frame}{Primo frame}', '  ', '\\end{frame}', '');
    L.push('\\end{document}', '');
    return L.join('\n');
  }
  return {generate, DEF};
})();

/* ---------- la finestra ---------- */
const NewDlg = (()=>{
  const THEMES = ['default','Madrid','Boadilla','CambridgeUS','Warsaw','metropolis'];
  const COLORS = ['','beaver','crane','dolphin','whale','seahorse','dove','spruce','wolverine','albatross'];
  let o=null, timer=null;
  const load = () => { let x=null; try { x=JSON.parse(store.get('bm-new')||'null'); } catch(e){} return {...NewDoc.DEF, ...(x||{}), pkgs:{...NewDoc.DEF.pkgs, ...((x&&x.pkgs)||{})}, title:NewDoc.DEF.title}; };
  function open({first=false}={}){
    o=load();
    const chk=(k,l,d)=>`<label class="fld chk" title="${esc(d||'')}"><input type="checkbox" data-pkg="${k}"${o.pkgs[k]?' checked':''}> <code>${l}</code></label>`;
    modal('Nuova presentazione', `
      ${first?'<p class="nd-first">Benvenuto in Tavolo Beamer: scegli frontespizio, tema e struttura, oppure chiudi e apri un file .tex.</p>':''}
      <div class="nd">
        <div class="nd-form">
          <fieldset><legend>Frontespizio</legend>
            <label class="fld">Titolo<input type="text" id="nd-title" value="${esc(o.title)}"></label>
            <label class="fld">Sottotitolo<input type="text" id="nd-subtitle" value="${esc(o.subtitle)}"></label>
            <div class="nd-2"><label class="fld">Autore<input type="text" id="nd-author" value="${esc(o.author)}"></label>
            <label class="fld">Istituto<input type="text" id="nd-institute" value="${esc(o.institute)}"></label></div>
            <label class="fld">Data<input type="text" id="nd-date" value="${esc(o.date)}" placeholder="vuota: la data di oggi (\\today)"></label>
          </fieldset>
          <fieldset><legend>Formato e tema</legend>
            <div class="seg" role="group" aria-label="Formato"><button type="button" data-aspect="169" aria-pressed="${o.aspect==='169'}">16:9</button><button type="button" data-aspect="43" aria-pressed="${o.aspect==='43'}">4:3</button></div>
            <div class="nd-themes" role="group" aria-label="Tema">${THEMES.map(t=>`<button type="button" class="nd-th" data-theme="${t}" aria-pressed="${o.theme===t}" aria-label="Tema ${Theme.THEMES[t].label}"><span class="nd-thv" data-theme="${t}"></span><span>${Theme.THEMES[t].label}</span></button>`).join('')}</div>
            <label class="fld">Tema di colore<select id="nd-color">${COLORS.map(c=>`<option value="${c}"${o.color===c?' selected':''}>${c||'quello del tema'}</option>`).join('')}</select></label>
          </fieldset>
          <fieldset><legend>Struttura</legend>
            <div class="pr chks"><label class="fld chk"><input type="checkbox" id="nd-tp"${o.titlepage?' checked':''}> frontespizio</label><label class="fld chk"><input type="checkbox" id="nd-toc"${o.toc?' checked':''}> indice</label></div>
            <div id="nd-secs"></div>
            <button type="button" class="btn" id="nd-addsec">+ Sezione</button>
          </fieldset>
          <fieldset><legend>Pacchetti e blocchi</legend>
            <div class="pr chks nd-pk"><label class="fld chk"><input type="checkbox" id="nd-it"${o.italian?' checked':''}> <code>italiano</code> (babel, nomi dei teoremi)</label>
              ${chk('amsmath','amsmath','formule')}${chk('tikz','tikz','figure')}${chk('pgfplots','pgfplots','grafici, con compat=1.18')}${chk('booktabs','booktabs','tabelle')}${chk('siunitx','siunitx','numeri e unità')}</div>
            <div class="nd-2"><label class="fld">Blocchi colorati<select id="nd-blocks"><option value="">nessuna raccolta</option>${Object.entries(Blocks.COLLECTIONS).map(([k,c])=>`<option value="${k}"${o.blocks===k?' selected':''}>${c.label}: ${c.types.map(([t])=>Blocks.TYPES[t].name.toLowerCase()).join(', ')}</option>`).join('')}</select></label>
            <label class="fld">Scritti con<select id="nd-bmode"><option value="beamer"${o.blockmode!=='tcb'?' selected':''}>solo beamer</option><option value="tcb"${o.blockmode==='tcb'?' selected':''}>tcolorbox</option></select></label></div>
          </fieldset>
        </div>
        <div class="nd-side">
          <div class="nd-prev"><div id="nd-slide" class="slide"></div></div>
          <pre id="nd-pre" aria-label="Preambolo che verrà scritto"></pre>
          <div id="nd-ask" hidden></div>
          <div class="pbtns"><button class="btn pri" id="nd-ok">Crea presentazione</button><button class="btn" id="nd-cancel">Annulla</button></div>
        </div>
      </div>`, {cls:'wide'});
    secs();
    const box=$('m-b');
    box.addEventListener('input', ()=>{ read(); later(); });
    box.addEventListener('change', ()=>{ read(); later(); });
    box.addEventListener('click', e=>{
      const a=e.target.closest('[data-aspect]'); if (a){ o.aspect=a.dataset.aspect; box.querySelectorAll('[data-aspect]').forEach(x=>x.setAttribute('aria-pressed', String(x===a))); preview(); return; }
      const t=e.target.closest('.nd-th'); if (t){ o.theme=t.dataset.theme; box.querySelectorAll('.nd-th').forEach(x=>x.setAttribute('aria-pressed', String(x===t))); preview(); return; }
      const d=e.target.closest('[data-delsec]'); if (d){ read(); o.sections.splice(+d.dataset.delsec,1); secs(); preview(); return; }
    });
    $('nd-addsec').onclick=()=>{ read(); o.sections.push('Nuova sezione'); secs(); preview(); const all=box.querySelectorAll('#nd-secs input'); all[all.length-1]?.select(); };
    $('nd-cancel').onclick=closeModal;
    $('nd-ok').onclick=create;
    preview(true);
    $('nd-title').select();
  }
  function secs(){
    $('nd-secs').innerHTML=o.sections.map((x,k)=>`<div class="nd-sec"><span class="nd-n">${k+1}</span><input type="text" data-sec="${k}" value="${esc(x)}" aria-label="Sezione ${k+1}"><button type="button" class="pmin" data-delsec="${k}" aria-label="Togli la sezione ${k+1}" title="Togli la sezione">×</button></div>`).join('') || '<p class="pnote">Nessuna sezione: un solo frame vuoto.</p>';
  }
  function read(){
    const v=id=>$(id).value;
    Object.assign(o, {title:v('nd-title'), subtitle:v('nd-subtitle'), author:v('nd-author'), institute:v('nd-institute'), date:v('nd-date'), color:v('nd-color'),
      titlepage:$('nd-tp').checked, toc:$('nd-toc').checked, italian:$('nd-it').checked, blocks:v('nd-blocks'), blockmode:v('nd-bmode'),
      sections:[...$('m-b').querySelectorAll('#nd-secs input')].map(i=>i.value)});
    $('m-b').querySelectorAll('[data-pkg]').forEach(c=>{ o.pkgs[c.dataset.pkg]=c.checked; });
  }
  const later = () => { clearTimeout(timer); timer=setTimeout(()=>preview(), 120); };
  /* anteprima: il frontespizio vero, il preambolo, e il frontespizio in ogni tema della griglia */
  function preview(all=false){
    const tex=NewDoc.generate(o);
    const doc=Model.build(tex);
    Render.paint($('nd-slide'), doc, 0, {thumb:true});
    fit($('nd-slide'), $('m-b').querySelector('.nd-prev'));
    const pre=tex.slice(0, tex.indexOf('\\begin{document}')).replace(/\s+$/,'');
    $('nd-pre').innerHTML=hlText(pre);
    $('m-b').querySelectorAll('.nd-thv').forEach(el=>{
      const d=Model.build(NewDoc.generate({...o, theme:el.dataset.theme, color:''}));
      let s=el.firstChild; if (!s){ s=document.createElement('div'); el.appendChild(s); }
      Render.paint(s, d, 0, {thumb:true}); fit(s, el);
    });
  }
  function fit(slide, box){ const k=box.clientWidth/slide.offsetWidth; slide.style.transform=`scale(${k})`; slide.style.transformOrigin='0 0'; box.style.height=(slide.offsetHeight*k)+'px'; }
  function create(){
    read();
    store.set('bm-new', JSON.stringify({...o, title:undefined}));
    const go = () => {
      const tex=NewDoc.generate(o);
      store.set('bm-blockmode', o.blockmode==='tcb'?'tcb':'beamer');
      closeModal();
      if (typeof Cartella!=='undefined') Cartella.detach();
      St.cur=0; St.sel=null; St.esel=null;
      setSource(tex, {caret:0});
      store.set('bm-name', (o.title.trim()||'presentazione').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,40)+'.tex');
      Clean.mark();
      ed.scrollTop=0; syncScroll();
      toast('Presentazione creata · Ctrl+Z per tornare a quella di prima');
    };
    /* c'è lavoro non ancora scaricato: si chiede prima di sostituirlo */
    if (Clean.dirty()){
      const ask=$('nd-ask'); ask.hidden=false;
      ask.innerHTML='<p class="warn">La presentazione aperta ha modifiche non ancora esportate. La sostituisco? (Resta recuperabile con Ctrl+Z.)</p><div class="pbtns"><button class="btn" id="nd-exp">Esporta prima il .tex</button><button class="btn dng" id="nd-rep">Sostituisci</button></div>';
      $('nd-rep').onclick=go;
      /* la domanda si porta in vista: sugli schermi bassi starebbe fuori, e «Crea» sembrerebbe non fare nulla */
      ask.scrollIntoView({block:'nearest'}); $('nd-rep').focus();
      $('nd-exp').onclick=()=>{ $('b-export').click(); go(); };
      return;
    }
    go();
  }
  $('b-new').onclick=()=>open();
  return {open, generate:NewDoc.generate};
})();

/* ---------- avvio: si riparte dall'ultimo lavoro salvato; al primo avvio, «Nuova presentazione» ---------- */
{
  const saved=store.get('bm-src');
  setSource(saved || '', {record:false});
  updateUndoBtns();
  requestAnimationFrame(()=>Zoom.apply());
  if (saved===null) requestAnimationFrame(()=>NewDlg.open({first:true}));
  else if (!store.get('bm-clean')) Clean.mark();   /* il lavoro di prima di questa funzione conta come salvato */
}
