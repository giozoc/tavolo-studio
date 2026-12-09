/* Prove del menu del tasto destro di Tavolo EditorTeX: è quello del sistema (Electron Menu.popup), non quello di Monaco
   né uno disegnato nella pagina. TAVOLO_MENU_PICK sceglie una voce senza mostrare il menu.
   cd desktop && node tests/test_editortex_menu.mjs */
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

const DOC = String.raw`\documentclass{article}
\begin{document}
Testo con $a^2+b^2$ dentro.
\end{document}
`;
const data = mkdtempSync(path.join(tmpdir(), 'tavolo-prove-menu-'));
const proj = realpathSync(mkdtempSync(path.join(tmpdir(), 'tavolo-progetto-menu-')));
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
  const app = await electron.launch({ args: [DESK], env: { ...process.env, TAVOLO_USERDATA: data, TAVOLO_FOLDER_PICK: proj, TAVOLO_PDFLATEX: 'none', TAVOLO_MENU_PICK: 'Seleziona tutto' } });
  const win = await app.firstWindow();
  const errors = [];
  win.on('pageerror', e => errors.push(String(e)));
  await win.waitForLoadState('load');
  await app.evaluate(({ Menu }) => Menu.getApplicationMenu().getMenuItemById('folder').click());
  const f = await etx(win);
  await until(() => f.evaluate(() => !!Files.state()));
  await f.click('.ti[data-rel="doc.tex"]');
  await until(() => f.evaluate(() => Editor.current() === 'doc.tex'));

  /* clic destro sulla formula della riga 3 */
  const pt = await f.evaluate(() => { const ed = Editor.editor(), r = ed.getDomNode().getBoundingClientRect(), p = ed.getScrolledVisiblePosition({ lineNumber: 3, column: 14 }); return { x: r.left + p.left + 2, y: r.top + p.top + p.height / 2 }; });
  await f.click('#ed', { button: 'right', position: { x: pt.x - (await f.evaluate(() => $('ed').getBoundingClientRect().left)), y: pt.y - (await f.evaluate(() => $('ed').getBoundingClientRect().top)) } });
  await sleep(400);
  const m = await f.evaluate(() => EditorTeX.lastMenu || []);
  check('menu: nel codice si apre il menu del sistema, con le voci dell\'EditorTeX', m.includes('Taglia') && m.includes('Copia') && m.includes('Incolla') && m.includes('Vai alla definizione'), m);
  check('menu: sulla formula c\'è «Apri la formula in Tavolo MathTeX»', m.includes('Apri la formula in Tavolo MathTeX'), m);
  check('menu: il cursore va dove si è cliccato', await f.evaluate(() => Editor.editor().getPosition().lineNumber === 3 || Editor.editor().getSelection().endLineNumber > 3));
  check('menu: la voce scelta si esegue (Seleziona tutto)', await f.evaluate(() => { const s = Editor.editor().getSelection(); return s.startLineNumber === 1 && s.endLineNumber >= 4; }));
  check('menu: nei .tex le voci per un oggetto nuovo al cursore', ['Nuova formula qui', 'Nuova tabella qui', 'Nuova figura TikZ qui'].every(x => m.includes(x)), m);
  check('menu: niente menu disegnato da Monaco né dalla pagina', await f.evaluate(() => !document.querySelector('.context-view .monaco-menu') && $('ctx').hidden));

  /* «Nuova formula qui»: si apre MathTeX, con il ponte per una formula nuova */
  await app.evaluate((x, l) => { process.env.TAVOLO_MENU_PICK = l; }, 'Nuova formula qui');
  await f.evaluate(() => { const ed = Editor.editor(); ed.focus(); ed.setPosition({ lineNumber: 4, column: 1 }); });
  const p4 = await f.evaluate(() => { const ed = Editor.editor(), r = $('ed').getBoundingClientRect(), d = ed.getDomNode().getBoundingClientRect(), p = ed.getScrolledVisiblePosition({ lineNumber: 4, column: 1 }); return { x: d.left - r.left + p.left + 4, y: d.top - r.top + p.top + p.height / 2 }; });
  await f.click('#ed', { button: 'right', position: p4 });
  const bar = async () => win.evaluate(() => { const w = TavoloStudio.frames.mathtex && TavoloStudio.frames.mathtex.contentWindow; return w && w.__ponte ? w.document.getElementById('ponte').innerText : null; });
  check('menu: «Nuova formula qui» apre Tavolo MathTeX per una formula nuova', await until(async () => /Nuova formula per doc\.tex/.test((await bar()) || '') && (await win.getAttribute('.tab[data-app="mathtex"]', 'aria-selected')) === 'true', 15000), await bar());
  await win.evaluate(() => TavoloStudio.show('editortex'));
  await app.evaluate((x, l) => { process.env.TAVOLO_MENU_PICK = l; }, 'Seleziona tutto');

  await f.click('.ti[data-rel="doc.tex"]', { button: 'right' });
  await sleep(300);
  const t = await f.evaluate(() => EditorTeX.lastMenu || []);
  check('menu: nella barra dei file il menu del sistema (Rinomina…, Elimina…)', t.includes('Rinomina…') && t.includes('Elimina…') && await f.evaluate(() => $('ctx').hidden), t);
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
