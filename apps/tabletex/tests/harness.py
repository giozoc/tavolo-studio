"""Avvia Tavolo TableTeX in Chromium headless: http://app/ è apps/tabletex e http://mathtex/ è Tavolo MathTeX
(apps/mathtex, o la copia indicata da MATHTEX_DIR), per provare il ponte tra i due. Il browser e i file serviti, anche
quelli comuni della radice e i CDN da LOCAL_LIBS, sono in tests/avvio.py della radice."""
import os, sys, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.append(str(ROOT.parent.parent / 'tests'))
from avvio import launch
MATHTEX = os.environ.get('MATHTEX_DIR') or str(ROOT.parent / 'mathtex')

async def open_app(p, width=1440, height=900, color_scheme='light', clean=True):
    b, ctx, pg, errors = await launch(p, {'app': ROOT, 'mathtex': MATHTEX}, width, height, color_scheme)
    await pg.goto('http://app/index.html')
    if clean:
        await pg.evaluate("localStorage.clear()")
        await pg.goto('http://app/index.html')
    await pg.wait_for_function('window.__mjReady===true', timeout=20000)
    await pg.wait_for_timeout(300)
    return b, pg, errors
