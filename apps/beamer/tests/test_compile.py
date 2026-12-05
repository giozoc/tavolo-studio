"""Compilazione vera (PIANO-COMPILAZIONE.md): l'interfaccia Compiler con fornitori finti, senza LaTeX.
Fase C1: rilevamento del compilatore (app per PC, server, nessuno), contratto di compile, nomi di file, interruttore.
Fase C2: vista PDF del frame corrente, passi = pagine, cache, ritardo, errori sulla riga giusta (fakecompile.py).
Fase C3: SyncTeX: lettore, righe del corpo grazie a [fragile], dal PDF al codice e dal codice al PDF.
Fase C4: modifica diretta sul PDF: doppio clic → campo di modifica o ponte, clic → selezione, comandi di overlay.
Fase C5: «PDF compilato» del documento intero in Esporta (due passaggi), errori con la riga giusta."""
import asyncio, sys, json, base64, gzip, re
import fakecompile
from playwright.async_api import async_playwright
from harness import open_app

results = []
def check(name, ok, detail=''):
    results.append((name, ok)); print(('OK   ' if ok else 'FAIL ')+name+('' if ok else '  → '+str(detail)[:600]))

DOC = r"""\documentclass{beamer}
\begin{document}
\begin{frame}{Primo}
  Ciao
\end{frame}
\end{document}
"""
FAKE_PDF = b'%PDF-1.5\n%finto\n'
SYNC = 'SyncTeX Version:1\nInput:1:./main.tex\n'

# un'app per PC finta: ricorda le richieste e risponde con un PDF preparato
DESKTOP = """
window.__calls = [];
window.tavoloDesktop = {
  info: async () => (window.__noTex ? {version:'0.1.0', engine:null} : {version:'0.1.0', engine:{path:'/Library/TeX/texbin/pdflatex', version:'pdfTeX 3.141592653-2.6-1.40.26'}}),
  compile: async (req) => {
    window.__calls.push({tex:req.tex, files:req.files.map(f=>[f.name, typeof f.data==='string' ? f.data : 'bytes:'+f.data.length]), synctex:req.synctex, timeout:req.timeout});
    if (window.__mode==='throw') throw new Error('pdflatex è sparito');
    if (window.__mode==='fail') return {ok:false, pdf:null, synctex:null, log:'! Undefined control sequence.\\nl.4 \\\\foo'};
    if (window.__mode==='slow') return new Promise(()=>{});
    const pdf = new TextEncoder().encode('%PDF-1.5\\n%finto\\n');
    let sync = 'SyncTeX Version:1\\nInput:1:./main.tex\\n';
    if (window.__mode==='gzip'){ sync = new Uint8Array(await new Response(new Blob([sync]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()); }
    return {ok:true, pdf, synctex:sync, log:'Output written on main.pdf (1 page).'};
  }
};
"""

async def main():
    async with async_playwright() as p:
        # --- nessun compilatore: tutto come prima ---
        b, pg, errors = await open_app(p, seed={'bm-src': DOC})
        check('senza compilatore available() dà null', await pg.evaluate('Compiler.available()') is None)
        check('senza compilatore l\'interruttore HTML · PDF non compare', not await pg.is_visible('#viewsw'))
        r = await pg.evaluate('Compiler.compile({tex:"x"})')
        check('senza compilatore compile risponde con garbo, senza eccezioni', r['ok'] is False and 'Nessun compilatore' in r['error'], r)
        check('la vista resta HTML', await pg.evaluate('St.view')=='html')
        check('nessun errore nella pagina senza compilatore', not errors, errors)
        await b.close()

        # --- l'app per PC (fornitore desktop finto) ---
        b, pg, errors = await open_app(p, seed={'bm-src': DOC}, init=DESKTOP)
        info = await pg.evaluate('Compiler.available()')
        check('con l\'app available() dà kind desktop e la versione di pdfTeX', info=={'kind':'desktop','version':'pdfTeX 3.141592653-2.6-1.40.26'}, info)
        await pg.wait_for_selector('#viewsw:not([hidden])', timeout=3000)
        check('con l\'app l\'interruttore HTML · PDF compare, di vetro', await pg.is_visible('#viewsw') and 'blur' in await pg.evaluate("getComputedStyle(document.getElementById('viewsw')).backdropFilter"))
        check('l\'interruttore dice quale compilatore c\'è', 'pdfLaTeX' in (await pg.get_attribute('#viewsw','title') or ''))
        check('all\'inizio è premuto HTML', await pg.get_attribute('#viewsw [data-view=html]','aria-pressed')=='true')
        await pg.click('#viewsw [data-view=pdf]')
        check('premendo PDF lo stato passa a pdf e si ricorda in bm-view', await pg.evaluate('St.view')=='pdf' and await pg.evaluate("localStorage.getItem('bm-view')")=='pdf'
              and await pg.get_attribute('#viewsw [data-view=pdf]','aria-pressed')=='true')
        await pg.reload(); await pg.wait_for_function('window.__mjReady===true'); await pg.wait_for_selector('#viewsw:not([hidden])')
        check('dopo il ricaricamento la vista PDF resta scelta', await pg.evaluate('St.view')=='pdf')
        await pg.click('#viewsw [data-view=html]')

        r = await pg.evaluate('''async()=>{ const r=await Compiler.compile({tex:St.src, files:[{name:'dati/v.csv', data:'t,v\\n0,1'}, {name:'logo.png', data:new Uint8Array([137,80,78,71])}]});
                                  return {ok:r.ok, isBuf:r.pdf instanceof ArrayBuffer, head:new TextDecoder().decode(r.pdf), synctex:r.synctex, log:r.log, ms:r.ms, calls:window.__calls}; }''')
        check('compile restituisce ok, il PDF come ArrayBuffer, il .synctex in testo e il log', r['ok'] and r['isBuf'] and r['head']==FAKE_PDF.decode() and r['synctex']==SYNC and 'Output written' in r['log'], r)
        check('compile misura il tempo in ms', isinstance(r['ms'], (int, float)) and r['ms']>=0, r['ms'])
        c = r['calls'][-1]
        check('al fornitore arrivano il .tex, i file (testo e byte), synctex e il limite di tempo', c['tex']==DOC and c['files']==[['dati/v.csv','t,v\n0,1'],['logo.png','bytes:4']] and c['synctex'] is True and c['timeout']==60000, c)

        await pg.evaluate("window.__mode='gzip'")
        r = await pg.evaluate('Compiler.compile({tex:"x"}).then(r=>r.synctex)')
        check('un .synctex compresso con gzip si apre da solo', r==SYNC, r)

        await pg.evaluate("window.__mode='fail'")
        r = await pg.evaluate('Compiler.compile({tex:"x"})')
        check('un errore di LaTeX dà ok:false con il log', r['ok'] is False and 'Undefined control sequence' in r['log'] and r['pdf'] is None, r)

        await pg.evaluate("window.__mode='throw'")
        r = await pg.evaluate('Compiler.compile({tex:"x"})')
        check('se il fornitore si rompe, compile non lancia eccezioni', r['ok'] is False and 'sparito' in r['error'], r)

        await pg.evaluate("window.__mode='slow'")
        r = await pg.evaluate('Compiler.compile({tex:"x", timeout:50})')
        check('una compilazione che non finisce si ferma al limite di tempo', r['ok'] is False and 'troppo lunga' in r['error'], r)
        await pg.evaluate("window.__mode=''")

        n0 = await pg.evaluate('window.__calls.length')
        bad = ['../segreto.tex', '/etc/passwd', 'C:/Windows/x.tex', 'a\\\\b.tex', 'dati/../../x', '', 'a;rm.tex']
        r = await pg.evaluate('bad=>Promise.all(bad.map(n=>Compiler.compile({tex:"x", files:[{name:n, data:"x"}]}).then(r=>[r.ok, r.error])))', bad)
        check('nomi di file pericolosi rifiutati prima di chiamare il compilatore', all(x[0] is False and 'non ammessi' in x[1] for x in r) and await pg.evaluate('window.__calls.length')==n0, r)
        check('nomi normali ammessi', await pg.evaluate("['main.tex','dati/v.csv','fig 1.png','a-b_c+d.pdf'].every(Compiler.safeName)"))

        # i file del documento: le immagini caricate e i CSV citati, come nello .zip
        png = 'data:image/png;base64,' + base64.b64encode(b'\x89PNG\r\n').decode()
        await pg.evaluate('''([png])=>{ localStorage.setItem('bm-files', JSON.stringify({'logo.png':png})); localStorage.setItem('bm-data', JSON.stringify({'v.csv':'t,v'})); }''', [png])
        src = DOC.replace('Ciao', r'\includegraphics{logo}\begin{tikzpicture}\begin{axis}\addplot table[x=t,y=v]{v.csv};\end{axis}\end{tikzpicture}')
        await pg.evaluate('s=>{ localStorage.setItem("bm-src", s); }', src)
        await pg.reload(); await pg.wait_for_function('window.__mjReady===true')
        fs = await pg.evaluate('Compiler.files().map(f=>[f.name, typeof f.data==="string" ? f.data : Array.from(f.data)])')
        check('Compiler.files() raccoglie le immagini (in byte) e i CSV citati', sorted(fs)==sorted([['logo.png', list(b'\x89PNG\r\n')], ['v.csv','t,v']]), fs)
        check('nessun errore nella pagina con l\'app', not errors, errors)
        await b.close()

        # --- l'app c'è ma LaTeX non è installato ---
        b, pg, errors = await open_app(p, seed={'bm-src': DOC}, init=DESKTOP+'window.__noTex=true;')
        check('app senza LaTeX: nessun compilatore, con il motivo', await pg.evaluate('Compiler.available()') is None and await pg.evaluate('Compiler.reason()')=='desktop-no-tex')
        check('app senza LaTeX: l\'interruttore non compare', not await pg.is_visible('#viewsw'))
        await b.close()

        # --- il server (strada B), servito da un finto http://compile.test ---
        seen = []
        async def server(route):
            req = route.request; url = req.url
            seen.append((req.method, url.split('compile.test')[1]))
            if url.endswith('/health'):
                return await route.fulfill(status=200, body=json.dumps({'version':'TeX Live 2026'}), content_type='application/json')
            if url.endswith('/compile'):
                body = req.post_data_buffer or b''
                ok = b'name="main.tex"' in body and b'\\documentclass{beamer}' in body and b'name="v.csv"' in body
                return await route.fulfill(status=200, content_type='application/json', body=json.dumps(
                    {'ok':ok, 'pdf':base64.b64encode(FAKE_PDF).decode(), 'synctex':SYNC, 'log':'fatto'}))
            await route.fulfill(status=404, body='')
        b, pg, errors = await open_app(p, seed={'bm-src': DOC}, init="window.TAVOLO_SERVER='http://compile.test/';", routes={'http://compile.test': server})
        info = await pg.evaluate('Compiler.available()')
        check('con il server available() dà kind server e la versione', info=={'kind':'server','version':'TeX Live 2026'}, info)
        r = await pg.evaluate('''async()=>{ const r=await Compiler.compile({tex:St.src, files:[{name:'v.csv', data:'t,v'}]}); return {ok:r.ok, head:new TextDecoder().decode(r.pdf), synctex:r.synctex, log:r.log}; }''')
        check('il server riceve main.tex e i file in multipart e il PDF torna in byte', r=={'ok':True, 'head':FAKE_PDF.decode(), 'synctex':SYNC, 'log':'fatto'}, r)
        check('al server: GET /health poi POST /compile', ('GET','/health') in seen and ('POST','/compile') in seen, seen)
        check('nessun errore nella pagina con il server', not errors, errors)
        await b.close()

        # --- server che non risponde: dopo pochi secondi si considera assente ---
        async def hang(route): await asyncio.sleep(10)
        b, pg, errors = await open_app(p, seed={'bm-src': DOC}, init="window.TAVOLO_SERVER='http://compile.test';", routes={'http://compile.test': hang})
        t = await pg.evaluate('(async()=>{ const t0=performance.now(); const i=await Compiler.refresh(); return [i, performance.now()-t0]; })()')
        check('un server che non risponde è assente entro pochi secondi', t[0] is None and t[1] < 4500, t)
        check('server assente: l\'interruttore non compare', not await pg.is_visible('#viewsw'))
        await b.close()

        # --- se ci sono tutti e due, vince l'app per PC (documenti sul computer) ---
        b, pg, errors = await open_app(p, seed={'bm-src': DOC}, init=DESKTOP+"window.TAVOLO_SERVER='http://compile.test';", routes={'http://compile.test': server})
        check('app e server insieme: si usa l\'app', (await pg.evaluate('Compiler.available()'))['kind']=='desktop')
        await b.close()

        await fase_c2(p)
        await fase_c3(p)
        await fase_c4(p)
        await fase_c4bis(p)
        await fase_vuoto(p)
        await fase_c5(p)

    bad = [n for n, ok in results if not ok]
    print(f'\n{len(results)-len(bad)}/{len(results)} OK')
    sys.exit(1 if bad else 0)


# --- fase C2: un documento con frontespizio, sezioni con \AtBeginSection, overlay e un errore da provocare ---
PRES = r"""\documentclass[aspectratio=169]{beamer}
\usetheme{Madrid}
\title{Prova di compilazione}
\author{A. Bianchi}
\date{5 dicembre 2026}
\AtBeginSection{\begin{frame}{Indice}\tableofcontents[currentsection]\end{frame}}
\begin{document}

\begin{frame}
  \titlepage
\end{frame}

\section{Moto}

\begin{frame}{Tre passi}
  \begin{itemize}
    \item<1-> primo punto
    \item<2-> secondo punto
    \item<3-> terzo punto
  \end{itemize}
\end{frame}

\begin{frame}{Una formula}
  \[ v = v_0 + a t \]
\end{frame}

\end{document}
"""

async def fase_c2(p):
    fakecompile.CALLS.clear()
    b, pg, errors = await open_app(p, seed={'bm-src': PRES, 'bm-view': 'html'}, init=fakecompile.INIT, setup=fakecompile.install)
    await pg.wait_for_selector('#viewsw:not([hidden])')

    # il testo del solo frame: stesse righe del documento, gli altri frame vuoti
    tex = await pg.evaluate('PdfView.frameTex(St.doc, 2)')
    sl, tl = PRES.split('\n'), tex.split('\n')
    f0, f1 = sl.index(r'\begin{frame}{Una formula}'), sl.index(r'  \[ v = v_0 + a t \]')+1
    blank = set(range(8,11)) | set(range(14,21))
    check('C2: il .tex del frame ha le stesse righe del documento fino al frame', all(tl[i]==('' if i in blank else sl[i]) for i in range(f0)), tl[:f0])
    check('C2: gli altri frame diventano righe vuote', all(tl[i]=='' for i in blank), tl[8:21])
    check('C2: \\section e \\AtBeginSection restano', tl[12]==r'\section{Moto}' and tl[5].startswith(r'\AtBeginSection'))
    check('C2: sulla riga del frame: totale, numero del frame e segno della pagina', tl[f0].startswith(r'\def\inserttotalframenumber{3}\setcounter{framenumber}{2}\message{[tavolo:a=') and tl[f0].endswith(r'\begin{frame}[fragile]{Una formula}'), tl[f0])
    check('C2: dopo il frame solo \\end{document}', tl[f1]==r'\end{frame}' and tl[f1+1]==r'\end{document}', tl[f1:])
    check('C2: un frammento senza \\documentclass non si compila', await pg.evaluate("PdfView.frameTex(Model.build('\\\\begin{frame}x\\\\end{frame}'),0)") is None)

    # PDF del frontespizio
    await pg.click('#viewsw [data-view=pdf]')
    await pg.wait_for_selector('#pdfslide canvas', timeout=60000)
    st = await pg.inner_text('#st-msg')
    check('C2: premendo PDF il frame si compila e si vede (canvas di pdf.js)', await pg.is_visible('#pdfslide canvas'), st)
    check('C2: stato «PDF · compilato in N ms»', re.match(r'PDF · compilato in \d+ ms', st) is not None, st)
    txt = await pg.evaluate('(async()=>{ const r=PdfView.shown(); const pg=await r.pdf.getPage(r.start); return (await pg.getTextContent()).items.map(i=>i.str).join(" "); })()')
    check('C2: nel PDF c\'è il frontespizio vero', 'Prova di compilazione' in txt and 'A. Bianchi' in txt, txt)
    dims = await pg.evaluate("(()=>{ const a=document.getElementById('slide'), b=document.getElementById('pdfslide'); return [a.style.width, b.style.width, a.style.transform, b.style.transform]; })()")
    check('C2: la slide PDF ha la misura e lo zoom della slide HTML', dims[0]==dims[1] and dims[2]==dims[3] and dims[0], dims)
    check('C2: la slide HTML sotto è nascosta', await pg.evaluate("getComputedStyle(document.getElementById('slide')).visibility")=='hidden')

    # frame con tre passi, dopo le pagine di \AtBeginSection
    await pg.keyboard.press('Escape')
    await pg.click('#frames .fr-th >> nth=1')
    await pg.wait_for_function("PdfView.shown() && PdfView.shown().fi===1", timeout=60000)
    sh = await pg.evaluate('({start:PdfView.shown().start, pages:PdfView.shown().pages, n:PdfView.shown().pdf.numPages})')
    check('C2: le pagine di \\AtBeginSection si saltano (il frame comincia dopo)', sh['start']==2 and sh['pages']==3 and sh['n']==4, sh)
    await pg.wait_for_function("document.getElementById('pdfslide').dataset.page==='3'")
    check('C2: con «Tutti» si vede l\'ultima pagina del frame', await pg.get_attribute('#pdfslide','data-page')=='3')
    pages = []
    for k in ['1','2','all']:
        await pg.click(f'#steps [data-step="{k}"]')
        await pg.wait_for_timeout(150)
        pages.append(await pg.get_attribute('#pdfslide','data-page'))
    check('C2: la barra dei passi sceglie la pagina: 1 · 2 · Tutti', pages==['1','2','3'], pages)
    t2 = await pg.evaluate('(async()=>{ const r=PdfView.shown(); const pg=await r.pdf.getPage(r.start+1); return (await pg.getTextContent()).items.map(i=>i.str).join(" "); })()')
    check('C2: piè di pagina con il numero giusto del frame (2/3)', '2/3' in t2.replace(' ', ''), t2)

    # cache: si torna al frontespizio senza ricompilare
    n = len(fakecompile.CALLS)
    await pg.click('#frames .fr-th >> nth=0')
    await pg.wait_for_function("PdfView.shown().fi===0")
    await pg.click('#frames .fr-th >> nth=1')
    await pg.wait_for_function("PdfView.shown().fi===1")
    check('C2: tornando su frame già compilati non si ricompila (cache)', len(fakecompile.CALLS)==n, len(fakecompile.CALLS)-n)

    # una modifica nel codice: si ricompila dopo il ritardo, intanto resta il PDF di prima con «in compilazione»
    fakecompile.DELAY[0] = 700
    await pg.evaluate("(()=>{ const ed=document.getElementById('ed'); const p=ed.value.indexOf('terzo punto')+11; ed.focus(); ed.setSelectionRange(p,p); })()")
    await pg.keyboard.type(' e mezzo')
    await pg.wait_for_timeout(250)
    check('C2: subito dopo la battitura non si compila ancora (ritardo)', len(fakecompile.CALLS)==n)
    check('C2: mentre aspetta resta il PDF di prima, con il segno «in compilazione»', await pg.is_visible('#pdfslide canvas') and 'busy' in (await pg.get_attribute('#pdfslide','class')))
    check('C2: lo stato dice «in compilazione»', 'in compilazione' in await pg.inner_text('#st-msg'), await pg.inner_text('#st-msg'))
    await pg.wait_for_function("!PdfView.busy()", timeout=60000)
    check('C2: una sola compilazione per tutta la parola scritta', len(fakecompile.CALLS)==n+1, len(fakecompile.CALLS)-n)
    t3 = await pg.evaluate('(async()=>{ const r=PdfView.shown(); const pg=await r.pdf.getPage(r.start+r.pages-1); return (await pg.getTextContent()).items.map(i=>i.str).join(" "); })()')
    check('C2: il PDF nuovo ha la modifica', 'terzo punto e mezzo' in t3, t3)
    check('C2: finita la compilazione il segno sparisce', 'busy' not in (await pg.get_attribute('#pdfslide','class')))
    fakecompile.DELAY[0] = 0

    # errore di LaTeX: messaggio sotto il codice sulla riga giusta, il PDF di prima resta
    await pg.evaluate("(()=>{ const ed=document.getElementById('ed'); const p=ed.value.indexOf('secondo punto')+13; ed.focus(); ed.setSelectionRange(p,p); })()")
    await pg.keyboard.type(' \\foo')
    await pg.wait_for_function("PdfView.issues().length>0", timeout=60000)
    st = await pg.inner_text('#st-msg')
    check('C2: stato «PDF · 1 errore»', st=='PDF · 1 errore', st)
    msgs = await pg.inner_text('#msgs')
    line = PRES.split('\n').index(r'    \item<2-> secondo punto')+1
    check('C2: l\'errore è sotto il codice, sulla riga dell\'errore (non su \\end{frame})', f'r {line} · PDF: Undefined control sequence' in msgs, msgs)
    check('C2: nel margine la riga dell\'errore è segnata', await pg.evaluate(f"document.querySelectorAll('#gut div')[{line-1}].classList.contains('e')"))
    check('C2: con l\'errore resta il PDF di prima', await pg.is_visible('#pdfslide canvas'))
    await pg.click('#msgs div')
    check('C2: un clic sul messaggio porta alla riga', await pg.evaluate("lineOf(St.src, document.getElementById('ed').selectionStart)")==line)
    await pg.keyboard.press('Control+z')
    await pg.wait_for_function("PdfView.issues().length===0", timeout=60000)
    check('C2: tolto l\'errore il messaggio sparisce (dalla cache, senza ricompilare)', 'PDF:' not in await pg.inner_text('#msgs') and re.match(r'PDF · compilato', await pg.inner_text('#st-msg')), await pg.inner_text('#st-msg'))

    # zoom: il PDF si ridisegna più grande
    w0 = await pg.evaluate("document.querySelector('#pdfslide canvas').width")
    await pg.click('#b-zin'); await pg.click('#b-zin'); await pg.wait_for_timeout(400)
    w1 = await pg.evaluate("document.querySelector('#pdfslide canvas').width")
    check('C2: con lo zoom il PDF si ridisegna nitido, più grande', w1 > w0, [w0, w1])
    await pg.click('#b-fit')

    # di nuovo HTML: tutto come prima
    await pg.click('#viewsw [data-view=html]')
    check('C2: tornando a HTML il PDF sparisce e la slide HTML si vede', not await pg.is_visible('#pdfslide') and await pg.evaluate("getComputedStyle(document.getElementById('slide')).visibility")=='visible')
    check('C2: in HTML lo stato è di nuovo quello dell\'anteprima', 'anteprima' in await pg.inner_text('#st-msg') or 'ok' in await pg.inner_text('#st-msg'), await pg.inner_text('#st-msg'))
    check('C2: nessun errore nella pagina', not errors, errors)
    await b.close()

    # analisi del log, senza compilare
    b, pg, errors = await open_app(p, seed={'bm-src': PRES})
    log = "\n".join(["(./main.tex", "! LaTeX Error: File `pippo.sty' not found.", "", "Type X to quit or <RETURN> to proceed,", "l.3 \\usepackage", "              {pippo}^^M", ")"])
    r = await pg.evaluate('log=>PdfView.parseLog(log, St.doc, 1).map(x=>[lineOf(St.src,x.s), x.msg])', log)
    check('C2: errore nel preambolo sulla sua riga', r==[[3, "PDF: LaTeX Error: File `pippo.sty' not found."]], r)
    r = await pg.evaluate('PdfView.parseLog("! Emergency stop.\\n<*> main.tex\\n*** (job aborted)", St.doc, 1)')
    check('C2: «Emergency stop» da solo non diventa un messaggio', r==[], r)
    await b.close()

# --- fase C3: SyncTeX ---
SP = 65536*72.27/72
def sp(v): return int(v*SP)
SYN = "\n".join(["SyncTeX Version:1", "Input:1:./main.tex", "Output:pdf", "Magnification:1000", "Unit:1", "X Offset:0", "Y Offset:0", "Content:",
    "!100", "{1", f"[1,5:0,0:{sp(400)},{sp(200)},0", f"(1,7:{sp(10)},{sp(50)}:{sp(100)},{sp(8)},{sp(2)}",
    f"x1,7:{sp(10)},{sp(50)}", f"g1,7:{sp(40)},{sp(50)}", f"k1,8:{sp(105)},{sp(50)}:{sp(1)}", ")",
    "Input:2:./main.vrb", f"x2,3:{sp(20)},{sp(80)}", "]", "}1", "Postamble:"])

JS_PARSE = """t=>{ const s=SyncTeX.parse(t); const p=s.pages.get(1);
  return {inputs:[...s.inputs], n:p.length, h:p.find(r=>r.t==='('), vrb:p.find(r=>r.tag===2)}; }"""
JS_LINE = "t=>{ const s=SyncTeX.parse(t); return [SyncTeX.lineAt(s,1,30,48), SyncTeX.lineAt(s,1,104,48), SyncTeX.boxes(s,1,7)]; }"
JS_VRB = '([d, ks])=>{ const doc=Model.build(d); const m=PdfView.lineMap(doc, 0); return ks.map(k=>m("./main.vrb", k)); }'
# punto del testo w nella pagina mostrata (punti PDF, linea di base) e sullo schermo
JS_TEXT = """async([w, dx, dy])=>{ const cp=PdfView.page(); const pg=await cp.res.pdf.getPage(cp.page);
  const it=(await pg.getTextContent()).items.find(i=>i.str.includes(w)); if (!it) return null;
  const x=it.transform[4]+dx, y=cp.h-it.transform[5]+dy;
  const c=document.querySelector('#pdfslide canvas').getBoundingClientRect();
  return {x, y, sx:c.left+x/cp.w*c.width, sy:c.top+y/cp.h*c.height}; }"""
JS_CARET = """ln=>{ const ed=document.getElementById('ed'); let p=0; for (let k=1;k<ln;k++) p=ed.value.indexOf('\\n',p)+1; ed.focus(); ed.setSelectionRange(p+6,p+6); }"""
JS_BOX = "(()=>{ const r=document.querySelector('#pdfslide .sync-box').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()"

def vrbdoc(frame):
    return "\\documentclass{beamer}\n\\begin{document}\n" + frame + "\n\\end{document}\n"

async def fase_c3(p):
    b, pg, errors = await open_app(p, seed={'bm-src': PRES})
    r = await pg.evaluate(JS_PARSE, SYN)
    check('C3: il lettore SyncTeX trova file e record della pagina', r['inputs']==[[1,'./main.tex'],[2,'./main.vrb']] and r['n']==6, r)
    h = r['h']
    check('C3: coordinate in punti PDF (da sp), linea di base dall\'alto', all(abs(h[k]-v)<.01 for k, v in [('x',10),('y',50),('W',100),('H',8),('D',2)]), h)
    check('C3: anche gli Input in mezzo al contenuto (main.vrb a ogni passo)', r['vrb'] and r['vrb']['line']==3, r['vrb'])
    r = await pg.evaluate(JS_LINE, SYN)
    check('C3: dal punto alla riga (la crenatura di fine riga, della riga dopo, non conta)', r[0]==7 and r[1]==7, r)
    bx = r[2]
    check('C3: dalla riga al riquadro, alto quanto la scatola', len(bx)==1 and abs(bx[0]['x']-10)<.01 and abs(bx[0]['y']-42)<.01 and abs(bx[0]['h']-10)<.01, bx)

    # righe del .vrb → righe del documento (regola misurata con pdflatex); il frame comincia alla riga 3
    cases = [('senza titolo', "\\begin{frame}\n  A\n  B\n\\end{frame}", {1:4, 2:5}),
             ('titolo e sottotitolo', "\\begin{frame}{T}{S}\n  A\n  B\n\\end{frame}", {1:3, 2:4, 3:5}),
             ('testo sulla riga del frame', "\\begin{frame}{T} Z\n  A\n  B\n\\end{frame}", {1:3, 2:3, 3:4, 4:5})]
    for name, fr, exp in cases:
        got = await pg.evaluate(JS_VRB, [vrbdoc(fr), list(exp.keys())])
        check(f'C3: righe del .vrb → documento ({name})', got==list(exp.values()), [got, list(exp.values())])
    d = vrbdoc("\\begin{frame}\n  A \\end{frame}")
    r = await pg.evaluate('d=>{ const doc=Model.build(d); return [PdfView.fragileOK(doc,0), PdfView.frameTex(doc,0).includes("fragile")]; }', d)
    check('C3: \\end{frame} non a inizio riga: niente fragile (beamer non lo permette)', r==[False, False], r)
    d = vrbdoc("\\begin{frame}<2>[t]{T}\n  A\n\\end{frame}")
    r = await pg.evaluate('d=>PdfView.frameTex(Model.build(d),0).split("\\n")[2]', d)
    check('C3: con opzioni, fragile si aggiunge tra le opzioni', r.endswith('\\begin{frame}<2>[fragile,t]{T}'), r)
    await b.close()

    # con il PDF vero (risposte preparate): i due versi su «Tre passi»
    b, pg, errors = await open_app(p, seed={'bm-src': PRES, 'bm-view': 'pdf'}, init=fakecompile.INIT, setup=fakecompile.install)
    await pg.wait_for_selector('#pdfslide canvas', timeout=60000)
    await pg.click('#frames .fr-th >> nth=1')
    await pg.wait_for_function("PdfView.page() && PdfView.page().res.fi===1 && PdfView.page().page===PdfView.page().res.start+2", timeout=60000)
    L = PRES.split('\n')
    lines = {'primo': L.index('    \\item<1-> primo punto')+1, 'secondo': L.index('    \\item<2-> secondo punto')+1, 'terzo': L.index('    \\item<3-> terzo punto')+1}
    hits, back = {}, {}
    for w, ln in lines.items():
        t = await pg.evaluate(JS_TEXT, [w, 2, -3])
        boxes = await pg.evaluate(f'PdfView.boxesOf({ln})')
        hits[w] = any(bb['x']-2 <= t['x'] <= bb['x']+bb['w'] and bb['y'] <= t['y'] <= bb['y']+bb['h'] for bb in boxes)
        back[w] = await pg.evaluate(f'PdfView.lineAt({t["x"]}, {t["y"]})')
    check('C3: dal codice al PDF: ogni voce ha il riquadro sul suo testo (posizioni di pdf.js)', all(hits.values()), hits)
    check('C3: dal PDF al codice: il testo di ogni voce torna alla sua riga', back==lines, [back, lines])
    check('C3: le righe vengono dal corpo del frame (main.vrb), non da \\end{frame}', len(set(back.values()))==3, back)

    # nell'interfaccia: cursore nel codice → riquadro nel PDF, sopra il testo anche sullo schermo
    await pg.evaluate(JS_CARET, lines['secondo'])
    await pg.keyboard.press('ArrowRight'); await pg.wait_for_timeout(100)
    n = await pg.evaluate("document.querySelectorAll('#pdfslide .sync-box').length")
    check('C3: il cursore sulla riga di una voce la evidenzia nel PDF', n>=1, n)
    bb = await pg.evaluate(JS_BOX)
    t = await pg.evaluate(JS_TEXT, ['secondo', 2, -3])
    check('C3: sullo schermo il riquadro copre il testo «secondo punto»', bb[0]-3 <= t['sx'] <= bb[0]+bb[2] and bb[1] <= t['sy'] <= bb[1]+bb[3], [bb, t])
    await pg.click('#b-zin'); await pg.wait_for_timeout(400)
    bb2 = await pg.evaluate(JS_BOX)
    check('C3: con lo zoom il riquadro segue la pagina', bb2[2] > bb[2]*1.05, [bb[2], bb2[2]])
    await pg.click('#b-fit'); await pg.wait_for_timeout(300)

    # clic sul PDF → cursore alla riga
    t = await pg.evaluate(JS_TEXT, ['terzo', 8, -3])
    await pg.mouse.click(t['sx'], t['sy']); await pg.wait_for_timeout(150)
    ln = await pg.evaluate("lineOf(St.src, document.getElementById('ed').selectionStart)")
    check('C3: un clic su «terzo punto» nel PDF porta il cursore alla sua riga', ln==lines['terzo'], [ln, lines['terzo']])
    check('C3: e la riga cliccata si evidenzia nel PDF', await pg.evaluate("document.querySelectorAll('#pdfslide .sync-box').length")>=1)
    pos = await pg.inner_text('#pos')
    check('C3: la posizione nel codice si aggiorna', pos.startswith(f'r {lines["terzo"]},'), pos)

    # la formula: la riga di \[ … \] ha il suo riquadro
    await pg.click('#frames .fr-th >> nth=2')
    await pg.wait_for_function("PdfView.page() && PdfView.page().res.fi===2", timeout=60000)
    fl = L.index('  \\[ v = v_0 + a t \\]')+1
    check('C3: anche la formula ha il suo riquadro', len(await pg.evaluate(f'PdfView.boxesOf({fl})'))>=1)
    await pg.evaluate(JS_CARET, fl); await pg.keyboard.press('ArrowRight'); await pg.wait_for_timeout(150)
    tag = await pg.evaluate("(()=>{ const t=document.getElementById('objtag'); if (!t || t.hidden) return null; const r=t.getBoundingClientRect(); return [r.left, r.top, r.bottom]; })()")
    ob = await pg.evaluate("(()=>{ const r=PdfView.objRect(Select.cur()); return r && [r.left, r.top, r.bottom]; })()")
    check('C3/C4: in vista PDF l\'etichetta dell\'oggetto sta sopra la formula del PDF', tag and ob and abs(tag[2]+8-ob[1])<3 and abs(tag[0]+4-ob[0])<30, [tag, ob])
    await pg.click('#viewsw [data-view=html]')
    check('C3: in HTML niente riquadri SyncTeX', await pg.evaluate("document.querySelectorAll('#pdfslide .sync-box').length")==0)
    check('C3: nessun errore nella pagina', not errors, errors)
    await b.close()

# --- fase C4: modifica diretta sul PDF ---
PRES4 = r"""\documentclass[aspectratio=169]{beamer}
\usetheme{Madrid}
\title{Titolo dal preambolo}
\author{C. Verdi}
\date{5 dicembre 2026}
\begin{document}

\begin{frame}
  \titlepage
\end{frame}

\begin{frame}{Modifiche}
  \begin{itemize}
    \item mele \item pere
    \item<2-> uve
  \end{itemize}
  \begin{block}{Nota}
    Testo del blocco
  \end{block}
  \[ E = m c^2 \]
\end{frame}

\end{document}
"""
# il punto sullo schermo del testo w (pdf.js), spostato di dx punti a destra
JS_AT = """async([w, dx])=>{ const cp=PdfView.page(); const pg=await cp.res.pdf.getPage(cp.page);
  const items=(await pg.getTextContent()).items; const it=items.find(i=>i.str===w) || items.find(i=>i.str.includes(w)); if (!it) return null;
  const k=it.str.indexOf(w); const x=it.transform[4]+(k>0 ? it.width*k/it.str.length : 0)+dx, y=cp.h-it.transform[5]-3;
  const c=document.querySelector('#pdfslide canvas').getBoundingClientRect();
  return [c.left+x/cp.w*c.width, c.top+y/cp.h*c.height]; }"""

async def at(pg, w, dx=3):
    r = await pg.evaluate(JS_AT, [w, dx])
    if not r: raise RuntimeError('testo non trovato nel PDF: '+w)
    return r

async def idle(pg):
    await pg.wait_for_function("!PdfView.busy() && PdfView.page() && PdfView.page().res.fi===St.cur", timeout=60000)
    await pg.wait_for_timeout(200)

async def fase_c4(p):
    b, pg, errors = await open_app(p, seed={'bm-src': PRES4, 'bm-view': 'pdf'}, init=fakecompile.INIT, setup=fakecompile.install)
    await pg.wait_for_selector('#pdfslide canvas', timeout=60000)
    await pg.click('#frames .fr-th >> nth=1'); await idle(pg)

    # doppio clic su una voce: lo stesso campo di modifica, appoggiato sul PDF, con il solo tratto della voce
    x, y = await at(pg, 'pere')
    await pg.mouse.dblclick(x, y)
    await pg.wait_for_selector('#inl', timeout=3000)
    check('C4: doppio clic su «pere» nel PDF apre il campo con «pere» (due voci sulla stessa riga)', await pg.input_value('#inl')=='pere', await pg.input_value('#inl'))
    r = await pg.evaluate("(()=>{ const r=document.getElementById('inl').getBoundingClientRect(); return [r.left, r.top, r.bottom]; })()")
    check('C4: il campo sta sul testo nel PDF', r[1]-4 <= y <= r[2]+4 and abs(r[0]-x) < 60, [r, x, y])
    mx, my = await at(pg, 'mele')
    check('C4: il campo non copre l\'altra voce della stessa riga del codice', my < r[1], [my, r])
    await pg.fill('#inl', 'banane'); await pg.keyboard.press('Enter')
    exp = PRES4.replace(r'\item mele \item pere', r'\item mele \item banane')
    check('C4: alla conferma cambia solo quel tratto del codice', await pg.evaluate('St.src')==exp)
    await idle(pg)
    t = await pg.evaluate('(async()=>{ const cp=PdfView.page(); const pg=await cp.res.pdf.getPage(cp.page); return (await pg.getTextContent()).items.map(i=>i.str).join(" "); })()')
    check('C4: e il PDF si ricompila con la modifica', 'banane' in t and 'pere' not in t, t)

    x, y = await at(pg, 'mele')
    await pg.mouse.dblclick(x, y); await pg.wait_for_selector('#inl')
    check('C4: doppio clic su «mele», sulla stessa riga, apre «mele»', await pg.input_value('#inl')=='mele', await pg.input_value('#inl'))
    await pg.keyboard.press('Escape'); await pg.wait_for_timeout(100)
    check('C4: Esc chiude il campo senza cambiare niente', not await pg.is_visible('#inl') and await pg.evaluate('St.src')==exp)

    for w, want in [('Nota', 'Nota'), ('Testo del blocco', 'Testo del blocco'), ('Modifiche', 'Modifiche')]:
        x, y = await at(pg, w)
        await pg.mouse.dblclick(x, y); await pg.wait_for_selector('#inl')
        v = await pg.input_value('#inl')
        check(f'C4: doppio clic su «{w}» apre il suo testo', v.strip()==want, v)
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(80)

    # clic semplice sulla formula: selezione con contorno nel PDF, etichetta e tratto nel codice
    fl = exp.split('\n').index(r'  \[ E = m c^2 \]')+1
    bx = await pg.evaluate(f'PdfView.boxesOf({fl})[0]')
    sx, sy = await pg.evaluate('b=>{ const r=PdfView.toScreen(b); return [r.left+r.width/2, r.top+r.height/2]; }', bx)
    await pg.mouse.click(sx, sy); await pg.wait_for_timeout(400)
    o = await pg.evaluate('Select.cur() && Select.cur().kind')
    check('C4: un clic sulla formula nel PDF la seleziona', o=='formula', o)
    check('C4: contorno della selezione nel PDF', await pg.evaluate("!!document.querySelector('#pdfslide .sync-box.sel')"))
    check('C4: etichetta «Apri in Tavolo MathTeX» sopra la formula del PDF', await pg.is_visible('#objtag') and 'MathTeX' in await pg.inner_text('#objtag'))
    check('C4: nel codice il tratto della formula è evidenziato', await pg.evaluate(f"!!document.querySelector('#hl .t-mark') && St.mark && lineOf(St.src, St.mark[0])<={fl} && lineOf(St.src, St.mark[1])>={fl}"))

    # doppio clic sulla formula: il ponte con MathTeX (fuori dallo Studio si apre una finestra)
    async with pg.context.expect_page(timeout=10000) as pop:
        await pg.mouse.dblclick(sx, sy)
    w = await pop.value
    check('C4: doppio clic sulla formula nel PDF la apre in Tavolo MathTeX (ponte)', '/mathtex/' in w.url and '#beamer=' in w.url, w.url)
    await w.close()

    # clic su una voce: è l'elemento scelto per «Da questo passo»; il PDF si ricompila
    x, y = await at(pg, 'mele')
    await pg.mouse.click(x, y); await pg.wait_for_timeout(400)
    check('C4: un clic su una voce nel PDF toglie la selezione dell\'oggetto e sceglie la voce', await pg.evaluate('St.sel')==None and await pg.evaluate('!!St.esel'))
    check('C4: e il suo testo è evidenziato nel codice', await pg.evaluate("St.mark && St.src.slice(St.mark[0], St.mark[1])")=='mele', await pg.evaluate("St.mark && St.src.slice(St.mark[0], St.mark[1])"))
    await pg.click('#r-from'); await pg.wait_for_timeout(100)
    check('C4: «Da questo passo» dopo il clic nel PDF agisce su quella voce', r'\item<3-> mele' in await pg.evaluate('St.src'), await pg.evaluate('St.src'))
    await idle(pg)
    check('C4: il PDF si ricompila con i passi nuovi (3 pagine)', await pg.evaluate('PdfView.shown().pages')==3, await pg.evaluate('PdfView.shown().pages'))

    # frontespizio: il titolo viene dal preambolo (SyncTeX dà \titlepage): lo trova il testo letto da pdf.js
    await pg.click('#frames .fr-th >> nth=0'); await idle(pg)
    x, y = await at(pg, 'Titolo dal preambolo')
    await pg.mouse.dblclick(x, y); await pg.wait_for_selector('#inl')
    v = await pg.input_value('#inl')
    check('C4: sul frontespizio il doppio clic sul titolo apre \\title del preambolo', v=='Titolo dal preambolo', v)
    await pg.fill('#inl', 'Titolo nuovo'); await pg.keyboard.press('Enter')
    check('C4: e si riscrive \\title nel preambolo', r'\title{Titolo nuovo}' in await pg.evaluate('St.src'))
    await idle(pg)
    t = await pg.evaluate('(async()=>{ const cp=PdfView.page(); const pg=await cp.res.pdf.getPage(cp.page); return (await pg.getTextContent()).items.map(i=>i.str).join(" "); })()')
    check('C4: il frontespizio compilato ha il titolo nuovo', 'Titolo nuovo' in t, t)
    check('C4: nessun errore nella pagina', not errors, errors)
    await b.close()

# --- fase C5: PDF compilato del documento intero, da «Esporta» ---
# --- fase C4+: il clic sul PDF affidabile (prima di A3): il testo cliccato si cerca nel codice ---
PRES6 = r"""\documentclass[aspectratio=169]{beamer}
\usetheme{Madrid}
\title[Breve]{Una prova di clic}
\subtitle{Tutti i casi}
\author{A. Rossi \and B. Bianchi}
\institute{Università}
\date{5 dicembre 2026}
\begin{document}

\begin{frame}
  \titlepage
\end{frame}

\begin{frame}{Elenchi annidati}
  \framesubtitle{Con un sottotitolo}
  \begin{itemize}
    \item Prima voce con \textbf{grassetto} e \emph{corsivo} dentro
    \item Seconda voce
    \begin{itemize}
      \item Sottovoce uno
      \item Sottovoce due
    \end{itemize}
    \item Terza voce molto lunga che va sicuramente a capo perché contiene tante parole messe una dopo l'altra senza fine
  \end{itemize}
  \begin{enumerate}
    \item Uno \item Due \item Tre
  \end{enumerate}
\end{frame}

\begin{frame}{Testo e blocchi}
  Un paragrafo semplice di testo normale, con una formula $a^2+b^2=c^2$ in mezzo e un \alert{avviso} alla fine.

  \begin{block}{Titolo del blocco}
    Contenuto del blocco
  \end{block}
  \begin{exampleblock}{Esempio}
    Contenuto dell'esempio
  \end{exampleblock}
  \begin{alertblock}{Attenzione}
    Contenuto dell'avviso
  \end{alertblock}
\end{frame}

\begin{frame}{Colonne e descrizioni}
  \begin{columns}
    \column{0.5\textwidth}
    Colonna sinistra
    \begin{itemize}
      \item Voce a sinistra
    \end{itemize}
    \column{0.5\textwidth}
    Colonna destra
    \begin{description}
      \item[Termine] Definizione del termine
      \item[Altro] Seconda definizione
    \end{description}
  \end{columns}
\end{frame}

\begin{frame}
  \frametitle{Titolo con frametitle}
  \begin{theorem}[Pitagora]
    In un triangolo rettangolo vale la relazione.
  \end{theorem}
  \begin{proof}
    Ovvia.
  \end{proof}
  \centering Testo centrato
\end{frame}

\end{document}
"""
JS_ITEMS6 = """async()=>{ const cp=PdfView.page(); const pg=await cp.res.pdf.getPage(cp.page);
  const c=document.querySelector('#pdfslide canvas').getBoundingClientRect();
  return (await pg.getTextContent()).items.filter(i=>i.str.trim()).map(i=>{ const x=i.transform[4]+i.width/2, h=Math.abs(i.transform[3]), y=cp.h-i.transform[5]-h*0.35;
    return {str:i.str, sx:c.left+x/cp.w*c.width, sy:c.top+y/cp.h*c.height}; }); }"""
JS_HIT6 = """async([x,y,str])=>{ const h=await PdfEdit.hit(x,y); if(!h) return null; const q=PdfEdit.normText(str);
  let ok=null, t=null; if (h.el){ t=St.src.slice(+h.el.dataset.es, +h.el.dataset.ee); const n=PdfEdit.normSrc(St.src, +h.el.dataset.es, +h.el.dataset.ee).t; ok = n.includes(q) || (q.includes(n) && n.length>2); }
  return {kind:h.kind, t:t || (h.o && h.o.type), ok}; }"""

async def edit_pdf(pg, w, new, dx=6, enter=True):
    """doppio clic sul testo w nel PDF, scrive new nel campo, Invio: → il valore che c'era nel campo"""
    x, y = await at(pg, w, dx)
    await pg.mouse.dblclick(x, y)
    await pg.wait_for_selector('#inl', timeout=3000)
    v = await pg.input_value('#inl')
    if new is not None:
        await pg.fill('#inl', new)
        await pg.keyboard.press('Enter' if enter else 'Escape')
        await pg.wait_for_timeout(150)
    return v

async def fase_c4bis(p):
    import re
    b, pg, errors = await open_app(p, seed={'bm-src': PRES6, 'bm-view': 'pdf'}, init=fakecompile.INIT, setup=fakecompile.install)
    await pg.wait_for_selector('#pdfslide canvas', timeout=60000)
    # ogni testo del PDF, cliccato al centro, porta al tratto del codice che lo contiene
    wrong, gen, total = [], [], 0
    for fi in range(5):
        await pg.evaluate(f'Frames.go({fi})'); await idle(pg)
        for it in await pg.evaluate(JS_ITEMS6):
            h = await pg.evaluate(JS_HIT6, [it['sx'], it['sy'], it['str']]); total += 1
            if h and h['kind']=='gen': gen.append(it['str']); continue
            ok = h and (h['ok'] or h['kind']=='obj' or (re.fullmatch(r'\d', it['str'].strip()) and h['kind']=='text'))
            if not ok: wrong.append([fi, it['str'], h])
    check(f'C4+: ogni testo del PDF porta al suo tratto del codice ({total-len(gen)} testi, 5 frame)', not wrong, wrong)
    check('C4+: il testo che scrive LaTeX (numeri di pagina, «Proof.») non porta a niente', all(re.fullmatch(r'\d / 5|Proof\.', g) for g in gen) and len(gen)==6, gen)

    # la seconda riga di un paragrafo senza casella nella slide HTML: si apre tutto il paragrafo, sopra le due righe
    await pg.evaluate('Frames.go(2)'); await idle(pg)
    v = await edit_pdf(pg, 'alla fine', None)
    check('C4+: doppio clic sulla seconda riga di un paragrafo apre tutto il paragrafo', v.startswith('Un paragrafo semplice') and v.endswith('alla fine.'), v)
    info = await pg.evaluate("""(()=>{ const b=document.getElementById('inl'), r=b.getBoundingClientRect(); return {tag:b.tagName, cls:b.className, h:r.height,
        wraps:b.scrollWidth<=b.clientWidth+1, bg:getComputedStyle(b).backgroundColor, fs:parseFloat(getComputedStyle(b).fontSize)}; })()""")
    check('C4+: il campo sul PDF va a capo, è opaco e copre le due righe', info['tag']=='TEXTAREA' and 'on-pdf' in info['cls'] and info['wraps'] and info['bg'] in ('rgb(255, 255, 255)',) and info['h']>=40, info)
    check('C4+: i caratteri del campo sono grandi circa come quelli della slide', 13<=info['fs']<=22, info)
    await pg.fill('#inl', 'Un paragrafo cambiato dal PDF.'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(150)
    src = await pg.evaluate('St.src')
    check('C4+: Invio conferma e cambia proprio quella riga del codice', '\n  Un paragrafo cambiato dal PDF.\n' in src and 'alla fine' not in src, src[src.find('Testo e blocchi')-20:][:200])
    await idle(pg)
    t = await pg.evaluate("PdfView.page().res.pdf.getPage(PdfView.page().page).then(p=>p.getTextContent()).then(t=>t.items.map(i=>i.str).join(' '))")
    check('C4+: il PDF si ricompila con il paragrafo nuovo', 'cambiato dal PDF' in t, t)

    # titolo di un blocco e corpo: ognuno il suo
    v = await edit_pdf(pg, 'Titolo del blocco', None); await pg.keyboard.press('Escape')
    check('C4+: il titolo del blocco apre il titolo (non il corpo)', v=='Titolo del blocco', v)

    # colonne e description
    await pg.evaluate('Frames.go(3)'); await idle(pg)
    v = await edit_pdf(pg, 'Colonna destra', 'Colonna di destra')
    check('C4+: il testo libero di una colonna si modifica', v=='Colonna destra' and '\n    Colonna di destra\n' in await pg.evaluate('St.src'), v)
    await idle(pg)
    v = await edit_pdf(pg, 'Termine', 'Parola', dx=4)
    check('C4+: il termine di description apre \\item[…]', v=='Termine' and '\\item[Parola] Definizione del termine' in await pg.evaluate('St.src'), v)
    await idle(pg)

    # titolo del teorema e testo centrato
    await pg.evaluate('Frames.go(4)'); await idle(pg)
    v = await edit_pdf(pg, 'Pitagora', 'Euclide', dx=4)
    check('C4+: il titolo del teorema apre il suo argomento [Pitagora]', v=='Pitagora' and '\\begin{theorem}[Euclide]' in await pg.evaluate('St.src'), v)
    await idle(pg)
    v = await edit_pdf(pg, 'Testo centrato', 'Testo nel mezzo')
    check('C4+: dopo \\centering si modifica solo il testo', v=='Testo centrato' and '\\centering Testo nel mezzo' in await pg.evaluate('St.src'), v)
    await idle(pg)
    x, y = await at(pg, '5 / 5', 2)
    await pg.mouse.dblclick(x, y); await pg.wait_for_timeout(300)
    check('C4+: il numero di pagina non apre un campo e si dice perché', not await pg.is_visible('#inl') and 'LaTeX' in await pg.inner_text('#hint'), await pg.inner_text('#hint'))

    # il titolo breve del piè di pagina e l'autore
    v = await edit_pdf(pg, 'Breve', 'Corto', dx=3)
    check('C4+: il titolo breve nel piè di pagina apre \\title[…]', v=='Breve' and '\\title[Corto]{Una prova di clic}' in await pg.evaluate('St.src'), v)
    await idle(pg)

    # enumerate su una riga: il numero sceglie la sua voce
    await pg.evaluate('Frames.go(1)'); await idle(pg)
    x, y = await at(pg, '2', 1)
    await pg.mouse.click(x, y); await pg.wait_for_timeout(500)
    check('C4+: un clic sul numero «2» di un enumerate sceglie la voce «Due»', await pg.evaluate("St.mark && St.src.slice(St.mark[0], St.mark[1])")=='Due', await pg.evaluate("St.mark && St.src.slice(St.mark[0], St.mark[1])"))
    v = await edit_pdf(pg, 'grassetto', None); await pg.keyboard.press('Escape')
    check('C4+: una parola in grassetto apre tutta la sua voce', v.startswith('Prima voce con \\textbf{grassetto}'), v)
    check('C4+: nessun errore nella pagina', not errors, errors)
    await b.close()

# --- un frame vuoto (solo spazi o commenti) non si compila come fragile: beamer si fermerebbe ---
async def fase_vuoto(p):
    b, pg, errors = await open_app(p, seed={'bm-view': 'pdf'}, init=fakecompile.INIT, setup=fakecompile.install)
    doc = await pg.evaluate("ESEMPI[1].tex")
    doc = doc.replace('\\end{document}', '\\begin{frame}{Nuovo frame}\n  \n\\end{frame}\n\n\\begin{frame}{Solo un commento}\n  % da scrivere\n\\end{frame}\n\n\\end{document}')
    await pg.evaluate('t=>{ closeModal(); setSource(t); }', doc); await pg.wait_for_timeout(300)
    n = await pg.evaluate('St.doc.frames.length')
    fr = await pg.evaluate(f'[PdfView.fragileOK(St.doc, 1), PdfView.fragileOK(St.doc, {n-2}), PdfView.fragileOK(St.doc, {n-1})]')
    check('frame con contenuto: fragile (SyncTeX preciso); frame vuoto o con solo un commento: no', fr==[True, False, False], fr)
    for fi in (n-2, n-1):
        await pg.evaluate(f'Frames.go({fi})'); await idle(pg)
        st = await pg.inner_text('#st-msg')
        check(f'il frame {fi+1} ({"vuoto" if fi==n-2 else "solo un commento"}) si compila senza «File ended while scanning use of \\next»', st.startswith('PDF · compilato') and not await pg.evaluate('PdfView.issues().length'), [st, await pg.evaluate('PdfView.issues().map(x=>x.msg)')])
    check('frame vuoti: nessun errore nella pagina', not errors, errors)
    await b.close()

PRES5 = r"""\documentclass[aspectratio=169]{beamer}
\usetheme{Madrid}
\title{Documento intero}
\author{D. Neri}
\date{5 dicembre 2026}
\begin{document}

\begin{frame}
  \titlepage
\end{frame}

\begin{frame}{Indice}
  \tableofcontents
\end{frame}

\section{Primo argomento}

\begin{frame}{Uno}
  \begin{itemize}
    \item<1-> alfa
    \item<2-> beta
  \end{itemize}
\end{frame}

\section{Secondo argomento}

\begin{frame}{Due}
  Testo finale
\end{frame}

\end{document}
"""

def pdf_pages(path):
    import pymupdf
    with pymupdf.open(path) as d:
        return [pg.get_text() for pg in d]

async def fase_c5(p):
    # senza compilatore «Esporta» è come prima
    b, pg, errors = await open_app(p, seed={'bm-src': PRES5})
    await pg.click('#b-export')
    check('C5: senza compilatore in Esporta non c\'è «PDF compilato»', not await pg.is_visible('#ex-pdf') and 'anteprima' in await pg.inner_text('#m-b'))
    await b.close()

    fakecompile.CALLS.clear()
    b, pg, errors = await open_app(p, seed={'bm-src': PRES5, 'bm-name': 'lezione.tex'}, init=fakecompile.INIT, setup=fakecompile.install)
    await pg.wait_for_selector('#viewsw:not([hidden])')
    await pg.click('#b-export')
    check('C5: con il compilatore in Esporta c\'è «PDF compilato», per primo', await pg.is_visible('#ex-pdf') and await pg.evaluate("document.querySelector('#m-b .ex').id")=='ex-pdf')
    check('C5: la stampa HTML resta', await pg.is_visible('#ex-print'))
    check('C5: il nome del PDF è quello del .tex', 'lezione.pdf' in await pg.inner_text('#ex-pdf'), await pg.inner_text('#ex-pdf'))
    async with pg.expect_download(timeout=120000) as dl:
        await pg.click('#ex-pdf')
    d = await dl.value
    check('C5: si scarica lezione.pdf', d.suggested_filename=='lezione.pdf', d.suggested_filename)
    c = [x for x in fakecompile.CALLS if x['job']=='documento']
    check('C5: si compila il documento intero, così com\'è, in due passaggi', len(c)==1 and c[0]['tex']==PRES5 and c[0]['passes']==2, [(x['job'], x['passes']) for x in fakecompile.CALLS])
    pages = pdf_pages(await d.path())
    check('C5: tutte le pagine: frontespizio, indice, due passi, ultimo frame', len(pages)==5, len(pages))
    check('C5: l\'indice è pieno (secondo passaggio)', 'Primo argomento' in pages[1] and 'Secondo argomento' in pages[1], pages[1][:300])
    check('C5: numeri dei frame con il totale giusto (4/4 nell\'ultima pagina)', '4/4' in pages[-1].replace(' ', '').replace('\n', ''), pages[-1][-200:])
    st = await pg.inner_text('#st-msg')
    check('C5: stato «PDF · documento compilato in …»', st.startswith('PDF · documento compilato in'), st)

    n = len(fakecompile.CALLS)
    await pg.click('#b-export')
    async with pg.expect_download(timeout=30000) as dl2:
        await pg.click('#ex-pdf')
    await dl2.value
    check('C5: esportando di nuovo senza modifiche non si ricompila', len(fakecompile.CALLS)==n, len(fakecompile.CALLS)-n)

    # un errore: finestra con l'errore sulla sua riga (nel documento intero TeX direbbe \end{frame})
    await pg.evaluate("(()=>{ const ed=document.getElementById('ed'); const p=ed.value.indexOf('Testo finale')+12; ed.focus(); ed.setSelectionRange(p,p); })()")
    await pg.keyboard.type(' \\foo')
    await pg.click('#b-export'); await pg.click('#ex-pdf')
    await pg.wait_for_selector('#m-b .pdferr', timeout=120000)
    line = PRES5.split('\n').index('  Testo finale')+1
    txt = await pg.inner_text('#m-b .pdferr')
    check('C5: un errore apre «PDF non compilato» con la riga giusta', await pg.inner_text('#m-t')=='PDF non compilato' and f'r {line} · Undefined control sequence' in txt, txt)
    check('C5: lo stato dice gli errori del documento', 'errore' in await pg.inner_text('#st-msg'), await pg.inner_text('#st-msg'))
    await pg.click('#m-b .pdferr .linkbtn')
    check('C5: un clic sull\'errore porta alla sua riga nel codice', await pg.evaluate("lineOf(St.src, document.getElementById('ed').selectionStart)")==line and await pg.evaluate("document.getElementById('modal').hidden"))

    # un frame [fragile] dell'utente: TeX dà la riga del suo .vrb, che va riportata al documento
    frag = PRES5.replace(r'\begin{frame}{Due}', r'\begin{frame}[fragile]{Due}').replace('  Testo finale', '  Testo finale \\verb|x|\n  Riga con errore \\foo')
    await pg.evaluate('s=>setSource(s)', frag)
    r = await pg.evaluate('PdfExport.run().then(r=>r && r.issues && r.issues.map(x=>[lineOf(St.src,x.s), x.msg]))')
    fline = frag.split('\n').index('  Riga con errore \\foo')+1
    check('C5: errore in un frame fragile del documento: riga del .vrb riportata al documento', r and r[0][0]==fline and 'Undefined control sequence' in r[0][1], [r, fline])
    await pg.keyboard.press('Escape')

    # errore nel preambolo e documento incompleto
    r = await pg.evaluate("PdfView.parseLog('! LaTeX Error: File `pippo.sty\\' not found.\\n\\nl.2 \\\\usetheme', St.doc, null).map(x=>[lineOf(St.src,x.s), x.msg])")
    check('C5: errore nel preambolo sulla sua riga', r==[[2, "PDF: LaTeX Error: File `pippo.sty' not found."]], r)
    await pg.evaluate("setSource('\\\\begin{frame}x\\\\end{frame}')")
    n = len(fakecompile.CALLS)
    r = await pg.evaluate('PdfExport.run()')
    check('C5: senza \\documentclass niente compilazione, con un messaggio', r is None and len(fakecompile.CALLS)==n and 'documento completo' in await pg.inner_text('#toast'))
    check('C5: nessun errore nella pagina', not errors, errors)
    await b.close()

asyncio.run(main())
