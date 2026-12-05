/* Prove della fase E2 di Tavolo EditorTeX nell'app vera (PIANO-EDITORTEX.md): Compila e Cmd/Ctrl+Invio, il PDF a
   destra con pdf.js (pagine, zoom, pagina corrente, stesso punto dopo la ricompilazione, il vecchio finché il nuovo non
   è pronto), errori e avvisi con file e riga (pannello e segni nel margine), il PDF accanto al .tex e «Apri il PDF»,
   la compilazione automatica, il motore delle Impostazioni. Servono pdflatex (e bibtex) nel computer: senza, si salta.
   cd desktop && node tests/test_editortex_e2.mjs */
import { _electron as electron } from 'playwright';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync, existsSync, readFileSync, writeFileSync, mkdirSync, statSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const DESK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
function check(name, ok, detail = ''){
  results.push([name, !!ok]);
  console.log((ok ? 'OK   ' : 'FAIL ') + name + (ok ? '' : '  → ' + JSON.stringify(detail).slice(0, 700)));
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 8000) => { for (let t = 0; t < ms; t += 100){ try { if (await fn()) return true; } catch (e) {} await sleep(100); } return false; };
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';

const eng = process.env.TAVOLO_PDFLATEX === 'none' ? null : await require('../compile.js').find();
if (!eng){ console.log('(pdflatex non trovato: prove della fase E2 saltate)\n\n0/0 OK'); process.exit(0); }

const LEZ = String.raw`\documentclass{article}
\begin{document}
\tableofcontents
\newpage
\section{Il moto}\label{s:moto}
Vedi la sezione~\ref{s:uno} e il libro~\cite{knuth}.
\newpage
\include{cap/uno}
\bibliographystyle{plain}
\bibliography{refs}
\end{document}
`;
const UNO = '\\section{Uno}\\label{s:uno}\nTesto del capitolo.\n';

const data = mkdtempSync(path.join(tmpdir(), 'tavolo-prove-e2-'));
const proj = realpathSync(mkdtempSync(path.join(tmpdir(), 'tavolo-progetto-e2-')));
mkdirSync(path.join(proj, 'cap'));
writeFileSync(path.join(proj, 'lezione.tex'), LEZ);
writeFileSync(path.join(proj, 'cap', 'uno.tex'), UNO);
writeFileSync(path.join(proj, 'refs.bib'), '@book{knuth, author={Donald Knuth}, title={The {\\TeX}book}, year={1984}, publisher={Addison-Wesley}}\n');
const disk = rel => readFileSync(path.join(proj, rel), 'utf8');

async function etx(win){
  for (let k = 0; k < 300; k++){
    const f = win.frames().find(x => x.url().includes('/apps/editortex/'));
    if (f){ try { if (await f.evaluate('!!(window.EditorTeX && EditorTeX.ready)')) return f; } catch (e) {} }
    await sleep(100);
  }
  return null;
}

try {
  const env = { ...process.env, TAVOLO_USERDATA: data, TAVOLO_FOLDER_PICK: proj, TAVOLO_NOOPEN: '1' };
  delete env.TAVOLO_PDFLATEX;
  const app = await electron.launch({ args: [DESK], env });
  const win = await app.firstWindow();
  const errors = [];
  win.on('pageerror', e => errors.push(String(e)));
  win.on('console', m => { if (m.type() === 'error' && !/Failed to load resource.*404/.test(m.text())) errors.push('console: ' + m.text()); });
  await win.waitForLoadState('load');
  await app.evaluate(({ Menu }) => Menu.getApplicationMenu().getMenuItemById('folder').click());
  const f = await etx(win);
  await until(() => f.evaluate(() => !!Files.state()));
  await f.click('.ti[data-rel="lezione.tex"]');
  await until(() => f.evaluate(() => Editor.current() === 'lezione.tex'));

  // --- Compila con Cmd/Ctrl+Invio dal codice ---
  await f.evaluate(() => Editor.editor().focus());
  await win.keyboard.press(`${MOD}+Enter`);
  check('E2: Cmd/Ctrl+Invio nel codice compila: «in compilazione…» accanto al tasto', await until(() => f.isVisible('#c-state'), 3000));
  check('E2: il PDF a destra con tutte le pagine (indice, sezione, capitolo incluso, bibliografia)', await until(() => f.evaluate(() => Pdf.pages() === 4 && document.querySelectorAll('#pdf .pg').length === 4), 60000), await f.evaluate(() => [Pdf.pages(), document.getElementById('st-msg').textContent]));
  check('E2: le pagine che si vedono sono disegnate (canvas)', await until(() => f.evaluate(() => { const c = document.querySelector('#pdf .pg canvas'); return c && c.width > 100; }), 5000));
  check('E2: «in compilazione…» se ne va alla fine', await until(() => f.evaluate(() => document.getElementById('c-state').hidden), 3000));
  const st = await f.innerText('#st-msg');
  check('E2: nella barra di stato: compilato, quanti passaggi (con BibTeX), dove sta il PDF', /^Compilato in .* · \d passaggi \(pdflatex, bibtex\).* · salvato lezione\.pdf$/.test(st), st);
  check('E2: indice, riferimenti e bibliografia risolti: nessun errore né avviso', await f.evaluate(() => Messages.errors() === 0 && Messages.warnings() === 0), await f.evaluate(() => Messages.items()));
  check('E2: il PDF accanto al .tex principale', existsSync(path.join(proj, 'lezione.pdf')) && readFileSync(path.join(proj, 'lezione.pdf')).subarray(0, 5).toString() === '%PDF-');
  check('E2: la pagina corrente in alto («1 / 4»)', (await f.innerText('#p-page')) === '1 / 4', await f.innerText('#p-page'));

  // --- zoom e pagina corrente ---
  check('E2: all\'inizio lo zoom segue la larghezza del pannello', (await f.innerText('#p-zoom')) === 'Larghezza' && await f.getAttribute('#p-fit', 'aria-pressed') === 'true');
  const w0 = await f.evaluate(() => document.querySelector('#pdf .pg').offsetWidth);
  await f.click('#p-zoom');
  const w1 = await f.evaluate(() => document.querySelector('#pdf .pg').offsetWidth);
  /* la larghezza della pagina in punti: 595 per A4 (MiKTeX), 612 per Letter (TeX Live senza configurazione) */
  const PW = Math.abs(w1 - 595) < 3 ? 595 : 612;
  check('E2: un clic sullo zoom: 100% (la pagina larga quanto i suoi punti)', (await f.innerText('#p-zoom')) === '100%' && Math.abs(w1 - PW) < 3 && w0 !== w1, [w0, w1]);
  await f.click('#p-in');
  check('E2: Ingrandisci', (await f.innerText('#p-zoom')) === '110%' && await f.evaluate(pw => Math.abs(document.querySelector('#pdf .pg').offsetWidth - pw * 1.1) < 3, PW));
  await f.click('#p-out'); await f.click('#p-out');
  check('E2: Rimpicciolisci', (await f.innerText('#p-zoom')) === '90%', await f.innerText('#p-zoom'));
  await f.evaluate(() => { const p = document.querySelectorAll('#pdf .pg')[1]; document.getElementById('pdf').scrollTop = p.offsetTop + p.offsetHeight * 0.3; });
  check('E2: scorrendo, la pagina corrente cambia («2 / 4»)', await until(() => f.evaluate(() => document.getElementById('p-page').textContent === '2 / 4'), 2000), await f.innerText('#p-page'));
  const pos0 = await f.evaluate(() => Pdf.where());

  // --- una modifica e si ricompila: si resta nello stesso punto, il vecchio PDF resta finché il nuovo non è pronto ---
  await f.evaluate(() => { const ed = Editor.editor(); ed.setPosition({ lineNumber: 6, column: 1 }); ed.trigger('prova', 'type', { text: 'Il moto rettilineo. ' }); });
  const old = await f.evaluate(() => { window.__oldPages = document.querySelector('#pdf .pages'); return Pdf.shown(); });
  await f.click('#c-compile');
  const during = await f.evaluate(() => ({ busy: Compile.busy(), state: !document.getElementById('c-state').hidden, same: document.querySelector('#pdf .pages') === window.__oldPages, pages: Pdf.pages() }));
  check('E2: durante la compilazione il PDF vecchio resta, con «in compilazione…»', during.busy && during.state && during.same && during.pages === 4, during);
  check('E2: arriva il PDF nuovo', await until(() => f.evaluate(o => Pdf.shown() !== o, old), 60000));
  const pos1 = await f.evaluate(() => Pdf.where());
  check('E2: dopo la ricompilazione si resta nello stesso punto (pagina e posizione)', pos1.page === pos0.page && Math.abs(pos1.frac - pos0.frac) < 0.02 && (await f.innerText('#p-zoom')) === '90%', [pos0, pos1]);
  check('E2: prima di compilare il testo si salva', disk('lezione.tex').includes('Il moto rettilineo.'));

  // --- un errore nel file incluso ---
  await f.click('.ti[data-rel="cap/uno.tex"]');
  await until(() => f.evaluate(() => Editor.current() === 'cap/uno.tex'));
  check('E2: dal capitolo il tasto compila il documento: «Compila lezione.tex»', (await f.innerText('#c-label')) === 'Compila lezione.tex');
  await f.evaluate(() => { const ed = Editor.editor(); ed.setPosition({ lineNumber: 2, column: 1 }); ed.trigger('prova', 'type', { text: 'Qui \\comandosbagliato{} ' }); });
  const shownBefore = await f.evaluate(() => Pdf.shown());
  const pdfBefore = statSync(path.join(proj, 'lezione.pdf')).mtimeMs;
  await f.click('#c-compile');
  check('E2: errore nel file incluso: il pannello dei messaggi si apre da solo', await until(() => f.evaluate(() => !document.getElementById('msgs').hidden && Messages.errors() > 0), 60000));
  const errs = await f.evaluate(() => [...document.querySelectorAll('#m-list .m-it.error')].map(b => [b.querySelector('.m-tx').textContent, b.querySelector('.m-at').textContent]));
  check('E2: l\'errore con il file incluso e la riga giusta', errs.length >= 1 && /Undefined control sequence/.test(errs[0][0]) && errs[0][1] === 'cap/uno.tex:2', errs);
  const mk = await f.evaluate(() => Editor.monaco().editor.getModelMarkers({ owner: 'latex' }).map(m => [m.resource.toString().length > 0, m.severity, m.startLineNumber, Editor.tab('cap/uno.tex').model.uri.toString() === m.resource.toString()]));
  check('E2: il segno nel margine del codice, alla riga dell\'errore', mk.some(m => m[1] === 8 && m[2] === 2 && m[3]), mk);
  check('E2: dopo l\'errore resta il PDF di prima (a destra e accanto al .tex)', await f.evaluate(o => Pdf.shown() === o && Pdf.pages() === 4, shownBefore) && statSync(path.join(proj, 'lezione.pdf')).mtimeMs === pdfBefore);
  check('E2: nella barra di stato l\'errore e dove sta', /^Non compilato: Undefined control sequence\. \(cap\/uno\.tex:2\)$/.test(await f.innerText('#st-msg')), await f.innerText('#st-msg'));
  check('E2: i conteggi nella barra di stato, in rosso', await f.evaluate(() => { const b = document.getElementById('m-count'); return !b.hidden && b.classList.contains('bad') && document.getElementById('m-err').textContent !== '0'; }));
  await f.click('.ti[data-rel="lezione.tex"]');
  await until(() => f.evaluate(() => Editor.current() === 'lezione.tex'));
  await f.click('#m-list .m-it.error');
  const at = await f.evaluate(() => ({ cur: Editor.current(), line: Editor.editor().getPosition().lineNumber }));
  check('E2: un clic sul messaggio apre il file alla riga giusta', at.cur === 'cap/uno.tex' && at.line === 2, at);

  // --- un avviso utile: il riferimento che non c'è ---
  await f.evaluate(() => { const m = Editor.tab('cap/uno.tex').model; m.setValue(m.getValue().replace('Qui \\comandosbagliato{} ', 'Vedi~\\ref{s:nessuna}. ')); });
  await f.click('#c-compile');
  check('E2: corretto l\'errore, il PDF si rifà', await until(() => f.evaluate(o => Pdf.shown() !== o && Messages.errors() === 0, shownBefore), 60000));
  await f.click('#m-tab-warn');
  const ws = await f.evaluate(() => [...document.querySelectorAll('#m-list .m-it')].map(b => [b.className, b.querySelector('.m-tx').textContent, b.querySelector('.m-at').textContent]));
  check('E2: gli avvisi a parte: riferimento indefinito con file e riga', ws.some(w => /warning/.test(w[0]) && /Reference `s:nessuna'/.test(w[1]) && w[2] === 'cap/uno.tex:2'), ws);
  const mk2 = await f.evaluate(() => Editor.monaco().editor.getModelMarkers({ owner: 'latex' }).map(m => [m.severity, m.startLineNumber]));
  check('E2: e il suo segno nel margine (avviso, non errore)', mk2.some(m => m[0] === 4 && m[1] === 2) && !mk2.some(m => m[0] === 8), mk2);
  await f.click('#m-count');
  check('E2: i conteggi aprono e chiudono il pannello', await f.evaluate(() => document.getElementById('msgs').hidden));

  // --- Apri il PDF ---
  check('E2: «Apri il PDF» acceso dopo una compilazione riuscita', !(await f.isDisabled('#p-open')));
  const op = await f.evaluate(() => D.folder.openPdf('lezione.pdf'));
  check('E2: «Apri il PDF» apre il PDF accanto al .tex con il programma del sistema', op.ok && op.path === path.join(proj, 'lezione.pdf'), op);
  const op2 = await f.evaluate(async () => { try { return await D.folder.openPdf('../fuori.pdf'); } catch (e) { return { ok: false }; } });
  check('E2: e solo un PDF dentro la cartella', !op2.ok, op2);

  // --- compilazione automatica ---
  await f.evaluate(() => D.prefs.set({ autoCompile: true }));
  await until(() => f.evaluate(() => Prefs.get().autoCompile));
  let runs = await f.evaluate(() => Compile.runs());
  await f.click('.ti[data-rel="refs.bib"]');
  await f.click('.ti[data-rel="lezione.tex"]');
  await sleep(2500);
  check('E2: automatica: aprire un file non lo compila', await f.evaluate(r => Compile.runs() === r, runs));
  await f.evaluate(() => { const ed = Editor.editor(); ed.setPosition({ lineNumber: 6, column: 1 }); ed.trigger('prova', 'type', { text: 'A' }); });
  await sleep(700);
  check('E2: automatica: non subito, si aspetta che si smetta di scrivere', await f.evaluate(r => Compile.runs() === r, runs));
  check('E2: automatica: circa 1,5 s dopo l\'ultima battitura compila', await until(() => f.evaluate(r => Compile.runs() === r + 1, runs), 3000));
  /* mentre compila si scrive ancora due volte: alla fine se ne fa una sola, con l'ultima versione */
  await until(() => f.evaluate(() => Compile.busy()), 3000);
  await f.evaluate(() => Compile.compile({ auto: true }));
  await f.evaluate(() => { const ed = Editor.editor(); ed.trigger('prova', 'type', { text: 'B' }); });
  await f.evaluate(() => Compile.compile({ auto: true }));
  await until(() => f.evaluate(() => !Compile.busy()), 60000);
  await until(async () => { await sleep(300); return f.evaluate(() => !Compile.busy()); }, 60000);
  runs = await f.evaluate(r => Compile.runs() - r, runs);
  check('E2: automatica: le richieste durante una compilazione diventano una sola, dopo', runs === 2, runs);
  check('E2: automatica: con l\'ultima versione del testo', disk('lezione.tex').includes('ABIl moto rettilineo'), disk('lezione.tex').split('\n')[5]);
  await f.evaluate(() => D.prefs.set({ autoCompile: false }));

  // --- il motore delle Impostazioni ---
  const xe = require('../build.js').findTool('xelatex', eng);
  if (xe){
    await f.evaluate(() => D.prefs.set({ engine: 'xelatex' }));
    await until(() => f.evaluate(() => Prefs.get().engine === 'xelatex'));
    const o = await f.evaluate(() => Pdf.shown());
    await f.click('#c-compile');
    check('E2: con XeLaTeX scelto nelle Impostazioni si compila con XeLaTeX', await until(() => f.evaluate(o => Pdf.shown() !== o && /\(xelatex/.test(document.getElementById('st-msg').textContent), o), 90000), await f.innerText('#st-msg'));
    await f.evaluate(() => D.prefs.set({ engine: 'pdflatex' }));
  } else console.log('(xelatex non trovato: prova saltata)');

  check('E2: nessun errore nella pagina', !errors.length, errors);
  await app.close();
} finally {
  for (const d of [data, proj]) rmSync(d, { recursive: true, force: true });
}

const bad = results.filter(r => !r[1]);
console.log(`\n${results.length - bad.length}/${results.length} OK`);
process.exit(bad.length ? 1 : 0);
