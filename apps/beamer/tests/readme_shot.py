"""Immagine del README: l'esempio cinematica.tex, frame «Risultati sperimentali», con il grafico selezionato
(contorno, etichetta di vetro e tratto evidenziato nel codice), in tema chiaro."""
import asyncio, sys, pathlib
from playwright.async_api import async_playwright
from harness import open_app, APP

async def main():
    out = sys.argv[1] if len(sys.argv)>1 else str(APP/'docs'/'anteprima.png')
    async with async_playwright() as p:
        b, pg, errors = await open_app(p, width=1440, height=860)
        await pg.evaluate('t=>loadText(t,"cinematica.tex")', (APP/'esempi'/'cinematica.tex').read_text())
        await pg.evaluate('Frames.go(3)')
        await pg.wait_for_function("document.querySelector('#slide .ftikz svg') && document.querySelectorAll('#fr-items .fr-th > .slide').length===6", timeout=30000)
        await pg.click('#slide .ftikz'); await pg.click('#steps .stp[data-step="3"]')
        await pg.evaluate("ed.scrollTop=(lineOf(St.src, St.doc.frames[3].s)-3)*13*1.55; syncScroll()")
        await pg.mouse.move(5, 5); await pg.wait_for_function("!document.getElementById('toast').classList.contains('on')", timeout=8000); await pg.wait_for_timeout(400)
        await pg.screenshot(path=out)
        print('salvata', out, errors)
        await b.close()
asyncio.run(main())
