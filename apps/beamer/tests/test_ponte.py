"""Ponte tra Tavolo Beamer e gli altri editor, dentro Tavolo Studio (e una volta fuori, con una finestra a parte).
Per ogni coppia (TikZ, MathTeX, TableTeX): l'oggetto si apre nella scheda giusta, la modifica torna nella slide e
cambia solo il tratto dell'oggetto, «Fatto» riporta al frame con l'oggetto selezionato, il lavoro salvato dell'altro
editor resta com'era. In più: il ponte doppio Beamer → TableTeX → MathTeX → TableTeX → Beamer e i messaggi estranei
(altra origine, finestra sconosciuta, id sconosciuto, percorso non previsto), che vanno ignorati."""
import asyncio, sys, pathlib, importlib.util
from playwright.async_api import async_playwright

HERE = pathlib.Path(__file__).parent
REPO = HERE.parent.parent.parent
def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m); return m
studio_h = load('studio_harness', REPO/'tests'/'harness.py')
beamer_h = load('beamer_harness', HERE/'harness.py')

results = []
def check(name, ok, detail=''):
    results.append((name, ok)); print(('OK   ' if ok else 'FAIL ')+name+('' if ok else '  → '+str(detail)[:600]))
def diff(a, b):
    p=0
    while p<len(a) and p<len(b) and a[p]==b[p]: p+=1
    q=0
    while q<len(a)-p and q<len(b)-p and a[-1-q]==b[-1-q]: q+=1
    return a[p:len(a)-q], b[p:len(b)-q]

CIN = (HERE.parent/'esempi'/'cinematica.tex').read_text()
NODE = '\\begin{tikzpicture}\n  \\node[draw] at (0,0) {Area $A=\\pi r^2$ del cerchio};\n\\end{tikzpicture}\n'
SAVED = {'bm-src': '', 'tz-src': '\\begin{tikzpicture}\\draw (0,0) circle (1); % salvato\\end{tikzpicture}', 'tl-src': 'a^2+b^2=c^2', 'tt-src': '\\begin{tabular}{l}\n  salvata \\\\\n\\end{tabular}'}

async def main():
    async with async_playwright() as p:
        b, pg, errors = await studio_h.open_studio(p)
        await pg.evaluate('s=>{ for (const [k,v] of Object.entries(s)) localStorage.setItem(k,v); }', SAVED)
        await pg.evaluate("TavoloStudio.show('beamer')"); bm = await studio_h.frame(pg, 'beamer')   # Beamer non ha più la scheda (PIANO-EDITORTEX.md, fase E0)
        await bm.evaluate('t=>loadText(t,"cinematica.tex")', CIN); await pg.wait_for_timeout(200)
        sel = lambda app: pg.get_attribute(f'.tab[data-app="{app}"]', 'aria-selected')
        ponte = lambda app: pg.evaluate(f"document.querySelector('.tab[data-app=\"{app}\"]').classList.contains('ponte')")

        # --- TikZ ---
        await bm.evaluate('Frames.go(3)'); await pg.wait_for_timeout(300)
        await bm.dblclick('#slide .ftikz');
        await pg.wait_for_function("TavoloStudio.frames.tikz && TavoloStudio.frames.tikz.contentWindow.__ponteBeamer", timeout=20000)
        tz = await studio_h.frame(pg, 'tikz')
        check('TikZ: la figura si apre nella sua scheda, che segnala il ponte', await sel('tikz')=='true' and await ponte('tikz'))
        check('TikZ: arriva la tikzpicture del frame', (await tz.evaluate('src')).startswith('\\begin{tikzpicture}') and '\\addplot[blue, thick, domain=0:4] {2*x + 1};' in await tz.evaluate('src'))
        check('TikZ: la barra del ponte dice da quale frame', '4 · Risultati sperimentali' in await tz.inner_text('#ponte'))
        s0 = await bm.evaluate('St.src')
        await tz.evaluate("setSource(src.replace('{2*x + 1}', '{3*x}'))"); await pg.wait_for_timeout(800)
        s1 = await bm.evaluate('St.src'); a, c = diff(s0, s1)
        check('TikZ: la modifica torna nella slide e cambia solo quel tratto', (a, c)==('2*x + 1', '3*x'), [a, c])
        check('TikZ: il lavoro salvato di TikZ non cambia durante il ponte', await pg.evaluate("localStorage.getItem('tz-src')")==SAVED['tz-src'])
        await tz.click('#pt-done'); await pg.wait_for_timeout(400)
        check('TikZ: «Fatto» torna a Beamer, al frame giusto con la figura selezionata', await sel('beamer')=='true' and not await ponte('tikz')
              and await bm.evaluate('St.cur')==3 and await bm.evaluate('Select.cur() && Select.cur().kind')=='tikz')
        tz = await studio_h.frame(pg, 'tikz')
        check('TikZ: riapre il lavoro che aveva', (await tz.evaluate('src')).strip()==SAVED['tz-src'] and not await tz.evaluate("!!document.getElementById('ponte')"))

        check('TikZ: la miniatura disegnata da TikZ è conservata per la figura', await bm.evaluate("(()=>{ const o=St.doc.objects.find(o=>o.kind==='tikz'); const s=Tikz.saved(o); return !!s && s.svg.startsWith('<svg'); })()"))
        thumbs = await pg.evaluate("localStorage.getItem('bm-tikz-thumbs')")

        # --- TikZ da solo: «Apri in Tavolo MathTeX» per il testo di un nodo ---
        await pg.click('.tab[data-app="tikz"]'); tz = await studio_h.frame(pg, 'tikz')
        await tz.evaluate("t=>setSource(t)", NODE); await pg.wait_for_timeout(200)
        await tz.evaluate("(()=>{ selStart=lastR.stmts.find(s=>s.text).start; selNode=null; updateHL(); drawOverlay(); updateProps(); })()"); await pg.wait_for_timeout(200)
        check('TikZ: sotto il testo del nodo c\'è «Apri in Tavolo MathTeX»', await tz.is_visible('#props .to-mathtex'))
        await tz.click('#props .to-mathtex')
        await pg.wait_for_function("TavoloStudio.frames.mathtex && TavoloStudio.frames.mathtex.contentWindow.__ponteTableTeX && TavoloStudio.frames.mathtex.contentWindow.__ponteTableTeX.from==='tikz'", timeout=20000)
        mt = await studio_h.frame(pg, 'mathtex')
        check('nodo → MathTeX: arriva la formula dell\'etichetta, senza i $', await mt.evaluate('St.src')=='A=\\pi r^2' and 'nodo «Area' in await mt.inner_text('#ponte'), await mt.evaluate('St.src'))
        await mt.evaluate("t=>setSource(t)", 'A=\\pi r^{2}'); await pg.wait_for_timeout(800)
        check('nodo → MathTeX: la modifica torna nel nodo, solo nella formula', '{Area $A=\\pi r^{2}$ del cerchio}' in await tz.evaluate('src'), await tz.evaluate('src'))
        await mt.click('#pt-done'); await pg.wait_for_timeout(400)
        check('nodo → MathTeX: «Fatto» torna a TikZ, il lavoro di MathTeX è intatto', await sel('tikz')=='true' and await pg.evaluate("localStorage.getItem('tl-src')")==SAVED['tl-src'])
        await tz.evaluate("t=>setSource(t)", SAVED['tz-src']); await pg.evaluate("TavoloStudio.show('beamer')"); await pg.wait_for_timeout(200)

        # --- MathTeX: formula in linea e ambiente align ---
        await bm.evaluate('Frames.go(2)'); await pg.wait_for_timeout(200)
        await bm.dblclick('#slide .itemize li:nth-child(2) .finl')
        await pg.wait_for_function("TavoloStudio.frames.mathtex && TavoloStudio.frames.mathtex.contentWindow.__ponteTableTeX", timeout=20000)
        mt = await studio_h.frame(pg, 'mathtex')
        check('MathTeX: la formula in linea arriva senza i $', await mt.evaluate('St.src')=='v(t) = v_0 + a\\,t' and await sel('mathtex')=='true', await mt.evaluate('St.src'))
        check('MathTeX: la barra dice «in Tavolo Beamer»', 'Tavolo Beamer' in await mt.inner_text('#ponte') and '3 · Moto uniformemente accelerato' in await mt.inner_text('#ponte'))
        s0 = await bm.evaluate('St.src')
        await mt.evaluate("setSource('v(t) = v_0 + a t % commento\\n')"); await pg.wait_for_timeout(800)
        a, c = diff(s0, await bm.evaluate('St.src'))
        check('MathTeX: torna nella slide su una riga, senza il commento (in $…$ romperebbe la riga)', 'v(t) = v_0 + a t$' in await bm.evaluate('St.src') and '\n' not in c and '%' not in c, [a, c])
        await mt.click('#pt-done'); await pg.wait_for_timeout(400)
        check('MathTeX: «Fatto» torna a Beamer con la formula selezionata', await sel('beamer')=='true' and await bm.evaluate('Select.cur() && Select.cur().kind')=='formula')
        check('MathTeX: il suo lavoro salvato è intatto', await pg.evaluate("localStorage.getItem('tl-src')")==SAVED['tl-src'])
        await bm.evaluate("t=>setSource(St.src.replace('\\\\end{definition}\\n', '\\\\end{definition}\\n  \\\\begin{align*}\\n    x &= 1 \\\\\\\\\\n    y &= 2\\n  \\\\end{align*}\\n'))", ''); await pg.wait_for_timeout(200)
        k = await bm.evaluate("St.doc.frames[2].objects.findIndex(o=>o.name==='align*')")
        await bm.dblclick(f'#slide .bobj[data-k="{k}"]')
        await pg.wait_for_function("TavoloStudio.frames.mathtex.contentWindow.__ponteTableTeX", timeout=20000)
        mt = await studio_h.frame(pg, 'mathtex')
        check('MathTeX: un align* arriva intero', (await mt.evaluate('St.src')).startswith('\\begin{align*}'), await mt.evaluate('St.src'))
        await mt.evaluate("setSource(St.src.replace('y &= 2', 'y &= 3'))"); await pg.wait_for_timeout(800)
        sb = await bm.evaluate('St.src')
        check('MathTeX: e torna intero, a capo compresi', '\\begin{align*}\n    x &= 1 \\\\\n    y &= 3\n  \\end{align*}' in sb, sb[sb.find('align*')-20:sb.find('align*')+80])
        await mt.click('#pt-done'); await pg.wait_for_timeout(400)

        # --- TableTeX, e il ponte doppio con MathTeX ---
        await bm.evaluate('t=>setSource(t)', CIN); await bm.evaluate('Frames.go(4)'); await pg.wait_for_timeout(200)
        await bm.dblclick('#slide .ftab')
        await pg.wait_for_function("TavoloStudio.frames.tabletex && TavoloStudio.frames.tabletex.contentWindow.__ponteBeamer", timeout=20000)
        tt = await studio_h.frame(pg, 'tabletex')
        check('TableTeX: arriva la tabella con table e didascalia', (await tt.evaluate('St.src')).startswith('\\begin{table}') and await sel('tabletex')=='true')
        s0 = await bm.evaluate('St.src')
        await tt.evaluate("setSource(St.src.replace('Uniforme &', 'Rettilineo uniforme &'))"); await pg.wait_for_timeout(800)
        a, c = diff(s0, await bm.evaluate('St.src'))
        check('TableTeX: la modifica di una cella torna nella slide, solo quella', (a, c)==('', 'Rettilineo u') or (a.lower(), c.lower())==('u','rettilineo u'), [a, c])
        check('TableTeX: tt-src non cambia durante il ponte', await pg.evaluate("localStorage.getItem('tt-src')")==SAVED['tt-src'])
        # ponte dentro il ponte: la formula di una cella va in MathTeX
        await tt.click('#grid td[data-r="0"][data-c="1"]'); await pg.keyboard.press('Control+e'); await pg.wait_for_timeout(300)
        await tt.click('#fp-mt')
        await pg.wait_for_function("TavoloStudio.frames.mathtex.contentWindow.__ponteTableTeX && TavoloStudio.frames.mathtex.contentWindow.__ponteTableTeX.from==='tabletex'", timeout=20000)
        mt = await studio_h.frame(pg, 'mathtex')
        check('ponte doppio: due ponti aperti, MathTeX e TableTeX segnalati', await pg.evaluate('TavoloStudio.bridges.size')==2 and await ponte('mathtex') and await ponte('tabletex'))
        check('ponte doppio: MathTeX riceve la formula della cella', await mt.evaluate('St.src')=='a', await mt.evaluate('St.src'))
        await mt.evaluate("setSource('a_0')"); await pg.wait_for_timeout(1300)
        check('ponte doppio: la formula torna nella cella di TableTeX…', 'Moto & $a_0$' in await tt.evaluate('St.src'))
        check('… e da lì nella slide di Beamer', 'Moto & $a_0$ & $v(t)$' in await bm.evaluate('St.src'))
        await mt.click('#pt-done'); await pg.wait_for_timeout(400)
        check('ponte doppio: «Fatto» in MathTeX torna a TableTeX, ancora nel ponte con Beamer', await sel('tabletex')=='true' and await tt.evaluate("!!document.getElementById('ponte')") and await pg.evaluate('TavoloStudio.bridges.size')==1)
        await tt.click('#pt-done'); await pg.wait_for_timeout(400)
        check('ponte doppio: «Fatto» in TableTeX torna a Beamer, senza ponti aperti', await sel('beamer')=='true' and await pg.evaluate('TavoloStudio.bridges.size')==0 and not await ponte('tabletex'))
        check('il lavoro salvato di TableTeX e di MathTeX è intatto', await pg.evaluate("[localStorage.getItem('tt-src'), localStorage.getItem('tl-src')]")==[SAVED['tt-src'], SAVED['tl-src']])

        # --- «Nuova formula / tabella in Tavolo …» dal pannello «Inserisci» ---
        await bm.evaluate('t=>setSource(t)', CIN); await bm.evaluate('Frames.go(5)'); await pg.wait_for_timeout(150)
        await bm.click('#slide .ft'); await bm.click('[data-ins="formula"]'); await pg.wait_for_timeout(150)
        await bm.click('#insert .ins-new')
        await pg.wait_for_function("TavoloStudio.frames.mathtex.contentWindow.__ponteTableTeX && TavoloStudio.frames.mathtex.contentWindow.__ponteTableTeX.from==='beamer'", timeout=20000)
        mt = await studio_h.frame(pg, 'mathtex')
        check('«Nuova formula in Tavolo MathTeX»: MathTeX si apre vuoto, con il ponte attivo', await mt.evaluate('St.src')=='' and await sel('mathtex')=='true')
        await mt.evaluate("t=>setSource(t)", 'x^2+1'); await pg.wait_for_timeout(800)
        check('e la formula scritta lì compare nel frame', '\\[x^2+1\\]' in await bm.evaluate('St.src'))
        await mt.click('#pt-done'); await pg.wait_for_timeout(400)
        await bm.click('[data-ins="tabella"]'); await pg.wait_for_timeout(150); await bm.click('#insert .ins-new')
        await pg.wait_for_function("TavoloStudio.frames.tabletex && TavoloStudio.frames.tabletex.contentWindow.__ponteBeamer", timeout=20000)
        tt = await studio_h.frame(pg, 'tabletex')
        check('«Nuova tabella in Tavolo TableTeX»: TableTeX si apre con una tabella da riempire', '\\begin{tabular}{ll}' in await tt.evaluate('St.src') and await sel('tabletex')=='true')
        await tt.click('#pt-done'); await pg.wait_for_timeout(400)
        await bm.click('#insert .pmin')

        # --- messaggi estranei ---
        await bm.evaluate('Frames.go(3)'); await pg.wait_for_timeout(150)
        await bm.dblclick('#slide .ftikz')
        await pg.wait_for_function("TavoloStudio.frames.tikz.contentWindow.__ponteBeamer", timeout=20000)
        tz = await studio_h.frame(pg, 'tikz')
        bid = await tz.evaluate('__ponteBeamer.id'); s0 = await bm.evaluate('St.src')
        await bm.evaluate("id=>window.dispatchEvent(new MessageEvent('message', {data:{type:'tavolo:snippet', id, kind:'tikz', tex:'ALTRA ORIGINE'}, origin:'http://altro.example', source:window.parent}))", bid)
        await bm.evaluate("id=>window.postMessage({type:'tavolo:snippet', id, kind:'tikz', tex:'FINESTRA SCONOSCIUTA'}, '*')", bid)
        await tz.evaluate("window.parent.postMessage({type:'tavolo:snippet', id:'sconosciuto', kind:'tikz', tex:'ID SCONOSCIUTO'}, location.origin)")
        await pg.evaluate("TavoloStudio.frames.beamer.contentWindow.postMessage({type:'tavolo:snippet', id:'sconosciuto', tex:'X'}, location.origin)")
        await pg.wait_for_timeout(300)
        check('ignorati: altra origine, finestra sconosciuta, id sconosciuto', await bm.evaluate('St.src')==s0)
        await tz.evaluate("window.parent.postMessage({type:'studio:open', app:'tabletex', hash:'#tikz=eyJpZCI6IngifQ=='}, location.origin)"); await pg.wait_for_timeout(300)
        check('ignorato: un percorso non previsto (TikZ → TableTeX)', await sel('tikz')=='true' and await pg.evaluate('TavoloStudio.bridges.size')==1)
        await tz.click('#pt-done'); await pg.wait_for_timeout(300)
        check('nessun errore JavaScript nello Studio', not errors, errors)
        await b.close()

        # --- fuori dallo Studio: una finestra a parte ---
        b, pg, errors = await beamer_h.open_app(p)
        await pg.evaluate("localStorage.setItem('tl-src', 'a^2+b^2=c^2')")
        await pg.evaluate('t=>loadText(t,"cinematica.tex")', CIN); await pg.evaluate('Frames.go(2)'); await pg.wait_for_timeout(300)
        async with pg.context.expect_page() as pi:
            await pg.dblclick('#slide .itemize li:nth-child(1) .finl')
        mt = await pi.value
        await mt.wait_for_function('window.__mjReady===true && window.__ponteTableTeX', timeout=20000); await mt.wait_for_timeout(300)
        check('fuori dallo Studio: la formula si apre in una finestra di Tavolo MathTeX', await mt.evaluate('St.src')=='a')
        await mt.evaluate("setSource('a_x')"); await pg.wait_for_timeout(800)
        check('fuori dallo Studio: la modifica torna', "\\item L'accelerazione $a_x$ è costante" in await pg.evaluate('St.src'))
        await mt.click('#pt-done'); await pg.wait_for_timeout(400)
        check('fuori dallo Studio: «Fatto» chiude la finestra e seleziona la formula', mt.is_closed() and await pg.evaluate('Select.cur() && Select.cur().kind')=='formula')
        check('fuori dallo Studio: il lavoro salvato di MathTeX è intatto', await pg.evaluate("localStorage.getItem('tl-src')")=='a^2+b^2=c^2')
        check('nessun errore JavaScript fuori dallo Studio', not errors, errors)
        await b.close()

        # --- la miniatura salvata quando l'interprete di TikZ non si carica ---
        b, pg, errors = await beamer_h.open_app(p, seed={'bm-tikz-thumbs': thumbs})
        await pg.route('**/tikz.html', lambda r: r.abort())
        await pg.evaluate("t=>loadText(t,'x.tex')", CIN.replace('{2*x + 1}', '{3*x}')); await pg.evaluate('Frames.go(3)'); await pg.wait_for_timeout(500)
        check('senza interprete si vede la miniatura salvata da TikZ', await pg.evaluate("!!document.querySelector('#slide .ftikz svg')") and not await pg.evaluate("!!document.querySelector('#slide .ftikz .tikz-ph')"))
        await b.close()
    ok=sum(1 for _,o in results if o); print(f'\n{ok}/{len(results)} scenari superati'); sys.exit(0 if ok==len(results) else 1)
asyncio.run(main())
