"""Immagine del README dello Studio: la pagina iniziale con le quattro schede, in tema chiaro."""
import asyncio, sys, pathlib
from playwright.async_api import async_playwright
from harness import open_studio, ROOT

async def main():
    out = sys.argv[1] if len(sys.argv)>1 else str(ROOT/'docs'/'studio.png')
    async with async_playwright() as p:
        b, pg, errors = await open_studio(p, width=1280, height=760)
        await pg.wait_for_timeout(800)
        await pg.screenshot(path=out)
        print('salvata', out, errors)
        await b.close()
asyncio.run(main())
