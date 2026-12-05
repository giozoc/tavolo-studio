"""Scenari della cornice di Tavolo Studio: le quattro schede (TikZ, MathTeX, TableTeX ed EditorTeX), pagina iniziale,
pagina «Scarica la versione desktop» dell'EditorTeX sul sito e l'editor nell'app, tema comune e ponte delle formule
tra TableTeX e MathTeX dentro lo Studio. I test di ciascun editor sono in apps/<nome>/tests/."""
import asyncio, sys
from playwright.async_api import async_playwright
from harness import open_studio, frame

results=[]
def check(name, ok, detail=''):
    results.append((name, ok)); print(('OK   ' if ok else 'FAIL ')+name+('' if ok else '  → '+str(detail)[:400]))

TAB = '\\begin{tabular}{ll}\n  Energia & $E=mc^2$ \\\\ % Einstein\n\\end{tabular}'

def versions():
    """tutti gli script e i fogli di stile locali portano la stessa versione (?v=…), anche quella della cornice:
    così il browser non mescola file nuovi e vecchi dalla cache"""
    import re, pathlib
    root = pathlib.Path(__file__).resolve().parent.parent
    found, missing = set(), []
    for f in ['index.html','apps/tikz/index.html','apps/mathtex/index.html','apps/tabletex/index.html','apps/editortex/index.html','apps/beamer/index.html','apps/beamer/tikz.html']:
        for m in re.finditer(r'(?:src|href)="((?!https?:|//|data:)[^"#]+\.(?:js|css)(\?[^"]*)?)"', (root/f).read_text()):
            v = re.search(r'\?v=([^"&]+)', m.group(1))
            if v: found.add(v.group(1))
            else: missing.append(f+': '+m.group(1))
    js = (root/'js'/'studio.js').read_text(); jv = re.search(r"const V = '([^']+)'", js)
    if jv: found.add(jv.group(1))
    return found, missing

async def main():
    vs, miss = versions()
    check('script e fogli di stile locali hanno tutti la stessa versione (?v=…)', len(vs)==1 and not miss, [vs, miss[:5]])
    async with async_playwright() as p:
        b, pg, errors = await open_studio(p)
        await pg.wait_for_timeout(300)
        check('al primo avvio si vede la pagina iniziale', await pg.is_visible('#home') and not await pg.evaluate('Object.keys(TavoloStudio.frames).length'))
        cards = await pg.evaluate("[...document.querySelectorAll('.card')].map(c=>c.dataset.app)")
        check('la pagina iniziale ha le quattro schede', cards==['tikz','mathtex','tabletex','editortex'], cards)
        tabs = await pg.evaluate("[...document.querySelectorAll('.tab')].filter(t=>t.offsetParent).map(t=>t.dataset.app)")
        check('la barra ha quattro schede: TikZ, MathTeX, TableTeX, EditorTeX (Beamer non c\'è più)', tabs==['tikz','mathtex','tabletex','editortex'], tabs)
        check('la scheda EditorTeX della pagina iniziale dice che è la versione desktop', 'desktop' in (await pg.inner_text('.card[data-app="editortex"]')).lower())

        # i tre editor del browser
        for app in ['tikz', 'mathtex', 'tabletex']:
            await pg.click(f'.tab[data-app="{app}"]')
            fr = await frame(pg, app)
            check(f'{app}: l\'editor si carica nella sua scheda', await fr.evaluate('!!document.getElementById("ed")'))
            check(f'{app}: nome e tema dell\'editor nascosti', not await fr.is_visible('.brand') and not await fr.is_visible('#b-theme'))
            check(f'{app}: la scheda è selezionata e l\'indirizzo la ricorda', await pg.get_attribute(f'.tab[data-app="{app}"]', 'aria-selected')=='true' and pg.url.endswith('#'+app), pg.url)
            vis = await pg.evaluate('Object.entries(TavoloStudio.frames).filter(([k,f])=>getComputedStyle(f).visibility==="visible").map(([k])=>k)')
            check(f'{app}: si vede solo il suo editor', vis==[app], vis)

        # EditorTeX sul sito: la pagina «Scarica la versione desktop», senza caricare apps/editortex/
        await pg.click('.tab[data-app="editortex"]'); await pg.wait_for_timeout(200)
        check('editortex: sul sito la scheda mostra la pagina dell\'EditorTeX', await pg.is_visible('#etx') and not await pg.is_visible('#home') and not await pg.is_visible('#frames'))
        check('editortex: la scheda è selezionata e l\'indirizzo la ricorda', await pg.get_attribute('.tab[data-app="editortex"]', 'aria-selected')=='true' and pg.url.endswith('#editortex'), pg.url)
        check('editortex: sul sito apps/editortex/ non si carica', await pg.evaluate("!TavoloStudio.frames.editortex && !document.querySelector('iframe[data-app=editortex]')"))
        etx = await pg.inner_text('#etx')
        check('editortex: la pagina dice che cos\'è (cartella, codice, PDF; formule, tabelle e figure negli altri editor)',
              all(w in etx for w in ['Cartella · codice · PDF', 'MathTeX', 'TableTeX', 'TikZ']), etx[:300])
        check('editortex: e che cosa serve (Mac Apple o Windows, LaTeX installato)', all(w in etx for w in ['Apple', 'Windows', 'MiKTeX', 'MacTeX', 'TeX Live']), etx[:600])
        dl = await pg.evaluate("(a=>({text:a.textContent.trim(), href:a.href, target:a.target, rel:a.rel}))(document.getElementById('etx-dl'))")
        check('editortex: «Scarica la versione desktop» porta alle Releases di GitHub, in una nuova finestra',
              dl['text']=='Scarica la versione desktop' and dl['href']=='https://github.com/giozoc/tavolo-studio/releases' and dl['target']=='_blank' and 'noopener' in dl['rel'], dl)
        check('editortex: finché gli installatori non ci sono dice «in arrivo» e come provarla dal repository', 'In arrivo' in etx and 'npm start' in etx)
        check('editortex: il titolo della finestra', await pg.title()=='Tavolo EditorTeX · Tavolo Studio', await pg.title())
        await pg.click('.tab[data-app="tikz"]'); await pg.wait_for_timeout(100)
        check('editortex: tornando a un editor la pagina si nasconde', not await pg.is_visible('#etx') and await pg.is_visible('#frames'))

        # tema comune
        await pg.click('#s-theme'); await pg.wait_for_timeout(100)
        th = await pg.evaluate('[document.documentElement.dataset.theme, ...Object.values(TavoloStudio.frames).map(f=>f.contentDocument.documentElement.dataset.theme)]')
        check('il tema scuro vale per lo Studio e per i tre editor', th==['dark']*4, th)
        keys = await pg.evaluate("['tz-theme','tl-theme','tt-theme','et-theme'].map(k=>localStorage.getItem(k))")
        check('il tema è salvato anche per gli editor', keys==['dark']*4, keys)
        await pg.click('.tab[data-app="editortex"]'); await pg.wait_for_timeout(100)
        bg = await pg.evaluate("getComputedStyle(document.querySelector('.w-frame')).fill")
        check('editortex: la pagina segue il tema scuro', bg=='rgb(24, 28, 36)', bg)
        await pg.click('#s-theme'); await pg.wait_for_timeout(100)

        # ponte delle formule: TableTeX → MathTeX nella sua scheda → TableTeX
        mt = await frame(pg, 'mathtex')
        await mt.evaluate("setSource('a^2+b^2=c^2')"); await pg.wait_for_timeout(300)
        await pg.click('.tab[data-app="tabletex"]')
        tt = await frame(pg, 'tabletex')
        await tt.evaluate('t=>{ Docs.close(false); St.ti=0; setSource(t); }', TAB)
        await tt.click('#grid td[data-r="0"][data-c="1"]'); await pg.keyboard.press('Control+e'); await pg.wait_for_timeout(200)
        pages_before = len(pg.context.pages)
        await tt.click('#fp-mt')
        await pg.wait_for_function('TavoloStudio.frames.mathtex.contentWindow.__ponteTableTeX', timeout=20000)
        mt = await frame(pg, 'mathtex')
        check('nessuna finestra in più: la formula si apre nella scheda MathTeX', len(pg.context.pages)==pages_before)
        check('la scheda MathTeX è in primo piano e segnala il ponte',
              await pg.get_attribute('.tab[data-app="mathtex"]', 'aria-selected')=='true' and 'ponte' in (await pg.get_attribute('.tab[data-app="mathtex"]', 'class')))
        check('MathTeX riceve la formula della cella', await mt.evaluate('St.src')=='E=mc^2', await mt.evaluate('St.src'))
        check('la barra del ponte indica la cella', 'B1' in await mt.evaluate('document.getElementById("ponte").textContent'))
        await mt.evaluate("setSource('E=mc^{2}\\\\,\\\\gamma')"); await pg.wait_for_timeout(800)
        s = await tt.evaluate('St.src')
        check('la modifica torna nella cella di TableTeX', 'Energia & $E=mc^{2}\\,\\gamma$ \\\\ % Einstein' in s, s)
        await mt.click('#pt-done'); await pg.wait_for_timeout(300)
        check('«Fatto» riporta alla scheda TableTeX', await pg.get_attribute('.tab[data-app="tabletex"]', 'aria-selected')=='true' and 'ponte' not in (await pg.get_attribute('.tab[data-app="mathtex"]', 'class')))
        mt = await frame(pg, 'mathtex')
        check('MathTeX torna alla formula su cui si lavorava prima', await mt.evaluate('St.src')=='a^2+b^2=c^2' and not await mt.evaluate('!!document.getElementById("ponte")'), await mt.evaluate('St.src'))

        # ponte concatenato con il mouse: Beamer → TableTeX (la tabella della slide) → MathTeX (una formula della tabella)
        OZDOC = r"""\documentclass{beamer}
\begin{document}
\begin{frame}{Ozono}
\begin{tabular}{@{}ll@{}}
Fotolisi di NO$_2$ & $\mathrm{NO_2}+h\nu \xrightarrow{k_1}\mathrm{NO}+\mathrm{O}$\\[3pt]
Titolazione O$_3$ + NO & $\mathrm{O_3}+\mathrm{NO}\xrightarrow{k_3}\mathrm{NO_2}+\mathrm{O_2}$
\end{tabular}
\end{frame}
\end{document}
"""
        # (Beamer non ha più la scheda: si apre dal codice finché la fase E6 non lo toglie; la fase E4 porta il ponte nell'EditorTeX)
        await pg.evaluate("TavoloStudio.show('beamer')"); bm = await frame(pg, 'beamer')
        await bm.evaluate('t=>{ closeModal(); setSource(t); Frames.go(0); }', OZDOC); await pg.wait_for_timeout(800)
        await bm.dblclick('#slide .bobj'); await pg.wait_for_function('TavoloStudio.frames.tabletex.contentWindow.__ponteBeamer', timeout=20000)
        tt = await frame(pg, 'tabletex'); await pg.wait_for_timeout(1500)
        await tt.dblclick('#grid td[data-r="0"][data-c="1"] .m'); await pg.wait_for_timeout(400)
        check('catena con il mouse: in TableTeX (ponte da Beamer) il doppio clic apre la formula della cella', await tt.is_visible('#fpop'))
        await tt.click('#fp-mt')
        await pg.wait_for_function('TavoloStudio.frames.mathtex.contentWindow.__ponteTableTeX', timeout=20000)
        mt = await frame(pg, 'mathtex')
        check('catena con il mouse: MathTeX riceve la formula intera della tabella della slide', await mt.evaluate('St.src')==r'\mathrm{NO_2}+h\nu \xrightarrow{k_1}\mathrm{NO}+\mathrm{O}', await mt.evaluate('St.src'))
        await mt.evaluate(r"setSource('\\mathrm{NO_2}+h\\nu \\xrightarrow{J_1}\\mathrm{NO}+\\mathrm{O}')"); await pg.wait_for_timeout(1500)
        check('catena con il mouse: la modifica in MathTeX arriva fino al codice di Beamer', r'\xrightarrow{J_1}' in await bm.evaluate('St.src'), await bm.evaluate('St.src'))
        await mt.click('#pt-done'); await pg.wait_for_timeout(300)
        await tt.click('#pt-done')
        await pg.wait_for_timeout(300)
        await pg.click('.tab[data-app="tabletex"]')

        # messaggi estranei ignorati
        await pg.evaluate("window.postMessage({type:'studio:open', app:'mathtex', hash:'#tabletex=xx'}, '*')"); await pg.wait_for_timeout(200)
        check('messaggi che non vengono dagli editor ignorati', await pg.get_attribute('.tab[data-app="tabletex"]', 'aria-selected')=='true')

        # indirizzo diretto e ultima scheda
        await pg.goto('http://app/index.html#tikz'); await frame(pg, 'tikz')
        check('index.html#tikz apre direttamente TikZ', await pg.get_attribute('.tab[data-app="tikz"]', 'aria-selected')=='true')
        await pg.goto('http://app/index.html#beamer'); await pg.wait_for_timeout(300)
        check('index.html#beamer porta alla pagina dell\'EditorTeX', await pg.is_visible('#etx') and pg.url.endswith('#editortex') and await pg.get_attribute('.tab[data-app="editortex"]', 'aria-selected')=='true', pg.url)
        await pg.evaluate("location.hash='#beamer'"); await pg.wait_for_timeout(200)
        check('anche cambiando l\'indirizzo in #beamer si arriva all\'EditorTeX', await pg.is_visible('#etx') and pg.url.endswith('#editortex'), pg.url)
        await pg.evaluate("localStorage.setItem('ts-app','beamer')")
        await pg.goto('http://app/index.html'); await pg.wait_for_timeout(300)
        check('chi aveva lasciato Beamer ritrova l\'EditorTeX', await pg.is_visible('#etx') and not await pg.evaluate('!!TavoloStudio.frames.beamer'))
        await pg.goto('http://app/index.html#tikz'); await frame(pg, 'tikz')
        await pg.goto('http://app/index.html'); await pg.wait_for_timeout(300)
        check('senza indirizzo si riapre l\'ultimo editor usato', await pg.get_attribute('.tab[data-app="tikz"]', 'aria-selected')=='true' and not await pg.is_visible('#home'))
        await pg.click('#s-home')
        check('il nome Tavolo Studio torna alla pagina iniziale', await pg.is_visible('#home') and not pg.url.endswith('#tikz'))
        await pg.click('.card[data-app="tabletex"]'); await frame(pg, 'tabletex')
        check('le schede della pagina iniziale aprono l\'editor', await pg.get_attribute('.tab[data-app="tabletex"]', 'aria-selected')=='true')

        # telefono
        await pg.set_viewport_size({'width':390, 'height':800}); await pg.click('#s-home'); await pg.wait_for_timeout(200)
        sw = await pg.evaluate('[document.documentElement.scrollWidth, innerWidth]')
        check('a larghezza di telefono niente scorrimento orizzontale', sw[0]<=sw[1], sw)
        tw = await pg.evaluate("(t=>[t.scrollWidth, t.clientWidth])(document.querySelector('.tabs'))")
        check('a larghezza di telefono le quattro schede entrano tutte nella barra', tw[0]<=tw[1], tw)
        await pg.click('.tab[data-app="editortex"]'); await pg.wait_for_timeout(200)
        sw = await pg.evaluate("[document.getElementById('etx').scrollWidth, document.getElementById('etx').clientWidth, document.documentElement.scrollWidth, innerWidth]")
        check('a larghezza di telefono la pagina dell\'EditorTeX non scorre di lato', sw[0]<=sw[1] and sw[2]<=sw[3], sw)
        await pg.set_viewport_size({'width':1440, 'height':900})

        check('nessun errore JavaScript', not errors, errors)
        await pg.click('#s-home'); await pg.wait_for_timeout(200)
        await pg.screenshot(path=str(__import__('pathlib').Path(__file__).parent/'studio.png'))
        await b.close()

        # come nell'app per PC (window.tavoloDesktop dal preload): la scheda EditorTeX apre l'editor nel suo iframe
        # (l'app vera si prova in desktop/tests/test_guscio.mjs)
        b, pg, errors = await open_studio(p)
        await pg.add_init_script('window.tavoloDesktop = Object.freeze({info: async()=>({version:"prova", engine:null})})')
        await pg.goto('http://app/index.html#beamer'); await pg.reload(); await pg.wait_for_timeout(300)
        check('app: #beamer porta all\'EditorTeX anche nell\'app', pg.url.endswith('#editortex'), pg.url)
        await pg.wait_for_function("(()=>{ const f=TavoloStudio.frames.editortex; return f && f.contentDocument && f.contentDocument.readyState==='complete' && f.contentDocument.getElementById('studio-css'); })()", timeout=10000)
        check('app: la scheda EditorTeX apre apps/editortex/ nel suo iframe, senza la pagina di download',
              not await pg.is_visible('#etx') and await pg.evaluate("TavoloStudio.frames.editortex.contentWindow.location.pathname")=='/apps/editortex/index.html')
        et = (await pg.query_selector('#frames iframe[data-app="editortex"]'))
        etf = await et.content_frame()
        await etf.wait_for_function('window.EditorTeX && EditorTeX.ready', timeout=20000)
        check('app: l\'editor si vede: barra delle attività, file, codice (Monaco) e PDF', await etf.is_visible('#act') and await etf.is_visible('#side') and await etf.is_visible('#right')
              and await etf.evaluate('!!Editor.editor()') and 'EditorTeX' in await etf.inner_text('.et-logo'))
        await pg.click('#s-theme'); await pg.wait_for_timeout(100)
        check('app: il tema comune vale anche per l\'EditorTeX', await etf.evaluate('document.documentElement.dataset.theme')=='dark')
        check('app: nessun errore JavaScript', not errors, errors)
        await b.close()

        # fuori dall'app, apps/editortex/ aperto da solo torna alla pagina dello Studio
        b, pg, errors = await open_studio(p, path='apps/editortex/index.html')
        await pg.wait_for_timeout(500)
        check('sito: apps/editortex/ aperto da solo porta alla pagina «Scarica la versione desktop»', pg.url.endswith('/index.html#editortex') and await pg.is_visible('#etx'), pg.url)
        await b.close()
    ok=sum(1 for _,o in results if o); print(f'\n{ok}/{len(results)} scenari superati'); sys.exit(0 if ok==len(results) else 1)
asyncio.run(main())
