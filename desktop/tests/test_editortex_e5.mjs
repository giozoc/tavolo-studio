/* Prove della fase E5 di Tavolo EditorTeX nell'app vera (PIANO-EDITORTEX.md): completamento (comandi, ambienti con il
   loro \end, \ref con le \label del progetto, \cite con le voci dei .bib, \includegraphics con le immagini), Invio che
   chiude un \begin, Struttura del documento (anche dei file inclusi), piegatura, commenta/scommenta, vai alla
   definizione. cd desktop && node tests/test_editortex_e5.mjs */
import { _electron as electron } from 'playwright';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, realpathSync } from 'node:fs';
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
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';

const LEZ = String.raw`\documentclass{article}
\usepackage{graphicx}
\begin{document}
\section{Il moto}\label{s:moto}
\begin{equation}\label{eq:legge}
  s = v t
\end{equation}
\input{cap/uno}

\section{La forza}
Vedi \cite{knuth84} e la sezione~\ref{s:uno}.
\end{document}
`;
const UNO = '\\subsection{Uno}\\label{s:uno}\nTesto del capitolo.\n';
const BIB = '@book{knuth84, author={Donald Knuth}, title={The {\\TeX}book}, year={1984}}\n\n@article{einstein, author={Albert Einstein}, title={Zur Elektrodynamik}, year={1905}}\n';

const data = mkdtempSync(path.join(tmpdir(), 'tavolo-prove-e5-'));
const proj = realpathSync(mkdtempSync(path.join(tmpdir(), 'tavolo-progetto-e5-')));
mkdirSync(path.join(proj, 'cap')); mkdirSync(path.join(proj, 'img'));
writeFileSync(path.join(proj, 'lezione.tex'), LEZ);
writeFileSync(path.join(proj, 'cap', 'uno.tex'), UNO);
writeFileSync(path.join(proj, 'refs.bib'), BIB);
writeFileSync(path.join(proj, 'img', 'grafico.png'), 'png finto');
writeFileSync(path.join(proj, 'foto.jpg'), 'jpg finto');
writeFileSync(path.join(proj, 'lezione.pdf'), '%PDF-1.5 finto');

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
  win.on('console', m => { if (m.type() === 'error' && !/Failed to load resource.*404/.test(m.text())) errors.push('console: ' + m.text()); });
  await win.waitForLoadState('load');
  await app.evaluate(({ Menu }) => Menu.getApplicationMenu().getMenuItemById('folder').click());
  const f = await etx(win);
  await until(() => f.evaluate(() => !!Files.state()));
  await f.click('.ti[data-rel="lezione.tex"]');
  await until(() => f.evaluate(() => Editor.current() === 'lezione.tex'));

  const caret = (line, col) => f.evaluate(([l, c]) => { const ed = Editor.editor(); ed.focus(); ed.setPosition({ lineNumber: l, column: c }); }, [line, col]);
  const lineText = n => f.evaluate(k => Editor.editor().getModel().getLineContent(k), n);
  const setLine = (n, t) => f.evaluate(([k, t]) => { const m = Editor.editor().getModel(); m.pushEditOperations([], [{ range: { startLineNumber: k, startColumn: 1, endLineNumber: k, endColumn: m.getLineMaxColumn(k) }, text: t }], () => null); }, [n, t]);
  const widget = () => f.evaluate(() => { const w = document.querySelector('.suggest-widget'); return w && w.classList.contains('visible') ? [...w.querySelectorAll('.monaco-list-row .label-name')].map(e => e.textContent) : null; });
  const suggest = async () => { let s = null; await until(async () => (s = await widget()) && s.length > 0, 4000); return s || []; };
  const esc = async () => { await win.keyboard.press('Escape'); await until(async () => !(await widget()), 1000); };

  // --- completamento ---
  await caret(9, 1);
  await win.keyboard.type('Ciao');
  await sleep(600);
  check('E5: nel testo normale non compare nessun suggerimento', !(await widget()));
  await setLine(9, ''); await caret(9, 1);
  await win.keyboard.type('\\ref{');
  let s = await suggest();
  check('E5: \\ref{ propone le \\label del progetto, anche dei file non aperti', ['s:moto', 'eq:legge', 's:uno'].every(k => s.includes(k)), s);
  check('E5: e solo quelle (niente comandi né parole)', s.every(k => /^(s:|eq:)/.test(k)), s);
  /* il pannello è di vetro (backdrop-filter): i suggerimenti devono stare sotto il cursore, non spostati né tagliati */
  const place = await f.evaluate(() => { const ed = Editor.editor(), p = ed.getScrolledVisiblePosition(ed.getPosition()), r = ed.getDomNode().getBoundingClientRect(), w = document.querySelector('.suggest-widget').getBoundingClientRect(); return { x: r.left + p.left, y: r.top + p.top + p.height, wl: w.left, wt: w.top }; });
  check('E5: la lista dei suggerimenti si apre sotto il cursore', Math.abs(place.wl - place.x) < 40 && place.wt >= place.y - 4 && place.wt < place.y + 30, place);
  await win.keyboard.type('s:u'); await sleep(200); await win.keyboard.press('Enter');
  check('E5: scegliendo, l\'etichetta entra nel codice', await until(async () => (await lineText(9)) === '\\ref{s:uno}', 2000), await lineText(9));

  await setLine(9, ''); await caret(9, 1);
  await win.keyboard.type('\\cite{');
  s = await suggest();
  check('E5: \\cite{ propone le voci dei .bib della cartella', s.includes('knuth84') && s.includes('einstein'), s);
  const desc = await f.evaluate(() => { return [...document.querySelectorAll('.suggest-widget .monaco-list-row')].map(r => r.textContent).join(' / '); });
  check('E5: con autore e anno accanto', /Knuth, 1984|Einstein, 1905/.test(desc), desc);
  await win.keyboard.type('ein'); await sleep(200); await win.keyboard.press('Enter');
  check('E5: \\cite{einstein}', await until(async () => (await lineText(9)) === '\\cite{einstein}', 2000), await lineText(9));
  await setLine(9, '\\cite{knuth84,'); await caret(9, 15);
  await win.keyboard.type(' e'); s = await suggest(); await win.keyboard.press('Enter');
  check('E5: anche dopo una virgola, per la seconda voce', await until(async () => (await lineText(9)) === '\\cite{knuth84, einstein', 2000), await lineText(9));

  await setLine(9, ''); await caret(9, 1);
  await win.keyboard.type('\\includegraphics{');
  s = await suggest();
  check('E5: \\includegraphics{ propone le immagini della cartella, non il PDF compilato', s.includes('img/grafico.png') && s.includes('foto.jpg') && !s.includes('lezione.pdf'), s);
  await esc();

  await setLine(9, ''); await caret(9, 1);
  await win.keyboard.type('\\begin{ite');
  s = await suggest();
  check('E5: \\begin{ propone gli ambienti', s.includes('itemize'), s);
  await win.keyboard.press('Enter');
  const it = await f.evaluate(() => { const m = Editor.editor().getModel(); return [9, 10, 11].map(k => m.getLineContent(k)); });
  check('E5: scegliendo un ambiente arriva anche il suo \\end (e il primo \\item)', JSON.stringify(it) === JSON.stringify(['\\begin{itemize}', '  \\item ', '\\end{itemize}']), it);
  check('E5: con il cursore dentro, al posto giusto', await f.evaluate(() => { const p = Editor.editor().getPosition(); return p.lineNumber === 10 && p.column === 9; }));
  await win.keyboard.type('primo'); await win.keyboard.press('Enter');
  await win.keyboard.type('\\end{');
  s = await suggest();
  check('E5: \\end{ propone l\'ambiente ancora aperto', JSON.stringify(s) === '["itemize"]', s);
  await esc();
  /* rimette il file com'era, poi le prove dei comandi */
  await f.evaluate(t => Editor.editor().getModel().setValue(t), LEZ);
  await caret(9, 1);
  await win.keyboard.type('\\fra');
  s = await suggest();
  check('E5: \\fra propone \\frac (con la sua descrizione)', s.includes('\\frac'), s);
  await f.evaluate(() => { const rows = [...document.querySelectorAll('.suggest-widget .monaco-list-row')]; const k = rows.findIndex(r => r.querySelector('.label-name').textContent === '\\frac'); return k; }).then(async k => { for (let i = 0; i < k; i++) await win.keyboard.press('ArrowDown'); });
  await win.keyboard.press('Enter');
  check('E5: \\frac arriva con i suoi due argomenti da riempire', await until(async () => (await lineText(9)) === '\\frac{}{}', 2000), await lineText(9));
  await win.keyboard.type('1'); await win.keyboard.press('Tab'); await win.keyboard.type('2');
  check('E5: Tab passa all\'argomento dopo', (await lineText(9)) === '\\frac{1}{2}', await lineText(9));
  await esc();

  // --- Invio dopo un \begin scritto a mano ---
  await setLine(9, '\\begin{center}'); await caret(9, 15);
  await win.keyboard.press('Enter');
  const ce = await f.evaluate(() => { const m = Editor.editor().getModel(); return [9, 10, 11].map(k => m.getLineContent(k)); });
  check('E5: Invio dopo \\begin{center} scritto a mano lo chiude', JSON.stringify(ce) === JSON.stringify(['\\begin{center}', '  ', '\\end{center}']), ce);
  await caret(9, 15); await win.keyboard.press('Enter');
  check('E5: ma non se è già chiuso (Invio normale)', (await lineText(11)) === '  ' && (await lineText(12)) === '\\end{center}' && await f.evaluate(() => (Editor.text().match(/\\end\{center\}/g) || []).length) === 1, await f.evaluate(() => Editor.text().split('\n').slice(8, 13)));
  await f.evaluate(t => Editor.editor().getModel().setValue(t), LEZ);

  // --- Struttura ---
  await f.click('#a-outline');
  await until(() => f.evaluate(() => document.querySelectorAll('#outline .oi').length >= 3), 4000);
  let oi = await f.evaluate(() => [...document.querySelectorAll('#outline .oi')].map(b => [b.textContent, b.className, b.style.paddingLeft]));
  check('E5: la Struttura mostra le sezioni, anche quelle del file incluso, nell\'ordine', JSON.stringify(oi.map(o => o[0])) === JSON.stringify(['Il moto', 'Uno', 'La forza']), oi);
  check('E5: con i livelli (la sottosezione rientra)', oi[1][1].includes('subsection') && parseInt(oi[1][2]) > parseInt(oi[0][2]), oi);
  check('E5: il titolo dice di quale documento', (await f.innerText('#o-title')) === 'Struttura · lezione.tex');
  await caret(11, 3);
  check('E5: la voce in cui si trova il cursore è evidenziata', await until(() => f.evaluate(() => document.querySelector('#outline .oi[aria-current]')?.textContent === 'La forza'), 2000));
  await f.click('#outline .oi:nth-child(2)');
  check('E5: un clic porta lì, anche in un altro file', await until(() => f.evaluate(() => Editor.current() === 'cap/uno.tex' && Editor.editor().getPosition().lineNumber === 1), 3000));
  await f.evaluate(() => { const m = Editor.tab('cap/uno.tex').model; m.pushEditOperations([], [{ range: { startLineNumber: 3, startColumn: 1, endLineNumber: 3, endColumn: 1 }, text: '\\subsection{Due}\n' }], () => null); });
  check('E5: si aggiorna mentre si scrive', await until(() => f.evaluate(() => [...document.querySelectorAll('#outline .oi')].map(b => b.textContent).join('|') === 'Il moto|Uno|Due|La forza'), 3000));
  await f.click('#a-files');

  // --- piegatura ---
  await f.click('#tabs .tab[data-rel="lezione.tex"]');
  await until(() => f.evaluate(() => Editor.current() === 'lezione.tex'));
  const fr = await f.evaluate(() => Nav.folding(Editor.editor().getModel()).map(r => [r.start, r.end]));
  check('E5: piegatura: gli ambienti e le sezioni', fr.some(r => r[0] === 5 && r[1] === 7) && fr.some(r => r[0] === 4 && r[1] === 8) && fr.some(r => r[0] === 10 && r[1] === 11), fr);
  await caret(5, 1);
  await f.evaluate(() => Editor.editor().getAction('editor.fold').run());
  check('E5: piegando l\'equazione le sue righe spariscono', await until(() => f.evaluate(() => { const v = Editor.editor().getVisibleRanges(); return !v.some(r => r.startLineNumber <= 6 && r.endLineNumber >= 6); }), 2000));
  await f.evaluate(() => Editor.editor().getAction('editor.unfoldAll').run());

  // --- commenta e scommenta ---
  await f.evaluate(() => { const ed = Editor.editor(); ed.focus(); ed.setSelection({ startLineNumber: 10, startColumn: 1, endLineNumber: 11, endColumn: 3 }); });
  await win.keyboard.press(`${MOD}+/`);
  check('E5: Cmd/Ctrl+/ commenta le righe', await until(async () => (await lineText(10)).startsWith('% \\section{La forza}') && (await lineText(11)).startsWith('% Vedi'), 2000), [await lineText(10), await lineText(11)]);
  await win.keyboard.press(`${MOD}+Shift+Digit7`);
  check('E5: Cmd/Ctrl+Maiusc+7 (la / della tastiera italiana) le scommenta', await until(async () => (await lineText(10)) === '\\section{La forza}' && (await lineText(11)).startsWith('Vedi'), 2000), [await lineText(10), await lineText(11)]);

  // --- vai alla definizione ---
  await caret(11, 40);
  await win.keyboard.press('F12');
  check('E5: F12 su \\ref{s:uno} porta alla \\label, nel file incluso', await until(() => f.evaluate(() => { const s = Editor.editor().getSelection(); return Editor.current() === 'cap/uno.tex' && s.startLineNumber === 1 && Editor.editor().getModel().getValueInRange(s) === '\\label{s:uno}'; }), 3000),
    await f.evaluate(() => [Editor.current(), Editor.editor().getSelection()]));
  await f.click('#tabs .tab[data-rel="lezione.tex"]');
  await until(() => f.evaluate(() => Editor.current() === 'lezione.tex'));
  /* Cmd/Ctrl+clic su \cite{knuth84} */
  await f.evaluate(() => Editor.editor().revealLine(11));
  const pt = await f.evaluate(() => { const ed = Editor.editor(); const p = ed.getScrolledVisiblePosition({ lineNumber: 11, column: 14 }); const r = ed.getDomNode().getBoundingClientRect(); return { x: r.left + p.left + 2, y: r.top + p.top + p.height / 2 }; });
  const fr0 = await f.frameElement().then(h => h.boundingBox());
  await win.keyboard.down(MOD); await win.mouse.click(fr0.x + pt.x, fr0.y + pt.y); await win.keyboard.up(MOD);
  check('E5: Cmd/Ctrl+clic su \\cite{knuth84} porta alla voce del .bib', await until(() => f.evaluate(() => Editor.current() === 'refs.bib' && Editor.editor().getPosition().lineNumber === 1), 3000), await f.evaluate(() => Editor.current()));
  await f.click('#tabs .tab[data-rel="lezione.tex"]');
  await until(() => f.evaluate(() => Editor.current() === 'lezione.tex'));
  await caret(8, 10);
  await f.evaluate(() => Nav.definition());
  check('E5: da \\input{cap/uno} al file', await until(() => f.evaluate(() => Editor.current() === 'cap/uno.tex'), 3000));
  await f.click('#tabs .tab[data-rel="lezione.tex"]');
  await caret(4, 3);
  check('E5: fuori da un \\ref lo dice, senza muoversi', await f.evaluate(async () => !(await Nav.definition()) && Editor.current() === 'lezione.tex'));
  check('E5: «Vai alla definizione» nel menu contestuale del codice', await f.evaluate(() => !!Editor.editor().getAction('tavolo.definizione')));

  check('E5: nessun errore nella pagina', !errors.length, errors);
  await app.close();
} finally {
  for (const d of [data, proj]) rmSync(d, { recursive: true, force: true });
}

const bad = results.filter(r => !r[1]);
console.log(`\n${results.length - bad.length}/${results.length} OK`);
process.exit(bad.length ? 1 : 0);
