"""Il browser delle prove, comune allo Studio (tests/harness.py) e ai tre editor (apps/<nome>/tests/harness.py):
Chromium headless con i file del repository serviti senza server.

Ogni host finto si serve da una cartella: per lo Studio http://app/ è la radice del repository; per un editor
http://app/ è la sua cartella (apps/<nome>), come quando lo si apre da solo, e per TableTeX anche http://mathtex/
(il ponte verso MathTeX). Un file che nella cartella non c'è si cerca nella radice del repository: sono i file comuni
che gli editor caricano da ../../ (css/glass.css, js/nucleo.js, js/ponte.js).

Se la variabile LOCAL_LIBS punta a una cartella node_modules con mathlive, mathjax e @mathjax/mathjax-newcm-font, le
richieste ai CDN vengono servite da lì (utile senza rete). I caratteri di Google non si scaricano mai."""
import os, pathlib
REPO = pathlib.Path(__file__).resolve().parent.parent
LIBS = os.environ.get('LOCAL_LIBS')
TYPES = {'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf','.svg':'image/svg+xml','.png':'image/png','.json':'application/json','.tex':'text/plain','.csv':'text/plain'}

def _local(hosts, url):
    """il file per un indirizzo http://<host>/…, oppure None se l'indirizzo non è di un host finto"""
    host, _, rest = url.split('://', 1)[1].partition('/')
    if host not in hosts: return None
    rel = rest.split('?')[0].split('#')[0] or 'index.html'
    f = pathlib.Path(hosts[host]) / rel
    if not f.is_file() and (REPO / rel).is_file(): f = REPO / rel
    return f

def _cdn(url):
    """«…cdn.jsdelivr.net/npm/pacchetto@versione/percorso», anche con l'ambito («@mathjax/mathjax-newcm-font@4/…»)"""
    rest = url.split('cdn.jsdelivr.net/npm/')[1].split('?')[0]
    parts = rest.split('/')
    n = 2 if rest.startswith('@') else 1
    pkg = '/'.join(parts[:n]); path = '/'.join(parts[n:])
    name = pkg.rsplit('@', 1)[0] if '@' in pkg[1:] else pkg   # toglie la versione
    return pathlib.Path(LIBS) / name / path

async def launch(p, hosts, width=1440, height=900, color_scheme='light', init_script=None):
    """Avvia Chromium e prepara una pagina: hosts = {'app': cartella, …}. Restituisce (browser, contesto, pagina, errori):
    errori raccoglie gli errori JavaScript e quelli della console della pagina."""
    b = await p.chromium.launch()
    ctx = await b.new_context(viewport={'width':width,'height':height}, color_scheme=color_scheme, permissions=['clipboard-read','clipboard-write'])
    async def serve(route):
        url = route.request.url
        f = _local(hosts, url)
        if f is None:
            if LIBS and 'cdn.jsdelivr.net/npm/' in url: f = _cdn(url)
            elif 'fonts.googleapis' in url or 'fonts.gstatic' in url:
                return await route.fulfill(status=200, body='', content_type='text/css')
            else:
                return await route.continue_()
        if f.is_file():
            await route.fulfill(path=str(f), content_type=TYPES.get(f.suffix, 'application/octet-stream'), headers={'Access-Control-Allow-Origin': '*'})   # come jsDelivr: serve agli script con integrity e crossorigin
        else:
            await route.fulfill(status=404, body='')
    await ctx.route('**/*', serve)
    if init_script: await ctx.add_init_script(init_script)
    pg = await ctx.new_page()
    errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)+' @ '+str(getattr(e,'stack',''))[:600]))
    pg.on('console', lambda m: errors.append('console: '+m.text) if m.type=='error' else None)
    return b, ctx, pg, errors
