/* Prove del guscio (PIANO-COMPILAZIONE.md, fasi A1, A2 e A2+; PIANO-EDITORTEX.md, fasi E0 ed E6): Playwright avvia
   l'app vera con _electron.launch. Finestra e protocollo tavolo://, sicurezza, quattro editor, file che non si servono,
   link esterni, menu in italiano, lavoro salvato che resta tra un avvio e l'altro, la cartella che sta nell'EditorTeX
   (non più nella cornice dello Studio). Le prove dell'EditorTeX sono in test_editortex*.mjs. cd desktop && npm test */
import { _electron as electron } from 'playwright';
import { mkdtempSync, rmSync, existsSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DESK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
function check(name, ok, detail = ''){
  results.push([name, !!ok]);
  console.log((ok ? 'OK   ' : 'FAIL ') + name + (ok ? '' : '  → ' + JSON.stringify(detail).slice(0, 600)));
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function launch(userData, env = {}){
  const app = await electron.launch({ args: [DESK], env: { ...process.env, TAVOLO_USERDATA: userData, ...env } });
  const win = await app.firstWindow();
  const errors = [];
  win.on('pageerror', e => errors.push(String(e)));
  win.on('console', m => { if (m.type() === 'error' && !/Failed to load resource.*404/.test(m.text())) errors.push('console: ' + m.text()); });
  await win.waitForLoadState('load');
  return { app, win, errors };
}
/* l'iframe di un editor dello Studio, quando ha finito di caricarsi */
async function editor(win, name){
  for (let k = 0; k < 150; k++){
    const f = win.frames().find(x => x.url().includes(`/apps/${name}/`));
    if (f){ try { if (await f.evaluate('document.readyState') === 'complete') return f; } catch (e) {} }
    await sleep(100);
  }
  return null;
}
const menuClick = (app, id) => app.evaluate(({ Menu }, id) => Menu.getApplicationMenu().getMenuItemById(id).click(), id);

const FIG = String.raw`\begin{tikzpicture}
  \draw (0,0) -- (2,1) node[right] {Dall'app};
\end{tikzpicture}
`;
const until = async (fn, ms = 8000) => { for (let t = 0; t < ms; t += 100){ try { if (await fn()) return true; } catch (e) {} await sleep(100); } return false; };

const data = mkdtempSync(path.join(tmpdir(), 'tavolo-prove-'));
try {
  /* prima sessione come su un computer senza LaTeX */
  let { app, win, errors } = await launch(data, { TAVOLO_PDFLATEX: 'none' });

  // --- finestra e protocollo ---
  check('A1: la finestra apre lo Studio da tavolo://app/', win.url() === 'tavolo://app/index.html', win.url());
  check('A1: titolo «Tavolo Studio»', (await win.title()) === 'Tavolo Studio', await win.title());
  check('A1: origine propria e sicura (come un sito)', await win.evaluate('location.origin + " " + isSecureContext') === 'tavolo://app true');
  check('A1: lo Studio si vede (schede e pagina iniziale)', await win.isVisible('.tab[data-app="editortex"]'));

  // --- sicurezza ---
  const prefs = await app.evaluate(({ BrowserWindow }) => { const p = BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences(); return { ci: p.contextIsolation, ni: p.nodeIntegration, sb: p.sandbox, ws: p.webSecurity }; });
  check('A1: contextIsolation, niente nodeIntegration, sandbox', prefs.ci === true && prefs.ni === false && prefs.sb === true && prefs.ws !== false, prefs);
  const seen = await win.evaluate(() => ({ require: typeof require, process: typeof process, keys: Object.keys(window.tavoloDesktop || {}), folder: Object.keys((window.tavoloDesktop || {}).folder || {}) }));
  check('A1: il frontend non vede Node, solo window.tavoloDesktop (info, folder, menu, prefs)', seen.require === 'undefined' && seen.process === 'undefined' && seen.keys.sort().join() === 'folder,info,menu,prefs', seen);
  check('E6: della cartella solo quello che usa l\'EditorTeX (niente open, write, closeFile)', ['open', 'write', 'closeFile'].every(k => !seen.folder.includes(k)) && ['read', 'save', 'build'].every(k => seen.folder.includes(k)), seen.folder);
  const info = await win.evaluate(() => window.tavoloDesktop.info());
  check('A1: tavoloDesktop.info() dice la versione del guscio', info.version === createRequire(import.meta.url)('../package.json').version && info.engine === null, info);

  // --- file che si servono e file che no ---
  const st = await win.evaluate(async () => {
    const s = async u => { try { return (await fetch(u)).status; } catch (e) { return 'errore'; } };
    return { index: await s('tavolo://app/index.html'), etx: await s('tavolo://app/apps/editortex/js/06-pdf.js?v=1'),
      git: await s('tavolo://app/.git/HEAD'), desk: await s('tavolo://app/desktop/main.js'), tests: await s('tavolo://app/apps/tikz/tests/test_ui.py'),
      readme: await s('tavolo://app/README.md'), up: await s('tavolo://app/%2e%2e/%2e%2e/etc/passwd'), up2: await s('tavolo://app/apps/..%2f..%2fREADME.md'),
      other: await s('tavolo://altro/index.html') };
  });
  check('A1: si servono i file del sito (con ?v=…)', st.index === 200 && st.etx === 200, st);
  check('A1: non si servono .git, desktop/, prove, README', st.git === 404 && st.desk === 404 && st.tests === 404 && st.readme === 404, st);
  check('A1: niente uscite dalla cartella (.. anche codificato) né altri host', st.up === 404 && st.up2 === 404 && st.other !== 200, st);

  // --- la cornice: quattro schede, niente barra della cartella (sta nell'EditorTeX) ---
  const tabs = await win.evaluate(() => [...document.querySelectorAll('.tab')].map(t => t.dataset.app));
  check('E6: quattro schede nella cornice: TikZ, MathTeX, TableTeX, EditorTeX', tabs.join() === 'tikz,mathtex,tabletex,editortex', tabs);
  check('E6: nella cornice niente pulsante né barra della cartella', await win.evaluate(() => !document.getElementById('s-folder') && !document.getElementById('side') && !window.TavoloCartella));

  // --- i quattro editor, nei loro iframe della stessa origine ---
  await win.evaluate(d => localStorage.setItem('tz-src', d), FIG);
  const ok4 = {};
  for (const a of ['tikz', 'mathtex', 'tabletex', 'editortex']){
    await win.click(`.tab[data-app="${a}"]`);
    const f = await editor(win, a);
    ok4[a] = !!f && await f.evaluate('location.origin') === 'tavolo://app' && await f.isVisible('#app, body');
  }
  check('A1: i quattro editor si aprono, ciascuno nel suo iframe tavolo://app', Object.values(ok4).every(Boolean), ok4);
  // --- E0: nell'app la scheda EditorTeX apre l'editor, non la pagina di download del sito ---
  const et = await editor(win, 'editortex');
  check('E0: nell\'app la scheda EditorTeX apre apps/editortex/ nel suo iframe', !!et && await et.evaluate('location.origin') === 'tavolo://app' && await et.isVisible('#app'));
  check('E0: e non mostra la pagina «Scarica la versione desktop»', !(await win.isVisible('#etx')) && await win.evaluate('TavoloStudio.desktop') === true);
  check('A1: dall\'iframe dell\'EditorTeX il ponte dell\'app si trova nella cornice', await et.evaluate('typeof parent.tavoloDesktop.info') === 'function');
  check('A2: nel menu File c\'è «Compilatore LaTeX…»', await app.evaluate(({ Menu }) => !!Menu.getApplicationMenu().getMenuItemById('latex')));

  // --- menu in italiano ---
  const menu = await app.evaluate(({ Menu }) => Menu.getApplicationMenu().items.map(i => [i.label, i.submenu ? i.submenu.items.filter(x => x.type !== 'separator').map(x => x.label) : []]));
  const M = Object.fromEntries(menu);
  check('A1: menu File con Apri ed Esporta (per i tre editor del browser)', ['Apri…', 'Esporta…'].every(x => (M.File || []).includes(x)), menu);
  check('E6: niente più «Presenta» nel menu', !(M.File || []).includes('Presenta') && !(await app.evaluate(({ Menu }) => !!Menu.getApplicationMenu().getMenuItemById('present'))), M.File);
  check('A1: menu Vista con Ricarica e Strumenti per sviluppatori', ['Ricarica', 'Strumenti per sviluppatori'].every(x => (M.Vista || []).includes(x)), menu);
  check('A1: niente Annulla nel menu (Ctrl+Z resta agli editor)', !JSON.stringify(menu).includes('Annulla'), menu);

  await win.click('.tab[data-app="tikz"]');
  const tz = await editor(win, 'tikz');
  check('A1: TikZ legge il suo lavoro salvato', await until(async () => (await tz.evaluate('src')) === FIG), await tz.evaluate('src'));
  await menuClick(app, 'export');
  await tz.waitForSelector('#modal:not([hidden])', { timeout: 5000 }).catch(() => {});
  check('A1: File → Esporta apre «Esporta» dell\'editor attivo', await tz.isVisible('#modal') && await tz.innerText('#m-t') === 'Esporta');
  await tz.click('#m-x');
  await tz.evaluate(() => { window.__file = 0; document.getElementById('file').click = () => { window.__file++; }; });
  await menuClick(app, 'open'); await sleep(300);
  check('A1: File → Apri apre la scelta dei file dell\'editor attivo', await tz.evaluate('window.__file') === 1);

  // --- link esterni: nel browser di sistema, la finestra resta su tavolo:// ---
  await app.evaluate(({ shell }) => { globalThis.__ext = []; shell.openExternal = u => { globalThis.__ext.push(u); return Promise.resolve(); }; });
  const opened = await win.evaluate(() => window.open('https://example.com/pagina') === null);
  await win.evaluate(() => { const a = document.createElement('a'); a.href = 'https://example.org/'; document.body.appendChild(a); a.click(); });
  await sleep(300);
  const ext = await app.evaluate(() => globalThis.__ext);
  check('A1: window.open verso il web non apre finestre nell\'app', opened && (await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)) === 1);
  check('A1: i link esterni vanno al browser di sistema', ext.includes('https://example.com/pagina') && ext.includes('https://example.org/'), ext);
  check('A1: la finestra non lascia tavolo://', win.url().startsWith('tavolo://app/'), win.url());

  check('A1: nessun errore nella pagina', !errors.length, errors);
  await app.close();

  // --- secondo avvio: il lavoro salvato resta nella cartella dei dati dell'app ---
  check('A1: il lavoro sta nella cartella dei dati dell\'app', existsSync(path.join(data, 'Local Storage')), readdirSync(data));
  ({ app, win, errors } = await launch(data));
  const tz2 = await editor(win, 'tikz');
  check('A1: al secondo avvio lo Studio riapre l\'ultimo editor (TikZ)', !!tz2);
  check('A1: e il lavoro salvato c\'è ancora', tz2 && await tz2.evaluate('localStorage.getItem("tz-src")') === FIG);
  check('A1: nessun errore al secondo avvio', !errors.length, errors);
  await app.close();
} finally {
  rmSync(data, { recursive: true, force: true });
}

// --- fase A2: con pdflatex vero, l'app lo trova ---
const tex = createRequire(import.meta.url)(path.join(DESK, 'compile.js'));
const engine = await tex.find();
if (!engine) console.log('(pdflatex non c\'è: la prova del compilatore trovato si salta)');
else {
  const data2 = mkdtempSync(path.join(tmpdir(), 'tavolo-prove-'));
  try {
    const { app, win, errors } = await launch(data2);
    const info = await win.evaluate(() => window.tavoloDesktop.info());
    check('A2: tavoloDesktop.info() dice quale pdflatex', info.engine && info.engine.path === engine.path && info.engine.version === engine.version, info);
    check('A2: nessun errore nella pagina con LaTeX', !errors.length, errors);
    await app.close();
  } finally {
    rmSync(data2, { recursive: true, force: true });
  }
}

// --- fase A2+ (con la fase E6): la cartella di lavoro, dal menu, va all'EditorTeX ---
{
  const data3 = mkdtempSync(path.join(tmpdir(), 'tavolo-prove-'));
  const proj = mkdtempSync(path.join(tmpdir(), 'tavolo-progetto-'));
  writeFileSync(path.join(proj, 'articolo.tex'), '\\documentclass{article}\n\\begin{document}x\\end{document}\n');
  try {
    let { app, win, errors } = await launch(data3, { TAVOLO_FOLDER_PICK: proj });
    check('A2+: menu File con «Apri cartella…», «Apri recenti», «Mostra…», «Chiudi cartella»', await app.evaluate(({ Menu }) => ['folder', 'recent', 'closefolder', 'reveal'].every(id => !!Menu.getApplicationMenu().getMenuItemById(id))));
    await win.click('.tab[data-app="tikz"]'); await editor(win, 'tikz');
    await menuClick(app, 'folder');
    check('E6: «Apri cartella» da un altro editor passa all\'EditorTeX', await until(() => win.evaluate(() => document.querySelector('#frames iframe:not(.off)').dataset.app === 'editortex')));
    const et = await editor(win, 'editortex');
    check('E6: e l\'EditorTeX mostra i file della cartella', await until(() => et.evaluate(() => typeof Files !== "undefined" && Files.state() && Files.state().files.some(f => f.rel === 'articolo.tex')), 15000));
    check('A2+: il titolo della finestra dice la cartella', (await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getTitle())).startsWith(path.basename(proj)));
    check('E6: lo stato della cartella non ha più il «file della finestra»', await win.evaluate(async () => { const s = await tavoloDesktop.folder.state(); return s && !('file' in s) && !('text' in s); }));
    await menuClick(app, 'closefolder');
    check('A2+: «Chiudi cartella» chiude la cartella anche nell\'EditorTeX', await until(() => et.evaluate(() => !Files.state())));
    check('A2+: nessun errore nella pagina con la cartella', !errors.length, errors);
    await app.close();
  } finally {
    rmSync(data3, { recursive: true, force: true }); rmSync(proj, { recursive: true, force: true });
  }
}

const bad = results.filter(r => !r[1]);
console.log(`\n${results.length - bad.length}/${results.length} OK`);
process.exit(bad.length ? 1 : 0);
