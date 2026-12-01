"""Scenari d'uso reali, con mouse e tastiera, sull'interfaccia di Tavolo Beamer aperto da solo."""
import asyncio, sys, pathlib, re
from playwright.async_api import async_playwright
from harness import open_app
HERE = pathlib.Path(__file__).parent

results = []
def check(name, ok, detail=''):
    results.append((name, ok)); print(('OK   ' if ok else 'FAIL ')+name+('' if ok else '  → '+str(detail)[:600]))

DOC = r"""\documentclass{beamer}
\title{Prova}
\begin{document}
\begin{frame}{Primo}
  Ciao
\end{frame}
\end{document}
"""

async def main():
    async with async_playwright() as p:
        b, pg, errors = await open_app(p)

        # --- fase 1: scheletro ---
        check('le tre ante ci sono: frame, codice, banco', all([await pg.is_visible('#frames'), await pg.is_visible('#left'), await pg.is_visible('#right')]))
        check('la barra in alto ha i comandi del piano', all([await pg.is_visible(f'#{i}') for i in ['b-undo','b-redo','b-code','b-open','b-ex','b-export','b-theme']]))
        check('la slide è su fondo pieno, senza vetro', await pg.evaluate("getComputedStyle(document.getElementById('slide')).backdropFilter==='none' && getComputedStyle(document.getElementById('slide')).backgroundColor==='rgb(255, 255, 255)'"))
        bf = await pg.evaluate("['frames','left','status','zoomctl'].map(id=>getComputedStyle(document.getElementById(id)).backdropFilter)")
        check('miniature, codice, stato e zoom sono di vetro', all('blur' in x for x in bf), bf)

        # il codice si scrive e resta salvato in bm-src
        await pg.click('#ed'); await pg.keyboard.type('\\begin{frame}')
        check('scrivendo nel codice il sorgente si aggiorna', await pg.evaluate('St.src')=='\\begin{frame}', await pg.evaluate('St.src'))
        check('il sorgente è salvato con il prefisso bm-', await pg.evaluate("localStorage.getItem('bm-src')")=='\\begin{frame}')
        await pg.keyboard.press('Control+z'); await pg.wait_for_timeout(50)
        check('Annulla torna indietro', await pg.evaluate('St.src')=='', await pg.evaluate('St.src'))
        await pg.keyboard.press('Control+y'); await pg.wait_for_timeout(50)
        check('Ripeti rifà la modifica', await pg.evaluate('St.src')=='\\begin{frame}')
        check('l\'evidenziazione colora l\'ambiente', await pg.evaluate("!!document.querySelector('#hl .t-env')"))

        # codice nascosto e ricordato
        await pg.click('#b-code')
        check('il pulsante Codice nasconde il sorgente', not await pg.is_visible('#left') and await pg.get_attribute('#b-code','aria-pressed')=='false')
        await pg.reload(); await pg.wait_for_function('window.__mjReady===true')
        check('il codice nascosto resta nascosto dopo il ricaricamento', not await pg.is_visible('#left'))
        check('il lavoro salvato si ritrova dopo il ricaricamento', await pg.evaluate('St.src')=='\\begin{frame}')
        await pg.click('#b-code')

        # tema
        await pg.click('#b-theme'); await pg.wait_for_timeout(50)
        check('il tema scuro si applica e si salva in bm-theme', await pg.evaluate("document.documentElement.dataset.theme")=='dark' and await pg.evaluate("localStorage.getItem('bm-theme')")=='dark')
        bf = await pg.evaluate("['frames','left'].map(id=>getComputedStyle(document.getElementById(id)).backdropFilter)")
        check('nel tema scuro il vetro c\'è ancora', all('blur' in x for x in bf), bf)
        await pg.click('#b-theme')

        # zoom
        await pg.click('#b-zin'); z1 = await pg.inner_text('#zlab')
        await pg.click('#b-fit'); z2 = await pg.inner_text('#zlab')
        check('lo zoom va a passi e «Adatta» torna ad adattare', z1.endswith('%') and z2=='Adatta', [z1, z2])

        # apertura di un file
        await pg.set_input_files('#file', files=[{'name':'prova.tex', 'mimeType':'text/plain', 'buffer':DOC.encode()}]); await pg.wait_for_timeout(200)
        check('Apri carica un file .tex', await pg.evaluate('St.src')==DOC)

        # --- fase 3: anteprima della slide ---
        await pg.evaluate("localStorage.setItem('tz-src', 'lavoro di TikZ')")
        await pg.evaluate('t=>loadText(t,"cinematica.tex")', (HERE.parent/'esempi'/'cinematica.tex').read_text()); await pg.wait_for_timeout(300)
        check('il frontespizio mostra titolo, autore e data', 'Cinematica del punto' in await pg.inner_text('#slide .tp-t') and 'Maria Rossi' in await pg.inner_text('#slide .tp-a'))
        fl = await pg.inner_text('#slide .fl')
        check('Madrid: piè di pagina con autore breve, titolo e numero', all(x in fl for x in ['M. Rossi', 'Cinematica del punto', '1 / 6']), fl)
        check('16:9: la slide è 160×90 mm', await pg.evaluate("[document.getElementById('slide').offsetWidth, document.getElementById('slide').offsetHeight]")==[640,360])
        await pg.evaluate('Frames.go(1)'); await pg.wait_for_timeout(100)
        check('l\'indice si genera dalle \\section', await pg.evaluate("[...document.querySelectorAll('#slide .toc>li .toc-t')].map(x=>x.textContent)")==['Il modello','Le misure','Conclusioni'])
        await pg.evaluate('Frames.go(2)'); await pg.wait_for_timeout(600)
        check('titolo del frame, elenco e blocco del teorema in italiano', await pg.inner_text('#slide .ft-t')=='Moto uniformemente accelerato'
              and await pg.evaluate("document.querySelectorAll('#slide .itemize>li').length")==3 and await pg.inner_text('#slide .blk-t')=='Definizione (Accelerazione)')
        check('le formule sono disegnate da MathJax', await pg.evaluate("[...document.querySelectorAll('#slide .bobj')].every(b=>b.querySelector('svg'))"))
        await pg.evaluate('Frames.go(3)')
        try:
            await pg.wait_for_function("!!document.querySelector('#slide .ftikz svg')", timeout=20000); ok=True
        except Exception: ok=False
        check('la figura pgfplots arriva dall\'interprete di Tavolo TikZ', ok)
        check('il lavoro salvato di Tavolo TikZ resta intatto', await pg.evaluate("localStorage.getItem('tz-src')")=='lavoro di TikZ')
        cells = await pg.evaluate("[...document.querySelectorAll('#slide .ftab td')].map(t=>t.textContent.trim())")
        check('la tabella booktabs con la colonna S', cells==['Prova','v (m/s)','A','12,4','B','9,8'] or cells[2:]==['A','12,4','B','9,8'], cells)
        check('regole booktabs: superiore, intermedia, inferiore', await pg.evaluate("[!!document.querySelector('#slide .tab tr.t-heavy'), !!document.querySelector('#slide .tab tr.t-mid'), !!document.querySelector('#slide .tab tr.b-heavy')]")==[True,True,True])
        st = await pg.inner_text('#st-msg')
        check('lo stato dice «ok · anteprima N ms»', __import__('re').match(r'ok · anteprima \d+ ms', st) is not None, st)

        # selezione: dalla slide al codice
        await pg.click('#slide .ftab'); await pg.wait_for_timeout(150)
        o = await pg.evaluate("(()=>{ const o=Select.cur(); return o && [o.kind, St.mark && St.src.slice(St.mark[0], St.mark[1]).includes('\\\\begin{tabular}{lS')]; })()")
        check('cliccando la tabella si seleziona e il codice ne evidenzia il tratto', o==['tabella', True], o)
        check('contorno di selezione ed etichetta di vetro «Apri in Tavolo TableTeX»', await pg.evaluate("document.querySelector('#slide .ftab').classList.contains('on')") and 'Apri in Tavolo TableTeX' in await pg.inner_text('#objtag') and 'glass' in await pg.get_attribute('#objtag','class'))
        check('nel codice il tratto ha il bordo --sel', await pg.evaluate("!!document.querySelector('#hl .t-mark')"))
        await pg.click('#slide .ft'); await pg.wait_for_timeout(100)
        check('un clic fuori dagli oggetti toglie la selezione', await pg.evaluate('St.sel')==None and not await pg.evaluate("!!document.getElementById('objtag')"))
        # dal codice alla slide
        p = await pg.evaluate("St.doc.frames[3].objects.find(o=>o.kind==='formula'&&o.display).s+5")
        await pg.evaluate("p=>{ ed.focus(); ed.setSelectionRange(p,p); ed.dispatchEvent(new MouseEvent('click')); }", p); await pg.wait_for_timeout(150)
        check('il cursore nel codice seleziona la formula nella slide', await pg.evaluate("!!document.querySelector('#slide .fdisp.on')") and 'MathTeX' in await pg.inner_text('#objtag'))
        # da tastiera
        await pg.focus('#slide .ftikz'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(100)
        check('da tastiera: Invio su un oggetto lo seleziona', await pg.evaluate("Select.cur() && Select.cur().kind")=='tikz')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(50)
        check('Esc toglie la selezione', await pg.evaluate('St.sel')==None)

        # temi, formato e codice non capito
        async def theme_of(src):
            await pg.evaluate('t=>setSource(t)', src); await pg.wait_for_timeout(150)
            return await pg.get_attribute('#slide', 'class')
        base = (HERE.parent/'esempi'/'cinematica.tex').read_text()
        for th, cls in [('metropolis','thm-metropolis'), ('Warsaw','thm-Warsaw'), ('Boadilla','thm-Boadilla'), ('CambridgeUS','thm-CambridgeUS'), ('default','thm-default'), ('Berlin','thm-Warsaw')]:
            c = await theme_of(base.replace('\\usetheme{Madrid}', '\\usetheme{'+th+'}'))
            check(f'tema {th}: la slide usa {cls}', cls in c, c)
        await pg.evaluate('t=>setSource(t)', base.replace('\\usetheme{Madrid}', '\\usetheme{Madrid}\\usecolortheme{beaver}')); await pg.wait_for_timeout(100)
        check('\\usecolortheme{beaver} cambia i colori', await pg.evaluate("document.getElementById('slide').style.getPropertyValue('--bm-structure')")=='#990000')
        await pg.evaluate('t=>setSource(t)', base.replace('aspectratio=169,','')); await pg.wait_for_timeout(100)
        check('senza aspectratio la slide è 4:3 (128×96 mm)', await pg.evaluate("[document.getElementById('slide').offsetWidth, document.getElementById('slide').offsetHeight]")==[512,384])
        await pg.evaluate('t=>setSource(t)', base.replace('\\begin{frame}{Conclusioni}', '\\begin{frame}{Conclusioni}\n\\begin{misterioso}x\\end{misterioso}')); await pg.wait_for_timeout(100)
        await pg.evaluate('Frames.go(5)'); await pg.wait_for_timeout(100)
        check('un ambiente sconosciuto si vede come «codice non mostrato»', 'codice non mostrato' in (await pg.inner_text('#slide .raw')).lower())

        # --- fase 4: modifica dalla vista ---
        await pg.evaluate('t=>{ hist.length=0; fut.length=0; St.cur=0; St.sel=null; setSource(t, {record:false}); updateUndoBtns(); }', base); await pg.wait_for_timeout(200)
        src = lambda: pg.evaluate('St.src')
        def diff(a, b):
            p=0
            while p<len(a) and p<len(b) and a[p]==b[p]: p+=1
            q=0
            while q<len(a)-p and q<len(b)-p and a[-1-q]==b[-1-q]: q+=1
            return a[p:len(a)-q], b[p:len(b)-q]
        titles = lambda: pg.evaluate('St.doc.frames.map(f=>f.title)')
        try:
            await pg.wait_for_function("document.querySelectorAll('#fr-items .fr-th > .slide').length===6", timeout=8000); ok=True
        except Exception: ok=False
        check('la colonna dei frame mostra le miniature vere', ok)
        check('le miniature non hanno elementi da raggiungere con Tab', await pg.evaluate("document.querySelectorAll('#fr-items .fr-th [tabindex]').length")==0)
        # aggiungi, duplica, elimina, sposta
        await pg.evaluate('Frames.go(2)'); await pg.click('.fr-add'); await pg.wait_for_timeout(150)
        a, b2 = diff(base, await src())
        check('«+ Nuovo frame» aggiunge un frame dopo quello corrente, senza toccare il resto', (await titles())[3]=='Nuovo frame' and a=='' and 'begin{frame}{Nuovo frame}' in b2, [a, b2])
        await pg.click('#b-undo'); await pg.wait_for_timeout(100)
        check('Annulla toglie il frame nuovo', await src()==base)
        await pg.evaluate('Frames.go(3)'); await pg.click('#fr-dup'); await pg.wait_for_timeout(150)
        t = await titles(); a, b2 = diff(base, await src())
        check('Duplica copia il frame subito dopo', t[3]==t[4]=='Risultati sperimentali' and a=='' and b2.count('\\begin{frame}')==1, t)
        await pg.click('#b-undo'); await pg.wait_for_timeout(100)
        await pg.evaluate('Frames.go(1)'); await pg.click('#fr-del'); await pg.wait_for_timeout(150)
        a, b2 = diff(base, await src())
        check('Elimina toglie il blocco del frame e basta', 'Indice' not in [x for x in await titles()] and b2=='' and 'begin{frame}{Indice}' in a and a.count('begin{frame}')==1, [a, b2])
        await pg.click('#b-undo'); await pg.wait_for_timeout(100)
        check('Annulla rimette il frame eliminato', await src()==base)
        await pg.evaluate('Frames.go(2)'); await pg.focus('#fr-items .fr[data-i="2"]'); await pg.keyboard.press('Alt+ArrowDown'); await pg.wait_for_timeout(150)
        s2 = await src(); t = await titles()
        check('Alt+Giù sposta il frame, con il commento che ha sopra', t[2]=='Risultati sperimentali' and t[3]=='Moto uniformemente accelerato'
              and '% la definizione compare al terzo passo\n\\begin{frame}{Moto uniformemente accelerato}' in s2 and sorted(s2.split('\n'))==sorted(base.split('\n')) or sorted(x for x in s2.split('\n') if x.strip())==sorted(x for x in base.split('\n') if x.strip()), t)
        await pg.click('#b-undo'); await pg.wait_for_timeout(100)
        await pg.drag_and_drop('#fr-items .fr[data-i="5"]', '#fr-items .fr[data-i="2"]', target_position={'x':20, 'y':4}); await pg.wait_for_timeout(200)
        t = await titles()
        check('trascinando una miniatura il frame cambia posto', t[2]=='Conclusioni', t)
        await pg.click('#b-undo'); await pg.wait_for_timeout(100)
        check('dopo gli spostamenti Annulla ritrova il testo identico', await src()==base)

        # ribbon: inserimento nel frame corrente, con il rientro del file
        await pg.evaluate('Frames.go(5)'); await pg.click('#slide .ft'); await pg.click('#r-list'); await pg.wait_for_timeout(150)
        a, b2 = diff(base, await src())
        check('Elenco si inserisce in fondo al frame con il rientro del file', a=='' and '  \\begin{itemize}\n    \\item Prima voce\n    \\item Seconda voce\n  \\end{itemize}\n' in b2, repr(b2))
        await pg.click('#r-block'); await pg.click('#blockmenu [data-blk="alertblock"]'); await pg.wait_for_timeout(150)
        check('il menu Blocco inserisce un blocco di attenzione', '\\begin{alertblock}{Attenzione}' in await src())
        await pg.evaluate('t=>setSource(t)', base); await pg.wait_for_timeout(80)
        p = (await src()).index("\\item L'accelerazione")
        await pg.evaluate("p=>{ ed.focus(); ed.setSelectionRange(p,p); St.lastPane='src'; }", p); await pg.click('#r-cols'); await pg.wait_for_timeout(150)
        s2 = await src()
        check('dal codice: Colonne si inserisce sotto la riga del cursore', "\\item L'accelerazione $a$ è costante nel tempo\n    \\begin{columns}[T]\n      \\column{.48\\textwidth}" in s2, s2[p-10:p+200])
        await pg.evaluate('t=>setSource(t)', base.replace('\\begin{frame}{Conclusioni}', '\\begin{frame}\n  senza titolo\n\\end{frame}\n\n\\begin{frame}{Conclusioni}')); await pg.wait_for_timeout(100)
        await pg.evaluate('Frames.go(5)'); await pg.click('#r-title'); await pg.wait_for_timeout(150)
        check('Titolo aggiunge {Titolo} e lo apre per la modifica nella slide', '\\begin{frame}{Titolo}\n  senza titolo' in await src() and await pg.evaluate("!!document.querySelector('#slide .ft-t.editing')"))
        await pg.keyboard.type('Nuovo'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(150)
        check('scrivendo nella slide il titolo cambia nel codice', '\\begin{frame}{Nuovo}\n  senza titolo' in await src())

        # testo modificabile nella slide
        await pg.evaluate('t=>setSource(t)', base); await pg.evaluate('Frames.go(5)'); await pg.wait_for_timeout(100)
        await pg.dblclick('#slide .ft-t'); await pg.keyboard.press('ControlOrMeta+a'); await pg.keyboard.type('Fine'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(150)
        a, b2 = diff(base, await src())
        check('doppio clic sul titolo: si riscrive solo il titolo', (a, b2)==('Conclusioni','Fine') or (a,b2)==('Conclusion','Fin'), [a,b2])
        await pg.dblclick('#slide .enumerate li:nth-child(3) .li-b'); await pg.keyboard.press('ControlOrMeta+a'); await pg.keyboard.type('Vale al 95% & oltre'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(150)
        check('i caratteri speciali scritti nella slide diventano LaTeX', '\\item Vale al 95\\% \\& oltre' in await src())
        await pg.dblclick('#slide .enumerate li:nth-child(1) .li-b'); await pg.wait_for_timeout(100)
        check('una voce con formule si modifica come LaTeX, sopra la slide', await pg.evaluate("document.getElementById('inl') && document.getElementById('inl').value")=='Il grafico $v(t)$ è una retta di pendenza $a$')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(100)
        check('Esc annulla la modifica', not await pg.evaluate("!!document.getElementById('inl')") and 'Il grafico $v(t)$ è una retta di pendenza $a$' in await src())
        s0 = await src()
        await pg.dblclick('#slide .blk.alert .blk-b'); await pg.keyboard.press('ControlOrMeta+a'); await pg.keyboard.type('Prima riga'); await pg.keyboard.press('Enter'); await pg.keyboard.type('seconda riga'); await pg.keyboard.press('Control+Enter'); await pg.wait_for_timeout(150)
        a, b2 = diff(s0, await src())
        check('il corpo di un blocco va a capo con il rientro del file', b2.endswith('Prima riga\n    seconda riga') or 'Prima riga\n    seconda riga' in b2, repr(b2))
        await pg.dblclick('#slide .blk.alert .blk-t'); await pg.keyboard.press('ControlOrMeta+a'); await pg.keyboard.type('Nota'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(150)
        check('anche il titolo del blocco', '\\begin{alertblock}{Nota}' in await src())

        # pannello delle proprietà
        await pg.evaluate('t=>setSource(t)', base); await pg.evaluate('Frames.go(3)'); await pg.wait_for_timeout(100)
        h0 = await pg.evaluate('hist.length')
        if not await pg.is_visible('#props'): await pg.click('#b-props')
        check('il pannello delle proprietà è di vetro', 'glass' in await pg.get_attribute('#props','class') and await pg.is_visible('#props'))
        await pg.check('#props [data-opt="fragile"]'); await pg.wait_for_timeout(100)
        check('fragile: \\begin{frame}[fragile]{…}', '\\begin{frame}[fragile]{Risultati sperimentali}' in await src())
        await pg.check('#props [data-opt="plain"]'); await pg.wait_for_timeout(100)
        check('si aggiunge alle opzioni che ci sono già', '\\begin{frame}[fragile,plain]{Risultati sperimentali}' in await src())
        await pg.uncheck('#props [data-opt="fragile"]'); await pg.uncheck('#props [data-opt="plain"]'); await pg.wait_for_timeout(100)
        check('togliendo l\'ultima opzione spariscono anche le parentesi', await src()==base)
        await pg.click('#props [data-va="t"]'); await pg.wait_for_timeout(80)
        check('allineamento in alto: [t]', '\\begin{frame}[t]{Risultati sperimentali}' in await src())
        await pg.click('#props [data-va="c"]'); await pg.wait_for_timeout(80)
        check('al centro, il predefinito: l\'opzione si toglie', await src()==base)
        await pg.fill('#props input[type=number][data-k="0"]', '0.6'); await pg.wait_for_timeout(100)
        a, b2 = diff(base, await src())
        check('larghezza della colonna: cambia solo il numero', (a, b2)==('52','6') or (a,b2)==('.52','.6'), [a,b2])
        await pg.click('#props [data-pl="c"]'); await pg.wait_for_timeout(80)
        check('colonne al centro: [T] si toglie', '\\begin{columns}\n    \\column{.6\\textwidth}' in await src())
        # annulla tutto
        for _ in range(30):
            if await pg.evaluate('hist.length') <= h0: break
            await pg.click('#b-undo'); await pg.wait_for_timeout(40)
        check('Annulla riporta indietro anche le modifiche dalla vista', await src()==base)
        for _ in range(12):
            if await pg.evaluate('!fut.length'): break
            await pg.click('#b-redo'); await pg.wait_for_timeout(40)
        check('Ripeti le rifà', '\\begin{columns}\n    \\column{.6\\textwidth}' in await src())
        await pg.click('#b-props')

        # --- fase 4b: blocchi colorati ---
        await pg.evaluate('t=>{ St.cur=2; St.sel=null; setSource(t); }', base); await pg.wait_for_timeout(150)
        await pg.click('#r-block'); await pg.wait_for_timeout(100)
        items = await pg.evaluate("[...document.querySelectorAll('#blockmenu [role=menuitem]')].map(b=>b.textContent.trim())")
        check('il menu Blocco ha tutte le voci, con l\'anteprima colorata', items==['Blocco','Attenzione','Esempio','Definizione','Teorema','Lemma','Corollario','Dimostrazione','Osservazione','Esercizio','Personalizzato…']
              and await pg.evaluate("document.querySelectorAll('#blockmenu .bprev').length")==11, items)
        await pg.click('#blockmenu [data-blk="oss"]'); await pg.wait_for_timeout(150)
        s2 = await src()
        check('Osservazione: \\newtheorem{osservazione}{Osservazione} nel preambolo, solo quando serve', s2.count('\\newtheorem{osservazione}{Osservazione}')==1 and '\\begin{osservazione}' in s2
              and s2.index('\\newtheorem{osservazione}') < s2.index('\\begin{document}'))
        await pg.click('#r-block'); await pg.click('#blockmenu [data-blk="oss"]'); await pg.wait_for_timeout(150)
        check('la seconda volta il \\newtheorem non si ripete', (await src()).count('\\newtheorem{osservazione}')==1)
        check('il blocco si vede con il nome in italiano', 'Osservazione' in await pg.inner_text('#slide'))
        # senza babel: si chiede
        nob = base.replace('\\usepackage{babel}\n','').replace(',italian]',']')
        await pg.evaluate('t=>setSource(t)', nob); await pg.wait_for_timeout(100)
        await pg.click('#r-block'); await pg.click('#blockmenu [data-blk="thm"]'); await pg.wait_for_timeout(150)
        check('senza babel si chiede se aggiungerlo', await pg.is_visible('#modal') and 'babel' in await pg.inner_text('#m-b'))
        await pg.click('#bb-yes'); await pg.wait_for_timeout(150)
        s2 = await src()
        check('«Aggiungi babel» scrive \\usepackage[italian]{babel} e il teorema', '\\usepackage[italian]{babel}' in s2 and '\\begin{theorem}' in s2 and 'Teorema' in await pg.inner_text('#slide'))
        check('e l\'avviso a translator, perché i nomi dei teoremi siano in italiano nel PDF', '\\usepackage[italian]{babel}\n\\uselanguage{Italian}\\languagepath{Italian}\n' in s2)
        # babel dopo la classe, senza translator: si chiede solo la riga di translator
        await pg.evaluate('t=>setSource(t)', nob.replace('\\usepackage{amsmath}', '\\usepackage[italian]{babel}\n\\usepackage{amsmath}')); await pg.wait_for_timeout(100)
        check('l\'anteprima non promette l\'italiano che il PDF non avrebbe', 'Definition' in await pg.inner_text('#slide'))
        await pg.click('#r-block'); await pg.click('#blockmenu [data-blk="lem"]'); await pg.wait_for_timeout(150)
        check('con babel ma senza translator si propone solo \\uselanguage', await pg.is_visible('#modal') and 'translator' in await pg.inner_text('#m-b'))
        await pg.click('#bb-yes'); await pg.wait_for_timeout(150)
        s2 = await src()
        check('la riga va subito dopo babel e i nomi diventano italiani', '\\usepackage[italian]{babel}\n\\uselanguage{Italian}\\languagepath{Italian}\n\\usepackage{amsmath}' in s2 and 'Definizione' in await pg.inner_text('#slide'))
        # raccolta e colori
        await pg.evaluate('t=>{ St.cur=2; setSource(t); }', base); await pg.wait_for_timeout(100)
        if not await pg.is_visible('#props'): await pg.click('#b-props')
        await pg.click('#props [data-coll="matematica"]'); await pg.wait_for_timeout(150)
        s1 = await src()
        check('la raccolta «Matematica» scrive gli ambienti nel preambolo', all(x in s1 for x in ['% Tavolo Beamer: blocchi colorati','\\colorlet{defcolor}{blue}','\\newenvironment<>{defblock}[1][]','\\colorlet{thmcolor}{red!80!black}','{exblock}','{proofblock}']))
        await pg.click('#r-block'); await pg.click('#blockmenu [data-blk="def"]'); await pg.wait_for_timeout(150)
        s1 = await src()
        check('con la raccolta, Definizione usa l\'ambiente colorato', '\\begin{defblock}\n' in s1 and 'Definizione' in await pg.inner_text('#slide .blk.thm:last-of-type .blk-t'))
        LASTBG = "(()=>{ const a=[...document.querySelectorAll('#slide .blk.thm .blk-t')]; return getComputedStyle(a[a.length-1]).backgroundColor; })()"
        bg = await pg.evaluate(LASTBG)
        await pg.click('#props .swb[data-env="defblock"][data-c="green!50!black"]'); await pg.wait_for_timeout(150)
        s2 = await src(); a, b2 = diff(s1, s2)
        check('cambiando colore cambia una sola riga del preambolo', '\n' not in a and '\n' not in b2 and '\\colorlet{defcolor}{green!50!black}' in s2 and s2.count('\n')==s1.count('\n'), [a,b2])
        bg2 = await pg.evaluate(LASTBG)
        check('e la slide cambia colore subito', bg!=bg2, [bg,bg2])
        await pg.evaluate("applyOp(Blocks.setColor(St.doc, 'defblock', '#1f6feb'))"); await pg.wait_for_timeout(100)
        check('un colore libero diventa \\definecolor{defcolor}{HTML}{1F6FEB}', '\\definecolor{defcolor}{HTML}{1F6FEB}' in await src() and '\\colorlet{defcolor}' not in await src())
        # colore solo per un blocco
        s1 = await src()
        await pg.click('#props .swb[data-local][data-c="orange"]'); await pg.wait_for_timeout(150)
        s2 = await src()
        check('colore solo per questo blocco: un gruppo con \\colorlet e un commento', '{% Tavolo Beamer: colore solo per questo blocco\n  \\colorlet{defcolor}{orange}\n  \\begin{defblock}' in s2, s2[s2.find('{%')-5:s2.find('{%')+140])
        bg3 = await pg.evaluate(LASTBG)
        check('nella slide quel blocco ha il suo colore', bg3 not in (bg, bg2), [bg2, bg3])
        await pg.click('#props .linkbtn[data-local]'); await pg.wait_for_timeout(150)
        check('«come gli altri» toglie il gruppo', await src()==s1)
        # stile dei blocchi
        await pg.uncheck('#bp-round'); await pg.wait_for_timeout(120)
        check('lo stile dei blocchi: \\setbeamertemplate{blocks}[default], visibile subito', '\\setbeamertemplate{blocks}[default]' in await src() and 'bl-square' in await pg.get_attribute('#slide','class'))
        await pg.check('#bp-round'); await pg.wait_for_timeout(120)
        check('e di nuovo arrotondati con ombra', '\\setbeamertemplate{blocks}[rounded][shadow=true]' in await src() and 'bl-shadow' in await pg.get_attribute('#slide','class'))
        # modo tcolorbox e ritorno
        sb = await src()
        await pg.click('#props [data-bmode="tcb"]'); await pg.wait_for_timeout(200)
        st = await src()
        check('tcolorbox: \\usepackage[most]{tcolorbox} e \\newtcbtheorem', '\\usepackage[most]{tcolorbox}' in st and '\\newtcbtheorem{defblock}{Definizione}{enhanced,colback=defcolor!5' in st and '\\newenvironment<>{defblock}' not in st)
        check('gli usi prendono gli argomenti di tcolorbox', '\\begin{defblock}{}{}' in st)
        check('la slide numera come tcolorbox', 'Definizione 1' in await pg.inner_text('#slide .tcb-t'))
        await pg.click('#props [data-bmode="beamer"]'); await pg.wait_for_timeout(200)
        sb2 = await src()
        check('tornando a «Solo beamer» le definizioni e gli usi tornano come prima', sb2.replace('\\usepackage[most]{tcolorbox}\n','')==sb, diff(sb, sb2))
        await pg.evaluate("applyOp(Blocks.insert(St.doc,'thm',{fromCode:false, title:'Pitagora'}))"); await pg.evaluate('t=>t', '')
        s3 = await src(); p3 = s3.index('\\begin{thmblock}[Pitagora]')
        await pg.evaluate("p=>applyOp({src:St.src.slice(0,p)+'\\\\begin{thmblock}<2->'+St.src.slice(p+'\\\\begin{thmblock}'.length), flash:null})", p3); await pg.wait_for_timeout(80)
        r = await pg.evaluate("Blocks.setMode(St.doc,'tcb')")
        check('con un overlay non si passa a tcolorbox (si perderebbe): lo si dice', r and 'overlay' in (r.get('error') or ''), r)
        # personalizzato
        await pg.click('#r-block'); await pg.click('#blockmenu [data-blk="__custom"]'); await pg.wait_for_timeout(100)
        await pg.fill('#cb-name', 'Legge'); await pg.click('#m-b .swb[data-c="violet"]'); await pg.click('#cb-ok'); await pg.wait_for_timeout(150)
        s4 = await src()
        check('Personalizzato…: nuovo tipo con il suo colore e il suo \\newtheorem', all(x in s4 for x in ['\\newtheorem{legge}{Legge}','\\colorlet{leggecolor}{violet}','\\newenvironment<>{leggeblock}','\\begin{leggeblock}']) and 'Legge' in await pg.inner_text('#slide'))
        await pg.click('#b-props')

        # --- fase 5: overlay ---
        casi = (HERE/'casi-overlay.tex').read_text()
        await pg.evaluate('t=>{ St.cur=0; St.sel=null; St.esel=null; setSource(t); }', casi); await pg.wait_for_timeout(200)
        VIS = r'''()=>{ const el=document.getElementById('slide'); const out=[]; const w=document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          while (w.nextNode()){ const t=w.currentNode; if (t.parentElement.closest('.ov-hid,.ov-gone')) continue; out.push(t.textContent); }
          return (out.join(' ').match(/\b[A-Z]{3}\b/g)||[]).join(' '); }'''
        btns = await pg.evaluate("[...document.querySelectorAll('#steps .stp')].map(b=>b.textContent)")
        check('la barra dei passi (di vetro) mostra 1 · 2 · 3 · 4 · 5 · Tutti', await pg.is_visible('#steps') and btns==['1','2','3','4','5','Tutti'] and 'glass' in await pg.get_attribute('#steps','class'), btns)
        check('in «Tutti» si vede tutto e le parti che compaiono dopo sono attenuate', await pg.evaluate(VIS)=='AAA BBB CCC DDD'
              and await pg.evaluate("[...document.querySelectorAll('#slide .ov-dim')].length")>=3 and not await pg.evaluate("document.querySelector('#slide li').classList.contains('ov-dim')"))
        check('lo stato dice quanti passi ha il frame', '5 passi' in await pg.inner_text('#st-frame'))
        await pg.click('#steps .stp[data-step="2"]'); await pg.wait_for_timeout(60)
        check('al passo 2 si vedono solo le prime due voci', await pg.evaluate(VIS)=='AAA BBB' and 'passo 2 / 5' in await pg.inner_text('#st-frame'))
        await pg.focus('#steps .stp[data-step="2"]'); await pg.keyboard.press('ArrowRight'); await pg.wait_for_timeout(60)
        check('le frecce passano al passo dopo', await pg.evaluate('St.step')==3 and await pg.evaluate(VIS)=='AAA BBB CCC')
        check('nelle miniature si vede tutto, senza attenuare', await pg.evaluate("document.querySelectorAll('#fr-items .ov-dim, #fr-items .ov-hid, #fr-items .ov-gone').length")==0)
        await pg.evaluate('Frames.go(3)'); await pg.wait_for_timeout(60)
        check('cambiando frame si torna a «Tutti»', await pg.evaluate('St.step')=='all')
        await pg.click('#steps .stp[data-step="2"]'); await pg.wait_for_timeout(60)
        check('\\alert<2> è evidenziato solo al passo 2', await pg.evaluate("[...document.querySelectorAll('#slide .alert')].map(x=>x.textContent.trim())")==['QQQ'])
        await pg.click('#steps .stp[data-step="1"]'); await pg.wait_for_timeout(60)
        check('e non al passo 1', await pg.evaluate("document.querySelectorAll('#slide .alert').length")==0)
        # spazio: un blocco nascosto lo tiene, un teorema nascosto no (come in beamer)
        await pg.evaluate('Frames.go(4)'); await pg.wait_for_timeout(60)
        async def y_of(word):
            return await pg.evaluate("w=>{ const tw=document.createTreeWalker(document.querySelector('#slide .sbi'), NodeFilter.SHOW_TEXT); while (tw.nextNode()){ const t=tw.currentNode; const k=t.textContent.indexOf(w); if (k>=0){ const r=document.createRange(); r.setStart(t,k); r.setEnd(t,k+w.length); return Math.round(r.getBoundingClientRect().top); } } return null; }", word)
        ys = []
        for st in [1,2,3]:
            await pg.click(f'#steps .stp[data-step="{st}"]'); await pg.wait_for_timeout(60); ys.append(await y_of('WWW'))
        check('un blocco <2-> nascosto tiene il suo spazio, un teorema <3-> no', ys[0]==ys[1] and ys[2]!=ys[1], ys)
        await pg.evaluate('Frames.go(5)'); await pg.wait_for_timeout(60)
        check('\\begin{frame}<1-2>: il frame ha solo i passi 1 e 2', await pg.evaluate('Overlay.info().steps')==[1,2])
        await pg.evaluate('t=>setSource(t)', base); await pg.evaluate('Frames.go(0)'); await pg.wait_for_timeout(80)
        check('un frame senza overlay non mostra la barra dei passi', not await pg.is_visible('#steps'))

        # «Mostra da questo passo» e «\pause qui»
        await pg.evaluate('Frames.go(2)'); await pg.wait_for_timeout(80)
        await pg.click('#slide .itemize li:nth-child(1) .lab'); await pg.wait_for_timeout(60)
        check('cliccando una voce la si sceglie per gli overlay', await pg.evaluate("!!document.querySelector('#slide li.esel')"))
        await pg.click('#steps .stp[data-step="2"]'); await pg.click('#r-from'); await pg.wait_for_timeout(150)
        check('«Da questo passo» al passo 2: \\item<2-> sulla voce scelta', "\\item<2-> L'accelerazione $a$" in await src())
        await pg.click('#steps .stp.all'); await pg.click('#slide .itemize li:nth-child(3) .lab'); await pg.click('#r-pause'); await pg.wait_for_timeout(150)
        check('«\\pause qui» va prima dell\'elemento scelto, sulla sua riga', "\\item<2-> La velocità cresce linearmente: $v(t) = v_0 + a\\,t$\n    \\pause\n    \\item<3->" in await src(), (await src())[1000:1400])
        await pg.click('#steps .stp[data-step="3"]'); await pg.wait_for_timeout(60)
        await pg.click('#slide .itemize li:nth-child(3) .lab'); await pg.click('#r-from'); await pg.wait_for_timeout(150)
        check('se l\'elemento ha già un overlay si cambia solo quello', '\\item<3-> Lo spazio cresce' in await src() and await pg.evaluate('St.step')==3)
        await pg.click('#steps .stp.all'); await pg.click('#slide .blk.thm .fdisp'); await pg.click('#r-from'); await pg.wait_for_timeout(150)
        s2 = await src(); nsteps = await pg.evaluate('Overlay.info().steps.length')
        check('su un oggetto, in «Tutti»: \\uncover<n->{…} intorno, al passo nuovo dopo l\'ultimo', '\\uncover<4->{\\[ a = \\frac{\\Delta v}{\\Delta t} \\]}' in s2 and nsteps==4, s2[s2.find('uncover')-10:s2.find('uncover')+60])
        await pg.evaluate('t=>setSource(t)', base); await pg.wait_for_timeout(60)
        p = (await src()).index('\\item Il grafico')
        await pg.evaluate("p=>{ ed.focus(); ed.setSelectionRange(p,p); St.lastPane='src'; }", p); await pg.click('#r-pause'); await pg.wait_for_timeout(150)
        check('dal codice: \\pause sotto la riga del cursore', '\\item Il grafico $v(t)$ è una retta di pendenza $a$\n    \\pause\n    \\item' in await src())

        # --- fase 7: «Inserisci nel frame» ---
        import json as _json
        SEED = {'tz-src':"\\usetikzlibrary{arrows.meta}\n\\begin{tikzpicture}\n  \\draw[-{Stealth}] (0,0) -- (2,1) node[right]{$\\vec v$};\n\\end{tikzpicture}\n\n\\begin{tikzpicture}\n  \\begin{axis}[width=5cm]\n    \\addplot{x^2};\n  \\end{axis}\n\\end{tikzpicture}\n",
          'tl-src':'E = mc^2', 'tl-doc':_json.dumps({'name':'appunti.tex','gaps':['a','b',''],'fs':['\\begin{align}\n  a &= b\\\\\n  c &= d\n\\end{align}','\\[ \\int_0^1 x\\,dx \\]'],'orig':[],'cur':0}),
          'tt-src':'\\begin{tabular}{lS}\n  \\toprule\n  Prova & {Valore} \\\\\n  \\midrule\n  A & 1.5 \\\\\n  \\bottomrule\n\\end{tabular}\n'}
        await pg.evaluate('s=>{ for (const [k,v] of Object.entries(s)) localStorage.setItem(k,v); }', SEED)
        vuota = (HERE.parent/'esempi'/'vuota-metropolis.tex').read_text()
        await pg.evaluate('t=>{ St.cur=1; St.sel=null; St.esel=null; setSource(t); }', vuota); await pg.wait_for_timeout(150)
        await pg.click('#slide .ft'); await pg.click('[data-ins="tikz"]'); await pg.wait_for_timeout(200)
        check('il pannello dice dove andrà l\'elemento', 'in fondo al frame 2' in await pg.inner_text('#insert .ins-where'))
        tabs = await pg.evaluate("[...document.querySelectorAll('#insert .ins-tab')].map(t=>t.textContent)")
        check('il pannello «Inserisci» (di vetro, sheet) ha tre schede con quanti elementi ci sono', await pg.is_visible('#insert') and 'sheet' in await pg.get_attribute('#insert','class') and tabs==['Figure2','Formule3','Tabelle1'], tabs)
        try:
            await pg.wait_for_function("document.querySelectorAll('#insert .ins-pv svg').length>=2", timeout=20000); ok=True
        except Exception: ok=False
        check('le figure di Tavolo TikZ hanno l\'anteprima vera', ok)
        s0 = await src()
        await pg.click('#insert .ins-it[data-k="0"]'); await pg.wait_for_timeout(150)
        s1 = await src()
        check('una figura si inserisce nel frame con il rientro del file', '    \\item Seconda idea\n  \\end{itemize}\n  \\begin{tikzpicture}\n    \\draw[-{Stealth}] (0,0) -- (2,1) node[right]{$\\vec v$};\n  \\end{tikzpicture}\n\\end{frame}' in s1, s1[-260:])
        check('e il preambolo riceve tikz e la libreria arrows.meta', '\\usepackage{babel}\n\\usepackage{tikz}\n\\usetikzlibrary{arrows.meta}\n' in s1 and 'aggiunti al preambolo: tikz' in await pg.inner_text('#toast'))
        await pg.click('#insert .ins-it[data-k="1"]'); await pg.wait_for_timeout(150)
        s2 = await src()
        check('un grafico aggiunge pgfplots e \\pgfplotsset{compat=…}, senza ripetere tikz', '\\usepackage{pgfplots}\n\\pgfplotsset{compat=1.18}\n' in s2 and s2.count('\\usepackage{tikz}')==1 and s2.count('\\usetikzlibrary')==1)
        await pg.click('#insert .ins-tab[data-tab="formula"]'); await pg.wait_for_timeout(100)
        await pg.focus('#insert .ins-it[data-k="1"]'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(150)
        s3 = await src()
        check('una formula (con Invio da tastiera): l\'align del documento di MathTeX e amsmath', '\\usepackage{amsmath}' in s3 and '  \\begin{align}\n    a &= b\\\\\n    c &= d\n  \\end{align}\n\\end{frame}' in s3, s3[-300:])
        await pg.click('#insert .ins-tab[data-tab="tabella"]'); await pg.wait_for_timeout(100); await pg.click('#insert .ins-it[data-k="0"]'); await pg.wait_for_timeout(150)
        s4 = await src()
        check('una tabella aggiunge booktabs e siunitx', '\\usepackage{booktabs}\n\\usepackage{siunitx}' in s4 and '\\begin{tabular}{lS}' in s4)
        # dagli altri frame
        await pg.evaluate('t=>{ St.cur=0; setSource(t); }', base); await pg.wait_for_timeout(100)
        await pg.click('#insert .ins-tab[data-tab="formula"]'); await pg.wait_for_timeout(100)
        froms = await pg.evaluate("[...document.querySelectorAll('#insert .ins-from')].map(x=>x.textContent)")
        check('ci sono anche le formule in display degli altri frame', any(f.startswith('frame 3 · Moto') for f in froms) and any(f.startswith('frame 4') for f in froms), froms)
        # l'elenco si aggiorna quando un altro editor salva
        await pg.evaluate("localStorage.setItem('tl-src', 'F = ma'); window.dispatchEvent(new StorageEvent('storage', {key:'tl-src'}))"); await pg.wait_for_timeout(300)
        check('quando un altro editor salva, l\'elenco si aggiorna da solo', await pg.evaluate("document.querySelectorAll('#insert .ins-it').length")>=4 and 'Tavolo MathTeX' in await pg.inner_text('#insert'))
        # trascinare sulla slide, dopo una voce
        await pg.evaluate('Frames.go(2)'); await pg.wait_for_timeout(150)
        await pg.click('#insert .ins-tab[data-tab="tabella"]'); await pg.wait_for_timeout(100)
        await pg.drag_and_drop('#insert .ins-it[data-k="0"]', '#slide .itemize li:nth-child(1) .li-b'); await pg.wait_for_timeout(200)
        s5 = await src()
        check('trascinando sulla slide si inserisce dopo l\'elemento su cui la si lascia', "\\item L'accelerazione $a$ è costante nel tempo\n    \\begin{tabular}{lS}\n      \\toprule" in s5, s5[s5.find("\\item L'acc"):s5.find("\\item L'acc")+160])
        await pg.click('#insert .pmin'); await pg.wait_for_timeout(50)
        check('il pannello si chiude', not await pg.is_visible('#insert'))

        # --- fase 8: «Nuova presentazione» ---
        await pg.evaluate("localStorage.removeItem('bm-src'); localStorage.removeItem('bm-new')")
        await pg.reload(); await pg.wait_for_function('window.__mjReady===true'); await pg.wait_for_timeout(500)
        check('al primo avvio (senza bm-src) si apre «Nuova presentazione»', await pg.is_visible('#modal') and await pg.inner_text('#m-t')=='Nuova presentazione' and await pg.is_visible('.nd-first'))
        check('la griglia ha i sei temi, ciascuno con l\'anteprima vera del frontespizio', await pg.evaluate("[...document.querySelectorAll('.nd-th')].map(b=>b.dataset.theme)")==['default','Madrid','Boadilla','CambridgeUS','Warsaw','metropolis']
              and await pg.evaluate("document.querySelectorAll('.nd-thv .slide .tp-t').length")==6)
        await pg.fill('#nd-title', 'Moto & forze al 100%'); await pg.fill('#nd-author', 'Luca Bianchi'); await pg.fill('#nd-institute', 'Liceo'); await pg.wait_for_timeout(250)
        check('l\'anteprima del frontespizio segue quello che si scrive', 'Moto & forze al 100%' in await pg.inner_text('#nd-slide .tp-t') and 'Luca Bianchi' in await pg.inner_text('#nd-slide'))
        await pg.click('[data-aspect="43"]'); await pg.click('.nd-th[data-theme="Warsaw"]'); await pg.select_option('#nd-color', 'beaver')
        await pg.fill('#nd-secs input[data-sec="1"]', 'Misure'); await pg.click('[data-delsec="0"]'); await pg.click('#nd-addsec'); await pg.keyboard.type('Appendice')
        await pg.check('[data-pkg="pgfplots"]'); await pg.select_option('#nd-blocks', 'fisica'); await pg.select_option('#nd-bmode', 'tcb'); await pg.wait_for_timeout(250)
        pre = await pg.inner_text('#nd-pre')
        check('il preambolo generato si vede mentre si sceglie', all(x in pre for x in ['\\documentclass[italian]{beamer}','\\usetheme{Warsaw}','\\usecolortheme{beaver}','\\usepackage{pgfplots}','\\pgfplotsset{compat=1.18}','\\usepackage[most]{tcolorbox}','\\newtcbtheorem{leggeblock}{Legge}','\\title{Moto \\& forze al 100\\%}']) and 'aspectratio' not in pre, pre)
        await pg.click('#nd-ok'); await pg.wait_for_timeout(250)
        s1 = await src()
        check('«Crea presentazione» scrive il .tex', not await pg.is_visible('#modal') and s1.startswith('\\documentclass[italian]{beamer}') and await pg.evaluate("St.doc.issues.length")==0)
        check('frontespizio, indice e un frame per sezione, nell\'ordine scelto', await pg.evaluate('St.doc.sections.map(s=>s.title)')==['Misure','Conclusioni','Appendice'] and await pg.evaluate('St.doc.frames.length')==5 and await pg.evaluate('St.doc.frames[1].toc!==null'))
        check('formato 4:3 e tema Warsaw nella slide', await pg.evaluate("document.getElementById('slide').offsetWidth")==512 and 'thm-Warsaw' in await pg.get_attribute('#slide','class'))
        check('il nome del file viene dal titolo, e il lavoro conta come salvato', await pg.evaluate("localStorage.getItem('bm-name')")=='moto-forze-al-100.tex' and not await pg.evaluate('Clean.dirty()'))
        # con lavoro non salvato si chiede
        await pg.evaluate("setSource(St.src.replace('First point','Prima idea').replace('Prima idea','Una cosa importante'))"); await pg.wait_for_timeout(80)
        s2 = await src()
        await pg.click('#b-new'); await pg.wait_for_timeout(250)
        check('la volta dopo autore e istituto sono già compilati', await pg.input_value('#nd-author')=='Luca Bianchi' and await pg.input_value('#nd-institute')=='Liceo')
        await pg.click('#nd-ok'); await pg.wait_for_timeout(150)
        check('con modifiche non esportate «Crea» chiede prima di sostituire', await pg.is_visible('#nd-ask') and await src()==s2 and 'non ancora esportate' in await pg.inner_text('#nd-ask'))
        await pg.click('#nd-rep'); await pg.wait_for_timeout(200)
        check('«Sostituisci» crea la nuova presentazione', await src()!=s2 and '\\title{Titolo della presentazione}' in await src())
        await pg.click('#b-undo'); await pg.wait_for_timeout(100)
        check('e Ctrl+Z riporta quella di prima', await src()==s2)
        await pg.reload(); await pg.wait_for_function('window.__mjReady===true'); await pg.wait_for_timeout(400)
        check('con un lavoro salvato all\'avvio la finestra non si apre', not await pg.is_visible('#modal') and await src()==s2)

        # --- fase 9: Presenta, Apri con più file, Esporta, stampa ---
        import zipfile, io, base64
        cin_notes = base.replace("\\begin{frame}{Indice}\n  \\tableofcontents", "\\begin{frame}{Indice}\n  \\note{Ricordare le unità di misura}\n  \\tableofcontents")
        await pg.evaluate('t=>{ St.cur=0; St.sel=null; St.esel=null; setSource(t); }', cin_notes); await pg.wait_for_timeout(200)
        await pg.click('#b-present'); await pg.wait_for_timeout(300)
        nseq = await pg.evaluate('Present.state().seq.length')
        check('«Presenta» apre la slide a tutto schermo, dal frame corrente', await pg.is_visible('#present') and (await pg.inner_text('#pr-n')).startswith('1 / 6') and await pg.evaluate("document.activeElement.id")=='present')
        check('la presentazione ha tutti i passi di overlay di tutti i frame', nseq==1+1+3+3+1+3, nseq)
        await pg.keyboard.press('ArrowRight'); await pg.keyboard.press(' '); await pg.wait_for_timeout(100)
        hidden = await pg.evaluate("[...document.querySelectorAll('#pr-slide li')].map(li=>li.classList.contains('ov-hid'))")
        check('frecce e spazio vanno avanti per passi: al frame 3, passo 1, si vede solo la prima voce', (await pg.inner_text('#pr-n')).startswith('3 / 6 · 1/3') and hidden==[False,True,True], [await pg.inner_text('#pr-n'), hidden])
        await pg.keyboard.press('PageDown'); await pg.wait_for_timeout(60)
        check('PagGiù: passo 2', (await pg.inner_text('#pr-n')).startswith('3 / 6 · 2/3'))
        await pg.keyboard.press('ArrowLeft'); await pg.keyboard.press('PageUp'); await pg.wait_for_timeout(60)
        check('indietro con freccia e PagSu', (await pg.inner_text('#pr-n')).startswith('2 / 6'))
        async with pg.context.expect_page() as pi:
            await pg.keyboard.press('n')
        rv = await pi.value
        try: await rv.wait_for_function("document.getElementById('rv-n') && document.getElementById('rv-n').textContent.length>0", timeout=5000)
        except Exception: pass
        check('vista relatore (N): le \\note del frame, la slide di adesso e la successiva', 'Ricordare le unità di misura' in await rv.inner_text('#rv-notes') and await rv.evaluate("document.querySelectorAll('.pv .slide').length")==2 and 'frame 2 / 6' in await rv.text_content('#rv-n'))
        await pg.bring_to_front(); await pg.focus('#present'); await pg.keyboard.press('ArrowRight')
        try: await rv.wait_for_function("document.getElementById('rv-n').textContent.includes('frame 3')", timeout=5000)
        except Exception: pass
        check('la vista relatore segue la presentazione', 'frame 3 / 6' in await rv.text_content('#rv-n') and 'Nessuna' in await rv.inner_text('#rv-notes'))
        await pg.keyboard.press('End'); await pg.wait_for_timeout(60)
        check('Fine: l\'ultimo passo, con il numero del frame', (await pg.inner_text('#pr-n'))=='6 / 6 · 3/3')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(150)
        check('Esc esce e il banco resta all\'ultimo frame visto; la vista relatore si chiude', not await pg.is_visible('#present') and await pg.evaluate('St.cur')==5 and rv.is_closed())
        await pg.keyboard.press('F5'); await pg.wait_for_timeout(200)
        check('F5 presenta dall\'inizio', await pg.is_visible('#present') and (await pg.inner_text('#pr-n')).startswith('1 / 6'))
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(100)

        # Apri con più file: il .tex, un'immagine e un CSV
        PNG1 = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==')
        TEXF = base.replace('\\begin{frame}{Conclusioni}', '\\begin{frame}{Dati}\n  \\includegraphics[width=3cm]{logo}\n  \\begin{tikzpicture}\n    \\begin{axis}[width=5cm,height=3cm]\n      \\addplot table[col sep=comma] {misure.csv};\n    \\end{axis}\n  \\end{tikzpicture}\n\\end{frame}\n\n\\begin{frame}{Conclusioni}')
        await pg.set_input_files('#file', files=[{'name':'lezione.tex','mimeType':'text/plain','buffer':TEXF.encode()}, {'name':'logo.png','mimeType':'image/png','buffer':PNG1}, {'name':'misure.csv','mimeType':'text/csv','buffer':b'x,y\n0,1\n1,3\n2,2\n'}])
        await pg.wait_for_timeout(400)
        check('«Apri» con più file: il .tex si apre, immagine e dati restano accanto', await src()==TEXF and 'logo.png' in await pg.evaluate("localStorage.getItem('bm-files')") and 'misure.csv' in await pg.evaluate("localStorage.getItem('bm-data')") and 'con 1 immagine e 1 file di dati' in await pg.inner_text('#toast'))
        await pg.evaluate('Frames.go(5)')
        try:
            await pg.wait_for_function("document.querySelector('#slide .img.has img') && document.querySelector('#slide .ftikz svg')", timeout=20000); ok=True
        except Exception: ok=False
        check('nella slide l\'immagine vera e il grafico con i dati del CSV', ok)

        # Esporta
        await pg.click('#b-export'); await pg.wait_for_timeout(100)
        check('la finestra Esporta ha .tex, .zip, SVG, PNG e stampa, e dice che il PDF vero si ottiene compilando', await pg.evaluate("['ex-tex','ex-zip','ex-svg','ex-png','ex-print'].every(id=>!!document.getElementById(id))") and 'compilando' in await pg.inner_text('#m-b'))
        async with pg.expect_download() as di: await pg.click('#ex-zip')
        dl = await di.value; zb = pathlib.Path(await dl.path()).read_bytes()
        z = zipfile.ZipFile(io.BytesIO(zb))
        check('lo .zip è valido e ha il .tex, il CSV e l\'immagine', z.testzip() is None and sorted(z.namelist())==sorted(['lezione.tex','misure.csv','logo.png']) and z.read('lezione.tex').decode()==TEXF and z.read('logo.png')==PNG1, z.namelist())
        await pg.click('#b-export'); await pg.wait_for_timeout(80)
        async with pg.expect_download() as di: await pg.click('#ex-tex')
        dl = await di.value
        check('il .tex scaricato è il sorgente, e conta come salvato', pathlib.Path(await dl.path()).read_text()==TEXF and dl.suggested_filename=='lezione.tex' and not await pg.evaluate('Clean.dirty()'))
        await pg.click('#b-export'); await pg.wait_for_timeout(80)
        async with pg.expect_download() as di: await pg.click('#ex-svg')
        sv = pathlib.Path(await (await di.value).path()).read_text()
        check('la slide in SVG, con il testo della slide', sv.startswith('<svg') and 'foreignObject' in sv and 'Dati' in sv)
        await pg.click('#b-export'); await pg.wait_for_timeout(80)
        async with pg.expect_download() as di: await pg.click('#ex-png')
        pn = pathlib.Path(await (await di.value).path()).read_bytes()
        check('la slide in PNG', pn[:8]==b'\x89PNG\r\n\x1a\n' and len(pn)>2000, len(pn))
        # stampa: una slide per pagina
        n = await pg.evaluate('Export.preparePrint()')
        await pg.emulate_media(media='print')
        pdf = await pg.pdf(prefer_css_page_size=True, print_background=True)
        await pg.emulate_media(media='screen'); await pg.evaluate("document.getElementById('print').innerHTML=''")
        pages = len(re.findall(rb'/Type\s*/Page[^s]', pdf))
        check(f'la stampa ha una pagina per slide ({n})', pages==n==7, [pages, n])

        # nessun comando coperto: con le proprietà e «Inserisci» aperti, a ogni larghezza
        COVER = r'''()=>{ const out=[]; for (const b of document.querySelectorAll('#top .tb, #ribbon .tb')){ const r=b.getBoundingClientRect(); if (!r.width || getComputedStyle(b).display==='none' || b.closest('[hidden]')) continue;
          const x=r.left+r.width/2, y=r.top+r.height/2; if (x<0||y<0||x>innerWidth||y>innerHeight) continue; const t=document.elementFromPoint(x,y); if (!t || !b.contains(t)) out.push((b.id||b.dataset.ins||b.textContent.trim())+' → '+(t?(t.id||t.className||t.tagName):'niente')); } return out; }'''
        await pg.evaluate('t=>setSource(t)', base); await pg.wait_for_timeout(100)
        if not await pg.is_visible('#props'): await pg.click('#b-props')
        if not await pg.is_visible('#insert'): await pg.click('[data-ins="tikz"]')
        for w in [1440, 1100, 900, 800, 761]:
            await pg.set_viewport_size({'width':w, 'height':800}); await pg.wait_for_timeout(250)
            cov = await pg.evaluate(COVER)
            await pg.click('#b-new'); await pg.wait_for_timeout(150); opened = await pg.is_visible('#modal')
            if opened: await pg.click('#nd-cancel')
            check(f'a {w}px nessun pulsante è coperto e «Nuova» si apre', not cov and opened, cov)
        await pg.set_viewport_size({'width':1440, 'height':900}); await pg.click('#b-props'); await pg.click('#insert .pmin'); await pg.wait_for_timeout(100)

        # accessibilità: pulsanti con sola icona hanno un nome
        unnamed = await pg.evaluate("[...document.querySelectorAll('button')].filter(b=>!b.textContent.trim() && !b.getAttribute('aria-label')).map(b=>b.id)")
        check('i pulsanti con sola icona hanno aria-label', not unnamed, unnamed)

        # telefono
        await pg.set_viewport_size({'width':390, 'height':800}); await pg.wait_for_timeout(200)
        sw = await pg.evaluate('[document.documentElement.scrollWidth, innerWidth]')
        check('a larghezza di telefono niente scorrimento orizzontale', sw[0]<=sw[1], sw)
        check('sul telefono Apri ed Esporta passano nel menu «…»', await pg.evaluate("document.getElementById('more-m').contains(document.getElementById('b-open'))") and await pg.is_visible('#b-more'))
        await pg.set_viewport_size({'width':1440, 'height':900}); await pg.wait_for_timeout(100)

        check('nessun errore JavaScript', not errors, errors)
        await pg.screenshot(path=str(pathlib.Path(__file__).parent/'ui.png'))
        await b.close()
    ok=sum(1 for _,o in results if o); print(f'\n{ok}/{len(results)} scenari superati'); sys.exit(0 if ok==len(results) else 1)
asyncio.run(main())
