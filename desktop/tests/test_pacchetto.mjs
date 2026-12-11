/* Prove dell'app costruita (PIANO-COMPILAZIONE.md, fase A4): si avvia l'eseguibile di dist/ fatto da electron-builder
   (npm run dist:mac o dist:win), senza rete. I contenuti arrivano da resources/content, i quattro editor partono, MathJax
   e MathLive ci sono (dentro app.asar), i file che non si servono restano fuori, la cartella si apre e, dove c'è
   pdflatex, l'EditorTeX compila un documento con il PDF accanto al .tex. Senza l'app costruita la prova si salta.
   TAVOLO_APP=<eseguibile> per provarne un'altra. cd desktop && node tests/test_pacchetto.mjs */
import { _electron as electron } from 'playwright';
import { mkdtempSync, rmSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const DESK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NAME = 'Tavolo Studio';
const EXE = process.env.TAVOLO_APP || {
  darwin: path.join(DESK, 'dist', `mac-${process.arch}`, `${NAME}.app`, 'Contents', 'MacOS', NAME),
  win32: path.join(DESK, 'dist', 'win-unpacked', `${NAME}.exe`),
  linux: path.join(DESK, 'dist', 'linux-unpacked', 'tavolo-studio-desktop'),
}[process.platform];
if (!EXE || !existsSync(EXE)){
  console.log(`(app costruita non trovata in ${EXE}: prova saltata; prima npm run dist:${process.platform === 'win32' ? 'win' : 'mac'})`);
  process.exit(0);
}

const results = [];
function check(name, ok, detail = ''){
  results.push([name, !!ok]);
  console.log((ok ? 'OK   ' : 'FAIL ') + name + (ok ? '' : '  → ' + JSON.stringify(detail).slice(0, 600)));
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 20000) => { for (let t = 0; t < ms; t += 100){ try { if (await fn()) return true; } catch (e) {} await sleep(100); } return false; };

/* pdflatex c'è? (lo stesso modulo dell'app) */
const engine = await require('../compile.js').find();

const data = mkdtempSync(path.join(tmpdir(), 'tavolo-prove-pac-'));
const proj = mkdtempSync(path.join(tmpdir(), 'tavolo-progetto-pac-'));
writeFileSync(path.join(proj, 'prova.tex'), '\\documentclass{article}\n\\begin{document}\nDall\'app costruita: $E=mc^2$.\n\\end{document}\n');
try {
  console.log('app: ' + EXE);
  const app = await electron.launch({ executablePath: EXE, args: [],
    env: { ...process.env, TAVOLO_USERDATA: data, TAVOLO_OFFLINE: '1', TAVOLO_FOLDER_PICK: proj } });
  const win = await app.firstWindow();
  const errors = [];
  win.on('pageerror', e => errors.push(String(e)));
  win.on('console', m => { if (m.type() === 'error' && !/Failed to load resource.*404/.test(m.text())) errors.push('console: ' + m.text()); });
  await win.waitForLoadState('load');

  const info = await app.evaluate(({ app }) => ({ packaged: app.isPackaged, version: app.getVersion(), name: app.getName(), res: process.resourcesPath }));
  check('l\'app è quella costruita (isPackaged), con nome e versione', info.packaged && info.name === NAME && info.version === require('../package.json').version, info);
  check('lo Studio si apre da tavolo://app/', win.url() === 'tavolo://app/index.html' && await win.isVisible('.tab[data-app="editortex"]'), win.url());
  const st = await win.evaluate(async () => {
    const s = async u => (await fetch(u)).status;
    return { lic: await s('/apps/editortex/vendor/pdfjs-dist-6.5.438/LICENSE'), test: await s('/apps/tikz/tests/harness.py'), readme: await s('/apps/tikz/README.md'), desk: await s('/desktop/main.js'), ok: await s('/apps/tikz/index.html') };
  });
  check('si serve solo quello che c\'è in content.js (niente prove, README, licenze né desktop/)', st.ok === 200 && [st.lic, st.test, st.readme, st.desk].every(x => x === 404), st);

  const frame = async name => {
    await win.evaluate(n => TavoloStudio.show(n), name);
    let fr = null;
    await until(async () => { fr = win.frames().find(x => x.url().includes(`/apps/${name}/`)); return fr && await fr.evaluate('document.readyState') === 'complete'; });
    return fr;
  };
  const mt = await frame('mathtex');
  check('senza rete: MathTeX con MathLive e MathJax (dentro app.asar)', mt && await until(() => mt.evaluate('typeof MathfieldElement === "function" && window.__mjReady === true')));
  const svg = mt && await mt.evaluate(async () => { if (!window.MathJax || !MathJax.tex2svgPromise) return 0; const n = await MathJax.tex2svgPromise('\\mathcal{L}=\\sum_k \\mathbb{R}', { display: true }); return n.querySelector('[data-mjx-error]') ? -1 : n.querySelector('svg').outerHTML.length; });
  check('senza rete: MathJax disegna, con i caratteri che carica da sé', svg > 500, svg);
  const tt = await frame('tabletex');
  check('senza rete: TableTeX', tt && await until(() => tt.evaluate('window.__mjReady === true && typeof MathfieldElement === "function"')));
  const tz = await frame('tikz');
  check('senza rete: TikZ', tz && await until(() => tz.evaluate('window.__mjReady === true')));

  await app.evaluate(({ Menu }) => Menu.getApplicationMenu().getMenuItemById('folder').click());
  let f = null;
  await until(async () => { f = win.frames().find(x => x.url().includes('/apps/editortex/')); return f && await f.evaluate('!!(window.EditorTeX && EditorTeX.ready)'); }, 30000);
  check('EditorTeX con Monaco (vendor/) e la cartella aperta', f && await until(() => f.evaluate(() => !!document.querySelector('.ti[data-rel="prova.tex"]'))));
  if (engine){
    await f.evaluate(() => Editor.open('prova.tex'));
    await until(() => f.evaluate(() => Editor.current() === 'prova.tex'));
    const r = await f.evaluate(() => Compile.compile());
    check('EditorTeX compila con il LaTeX del computer, e il PDF va accanto al .tex', r && r.ok && existsSync(path.join(proj, 'prova.pdf')), r && { ok: r.ok, error: r.error });
    check('il PDF si vede (pdf.js da vendor/)', await until(() => f.evaluate(() => Pdf.pages() === 1)));
  } else console.log('(pdflatex non trovato: compilazione saltata)');
  check('nessun errore nelle pagine', !errors.length, errors);
  await app.close();
} finally {
  await sleep(500);
  for (const d of [data, proj]) try { rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch (e) {}
}

const bad = results.filter(r => !r[1]);
console.log(`\n${results.length - bad.length}/${results.length} OK`);
process.exit(bad.length ? 1 : 0);
