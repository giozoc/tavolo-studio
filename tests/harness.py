"""Avvia Tavolo Studio in Chromium headless: http://app/ è la radice del repository (il browser e i file serviti
sono in tests/avvio.py, comune alle prove dei tre editor)."""
from avvio import launch, REPO as ROOT

async def open_studio(p, width=1440, height=900, color_scheme='light', path='index.html'):
    b, ctx, pg, errors = await launch(p, {'app': ROOT}, width, height, color_scheme)
    await pg.goto('http://app/index.html')
    await pg.evaluate('localStorage.clear()')
    await pg.goto('http://app/'+path)
    return b, pg, errors

async def frame(pg, app, timeout=30000):
    """Attende che l'editor della scheda sia pronto (MathJax compreso) e ne restituisce il Frame di Playwright."""
    await pg.wait_for_function(f'(()=>{{ const f=TavoloStudio.frames.{app}; return f && f.contentWindow && f.contentWindow.__mjReady===true && f.contentDocument.getElementById("studio-css"); }})()', timeout=timeout)
    await pg.wait_for_timeout(300)
    h = await pg.query_selector(f'#frames iframe[data-app="{app}"]')
    return await h.content_frame()
