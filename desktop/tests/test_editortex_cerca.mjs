/* Prove della ricerca di Tavolo EditorTeX (Cmd/Ctrl+F): con il mouse fermo su un pulsante, il suggerimento non deve
   coprire i pulsanti né prendere i clic (la X chiude, le frecce vanno avanti e indietro). E scorrendo il codice nessuna
   riga resta fissa in cima sopra il testo.
   cd desktop && node tests/test_editortex_cerca.mjs */
import { _electron as electron } from 'playwright';
import { mkdtempSync, rmSync, writeFileSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DESK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
function check(name, ok, detail = ''){
  results.push([name, !!ok]);
  console.log((ok ? 'OK   ' : 'FAIL ') + name + (ok ? '' : '  → ' + JSON.stringify(detail).slice(0, 700)));
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 8000) => { for (let t = 0; t < ms; t += 100){ try { if (await fn()) return true; } catch (e) {} await sleep(100); } return false; };

/* le righe dentro un ambiente lungo: scorrendo, la riga del \begin non deve restare in cima sopra il testo */
const DOC = '\\section{Prova}\n\\begin{itemize}\n' + Array.from({ length: 60 }, (_, i) => `riga ${i} testo`).join('\n') + '\n\\end{itemize}\n';
const data = mkdtempSync(path.join(tmpdir(), 'tavolo-prove-cerca-'));
const proj = realpathSync(mkdtempSync(path.join(tmpdir(), 'tavolo-progetto-cerca-')));
writeFileSync(path.join(proj, 'doc.tex'), DOC);

async function etx(win){
  for (let k = 0; k < 300; k++){
    const f = win.frames().find(x => x.url().includes('/apps/editortex/'));
    if (f){ try { if (await f.evaluate('!!(window.EditorTeX && EditorTeX.ready)')) return f; } catch (e) {} }
    await sleep(100);
  }
  return null;
}

try {
  const app = await electron.launch({ args: [DESK], env: { ...process.env, TAVOLO_USERDATA: data, TAVOLO_FOLDER_PICK: proj, TAVOLO_PDFLATEX: 'none' } });
  const win = await app.firstWindow();
  const errors = [];
  win.on('pageerror', e => errors.push(String(e)));
  await win.waitForLoadState('load');
  await app.evaluate(({ Menu }) => Menu.getApplicationMenu().getMenuItemById('folder').click());
  const f = await etx(win);
  await until(() => f.evaluate(() => !!Files.state()));
  await f.click('.ti[data-rel="doc.tex"]');
  await until(() => f.evaluate(() => Editor.current() === 'doc.tex'));

  await f.evaluate(() => { const ed = Editor.editor(); ed.focus(); ed.setPosition({ lineNumber: 1, column: 1 }); });
  await win.keyboard.press(process.platform === 'darwin' ? 'Meta+f' : 'Control+f');
  await win.keyboard.type('riga');
  const visible = () => f.evaluate(() => !!document.querySelector('.find-widget.visible'));
  const count = () => f.evaluate(() => document.querySelector('.find-widget .matchesCount').textContent);
  check('cerca: Cmd/Ctrl+F apre la barra di ricerca', await until(visible, 3000));
  await sleep(600);   /* la barra entra scendendo dall'alto */
  check('cerca: i pulsanti hanno il suggerimento del sistema', await f.evaluate(() => document.querySelector('.find-widget .codicon-widget-close').title.startsWith('Chiudi')));
  /* il mouse resta fermo sul pulsante finché il suggerimento comparirebbe, poi si clicca lì */
  const under = sel => f.evaluate(s => { const b = document.querySelector(s).getBoundingClientRect(), t = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return !!t && (t === document.querySelector(s) || document.querySelector(s).contains(t)); }, sel);
  await f.hover('.find-widget .codicon-find-next-match'); await sleep(1600);
  check('cerca: con il mouse fermo sulla freccia, sotto il mouse c\'è ancora la freccia', await under('.find-widget .codicon-find-next-match'));
  const c0 = await count();
  await win.mouse.down(); await win.mouse.up(); await sleep(300);
  check('cerca: la freccia col mouse va al risultato dopo', c0 === '1 di 60' && (await count()) === '2 di 60', [c0, await count()]);
  await f.hover('.find-widget .codicon-widget-close'); await sleep(1600);
  check('cerca: con il mouse fermo sulla X, sotto il mouse c\'è ancora la X', await under('.find-widget .codicon-widget-close'));
  await win.mouse.down(); await win.mouse.up();
  check('cerca: la X col mouse chiude la ricerca', await until(async () => !(await visible()), 2000));
  /* scorrimento: niente righe fisse in cima (lo scorrimento fisso di Monaco) sopra il testo */
  await f.hover('#ed');
  for (let i = 0; i < 6; i++){ await win.mouse.wheel(0, 300); await sleep(200); }
  await sleep(1000);
  const sc = await f.evaluate(() => ({ top: Editor.editor().getVisibleRanges()[0].startLineNumber, sticky: [...document.querySelectorAll('#ed .sticky-widget')].map(s => s.innerText.trim()).filter(Boolean) }));
  check('scorrimento: dentro un ambiente lungo nessuna riga resta fissa in cima sopra il testo', sc.top > 5 && sc.sticky.length === 0, sc);
  check('nessun errore nella pagina', errors.length === 0, errors);
  await app.close();
} catch (e) {
  check('le prove arrivano in fondo', false, String(e && e.stack || e));
} finally {
  rmSync(data, { recursive: true, force: true }); rmSync(proj, { recursive: true, force: true });
}
const bad = results.filter(r => !r[1]).length;
console.log(`\n${results.length - bad}/${results.length} prove superate`);
process.exit(bad ? 1 : 0);
