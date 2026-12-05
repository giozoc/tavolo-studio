"""Avvia Tavolo Beamer da solo in Chromium headless.
Tutto il repository di Tavolo Studio è servito da http://app/ senza server, così valgono gli stessi percorsi relativi
di GitHub Pages: il vetro comune (../../css/glass.css) e gli altri editor (../tikz/…) che Beamer usa per l'anteprima.
Se la variabile LOCAL_LIBS punta a una cartella node_modules con mathlive, mathjax e @mathjax/mathjax-newcm-font,
le richieste ai CDN vengono servite da lì (utile senza rete)."""
import os, pathlib
APP = pathlib.Path(__file__).resolve().parent.parent
REPO = APP.parent.parent
LIBS = os.environ.get('LOCAL_LIBS')
TYPES = {'.html':'text/html','.js':'application/javascript','.css':'text/css','.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf','.svg':'image/svg+xml','.png':'image/png','.json':'application/json','.mjs':'application/javascript','.tex':'text/plain','.csv':'text/plain'}
URL = 'http://app/apps/beamer/index.html'

async def open_app(p, width=1440, height=900, color_scheme='light', clean=True, seed=None, first_run=False, init=None, routes=None, setup=None):
    """init: script da eseguire in ogni pagina prima degli script dell'editor (per esempio un compilatore finto).
    setup: funzione async(ctx) chiamata prima di aprire la pagina (per esempio ctx.expose_function).
    routes: {prefisso dell'indirizzo: funzione async(route)} per servire altre origini (per esempio un server finto).
    seed: dizionario di chiavi da mettere in localStorage prima di aprire l'editor (per esempio {'bm-src': …}).
    Senza first_run si parte da una presentazione vuota (bm-src=''), così non si apre «Nuova presentazione» del primo avvio."""
    if not first_run: seed = {'bm-src': '', **(seed or {})}
    b = await p.chromium.launch()
    ctx = await b.new_context(viewport={'width':width,'height':height}, color_scheme=color_scheme, permissions=['clipboard-read','clipboard-write'])
    errors = []
    if init: await ctx.add_init_script(init)
    if setup: await setup(ctx)
    async def serve(route):
        url = route.request.url
        for pre, fn in (routes or {}).items():
            if url.startswith(pre): return await fn(route)
        if url.startswith('http://app/'):
            f = REPO / url[len('http://app/'):].split('?')[0].split('#')[0]
        elif LIBS and 'cdn.jsdelivr.net/npm/' in url:
            rest = url.split('cdn.jsdelivr.net/npm/')[1].split('?')[0]
            parts = rest.split('/')
            n = 2 if rest.startswith('@') else 1
            pkg = '/'.join(parts[:n]); path = '/'.join(parts[n:])
            name = pkg.rsplit('@', 1)[0] if '@' in pkg[1:] else pkg
            f = pathlib.Path(LIBS) / name / path
        elif 'fonts.googleapis' in url or 'fonts.gstatic' in url:
            return await route.fulfill(status=200, body='', content_type='text/css')
        else:
            return await route.continue_()
        if f.is_file():
            await route.fulfill(path=str(f), content_type=TYPES.get(f.suffix, 'application/octet-stream'), headers={'Access-Control-Allow-Origin': '*'})
        else:
            await route.fulfill(status=404, body='')
    await ctx.route('**/*', serve)
    pg = await ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)+' @ '+str(getattr(e,'stack',''))[:600]))
    pg.on('console', lambda m: errors.append('console: '+m.text) if m.type=='error' else None)
    await pg.goto(URL)
    if clean or seed:
        await pg.evaluate('s=>{ localStorage.clear(); for (const [k,v] of Object.entries(s||{})) localStorage.setItem(k,v); }', seed or {})
        await pg.goto(URL)
    await pg.wait_for_function('window.__mjReady===true', timeout=20000)
    await pg.wait_for_timeout(300)
    return b, pg, errors
