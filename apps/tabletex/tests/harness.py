"""Avvia Tavolo TableTeX in Chromium headless.
Se la variabile LOCAL_LIBS punta a una cartella node_modules con mathlive, mathjax e @mathjax/mathjax-newcm-font,
le richieste ai CDN vengono servite da lì (utile senza rete). Tavolo MathTeX (apps/mathtex, o la copia
indicata da MATHTEX_DIR) è servito su http://mathtex/ per provare il ponte tra i due."""
import os, pathlib, asyncio
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
LIBS = os.environ.get('LOCAL_LIBS')
MATHTEX = os.environ.get('MATHTEX_DIR') or str(ROOT.parent / 'mathtex')
TYPES = {'.html':'text/html','.js':'application/javascript','.css':'text/css','.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf','.svg':'image/svg+xml','.png':'image/png','.json':'application/json','.mjs':'application/javascript'}

async def open_app(p, width=1440, height=900, color_scheme='light', clean=True):
    b = await p.chromium.launch()
    ctx = await b.new_context(viewport={'width':width,'height':height}, color_scheme=color_scheme, permissions=['clipboard-read','clipboard-write'])
    errors = []
    async def serve(route):
        url = route.request.url
        if url.startswith('http://app/'):
            f = ROOT / url[len('http://app/'):].split('?')[0].split('#')[0]
        elif url.startswith('http://mathtex/') and MATHTEX:
            f = pathlib.Path(MATHTEX) / (url[len('http://mathtex/'):].split('?')[0].split('#')[0] or 'index.html')
        elif LIBS and 'cdn.jsdelivr.net/npm/' in url:
            rest = url.split('cdn.jsdelivr.net/npm/')[1].split('?')[0]
            # «pacchetto@versione/percorso», anche con l'ambito: «@mathjax/mathjax-newcm-font@4/…»
            parts = rest.split('/')
            n = 2 if rest.startswith('@') else 1
            pkg = '/'.join(parts[:n]); path = '/'.join(parts[n:])
            name = pkg.rsplit('@', 1)[0] if '@' in pkg[1:] else pkg   # toglie la versione
            f = pathlib.Path(LIBS) / name / path
        elif 'fonts.googleapis' in url or 'fonts.gstatic' in url:
            return await route.fulfill(status=200, body='', content_type='text/css')
        else:
            return await route.continue_()
        # dentro Tavolo Studio i file comuni sono nella radice (../../css/glass.css, ../../js/nucleo.js), anche per MathTeX
        if not f.is_file():
            common = ROOT.parent.parent / url.split('://', 1)[1].split('/', 1)[1].split('?')[0].split('#')[0]
            if common.is_file(): f = common
        if f.is_file():
            await route.fulfill(path=str(f), content_type=TYPES.get(f.suffix, 'application/octet-stream'), headers={'Access-Control-Allow-Origin': '*'})   # come jsDelivr: serve agli script con integrity e crossorigin
        else:
            await route.fulfill(status=404, body='')
    await ctx.route('**/*', serve)
    pg = await ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)+' @ '+str(getattr(e,'stack',''))[:600]))
    pg.on('console', lambda m: errors.append('console: '+m.text) if m.type=='error' else None)
    await pg.goto('http://app/index.html')
    if clean:
        await pg.evaluate("localStorage.clear()")
        await pg.goto('http://app/index.html')
    await pg.wait_for_function('window.__mjReady===true', timeout=20000)
    await pg.wait_for_timeout(300)
    return b, pg, errors
