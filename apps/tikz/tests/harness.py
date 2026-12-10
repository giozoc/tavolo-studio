"""Avvia Tavolo TikZ in Chromium headless: http://app/ è apps/tikz (il browser e i file serviti, anche quelli comuni
della radice e i CDN da LOCAL_LIBS, sono in tests/avvio.py della radice). Con fresh, localStorage si svuota alla
prima pagina di ogni scheda."""
import sys, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.append(str(ROOT.parent.parent / 'tests'))
from avvio import launch

async def open_app(p, width=1440, height=900, color_scheme='light', fresh=True):
    init = 'try{ if(!sessionStorage.getItem("t")){ localStorage.clear(); sessionStorage.setItem("t","1"); } }catch(e){}' if fresh else None
    b, ctx, pg, errors = await launch(p, {'app': ROOT}, width, height, color_scheme, init_script=init)
    await pg.goto('http://app/index.html')
    await pg.wait_for_function('window.__mjReady===true', timeout=30000)
    await pg.wait_for_timeout(300)
    return b, pg, errors

async def load(pg, text, data=None):
    """Carica un sorgente (ed eventuali file di dati) e attende che MathJax abbia composto i testi."""
    await pg.evaluate('([t,d])=>{ if (d) setData(d); figIdx=0; selStart=null; setSource(t,{record:false}); }', [text, data])
    for _ in range(40):
        if await pg.evaluate('!mjPending.size'): break
        await pg.wait_for_timeout(100)
    await pg.wait_for_timeout(80)

async def warnings(pg):
    return await pg.evaluate('lastR.warns.map(w=>({kind:w.kind, line:lineOfSrc(w.pos), msg:w.msg}))')
