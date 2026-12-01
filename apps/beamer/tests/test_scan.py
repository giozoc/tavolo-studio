"""Il lettore beamer (js/02-scan.js) e il modello (js/03-model.js) su file veri e su casi strani.
Promessa della famiglia Tavolo: leggere e riscrivere senza modifiche dà lo stesso testo, byte per byte, e l'albero
copre il sorgente senza buchi né sovrapposizioni. I file veri sono in tests/corpus (vedi corpus/LEGGIMI.md)."""
import asyncio, sys, pathlib, json
from playwright.async_api import async_playwright
from harness import open_app

HERE = pathlib.Path(__file__).parent
results = []
def check(name, ok, detail=''):
    results.append((name, ok)); print(('OK   ' if ok else 'FAIL ')+name+('' if ok else '  → '+str(detail)[:700]))

def read(f):
    b = f.read_bytes()
    try: return b.decode('utf-8')
    except UnicodeDecodeError: return b.decode('latin-1')

# riassunto di un sorgente: andata e ritorno, controllo delle posizioni, frame, oggetti, ambienti
SUMMARY = r'''src=>{
  const d=Model.build(src);
  const out={same: Scan.write(src, d.root)===src, errs: Scan.check(d.root), issues: d.issues.map(x=>x.msg),
    frames: d.frames.map(f=>({kind:f.kind, title:f.title, sub:f.subtitle, opts:Object.keys(f.opts), ov:f.ov, sec:f.section, tp:!!f.titlepage, toc:!!f.toc, lead:src.slice(f.lead,f.s)})),
    objs: d.objects.map(o=>({kind:o.kind, sub:o.sub, name:o.name, display:o.display, tex:o.tex, text:src.slice(o.s,o.e), frame:o.frame})),
    envs: [], raws: d.raws.map(r=>r.name), sections: d.sections.map(s=>s.title), meta:Object.fromEntries(Object.entries(d.meta).map(([k,v])=>[k,v.t])),
    theme: Object.fromEntries(Object.entries(d.theme).map(([k,v])=>[k,v.name])), aspect:d.cls.aspect, thm:[...d.defs.thm.keys()], env:[...d.defs.env.keys()], tcb:[...d.defs.tcb.keys()], box:[...d.defs.box.keys()]};
  Scan.walk(d.root, n=>{ if (n.type==='env') out.envs.push({name:n.name, role:n.role, title:n.title?n.title.t:null, ov:n.ov?n.ov.t:null}); if (n.type==='item') out.envs.push({name:'item', ov:n.ov?n.ov.t:null}); if (n.type==='col') out.envs.push({name:'\\column', w:n.width?n.width.t:null}); });
  /* ogni oggetto, ogni frame e ogni ambiente comincia dove dice di cominciare */
  out.starts = [];
  Scan.walk(d.root, n=>{
    if (n.type==='frame' && n.kind==='env' && !src.startsWith('\\begin{frame}', n.s)) out.starts.push('frame@'+n.s);
    if ((n.type==='env'||n.type==='raw'||n.type==='verb') && !src.startsWith('\\begin{'+n.name+'}', n.s)) out.starts.push(n.type+' '+n.name+'@'+n.s);
    if (n.type==='env' && n.closed && !src.slice(n.ce, n.e).startsWith('\\end{'+n.name+'}')) out.starts.push('end '+n.name+'@'+n.ce);
  });
  return out; }'''

CASES = {
'fragile e verbatim': (r'''\documentclass{beamer}
\begin{document}
\begin{frame}[fragile]{Codice}
\begin{verbatim}
\end{itemize} % non è un commento
$ non è una formula
\end{verbatim}
\end{frame}
\end{document}
''', lambda r: len(r['frames'])==1 and r['frames'][0]['opts']==['fragile'] and not r['objs'] and not r['issues']),
'\\frame{…} vecchia maniera e \\maketitle': (r'''\documentclass{beamer}
\title{T}
\begin{document}
\maketitle
\frame[plain]{\frametitle{Vecchio} Testo $x$}
\frame<2>{ciao}
\end{document}
''', lambda r: [f['kind'] for f in r['frames']]==['maketitle','cmd','cmd'] and r['frames'][1]['title']=='Vecchio' and r['frames'][1]['opts']==['plain'] and r['frames'][2]['ov']=='2' and r['frames'][0]['tp']),
'frame commentati non contano': (r'''\documentclass{beamer}
\begin{document}
% \begin{frame}{No}
% \end{frame}
\begin{frame}{Sì} \% 50\% \end{frame}
\end{document}
''', lambda r: [f['title'] for f in r['frames']]==['Sì']),
'titolo, sottotitolo, \\frametitle e overlay del frame': (r'''\documentclass{beamer}
\begin{document}
\begin{frame}<1-2>[<+->][t,allowframebreaks]{Titolo}{Sotto}
  a
\end{frame}
\begin{frame}
  \frametitle<2>[corto]{Lungo \emph{titolo}}
  \framesubtitle{Sub}
\end{frame}
\begin{frame}[c]

  {\Large non è un titolo: c'è una riga vuota prima}
\end{frame}
\end{document}
''', lambda r: r['frames'][0]['title']=='Titolo' and r['frames'][0]['sub']=='Sotto' and r['frames'][0]['ov']=='1-2' and r['frames'][0]['opts']==['t','allowframebreaks']
            and r['frames'][1]['title']=='Lungo \\emph{titolo}' and r['frames'][1]['sub']=='Sub' and r['frames'][2]['title'] is None),
'colonne con \\column e column, elenchi annidati con overlay': (r'''\documentclass{beamer}
\begin{document}
\begin{frame}{C}
  \begin{columns}[T]
    \column{.5\textwidth}
    \begin{itemize}[<+->]
      \item uno
      \item<2-> due
        \begin{enumerate}
          \item[a)] sotto
        \end{enumerate}
    \end{itemize}
    \column{.5\textwidth}
    destra
  \end{columns}
  \begin{columns}
    \begin{column}[t]{0.4\textwidth} a \end{column}
    \begin{column}{0.6\textwidth} b \end{column}
  \end{columns}
\end{frame}
\end{document}
''', lambda r: [e['name'] for e in r['envs']]==['columns','\\column','itemize','item','item','enumerate','item','\\column','columns','column','column']
            and [e.get('w') for e in r['envs'] if e['name']=='\\column']==['.5\\textwidth']*2 and [e['ov'] for e in r['envs'] if e['name']=='item'][:2]==[None,'2-']),
'blocchi, teoremi di beamer e del file': (r'''\documentclass{beamer}
\theoremstyle{definition}
\newtheorem{osservazione}{Osservazione}
\newtheorem*{esercizio}{Esercizio}
\begin{document}
\begin{frame}{B}
  \begin{block}<2->{Titolo}x\end{block}
  \begin{alertblock}{A}y\end{alertblock}
  \begin{exampleblock}{E}z\end{exampleblock}
  \begin{theorem}[Pitagora] $a^2+b^2=c^2$ \end{theorem}
  \begin{definition}<2->{non è il titolo} w \end{definition}
  \begin{osservazione}[nota] o \end{osservazione}
  \begin{esercizio} e \end{esercizio}
  \begin{proof} p \end{proof}
\end{frame}
\end{document}
''', lambda r: [(e['name'],e['role'],e['title'],e['ov']) for e in r['envs']]==[('block','block','Titolo','2-'),('alertblock','block','A',None),('exampleblock','block','E',None),('theorem','thm','Pitagora',None),('definition','thm',None,'2-'),('osservazione','thm','nota',None),('esercizio','thm',None,None),('proof','thm',None,None)]
            and r['thm']==['osservazione','esercizio']),
'\\newenvironment, \\newtcbtheorem e tcolorbox': (r'''\documentclass{beamer}
\usepackage[most]{tcolorbox}
\newenvironment<>{defblock}[1]{%
  \setbeamercolor{block title}{bg=blue!70!black,fg=white}%
  \begin{block}#2{#1}}{\end{block}}
\newtcbtheorem{definizione}{Definizione}{colback=blue!5,colframe=blue!60!black,fonttitle=\bfseries}{def}
\newtcolorbox{nota}[1][]{colback=yellow!10,#1}
\begin{document}
\begin{frame}{T}
  \begin{defblock}<2->{Velocità} v \end{defblock}
  \begin{definizione}{Velocità}{vel} $v=\frac{ds}{dt}$ \end{definizione}
  \begin{tcolorbox}[title=Box] t \end{tcolorbox}
  \begin{nota}[colframe=red] n \end{nota}
\end{frame}
\end{document}
''', lambda r: r['env']==['defblock'] and r['tcb']==['definizione'] and r['box']==['nota'] and len(r['frames'])==1
            and [(e['name'],e['role'],e['title'],e['ov']) for e in r['envs']]==[('defblock','custom',None,'2-'),('definizione','tcb','Velocità',None),('tcolorbox','box',None,None),('nota','box',None,None)]
            and len(r['objs'])==1),
'formule di ogni tipo': (r'''\documentclass{beamer}
\begin{document}
\begin{frame}{F}
  costa 5\$ e $a$ poi $$b$$ poi \[c\] poi \(d\) e \verb|$x$|
  \begin{equation} e \end{equation}
  \begin{align*} f &= g \\ h &= i \end{align*}
  \item $x \\[2pt] y$
\end{frame}
\end{document}
''', lambda r: [(o['name'],o['display'],o['tex'].strip()) for o in r['objs']]==[('$',False,'a'),('$$',True,'b'),('\\[',True,'c'),('\\(',False,'d'),('equation',True,'e'),('align*',True,'f &= g \\\\ h &= i'),('$',False,'x \\\\[2pt] y')]),
'figure e tabelle': (r'''\documentclass{beamer}
\begin{document}
\begin{frame}{O}
  \begin{tikzpicture} \draw (0,0)--(1,1); \end{tikzpicture}
  \begin{tikzpicture}\begin{axis}\addplot{x};\end{axis}\end{tikzpicture}
  \begin{tikzcd} A \arrow[r] & B \end{tikzcd}
  \begin{circuitikz} \draw (0,0) to[R] (2,0); \end{circuitikz}
  \begin{table}\centering\begin{tabular}{ll} a & b \\ \end{tabular}\caption{c}\end{table}
  \begin{tabularx}{\linewidth}{lX} a & b \end{tabularx}
  \only<2>{\begin{tikzpicture} \node {in only}; \end{tikzpicture}}
  \resizebox{\linewidth}{!}{\begin{tabular}{c} x \end{tabular}}
\end{frame}
\end{document}
''', lambda r: [(o['kind'],o['sub']) for o in r['objs']]==[('tikz','tikz'),('tikz','pgfplots'),('tikz','tikzcd'),('tikz','circuitikz'),('tabella','tabella'),('tabella','tabella'),('tikz','tikz'),('tabella','tabella')]
            and r['objs'][4]['name']=='table' and r['objs'][4]['text'].endswith('\\end{table}')),
'ambiente sconosciuto: resta com\'è': (r'''\documentclass{beamer}
\begin{document}
\begin{frame}{R}
  \begin{misterioso}[x]{y} \begin{tikzpicture}\end{tikzpicture} \end{misterioso}
\end{frame}
\end{document}
''', lambda r: r['raws']==['misterioso'] and not r['objs']),
'frame non chiuso': ('\\documentclass{beamer}\n\\begin{document}\n\\begin{frame}{Aperto}\n  \\begin{itemize}\n    \\item a\n',
    lambda r: len(r['frames'])==1 and any('frame' in m for m in r['issues']) and any('itemize' in m for m in r['issues']) and any('document' in m for m in r['issues'])),
'graffe sbilanciate nel frame': ('\\documentclass{beamer}\n\\begin{document}\n\\begin{frame}{G}\n  \\textbf{a \\alert{b}\n\\end{frame}\n\\begin{frame}{H} c \\end{frame}\n\\end{document}\n',
    lambda r: [f['title'] for f in r['frames']]==['G','H']),
'\\mode e \\AtBeginSection': (r'''\documentclass{beamer}
\AtBeginSection[]{\begin{frame}{Indice}\tableofcontents[currentsection]\end{frame}}
\mode<presentation>{\usetheme{Warsaw}}
\begin{document}
\mode<presentation>{
\begin{frame}{Dentro mode} a \end{frame}
}
\section{Uno}
\begin{frame}{Due} b \end{frame}
\end{document}
''', lambda r: [f['title'] for f in r['frames']]==['Dentro mode','Due'] and r['frames'][1]['sec']=='Uno' and r['sections']==['Uno']),
'preambolo: classe, tema, frontespizio': (r'''\documentclass[aspectratio=169,handout]{beamer}
\usetheme[progressbar=frametitle]{metropolis}
\usecolortheme{beaver}
\usefonttheme{serif}
\title[Corto]{Titolo lungo}
\subtitle{Sotto}
\author{A \and B}
\institute{Ist}
\date{2026}
\titlegraphic{\includegraphics[width=2cm]{logo}}
\begin{document}
\begin{frame}\titlepage\end{frame}
\end{document}
''', lambda r: r['aspect']=='169' and r['theme']=={'main':'metropolis','color':'beaver','font':'serif'} and r['meta']['title']=='Titolo lungo' and r['meta']['author']=='A \\and B' and r['meta']['titlegraphic'].startswith('\\includegraphics') and r['frames'][0]['tp']),
'file con i soli frame (senza \\begin{document})': ('% corpo incluso con \\input\n\\begin{frame}{Uno}a\\end{frame}\n\\begin{frame}{Due}b\\end{frame}\n',
    lambda r: [f['title'] for f in r['frames']]==['Uno','Due'] and r['frames'][0]['lead']=='% corpo incluso con \\input\n'),
'commenti sopra il frame fanno parte del blocco': ('\\documentclass{beamer}\n\\begin{document}\n\n% primo\n%  secondo\n\\begin{frame}{A}x\\end{frame}\n% staccato\n\n\\begin{frame}{B}y\\end{frame}\n\\end{document}\n',
    lambda r: r['frames'][0]['lead']=='% primo\n%  secondo\n' and r['frames'][1]['lead']==''),
'a capo di Windows': ('\\documentclass{beamer}\r\n\\begin{document}\r\n\\begin{frame}{W}\r\n  $x$\r\n\\end{frame}\r\n\\end{document}\r\n',
    lambda r: [f['title'] for f in r['frames']]==['W'] and len(r['objs'])==1),
'sorgente vuoto': ('', lambda r: r['frames']==[] and r['same']),
'\\def e \\newcommand con ambienti finti': (r'''\documentclass{beamer}
\def\inizio{\begin{frame}}
\newcommand{\blocco}[1]{\begin{block}{#1}}
\newcommand\fine{\end{frame}}
\begin{document}
\begin{frame}{Vero}\def\x{\begin{itemize}} ok\end{frame}
\end{document}
''', lambda r: [f['title'] for f in r['frames']]==['Vero'] and not r['issues'] and not r['envs']),
'blocchi colorati, modo beamer: \\colorlet, \\newenvironment<> e colore locale': (r'''\documentclass{beamer}
\usepackage[italian]{babel}
% Tavolo Beamer: blocchi colorati
\newtheorem{osservazione}{Osservazione}
\colorlet{defcolor}{blue}
\newenvironment<>{defblock}[1][]{%
  \setbeamercolor{block title}{bg=defcolor!70!black,fg=white}%
  \setbeamercolor{block body}{bg=defcolor!8}%
  \begin{definition}#2[#1]}{\end{definition}}
\colorlet{osscolor}{cyan!60!black}
\newenvironment<>{ossblock}[1][]{%
  \setbeamercolor{block title}{bg=osscolor!70!black,fg=white}%
  \setbeamercolor{block body}{bg=osscolor!8}%
  \begin{osservazione}#2[#1]}{\end{osservazione}}
\begin{document}
\begin{frame}{B}
  \begin{defblock}<2->[Velocità]
    $v = \frac{ds}{dt}$
  \end{defblock}
  {% Tavolo Beamer: colore solo per questo blocco
  \colorlet{defcolor}{orange}
  \begin{defblock}
    x
  \end{defblock}
  }
  \begin{ossblock} y \end{ossblock}
\end{frame}
\end{document}
''', lambda r: r['env']==['defblock','ossblock'] and r['thm']==['osservazione'] and not r['issues']
            and [(e['name'],e['role'],e['ov']) for e in r['envs']]==[('defblock','custom','2-'),('defblock','custom',None),('ossblock','custom',None)] and len(r['objs'])==1),
'blocchi colorati, modo tcolorbox: \\newtcbtheorem e gli usi con {titolo}{etichetta}': (r'''\documentclass{beamer}
\usepackage[most]{tcolorbox}
% Tavolo Beamer: blocchi colorati
\colorlet{defcolor}{blue}
\newtcbtheorem{defblock}{Definizione}{enhanced,colback=defcolor!5,colframe=defcolor!70!black,fonttitle=\bfseries}{def}
\definecolor{thmcolor}{HTML}{1F6FEB}
\newtcbtheorem{thmblock}{Teorema}{enhanced,colback=thmcolor!5,colframe=thmcolor!70!black,fonttitle=\bfseries}{thm}
\begin{document}
\begin{frame}{T}
  \begin{defblock}{Velocità}{vel} a \end{defblock}
  \begin{thmblock}{}{} b \end{thmblock}
\end{frame}
\end{document}
''', lambda r: r['tcb']==['defblock','thmblock'] and [(e['name'],e['role'],e['title']) for e in r['envs']]==[('defblock','tcb','Velocità'),('thmblock','tcb','')]),
'tabella longtable e tabular annidate in una cella': (r'''\documentclass{beamer}
\begin{document}
\begin{frame}{L}
  \begin{tabular}{l} \begin{tabular}{c} x \end{tabular} \end{tabular}
\end{frame}
\end{document}
''', lambda r: len(r['objs'])==1 and r['objs'][0]['text'].count('\\end{tabular}')==2),
}

async def main():
    async with async_playwright() as p:
        b, pg, errors = await open_app(p)
        summ = lambda s: pg.evaluate(SUMMARY, s)

        # andata e ritorno sugli esempi e sui file veri
        files = sorted((HERE.parent/'esempi').glob('*.tex')) + sorted((HERE/'corpus').glob('*.tex'))
        corpus = [f for f in files if f.parent.name=='corpus']
        check(f'almeno 10 file beamer veri nel corpus ({len(corpus)})', len(corpus)>=10)
        for f in files:
            s = read(f); r = await summ(s)
            ok = r['same'] and not r['errs'] and not r['starts'] and not r['issues']
            check(f'andata e ritorno identica: {f.parent.name}/{f.name} ({len(r["frames"])} frame, {len(r["objs"])} oggetti)', ok, {k:r[k] for k in ['same','errs','starts','issues']})
            # anche con gli a capo di Windows
            r2 = await summ(s.replace('\n','\r\n'))
            if not (r2['same'] and not r2['errs'] and len(r2['frames'])==len(r['frames'])):
                check(f'andata e ritorno con a capo di Windows: {f.name}', False, {k:r2[k] for k in ['same','errs']})

        # gli esempi: struttura attesa
        r = await summ(read(HERE.parent/'esempi'/'cinematica.tex'))
        check('cinematica: sei frame con i titoli giusti', [f['title'] for f in r['frames']]==[None,'Indice','Moto uniformemente accelerato','Risultati sperimentali','Confronto','Conclusioni'], [f['title'] for f in r['frames']])
        check('cinematica: frontespizio, indice e sezioni', r['frames'][0]['tp'] and r['frames'][1]['toc'] and r['sections']==['Il modello','Le misure','Conclusioni'] and r['frames'][3]['sec']=='Le misure')
        check('cinematica: Madrid in 16:9 con i metadati', r['theme']=={'main':'Madrid'} and r['aspect']=='169' and r['meta']['author']=='Maria Rossi')
        kinds = [(o['frame'],o['kind'],o['sub']) for o in r['objs'] if o['kind']!='formula']
        check('cinematica: grafico pgfplots e tabelle nei frame giusti', kinds==[(3,'tikz','pgfplots'),(3,'tabella','tabella'),(4,'tabella','tabella')], kinds)
        check('cinematica: commento sopra il frame 3 nel suo blocco', r['frames'][2]['lead']=='% la definizione compare al terzo passo\n')
        r = await summ(read(HERE.parent/'esempi'/'vuota-metropolis.tex'))
        check('vuota-metropolis: \\maketitle e un frame', [f['kind'] for f in r['frames']]==['maketitle','env'] and r['theme']=={'main':'metropolis'})

        # gli esempi scritti nel codice sono uguali ai file
        emb = await pg.evaluate('ESEMPI.map(x=>[x.file, x.tex])')
        check('gli esempi in js/13-new.js sono uguali a quelli in esempi/', all(read(HERE.parent/'esempi'/f)==t for f,t in emb) and len(emb)==len(list((HERE.parent/'esempi').glob('*.tex'))), [f for f,t in emb if read(HERE.parent/'esempi'/f)!=t])

        # casi strani
        for name, (src, pred) in CASES.items():
            r = await summ(src)
            base = r['same'] and not r['errs'] and not r['starts']
            try: ok = base and pred(r)
            except Exception as e: ok = False; r['exc'] = repr(e)
            check('caso: '+name, ok, json.dumps({k:r[k] for k in r if r[k] not in ([],{},None)}, ensure_ascii=False))

        # nell'interfaccia: Esempi carica la presentazione e l'elenco dei frame la segue
        await pg.click('#b-ex'); await pg.click('.ex[data-k="0"]'); await pg.wait_for_timeout(200)
        check('Esempi carica cinematica e l\'elenco mostra sei frame', await pg.evaluate("document.querySelectorAll('#fr-items .fr').length")==6 and await pg.inner_text('#fr-n')=='6')
        await pg.click('#fr-items .fr[data-i="3"]'); await pg.wait_for_timeout(100)
        pos = await pg.evaluate("[ed.selectionStart, St.doc.frames[3].s, St.cur]")
        check('cliccando un frame il cursore va al suo inizio nel codice', pos[0]==pos[1] and pos[2]==3, pos)
        check('lo stato dice il frame corrente', (await pg.inner_text('#st-frame')).startswith('frame 4 / 6'))
        await pg.evaluate("p=>{ ed.focus(); ed.setSelectionRange(p,p); ed.dispatchEvent(new MouseEvent('click')); }", await pg.evaluate("St.doc.frames[5].s+20"))
        check('il cursore nel codice sceglie il frame', await pg.evaluate('St.cur')==5)
        tags = await pg.inner_text('#fr-items .fr[data-i="3"] .fr-tags')
        check('la voce del frame segnala TikZ, formule e tabelle', all(t in tags for t in ['TikZ','Σ','▦']), tags)
        await pg.evaluate(r"setSource(St.src.replace('\\end{document}', '\\begin{frame}{X}\\begin{misterioso}x\\end{misterioso}\n\\end{document}'))"); await pg.wait_for_timeout(100)
        m = await pg.inner_text('#msgs')
        check('un frame non chiuso e un ambiente sconosciuto compaiono tra i messaggi', 'manca \\end{frame}' in m and 'misterioso' in m, m)
        check('con un errore lo stato lo dice', 'errore' in await pg.inner_text('#st-msg'))

        check('nessun errore JavaScript', not errors, errors)
        await b.close()
    ok=sum(1 for _,o in results if o); print(f'\n{ok}/{len(results)} scenari superati'); sys.exit(0 if ok==len(results) else 1)
asyncio.run(main())
