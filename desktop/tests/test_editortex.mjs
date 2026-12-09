/* Prove di Tavolo EditorTeX nell'app vera (PIANO-EDITORTEX.md, fase E1): Playwright avvia l'app con _electron.launch
   su una cartella di prova creata qui. Cartella e barra dei file, Monaco (lingua LaTeX, tema, italiano), schede,
   salvataggio automatico e Cmd+S, Annulla per file, cambiamenti esterni, nuovo file e cartella, rinomina, elimina (nel
   cestino, con conferma), Impostazioni, file da compilare, barra delle attività, divisori, riapertura. cd desktop && npm test */
import { _electron as electron } from 'playwright';
import { mkdtempSync, rmSync, existsSync, readdirSync, readFileSync, writeFileSync, mkdirSync, unlinkSync } from 'node:fs';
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
const until = async (fn, ms = 8000) => { for (let t = 0; t < ms; t += 100){ try { if (await fn()) return true; } catch (e) {} await sleep(100); } return false; };
const menuClick = (app, id) => app.evaluate(({ Menu }, id) => Menu.getApplicationMenu().getMenuItemById(id).click(), id);

async function launch(userData, env = {}){
  const app = await electron.launch({ args: [DESK], env: { ...process.env, TAVOLO_USERDATA: userData, TAVOLO_PDFLATEX: 'none', ...env } });
  const win = await app.firstWindow();
  const errors = [];
  win.on('pageerror', e => errors.push(String(e)));
  win.on('console', m => { if (m.type() === 'error' && !/Failed to load resource.*404/.test(m.text())) errors.push('console: ' + m.text()); });
  await win.waitForLoadState('load');
  return { app, win, errors };
}
/* l'iframe dell'EditorTeX, quando Monaco e la cartella sono pronti */
async function etx(win){
  for (let k = 0; k < 300; k++){
    const f = win.frames().find(x => x.url().includes('/apps/editortex/'));
    if (f){ try { if (await f.evaluate('!!(window.EditorTeX && EditorTeX.ready)')) return f; } catch (e) {} }
    await sleep(100);
  }
  return null;
}

const LEZ = String.raw`\documentclass{article}
% il documento principale
\begin{document}
\section{Il moto}
La legge oraria è $s = \tfrac12 a t^2$.
\begin{equation}
  v = a t
\end{equation}
\input{cap/uno}
\end{document}
`;
const UNO = '\\subsection{Uno}\nTesto del capitolo.\n';

const data = mkdtempSync(path.join(tmpdir(), 'tavolo-prove-et-'));
const proj = mkdtempSync(path.join(tmpdir(), 'tavolo-progetto-et-'));
const trash = mkdtempSync(path.join(tmpdir(), 'tavolo-cestino-et-'));
mkdirSync(path.join(proj, 'cap')); mkdirSync(path.join(proj, 'img')); mkdirSync(path.join(proj, '.tavolo'));
writeFileSync(path.join(proj, 'lezione.tex'), LEZ);
writeFileSync(path.join(proj, 'cap', 'uno.tex'), UNO);
writeFileSync(path.join(proj, 'main.bib'), '@book{k, title={T}}\n');
writeFileSync(path.join(proj, 'img', 'logo.png'), 'non è davvero un png');
writeFileSync(path.join(proj, '.tavolo', 'lezione.log'), 'x');
const disk = rel => readFileSync(path.join(proj, rel), 'utf8');
const ENV = { TAVOLO_FOLDER_PICK: proj, TAVOLO_TRASH: trash };

try {
  let { app, win, errors } = await launch(data, ENV);

  // --- la cartella: dal menu si apre nell'EditorTeX ---
  check('E1: menu File con Apri cartella, Apri recenti, Nuovo file, Salva, Compila', await app.evaluate(({ Menu }) => ['folder', 'recent', 'newfile', 'newdir', 'save', 'compile'].every(id => !!Menu.getApplicationMenu().getMenuItemById(id))));
  const acc = await app.evaluate(({ Menu }) => ['save', 'compile', 'newfile', 'preferences'].map(id => Menu.getApplicationMenu().getMenuItemById(id)?.accelerator));
  check('E1: scorciatoie Cmd/Ctrl+S, Cmd/Ctrl+Invio, Cmd/Ctrl+N, Cmd/Ctrl+, (Preferenze…)', JSON.stringify(acc) === JSON.stringify(['CmdOrCtrl+S', 'CmdOrCtrl+Enter', 'CmdOrCtrl+N', 'CmdOrCtrl+,']), acc);
  await menuClick(app, 'folder');
  let f = await etx(win);
  check('E1: «Apri cartella…» porta alla scheda EditorTeX, con Monaco pronto', !!f && await win.getAttribute('.tab[data-app="editortex"]', 'aria-selected') === 'true');
  check('E1: la cartella sta nell\'EditorTeX: la cornice dello Studio non ha la sua barra (fase E6)', await win.evaluate(() => !document.getElementById('side') && !document.getElementById('s-folder')));
  await until(() => f.evaluate(() => !!document.querySelector('.ti[data-rel="lezione.tex"]')));
  const items = await f.evaluate(() => [...document.querySelectorAll('#tree .ti')].map(e => e.dataset.rel));
  check('E1: la barra dei file mostra cartelle e file (prima le cartelle), senza .tavolo', JSON.stringify(items) === JSON.stringify(['cap', 'cap/uno.tex', 'img', 'img/logo.png', 'lezione.tex', 'main.bib']), items);
  check('E1: il nome della cartella in alto', (await f.innerText('#f-name')) === path.basename(proj));

  // --- Monaco: apri un file ---
  await f.click('.ti[data-rel="lezione.tex"]');
  await until(() => f.evaluate(() => Editor.current() === 'lezione.tex'));
  const m = await f.evaluate(() => { const ed = Editor.editor(); const mo = ed.getModel(); return { lang: mo.getLanguageId(), text: mo.getValue(), minimap: ed.getOption(monaco.editor.EditorOption.minimap).enabled, tabs: [...document.querySelectorAll('#tabs .tab')].map(t => t.dataset.rel) }; });
  check('E1: un clic sul file lo apre in Monaco, con la sua scheda', m.text === LEZ && JSON.stringify(m.tabs) === '["lezione.tex"]', m);
  check('E1: lingua LaTeX, minimappa spenta', m.lang === 'latex' && m.minimap === false, m);
  const tok = await f.evaluate(() => monaco.editor.tokenize('\\section{Il} $s=\\frac12$ % nota\n\\begin{equation}\n  v = a t\n\\end{equation}', 'latex').map(l => l.map(t => t.type)));
  const flat = tok.flat();
  check('E1: i colori della lingua: comandi, sezioni, formule, ambienti, commenti',
    flat.includes('keyword.section.latex') && flat.includes('keyword.math.latex') && flat.includes('string.math.delim.latex') && flat.includes('type.latex') && flat.includes('comment.latex')
    && tok[2].includes('string.math.latex'), tok);
  check('E1: il tema di Tavolo (chiaro)', await f.evaluate(() => document.querySelector('.monaco-editor').classList.contains('vs') && getComputedStyle(document.querySelector('.monaco-editor .view-lines')).fontFamily.includes('JetBrains Mono')));
  const br = await f.evaluate(() => [...new Set([...document.querySelectorAll('.view-lines span span')].filter(e => /^[{}]+$/.test(e.textContent)).map(e => getComputedStyle(e).color))]);
  check('E1: le parentesi graffe tutte dello stesso grigio di Tavolo', br.length === 1 && br[0] === 'rgb(154, 163, 181)', br);
  await win.click('#s-theme'); await sleep(300);
  check('E1: il tema scuro dello Studio vale anche per Monaco', await f.evaluate(() => document.querySelector('.monaco-editor').classList.contains('vs-dark')));
  await win.click('#s-theme'); await sleep(200);
  await f.evaluate(() => Editor.editor().trigger('prova', 'actions.find')); await sleep(300);
  const findLbl = await f.evaluate(() => { const i = document.querySelector('.find-widget textarea, .find-widget input'); return i && (i.getAttribute('aria-label') || i.placeholder); });
  check('E1: ricerca e sostituzione di Monaco, in italiano', /Trova/.test(findLbl || ''), findLbl);
  await f.evaluate(() => Editor.editor().trigger('prova', 'closeFindWidget'));

  // --- scrivere: segno «modificato», salvataggio automatico ---
  await f.evaluate(() => { const ed = Editor.editor(); ed.setPosition({ lineNumber: 5, column: 1 }); ed.focus(); });
  await win.keyboard.type('Ecco: ');
  check('E1: la scheda segna «modificato» subito', await f.evaluate(() => document.querySelector('#tabs .tab').classList.contains('dirty')));
  check('E1: il testo si salva da solo sul disco poco dopo', await until(() => disk('lezione.tex').includes('Ecco: La legge oraria'), 4000), disk('lezione.tex').split('\n')[4]);
  check('E1: e il segno «modificato» se ne va', await until(() => f.evaluate(() => !document.querySelector('#tabs .tab.dirty'))));
  /* Cmd+S (Salva nel menu): subito, senza aspettare */
  await f.evaluate(() => Editor.editor().executeEdits('prova', [{ range: new monaco.Range(4, 1, 4, 1), text: '% salvato subito\n' }]));
  await menuClick(app, 'save');
  check('E1: Salva (Cmd+S) scrive subito', await until(() => disk('lezione.tex').includes('% salvato subito'), 500), disk('lezione.tex').slice(0, 120));

  // --- appunti: Copia e Incolla dell'app arrivano a Monaco dentro l'iframe dello Studio ---
  /* usano gli appunti veri del computer: la prova si fa solo se la si chiede (TAVOLO_APPUNTI=1), e rimette il testo di prima */
  if (process.env.TAVOLO_APPUNTI === '1'){
    const before = await app.evaluate(({ clipboard }) => clipboard.readText());
    try {
      const wc = fn => app.evaluate(({ BrowserWindow }, fn) => BrowserWindow.getAllWindows()[0].webContents[fn](), fn);
      await f.evaluate(() => { const ed = Editor.editor(); ed.setSelection(new monaco.Range(5, 10, 5, 17)); ed.focus(); });   /* «Il moto» */
      await wc('copy'); await sleep(300);
      check('E1: Copia (come dal menu Modifica) copia la selezione di Monaco', await app.evaluate(({ clipboard }) => clipboard.readText()) === 'Il moto', await app.evaluate(({ clipboard }) => clipboard.readText()));
      await app.evaluate(({ clipboard }) => clipboard.writeText('dagli appunti '));
      await f.evaluate(() => { const ed = Editor.editor(); ed.setPosition({ lineNumber: 3, column: 1 }); ed.focus(); });
      await wc('paste');
      check('E1: Incolla (come dal menu Modifica) incolla in Monaco', await until(() => f.evaluate(() => Editor.text('lezione.tex').split('\n')[2] === 'dagli appunti \\begin{document}'), 3000), await f.evaluate(() => Editor.text('lezione.tex').split('\n')[2]));
      await f.evaluate(() => { const mo = Editor.editor().getModel(); mo.pushEditOperations([], [{ range: new monaco.Range(3, 1, 3, 15), text: '' }], () => null); });
      await menuClick(app, 'save');
    } finally { await app.evaluate(({ clipboard }, t) => clipboard.writeText(t), before); }
  } else console.log('(appunti: prova saltata, per non toccare gli appunti del computer; TAVOLO_APPUNTI=1 per farla)');

  // --- due file, Annulla per file, il file da compilare ---
  check('E1: il documento aperto si compila lui: «Compila»', (await f.innerText('#c-label')) === 'Compila' && !(await f.isDisabled('#c-compile')));
  await f.click('.ti[data-rel="cap/uno.tex"]');
  await until(() => f.evaluate(() => Editor.current() === 'cap/uno.tex'));
  check('E1: la seconda scheda accanto alla prima', JSON.stringify(await f.evaluate(() => [...document.querySelectorAll('#tabs .tab')].map(t => t.dataset.rel))) === '["lezione.tex","cap/uno.tex"]');
  check('E1: un capitolo senza \\documentclass compila il documento: «Compila lezione.tex»', (await f.innerText('#c-label')) === 'Compila lezione.tex', await f.innerText('#c-label'));
  await menuClick(app, 'compile');
  check('E2: Compila senza LaTeX nel computer: lo dice, con il consiglio di come installarlo', await until(() => f.evaluate(() => /pdflatex non trovato/.test(document.getElementById('pdf-msg').textContent) && /MiKTeX|MacTeX/.test(document.getElementById('pdf-msg').textContent) && Messages.errors() === 1), 5000),
    await f.evaluate(() => document.getElementById('pdf-msg').textContent));
  await f.evaluate(() => { const ed = Editor.editor(); ed.setPosition({ lineNumber: 2, column: 1 }); ed.focus(); });
  await win.keyboard.type('Nuova riga. ');
  await f.evaluate(() => { for (let k = 0; k < 12; k++) Editor.editor().trigger('prova', 'undo'); });   /* Monaco annulla una parola alla volta; non va oltre l'apertura del file */
  const und = await f.evaluate(() => [Editor.text('cap/uno.tex'), Editor.text('lezione.tex')]);
  check('E1: Annulla vale per il file aperto e non tocca l\'altro', und[0] === UNO && und[1].includes('Ecco: La legge oraria') && und[1].includes('% salvato subito'), und);

  // --- cambiamenti fuori da Tavolo ---
  await f.click('#tabs .tab[data-rel="lezione.tex"]');
  await f.evaluate(() => { Editor.editor().setPosition({ lineNumber: 9, column: 3 }); });
  writeFileSync(path.join(proj, 'lezione.tex'), disk('lezione.tex').replace('\\section{Il moto}', '\\section{Il moto rettilineo}'));
  check('E1: se il file cambia fuori da Tavolo, Monaco lo ricarica', await until(() => f.evaluate(() => Editor.text('lezione.tex').includes('Il moto rettilineo'))));
  const pos = await f.evaluate(() => Editor.editor().getPosition());
  check('E1: e cambia solo il tratto diverso: il cursore resta dov\'era', pos.lineNumber === 9 && pos.column === 3, pos);
  check('E1: niente segno «modificato» per un cambiamento esterno', await f.evaluate(() => !document.querySelector('#tabs .tab.dirty')));
  unlinkSync(path.join(proj, 'cap', 'uno.tex'));
  check('E1: un file aperto eliminato fuori da Tavolo: la scheda lo segna', await until(() => f.evaluate(() => document.querySelector('#tabs .tab[data-rel="cap/uno.tex"]')?.classList.contains('gone'))));
  writeFileSync(path.join(proj, 'cap', 'uno.tex'), UNO);
  check('E1: e se torna, torna normale', await until(() => f.evaluate(() => !document.querySelector('#tabs .tab.gone'))));

  // --- nuovo file, nuova cartella, rinomina, elimina ---
  await menuClick(app, 'newfile');
  check('E1: Nuovo file (Cmd/Ctrl+N) apre il campo del nome nella barra dei file', await until(() => f.evaluate(() => document.activeElement && document.activeElement.id === 'ti-input'), 3000));
  await win.keyboard.type('capitolo2'); await win.keyboard.press('Enter');
  check('E1: senza estensione diventa .tex, nella cartella del file aperto, e si apre', await until(() => existsSync(path.join(proj, 'capitolo2.tex')) && f.evaluate(() => Editor.current() === 'capitolo2.tex')));
  await f.click('#f-newfile'); await win.keyboard.type('lezione.tex'); await win.keyboard.press('Enter');
  check('E1: un nome che c\'è già non sovrascrive: lo dice e il campo resta', await until(() => f.evaluate(() => document.querySelector('.ti.new.err') !== null), 3000) && disk('lezione.tex').includes('Il moto rettilineo'));
  await win.keyboard.press('Escape');
  await f.click('#f-newfile'); await win.keyboard.type('virus.exe'); await win.keyboard.press('Enter');
  check('E1: si creano solo file di testo', await until(() => f.evaluate(() => document.querySelector('.ti.new.err') !== null), 3000) && !existsSync(path.join(proj, 'virus.exe')));
  await win.keyboard.press('Escape');
  await f.click('.ti[data-rel="cap"]');   /* la cartella selezionata: il nuovo va lì dentro */
  await f.click('#f-newdir'); await win.keyboard.type('figure'); await win.keyboard.press('Enter');
  check('E1: nuova cartella dentro quella selezionata', await until(() => existsSync(path.join(proj, 'cap', 'figure')) && f.evaluate(() => !!document.querySelector('.ti[data-rel="cap/figure"]'))));
  /* rinomina dal menu contestuale: è quello del sistema; TAVOLO_MENU_PICK (nel processo principale) sceglie la voce */
  const pick = label => app.evaluate((x, l) => { process.env.TAVOLO_MENU_PICK = l; }, label);
  await pick('Rinomina…');
  await f.click('.ti[data-rel="capitolo2.tex"]', { button: 'right' });
  check('E1: menu contestuale con Rinomina ed Elimina', await f.evaluate(() => { const t = EditorTeX.lastMenu || []; return t.includes('Rinomina…') && t.includes('Elimina…') && t.includes('Nuovo file qui'); }));
  await win.keyboard.type('secondo'); await win.keyboard.press('Enter');   /* il nome senza l'estensione è già selezionato */
  check('E1: rinomina: il file sul disco e la sua scheda', await until(() => existsSync(path.join(proj, 'secondo.tex')) && !existsSync(path.join(proj, 'capitolo2.tex')) && f.evaluate(() => !!document.querySelector('#tabs .tab[data-rel="secondo.tex"]'))));
  /* F2 dalla tastiera, su una cartella */
  await f.click('.ti[data-rel="cap/figure"]'); await win.keyboard.press('F2');
  await win.keyboard.press('Meta+a').catch(() => {}); await win.keyboard.type('disegni'); await win.keyboard.press('Enter');
  check('E1: F2 rinomina anche le cartelle', await until(() => existsSync(path.join(proj, 'cap', 'disegni')) && !existsSync(path.join(proj, 'cap', 'figure'))));
  /* elimina: la conferma del sistema (qui finta), poi nel cestino */
  await app.evaluate(({ dialog }) => { globalThis.__ask = []; dialog.showMessageBox = async (w, o) => { globalThis.__ask.push((o || w).message); return { response: 0 }; }; });
  await pick('Elimina…');
  await f.click('.ti[data-rel="secondo.tex"]', { button: 'right' });
  await sleep(500);
  check('E1: «Annulla» nella conferma lascia il file', existsSync(path.join(proj, 'secondo.tex')) && (await app.evaluate(() => globalThis.__ask))[0] === 'Eliminare «secondo.tex»?', await app.evaluate(() => globalThis.__ask));
  await app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 1 }); });
  await f.click('.ti[data-rel="secondo.tex"]'); await f.focus('#tree'); await win.keyboard.press('Delete');
  check('E1: Elimina (anche col tasto Canc) lo manda nel cestino e chiude la scheda', await until(() => !existsSync(path.join(proj, 'secondo.tex')) && readdirSync(trash).some(n => n.endsWith('secondo.tex')) && f.evaluate(() => !document.querySelector('#tabs .tab[data-rel="secondo.tex"]'))));

  // --- sicurezza: dal frontend non si scrive fuori dalla cartella né file non aperti ---
  const sec = await f.evaluate(async () => { const r = []; for (const fn of [() => D.folder.create('../fuori.tex'), () => D.folder.save('main.bib', 'x'), () => D.folder.read('img/logo.png'), () => D.folder.rename('lezione.tex', '../via.tex'), () => D.folder.remove('../')]) { try { await fn(); r.push('ok'); } catch (e) { r.push('no'); } } return r; });
  check('E1: dal frontend niente file fuori dalla cartella, niente scritture su file non aperti, niente binari', sec.every(x => x === 'no') && disk('main.bib').startsWith('@book'), sec);

  // --- barra delle attività ---
  const act = await f.evaluate(() => [...document.querySelectorAll('#act .ab')].map(b => [b.id, b.getAttribute('aria-label')]));
  check('E1: barra delle attività con le sole icone, ciascuna col suo nome accessibile',
    JSON.stringify(act.map(a => a[0])) === JSON.stringify(['a-files', 'a-outline', 'a-tikz', 'a-mathtex', 'a-tabletex', 'a-settings']) && act.every(a => a[1]) && await f.evaluate(() => [...document.querySelectorAll('#act .ab')].every(b => !b.textContent.trim())), act);
  await f.click('#a-files');
  check('E1: un clic su File chiude il pannello, un altro lo riapre', await f.evaluate(() => getComputedStyle(document.getElementById('side')).display === 'none') && (await f.click('#a-files'), await f.isVisible('#tree')));
  await f.click('#a-outline');
  check('E1: Struttura apre il suo pannello', await f.isVisible('#p-outline') && !(await f.isVisible('#tree')));
  await f.click('#a-files');

  // --- divisori ---
  const sb = await f.locator('#split-side').boundingBox();
  const w0 = (await f.locator('#side').boundingBox()).width;
  await win.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2); await win.mouse.down();
  await win.mouse.move(sb.x + 80, sb.y + sb.height / 2, { steps: 5 }); await win.mouse.up();
  const w1 = (await f.locator('#side').boundingBox()).width;
  check('E1: il divisore allarga il pannello dei file', Math.abs(w1 - w0 - 80) < 6, [w0, w1]);

  // --- Impostazioni ---
  await menuClick(app, 'preferences');
  check('E1: Preferenze… (Cmd/Ctrl+,) apre le Impostazioni nell\'EditorTeX', await until(() => f.evaluate(() => document.getElementById('settings').open), 3000));
  check('E1: all\'inizio pdfLaTeX e compilazione automatica spenta', await f.inputValue('#set-engine') === 'pdflatex' && !(await f.isChecked('#set-auto')));
  await f.selectOption('#set-engine', 'xelatex'); await f.check('#set-auto');
  const conf = () => { try { return JSON.parse(readFileSync(path.join(data, 'impostazioni.json'), 'utf8')).editortex; } catch (e) { return null; } };
  check('E1: le scelte si salvano nelle impostazioni dell\'app', await until(() => { const c = conf(); return c && c.engine === 'xelatex' && c.autoCompile === true; }, 3000), conf());
  await f.click('#set-ok');
  check('E1: «Fatto» chiude le Impostazioni', await f.evaluate(() => !document.getElementById('settings').open));
  await f.click('#a-settings');
  check('E1: anche l\'icona ⚙ apre le Impostazioni', await f.evaluate(() => document.getElementById('settings').open));
  await win.keyboard.press('Escape');

  check('E1: nessun errore nella pagina', !errors.length, errors);
  await app.close();

  // --- si riapre l'app: cartella, schede, misure, impostazioni ---
  ({ app, win, errors } = await launch(data, ENV));
  f = await etx(win);
  check('E1: riaprendo l\'app torna l\'EditorTeX con la cartella', !!f && await until(() => f.evaluate(() => Files.state() && Files.state().dir.endsWith(document.getElementById('f-name').textContent))));
  check('E1: e le schede che erano aperte', await until(() => f.evaluate(() => JSON.stringify(Editor.tabs().map(t => t.rel)) === '["lezione.tex","cap/uno.tex"]')), await f.evaluate(() => Editor.tabs().map(t => t.rel)));
  check('E1: le misure dei pannelli restano', Math.abs((await f.locator('#side').boundingBox()).width - w1) < 3);
  await f.click('#a-settings');
  check('E1: le impostazioni restano (valgono per tutte le cartelle)', await f.inputValue('#set-engine') === 'xelatex' && await f.isChecked('#set-auto'));
  await win.keyboard.press('Escape');
  await f.click('#f-close');
  check('E1: «Chiudi la cartella» chiude anche le schede', await until(() => f.evaluate(() => !Files.state() && !Editor.tabs().length && !document.getElementById('nofolder').hidden)));
  check('E1: nessun errore dopo il riavvio', !errors.length, errors);
  await app.close();
} finally {
  for (const d of [data, proj, trash]) rmSync(d, { recursive: true, force: true });
}

const bad = results.filter(r => !r[1]);
console.log(`\n${results.length - bad.length}/${results.length} OK`);
process.exit(bad.length ? 1 : 0);
