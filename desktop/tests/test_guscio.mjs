/* Prove del guscio (PIANO-COMPILAZIONE.md, fasi A1, A2 e A2+; PIANO-EDITORTEX.md, fase E0): Playwright avvia l'app vera con _electron.launch.
   Finestra e protocollo tavolo://, sicurezza, quattro editor, file che non si servono, link esterni, menu in italiano,
   lavoro salvato che resta tra un avvio e l'altro. Per lanciarle: cd desktop && npm test */
import { _electron as electron } from 'playwright';
import { mkdtempSync, rmSync, existsSync, readdirSync, readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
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

const DOC = String.raw`\documentclass{beamer}
\begin{document}
\begin{frame}{Dall'app}
  Ciao
\end{frame}
\end{document}
`;

const data = mkdtempSync(path.join(tmpdir(), 'tavolo-prove-'));
try {
  /* prima sessione come su un computer senza LaTeX: tutto come sul sito */
  let { app, win, errors } = await launch(data, { TAVOLO_PDFLATEX: 'none' });

  // --- finestra e protocollo ---
  check('A1: la finestra apre lo Studio da tavolo://app/', win.url() === 'tavolo://app/index.html', win.url());
  check('A1: titolo «Tavolo Studio»', (await win.title()) === 'Tavolo Studio', await win.title());
  check('A1: origine propria e sicura (come un sito)', await win.evaluate('location.origin + " " + isSecureContext') === 'tavolo://app true');
  check('A1: lo Studio si vede (schede e pagina iniziale)', await win.isVisible('.tab[data-app="editortex"]'));

  // --- sicurezza ---
  const prefs = await app.evaluate(({ BrowserWindow }) => { const p = BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences(); return { ci: p.contextIsolation, ni: p.nodeIntegration, sb: p.sandbox, ws: p.webSecurity }; });
  check('A1: contextIsolation, niente nodeIntegration, sandbox', prefs.ci === true && prefs.ni === false && prefs.sb === true && prefs.ws !== false, prefs);
  const seen = await win.evaluate(() => ({ require: typeof require, process: typeof process, keys: Object.keys(window.tavoloDesktop || {}) }));
  check('A1: il frontend non vede Node, solo window.tavoloDesktop (info, compile, folder, prefs)', seen.require === 'undefined' && seen.process === 'undefined' && seen.keys.sort().join() === 'compile,folder,info,prefs', seen);
  const info = await win.evaluate(() => window.tavoloDesktop.info());
  check('A1: tavoloDesktop.info() dice la versione del guscio', info.version === '0.1.0' && info.engine === null, info);

  // --- file che si servono e file che no ---
  const st = await win.evaluate(async () => {
    const s = async u => { try { return (await fetch(u)).status; } catch (e) { return 'errore'; } };
    return { index: await s('tavolo://app/index.html'), beamer: await s('tavolo://app/apps/beamer/js/17-compile.js?v=1'),
      git: await s('tavolo://app/.git/HEAD'), desk: await s('tavolo://app/desktop/main.js'), tests: await s('tavolo://app/apps/beamer/tests/test_ui.py'),
      readme: await s('tavolo://app/README.md'), up: await s('tavolo://app/%2e%2e/%2e%2e/etc/passwd'), up2: await s('tavolo://app/apps/..%2f..%2fREADME.md'),
      other: await s('tavolo://altro/index.html') };
  });
  check('A1: si servono i file del sito (con ?v=…)', st.index === 200 && st.beamer === 200, st);
  check('A1: non si servono .git, desktop/, prove, README', st.git === 404 && st.desk === 404 && st.tests === 404 && st.readme === 404, st);
  check('A1: niente uscite dalla cartella (.. anche codificato) né altri host', st.up === 404 && st.up2 === 404 && st.other !== 200, st);

  // --- i quattro editor, nei loro iframe della stessa origine ---
  await win.evaluate(d => { localStorage.setItem('bm-src', d); localStorage.setItem('bm-name', 'app.tex'); }, DOC);
  const ok4 = {};
  /* Beamer non ha più la scheda (PIANO-EDITORTEX.md, fase E0): si apre dal codice finché la fase E6 non lo toglie */
  for (const a of ['tikz', 'mathtex', 'tabletex', 'beamer']){
    if (a === 'beamer') await win.evaluate(() => TavoloStudio.show('beamer')); else await win.click(`.tab[data-app="${a}"]`);
    const f = await editor(win, a);
    ok4[a] = !!f && await f.evaluate('location.origin') === 'tavolo://app' && await f.isVisible('#app, body');
  }
  check('A1: i quattro editor si aprono, ciascuno nel suo iframe tavolo://app', Object.values(ok4).every(Boolean), ok4);
  // --- E0: nell'app la scheda EditorTeX apre l'editor, non la pagina di download del sito ---
  await win.click('.tab[data-app="editortex"]');
  const et = await editor(win, 'editortex');
  check('E0: nell\'app la scheda EditorTeX apre apps/editortex/ nel suo iframe', !!et && await et.evaluate('location.origin') === 'tavolo://app' && await et.isVisible('#app'));
  check('E0: e non mostra la pagina «Scarica la versione desktop»', !(await win.isVisible('#etx')) && await win.evaluate('TavoloStudio.desktop') === true);
  await win.evaluate(() => { location.hash = '#beamer'; }); await sleep(300);
  check('E0: nell\'app #beamer porta all\'EditorTeX', win.url().endsWith('#editortex') && await win.getAttribute('.tab[data-app="editortex"]', 'aria-selected') === 'true', win.url());
  await win.evaluate(() => TavoloStudio.show('beamer'));
  const bm = await editor(win, 'beamer');
  await bm.waitForFunction('typeof St!=="undefined" && St.doc && St.doc.frames.length===1', null, { timeout: 20000 });
  check('A1: Beamer legge il suo lavoro salvato', await bm.evaluate('St.src') === DOC);
  check('A1: dall\'iframe di Beamer il ponte dell\'app si trova nella cornice', await bm.evaluate('typeof parent.tavoloDesktop.info') === 'function');
  check('A2: senza LaTeX Beamer non vede un compilatore: tutto come sul sito', await bm.evaluate('Compiler.available()') === null && !(await bm.isVisible('#viewsw')) && await bm.evaluate('Compiler.reason()') === 'desktop-no-tex');
  check('A2: e lo dice con garbo (una volta)', /LaTeX non trovato/.test(await bm.innerText('#hint')), await bm.innerText('#hint'));
  check('A2: nel menu File c\'è «Compilatore LaTeX…»', await app.evaluate(({ Menu }) => !!Menu.getApplicationMenu().getMenuItemById('latex')));

  // --- menu in italiano ---
  const menu = await app.evaluate(({ Menu }) => Menu.getApplicationMenu().items.map(i => [i.label, i.submenu ? i.submenu.items.filter(x => x.type !== 'separator').map(x => x.label) : []]));
  const M = Object.fromEntries(menu);
  check('A1: menu File con Apri, Esporta, Presenta', ['Apri…', 'Esporta…', 'Presenta'].every(x => (M.File || []).includes(x)), menu);
  check('A1: menu Vista con Ricarica e Strumenti per sviluppatori', ['Ricarica', 'Strumenti per sviluppatori'].every(x => (M.Vista || []).includes(x)), menu);
  check('A1: niente Annulla nel menu (Ctrl+Z resta agli editor)', !JSON.stringify(menu).includes('Annulla'), menu);

  await menuClick(app, 'export');
  await bm.waitForSelector('#modal:not([hidden])', { timeout: 5000 }).catch(() => {});
  check('A1: File → Esporta apre «Esporta» dell\'editor attivo', await bm.isVisible('#modal') && await bm.innerText('#m-t') === 'Esporta');
  await bm.click('#m-x');

  await bm.evaluate(() => { window.__file = 0; document.getElementById('file').click = () => { window.__file++; }; });
  await menuClick(app, 'open'); await sleep(300);
  check('A1: File → Apri apre la scelta dei file dell\'editor attivo', await bm.evaluate('window.__file') === 1);

  await win.click('.tab[data-app="tikz"]'); await sleep(200);
  await menuClick(app, 'present');
  await bm.waitForSelector('#present:not([hidden])', { timeout: 8000 }).catch(() => {});
  check('A1: File → Presenta da un altro editor passa a Beamer e presenta', await bm.isVisible('#present') && await win.evaluate('document.querySelector(\'#frames iframe:not(.off)\').dataset.app') === 'beamer');
  await win.keyboard.press('Escape'); await sleep(300);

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
  const bm2 = await editor(win, 'beamer');
  check('A1: al secondo avvio lo Studio riapre l\'ultimo editor (Beamer)', !!bm2);
  check('A1: e il lavoro salvato c\'è ancora', bm2 && await bm2.evaluate('localStorage.getItem("bm-src")') === DOC && await win.evaluate('localStorage.getItem("bm-name")') === 'app.tex');
  check('A1: nessun errore al secondo avvio', !errors.length, errors);
  await app.close();
} finally {
  rmSync(data, { recursive: true, force: true });
}

// --- fase A2: con pdflatex vero, dentro l'app ---
const tex = createRequire(import.meta.url)(path.join(DESK, 'compile.js'));
const engine = await tex.find();
if (!engine) console.log('(pdflatex non c\'è: le prove della compilazione nell\'app si saltano)');
else {
  const data2 = mkdtempSync(path.join(tmpdir(), 'tavolo-prove-'));
  const down = mkdtempSync(path.join(tmpdir(), 'tavolo-scaricati-'));
  try {
    const { app, win, errors } = await launch(data2, { TAVOLO_DOWNLOADS: down });
    const info = await win.evaluate(() => window.tavoloDesktop.info());
    check('A2: tavoloDesktop.info() dice quale pdflatex', info.engine && info.engine.path === engine.path && info.engine.version === engine.version, info);
    await win.evaluate(d => { localStorage.setItem('bm-src', d); localStorage.setItem('bm-name', 'app.tex'); }, DOC);
    await win.evaluate(() => TavoloStudio.show('beamer'));
    const bm = await editor(win, 'beamer');
    await bm.waitForSelector('#viewsw:not([hidden])', { timeout: 20000 }).catch(() => {});
    check('A2: nell\'app con LaTeX compare l\'interruttore HTML · PDF', await bm.isVisible('#viewsw') && (await bm.getAttribute('#viewsw', 'title')).includes('pdfLaTeX'));
    await bm.click('#viewsw [data-view=pdf]');
    await bm.waitForSelector('#pdfslide canvas', { timeout: 120000 }).catch(() => {});
    const st = await bm.innerText('#st-msg');
    check('A2: la vista PDF compila il frame con il pdflatex del computer', await bm.isVisible('#pdfslide canvas') && /^PDF · compilato in \d+ ms/.test(st), st);
    const txt = await bm.evaluate(async () => { const r = PdfView.shown(); const pg = await r.pdf.getPage(r.start); return (await pg.getTextContent()).items.map(i => i.str).join(' '); });
    check('A2: nel PDF c\'è il frame vero', /Dall.app/.test(txt) && /Ciao/.test(txt), txt);
    check('A2: SyncTeX dall\'app: la riga «Ciao» ha il suo riquadro', (await bm.evaluate(() => PdfView.boxesOf(St.src.split('\n').indexOf('  Ciao') + 1).length)) >= 1);
    await bm.click('#b-export'); await bm.click('#ex-pdf');
    let pdf = null;
    for (let k = 0; k < 600 && !pdf; k++){ await sleep(100); const f = path.join(down, 'app.pdf'); if (existsSync(f) && readFileSync(f).length > 1000) pdf = readFileSync(f); }
    check('A2: Esporta → PDF compilato salva app.pdf', pdf && pdf.subarray(0, 5).toString() === '%PDF-', pdf && pdf.length);
    check('A2: nessun errore nella pagina con LaTeX', !errors.length, errors);
    await app.close();
  } finally {
    rmSync(data2, { recursive: true, force: true }); rmSync(down, { recursive: true, force: true });
  }
}

// --- fase A2+: la cartella di lavoro, come in Visual Studio Code ---
{
  const data3 = mkdtempSync(path.join(tmpdir(), 'tavolo-prove-'));
  const down = mkdtempSync(path.join(tmpdir(), 'tavolo-scaricati-'));
  const proj = mkdtempSync(path.join(tmpdir(), 'tavolo-progetto-'));
  const LEZ = String.raw`\documentclass{beamer}
\begin{document}
\begin{frame}{Dalla cartella}
  \includegraphics[width=1cm]{img/logo.png}
  Ciao
\end{frame}
\end{document}
`;
  mkdirSync(path.join(proj, 'img'));
  copyFileSync(path.join(DESK, '..', 'icons', 'icon-192.png'), path.join(proj, 'img', 'logo.png'));
  writeFileSync(path.join(proj, 'lezione.tex'), LEZ);
  writeFileSync(path.join(proj, 'articolo.tex'), '\\documentclass{article}\n\\begin{document}x\\end{document}\n');
  const disk = () => readFileSync(path.join(proj, 'lezione.tex'), 'utf8');
  const until = async (fn, ms = 8000) => { for (let t = 0; t < ms; t += 100){ try { if (await fn()) return true; } catch (e) {} await sleep(100); } return false; };
  try {
    let { app, win, errors } = await launch(data3, { TAVOLO_FOLDER_PICK: proj, TAVOLO_DOWNLOADS: down });
    await win.evaluate(d => { localStorage.setItem('bm-src', d); localStorage.setItem('ts-app', 'beamer'); }, DOC);
    check('A2+: nell\'app c\'è il pulsante della cartella', await win.isVisible('#s-folder'));
    check('A2+: menu File con «Apri cartella…», «Apri recenti», «Chiudi cartella»', await app.evaluate(({ Menu }) => ['folder', 'recent', 'closefolder', 'reveal'].every(id => !!Menu.getApplicationMenu().getMenuItemById(id))));
    /* da Beamer la cartella resta nella barra dello Studio (fino alla fase E6); dalle altre schede va all'EditorTeX */
    await win.evaluate(() => TavoloStudio.show('beamer'));
    await menuClick(app, 'folder');
    await win.waitForSelector('#side:not([hidden])', { timeout: 5000 }).catch(() => {});
    const items = await win.evaluate(() => [...document.querySelectorAll('#side-list .sd-f')].map(b => [b.dataset.rel, b.classList.contains('go')]));
    check('A2+: «Apri cartella» mostra a sinistra i file della cartella', await win.isVisible('#side') && items.some(x => x[0] === 'img/logo.png'), items);
    check('A2+: la presentazione si apre, l\'articolo per ora no', JSON.stringify(items.filter(x => x[0].endsWith('.tex'))) === JSON.stringify([['articolo.tex', false], ['lezione.tex', true]]), items);
    check('A2+: il titolo della finestra dice la cartella', (await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getTitle())).startsWith(path.basename(proj)));
    await win.click('#side-list [data-rel="lezione.tex"]');
    const bm = await editor(win, 'beamer');
    check('A2+: un clic sulla presentazione la apre in Beamer, con il testo del disco', await until(() => bm.evaluate(t => St.src === t && Cartella.rel() === 'lezione.tex', LEZ)), await bm.evaluate('St.src.slice(0,80)'));
    check('A2+: in Beamer si vede il nome del file e «salvato»', await bm.isVisible('#filechip') && (await bm.innerText('#filechip')).includes('lezione.tex') && (await bm.innerText('#filechip')).includes('salvato'));
    check('A2+: nella barra laterale il file aperto è evidenziato', await win.evaluate(() => document.querySelector('#side-list [aria-current="true"]')?.dataset.rel) === 'lezione.tex');
    await bm.evaluate(() => setSource(St.src.replace('Ciao', 'Ciao dall\'app'), { from: 'code' }));
    check('A2+: le modifiche si salvano da sole sul disco', await until(() => disk().includes('Ciao dall\'app')), disk());
    check('A2+: il lavoro del browser (bm-src) resta quello di prima', await win.evaluate(() => localStorage.getItem('bm-src')) === DOC);
    writeFileSync(path.join(proj, 'lezione.tex'), disk().replace('Ciao dall\'app', 'Cambiato fuori'));
    check('A2+: se il file cambia fuori da Tavolo, Beamer lo ricarica', await until(() => bm.evaluate(() => St.src.includes('Cambiato fuori'))), await bm.evaluate('St.src'));
    if (engine){
      await bm.waitForSelector('#viewsw:not([hidden])', { timeout: 20000 }).catch(() => {});
      await bm.click('#viewsw [data-view=pdf]');
      await bm.waitForSelector('#pdfslide canvas', { timeout: 120000 }).catch(() => {});
      check('A2+: la vista PDF compila nella cartella (l\'immagine viene da img/)', await bm.isVisible('#pdfslide canvas') && /^PDF · compilato/.test(await bm.innerText('#st-msg')), await bm.innerText('#st-msg'));
      const build = path.join(proj, '.tavolo', 'lezione', 'frame');
      check('A2+: i file di servizio sono in .tavolo/lezione/frame', existsSync(path.join(build, 'main.synctex.gz')) && existsSync(path.join(build, 'main.aux')), existsSync(build) && readdirSync(build));
      check('A2+: fuori da .tavolo la cartella ha solo i file di prima', readdirSync(proj).sort().join() === '.tavolo,articolo.tex,img,lezione.tex', readdirSync(proj));
      await bm.click('#b-export'); await bm.click('#ex-pdf');
      check('A2+: Esporta → PDF compilato lo salva accanto al .tex (lezione.pdf)', await until(() => existsSync(path.join(proj, 'lezione.pdf')) && readFileSync(path.join(proj, 'lezione.pdf')).subarray(0, 5).toString() === '%PDF-', 120000));
      check('A2+: e non passa dai download', readdirSync(down).length === 0, readdirSync(down));
      await bm.click('#viewsw [data-view=html]');
    }
    check('A2+: nessun errore nella pagina con la cartella', !errors.length, errors);
    await app.close();

    // si riapre l'app: tornano la cartella e il file
    ({ app, win, errors } = await launch(data3, { TAVOLO_DOWNLOADS: down }));
    await win.waitForSelector('#side:not([hidden])', { timeout: 8000 }).catch(() => {});
    const bm2 = await editor(win, 'beamer');
    check('A2+: riaprendo l\'app tornano la cartella e il file', await win.isVisible('#side') && await until(() => bm2.evaluate(() => Cartella.rel() === 'lezione.tex' && St.src.includes('Cambiato fuori'))));
    // un esempio non scrive sul file: si torna al lavoro del browser
    const before = disk();
    await bm2.click('#b-ex'); await bm2.click('.exlist .ex >> nth=0');
    await sleep(1500);
    check('A2+: aprire un esempio lascia il file com\'è sul disco', disk() === before && await bm2.evaluate(() => Cartella.rel()) === null && !(await bm2.isVisible('#filechip')));
    check('A2+: e nella barra laterale nessun file è più aperto', await until(() => win.evaluate(() => !document.querySelector('#side-list [aria-current="true"]'))));
    await win.click('#side-close');
    check('A2+: «Chiudi cartella» toglie la barra laterale', await until(() => win.evaluate(() => document.getElementById('side').hidden)));
    check('A2+: nessun errore nella pagina dopo il riavvio', !errors.length, errors);
    await app.close();
  } finally {
    rmSync(data3, { recursive: true, force: true }); rmSync(down, { recursive: true, force: true }); rmSync(proj, { recursive: true, force: true });
  }
}

const bad = results.filter(r => !r[1]);
console.log(`\n${results.length - bad.length}/${results.length} OK`);
process.exit(bad.length ? 1 : 0);
