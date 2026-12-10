"""Avvia Tavolo MathTeX in Chromium headless: http://app/ è apps/mathtex (il browser e i file serviti, anche quelli
comuni della radice e i CDN da LOCAL_LIBS, sono in tests/avvio.py della radice)."""
import sys, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.append(str(ROOT.parent.parent / 'tests'))
from avvio import launch

async def open_app(p, width=1440, height=900, color_scheme='light'):
    b, ctx, pg, errors = await launch(p, {'app': ROOT}, width, height, color_scheme)
    await pg.goto('http://app/index.html')
    await pg.wait_for_function('window.__mjReady===true', timeout=20000)
    await pg.wait_for_timeout(400)
    return b, pg, errors
