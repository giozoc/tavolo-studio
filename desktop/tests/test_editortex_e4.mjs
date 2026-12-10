/* Prove della fase E4 di Tavolo EditorTeX nell'app vera (PIANO-EDITORTEX.md): formule, tabelle e figure del codice negli
   altri editor dello Studio. L'oggetto sotto il cursore (evidenziato, icona accesa), Cmd/Ctrl+E e le icone, il ponte
   (ogni modifica torna nel codice al suo posto, anche se intanto il codice intorno cambia o la scheda si chiude),
   «Fatto» che riporta il cursore sull'oggetto, gli oggetti nuovi al cursore, la catena TableTeX → MathTeX, messaggi
   estranei ignorati. Con pdflatex: la modifica arriva anche nel PDF dopo la compilazione.
   cd desktop && node tests/test_editortex_e4.mjs */
import { _electron as electron } from 'playwright';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, mkdirSync, realpathSync } from 'node:fs';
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

const LEZ = String.raw`\documentclass{article}
\usepackage{amsmath}
\usepackage{tikz}\definecolor{mio}{RGB}{10,120,200}
\begin{document}
\section{Il moto}
La legge oraria è $s = \tfrac12 a t^2$ e la velocità
\begin{equation}
  v = a t
\end{equation}
\input{cap/tabella}

\begin{tikzpicture}
  \draw[blue, thick] (0,0) -- (2,1);
\end{tikzpicture}
\end{document}
`;
const TAB = String.raw`\begin{table}[h]
\centering
\begin{tabular}{lc}
Moto & $a$ \\
Uniforme & $0$ \\
\end{tabular}
\caption{Moti}
\end{table}
`;

const data = mkdtempSync(path.join(tmpdir(), 'tavolo-prove-e4-'));
const proj = realpathSync(mkdtempSync(path.join(tmpdir(), 'tavolo-progetto-e4-')));
mkdirSync(path.join(proj, 'cap'));
writeFileSync(path.join(proj, 'lezione.tex'), LEZ);
writeFileSync(path.join(proj, 'cap', 'tabella.tex'), TAB);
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

  const sel = app => win.getAttribute(`.tab[data-app="${app}"]`, 'aria-selected');
  const lit = () => f.evaluate(() => [...document.querySelectorAll('#act .tool.lit')].map(b => b.dataset.tool));
  const caret = (line, col) => f.evaluate(([l, c]) => { const ed = Editor.editor(); ed.focus(); ed.setPosition({ lineNumber: l, column: c }); }, [line, col]);
  const ponte = app => win.evaluate(a => { const w = TavoloStudio.frames[a] && TavoloStudio.frames[a].contentWindow; return w && w.__ponte ? { from: w.__ponte.from, bar: w.document.getElementById('ponte').innerText } : null; }, app);
  const srcOf = app => win.evaluate(a => { const w = TavoloStudio.frames[a].contentWindow; return w.eval(a === 'tikz' ? 'src' : 'St.src'); }, app);
  const setSrc = (app, js) => win.evaluate(([a, js]) => { const w = TavoloStudio.frames[a].contentWindow; w.eval(js); }, [app, js]);
  const text = rel => f.evaluate(r => Editor.text(r), rel);
  const done = async app => { await win.evaluate(a => TavoloStudio.frames[a].contentWindow.document.getElementById('pt-done').click(), app); };

  /* il lavoro salvato degli altri editor: i ponti non devono toccarlo (store.keep in js/nucleo.js) */
  const SAVED = { 'tz-src': '\\begin{tikzpicture}\n  \\draw (0,0) circle (1);\n\\end{tikzpicture}\n', 'tl-src': 'x^2 + y^2 = r^2', 'tt-src': '\\begin{tabular}{l}\n  Lavoro salvato\n\\end{tabular}\n' };
  await win.evaluate(s => { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); localStorage.removeItem('tl-doc'); }, SAVED);
  const saved = () => win.evaluate(keys => Object.fromEntries(keys.map(k => [k, localStorage.getItem(k)])), [...Object.keys(SAVED), 'tl-doc']);

  // --- l'oggetto sotto il cursore ---
  await caret(6, 25);
  check('E4: cursore in una formula: si accende l\'icona di MathTeX, solo quella', await until(async () => JSON.stringify(await lit()) === '["mathtex"]', 2000), await lit());
  check('E4: e il suo tratto si evidenzia appena', await until(() => f.evaluate(() => !!document.querySelector('#ed .et-obj')), 2000));
  check('E4: il suggerimento dell\'icona dice che cosa si apre (e la scorciatoia)', /Formula sotto il cursore: apri in Tavolo MathTeX \(Cmd\/Ctrl\+E\)/.test(await f.getAttribute('#a-mathtex', 'title')), await f.getAttribute('#a-mathtex', 'title'));
  await caret(5, 3);
  check('E4: nel testo normale niente icone accese, niente evidenza', await until(async () => (await lit()).length === 0 && await f.evaluate(() => !document.querySelector('#ed .et-obj')), 2000));
  check('E4: senza oggetto l\'icona è spenta e il suggerimento dice dove mettere il cursore', await f.evaluate(() => $('a-tabletex').disabled) && /Metti il cursore su una tabella per aprirla in Tavolo TableTeX/.test(await f.getAttribute('#a-tabletex', 'title')), await f.getAttribute('#a-tabletex', 'title'));
  check('E4: nel menu File la voce per l\'oggetto, senza scorciatoia del menu (Cmd/Ctrl+E lo tiene l\'EditorTeX)', await app.evaluate(({ Menu }) => { const i = Menu.getApplicationMenu().getMenuItemById('object'); return !!i && !i.accelerator; }));

  // --- Cmd/Ctrl+E su una formula in linea ---
  await caret(6, 25);
  await win.keyboard.press(`${MOD}+e`);
  check('E4: Cmd/Ctrl+E apre la formula in MathTeX, nella sua scheda (decisione 7)', await until(async () => await sel('mathtex') === 'true' && !!(await ponte('mathtex')), 15000));
  let p = await ponte('mathtex');
  check('E4: MathTeX riceve la formula senza i $', await srcOf('mathtex') === 's = \\tfrac12 a t^2', await srcOf('mathtex'));
  check('E4: la barra del ponte dice file e riga: «… in Tavolo EditorTeX, riga 6»', p.from === 'editortex' && /Formula di lezione\.tex in Tavolo EditorTeX, riga 6: ogni modifica torna nel codice\./.test(p.bar), p);
  check('E4: la scheda MathTeX segnala il ponte', await win.evaluate(() => document.querySelector('.tab[data-app="mathtex"]').classList.contains('ponte')));
  await setSrc('mathtex', "setSource('s = \\\\frac{1}{2} a t^2')");
  check('E4: ogni modifica torna subito nel codice, solo nella formula', await until(async () => (await text('lezione.tex')) === LEZ.replace('\\tfrac12 a', '\\frac{1}{2} a'), 4000), await text('lezione.tex'));
  check('E4: e si salva sul disco', await until(() => disk('lezione.tex').includes('$s = \\frac{1}{2} a t^2$'), 4000));
  /* il codice intorno cambia mentre il ponte è aperto */
  await f.evaluate(() => { const m = Editor.tab('lezione.tex').model; m.pushEditOperations([], [{ range: { startLineNumber: 5, startColumn: 1, endLineNumber: 5, endColumn: 1 }, text: '% una riga nuova sopra\n' }], () => null); });
  await setSrc('mathtex', "setSource('s = \\\\frac{1}{2}\\\\, a t^2')");
  check('E4: il ponte resta agganciato anche se il codice intorno cambia', await until(async () => (await text('lezione.tex')).includes('% una riga nuova sopra\n\\section{Il moto}\nLa legge oraria è $s = \\frac{1}{2}\\, a t^2$ e la velocità'), 4000), (await text('lezione.tex')).split('\n').slice(4, 8));
  await done('mathtex');
  check('E4: «Fatto» torna all\'EditorTeX', await until(async () => await sel('editortex') === 'true', 4000));
  const pos = await f.evaluate(() => ({ cur: Editor.current(), ...Editor.editor().getPosition(), bridges: Ponte.bridges.size }));
  check('E4: con il cursore sulla formula, nel suo file; nessun ponte aperto', pos.cur === 'lezione.tex' && pos.lineNumber === 7 && pos.column === 20 && pos.bridges === 0 && await win.evaluate(() => TavoloStudio.bridges.size) === 0, pos);
  check('E4: MathTeX riapre il suo lavoro, senza ponte', await until(async () => !(await ponte('mathtex')), 4000));

  // --- equation: gli a capo intorno restano ---
  await caret(9, 5);
  check('E4: dentro equation si accende MathTeX', await until(async () => JSON.stringify(await lit()) === '["mathtex"]', 2000), await lit());
  await f.click('#a-mathtex');
  await until(async () => !!(await ponte('mathtex')), 15000);
  check('E4: equation arriva senza \\begin…\\end e senza gli spazi intorno', await srcOf('mathtex') === 'v = a t', await srcOf('mathtex'));
  await setSrc('mathtex', "setSource('v = v_0 + a t')");
  check('E4: e torna al suo posto, con gli a capo e il rientro di prima', await until(async () => (await text('lezione.tex')).includes('\\begin{equation}\n  v = v_0 + a t\n\\end{equation}'), 4000), await text('lezione.tex'));
  await done('mathtex'); await until(async () => await sel('editortex') === 'true', 4000);

  // --- la tabella nel file incluso, e la catena TableTeX → MathTeX ---
  await f.click('.ti[data-rel="cap/tabella.tex"]');
  await until(() => f.evaluate(() => Editor.current() === 'cap/tabella.tex'));
  await caret(4, 9);
  check('E4: una formula dentro una tabella accende MathTeX e TableTeX', await until(async () => JSON.stringify((await lit()).sort()) === '["mathtex","tabletex"]', 2000), await lit());
  await f.click('#a-tabletex');
  check('E4: l\'icona ▦ apre la tabella in TableTeX, con table e didascalia', await until(async () => await sel('tabletex') === 'true' && (await srcOf('tabletex')).startsWith('\\begin{table}[h]') && (await srcOf('tabletex')).includes('\\caption{Moti}'), 15000), await srcOf('tabletex').catch(() => ''));
  p = await ponte('tabletex');
  check('E4: la barra di TableTeX: «Tabella di cap/tabella.tex in Tavolo EditorTeX, riga 1»', /Tabella di cap\/tabella\.tex in Tavolo EditorTeX, riga 1: ogni modifica torna nel codice\./.test(p.bar), p);
  await setSrc('tabletex', "setSource(St.src.replace('Uniforme &', 'Rettilineo uniforme &'))");
  check('E4: la modifica di una cella torna nel file incluso, solo quella', await until(async () => (await text('cap/tabella.tex')) === TAB.replace('Uniforme &', 'Rettilineo uniforme &'), 4000), await text('cap/tabella.tex'));
  const tt = win.frames().find(x => x.url().includes('/apps/tabletex/'));
  await tt.click('#grid td[data-r="0"][data-c="1"]'); await win.keyboard.press('Control+e'); await sleep(300);
  await tt.click('#fp-mt');
  check('E4: catena: da TableTeX la formula della cella va in MathTeX (due ponti aperti)', await until(async () => { const q = await ponte('mathtex'); return q && q.from === 'tabletex' && await win.evaluate(() => TavoloStudio.bridges.size) === 2; }, 15000));
  check('E4: catena: MathTeX riceve la formula della cella', await srcOf('mathtex') === 'a', await srcOf('mathtex'));
  await setSrc('mathtex', "setSource('a_0')");
  check('E4: catena: la formula torna nella cella di TableTeX e da lì nel codice dell\'EditorTeX', await until(async () => (await srcOf('tabletex')).includes('Moto & $a_0$') && (await text('cap/tabella.tex')).includes('Moto & $a_0$ \\\\'), 5000), await text('cap/tabella.tex'));
  await done('mathtex');
  check('E4: catena: «Fatto» in MathTeX torna a TableTeX, ancora nel ponte con l\'EditorTeX', await until(async () => await sel('tabletex') === 'true' && await win.evaluate(() => TavoloStudio.bridges.size) === 1, 4000));
  await done('tabletex');
  check('E4: catena: «Fatto» in TableTeX torna all\'EditorTeX, senza ponti aperti', await until(async () => await sel('editortex') === 'true' && await win.evaluate(() => TavoloStudio.bridges.size) === 0, 4000));
  check('E4: il cursore sulla tabella', await f.evaluate(() => Editor.current() === 'cap/tabella.tex' && Editor.editor().getPosition().lineNumber === 1));

  // --- la figura ---
  await f.click('#tabs .tab[data-rel="lezione.tex"]');
  await until(() => f.evaluate(() => Editor.current() === 'lezione.tex'));
  await caret(14, 5);
  check('E4: dentro tikzpicture si accende TikZ', await until(async () => JSON.stringify(await lit()) === '["tikz"]', 2000), await lit());
  await win.keyboard.press(`${MOD}+e`);
  check('E4: la figura si apre in TikZ', await until(async () => await sel('tikz') === 'true' && (await srcOf('tikz')).startsWith('\\begin{tikzpicture}'), 15000));
  check('E4: con la figura arrivano i colori definiti nel documento (\\definecolor)', (await win.evaluate(() => TavoloStudio.frames.tikz.contentWindow.eval('EXT_PRE'))) === '\\definecolor{mio}{RGB}{10,120,200}');
  await setSrc('tikz', "setSource(src.replace('(2,1)', '(3,1)'))");
  check('E4: la modifica della figura torna nel codice', await until(async () => (await text('lezione.tex')).includes('\\draw[blue, thick] (0,0) -- (3,1);'), 4000));
  await done('tikz'); await until(async () => await sel('editortex') === 'true', 4000);
  check('E4: «Fatto» in TikZ: il cursore sulla figura', await f.evaluate(() => Editor.editor().getPosition().lineNumber === 13));

  // --- oggetti nuovi al cursore ---
  const lines = async () => (await text('lezione.tex')).split('\n');
  const blankLine = (await lines()).indexOf('', 5) + 1;
  await caret(blankLine, 1);
  /* le icone laterali senza un oggetto sotto il cursore sono spente: l'oggetto nuovo si prova con Ponte.openNew */
  check('E4: senza oggetto sotto il cursore le icone laterali sono spente', await until(() => f.evaluate(() => [...document.querySelectorAll('#act .tool')].every(b => b.disabled && !b.classList.contains('lit'))), 2000));
  await f.click('#a-mathtex', { force: true }); await sleep(800);
  check('E4: e un clic sull\'icona spenta non apre niente', await sel('editortex') === 'true');
  const fresh = app => f.evaluate(a => { Ponte.openNew(a); }, app);
  await fresh('mathtex');
  await until(async () => !!(await ponte('mathtex')), 15000);
  p = await ponte('mathtex');
  check('E4: un oggetto nuovo apre MathTeX vuoto («Nuova formula per …»)', await srcOf('mathtex') === '' && /Nuova formula per lezione\.tex/.test(p.bar), p);
  const before = await text('lezione.tex');
  await done('mathtex'); await until(async () => await sel('editortex') === 'true', 4000);
  check('E4: «Fatto» senza aver scritto nulla: il codice non cambia', await text('lezione.tex') === before);
  await caret(blankLine, 1); await fresh('mathtex');
  await until(async () => !!(await ponte('mathtex')), 15000);
  await setSrc('mathtex', "setSource('E = mc^2')");
  check('E4: la formula nuova entra al cursore, in display su una riga vuota (\\[ … \\])', await until(async () => (await lines())[blankLine - 1] === '\\[ E = mc^2 \\]', 4000), (await lines())[blankLine - 1]);
  await setSrc('mathtex', "setSource('E = m c^2')");
  check('E4: e le modifiche dopo vanno nella stessa formula', await until(async () => (await lines())[blankLine - 1] === '\\[ E = m c^2 \\]', 4000), (await lines())[blankLine - 1]);
  await done('mathtex'); await until(async () => await sel('editortex') === 'true', 4000);
  /* in linea, in mezzo al testo */
  const vel = (await lines()).findIndex(l => l.endsWith('e la velocità')) + 1;
  await caret(vel, (await lines())[vel - 1].length + 1);
  await fresh('mathtex'); await until(async () => !!(await ponte('mathtex')), 15000);
  await setSrc('mathtex', "setSource('v')");
  check('E4: in mezzo al testo la formula nuova è in linea ($…$)', await until(async () => (await lines())[vel - 1].endsWith('e la velocità$v$'), 4000), (await lines())[vel - 1]);
  await done('mathtex'); await until(async () => await sel('editortex') === 'true', 4000);
  /* una tabella nuova */
  const nb = (await lines()).indexOf('\\[ E = m c^2 \\]') + 1;
  await caret(nb, 1);
  await f.evaluate(() => { const ed = Editor.editor(); ed.trigger('prova', 'type', { text: '\n' }); ed.setPosition({ lineNumber: ed.getPosition().lineNumber - 1, column: 1 }); });
  await fresh('tabletex'); await until(async () => !!(await ponte('tabletex')), 15000);
  check('E4: una tabella nuova: TableTeX si apre con una tabella da riempire', (await srcOf('tabletex')).includes('\\begin{tabular}{ll}'), await srcOf('tabletex'));
  await setSrc('tabletex', "setSource(St.src.replace('A & B', 'Tempo & Spazio'))");
  check('E4: e la tabella entra nel codice al cursore', await until(async () => (await text('lezione.tex')).includes('\\begin{tabular}{ll}\n  Tempo & Spazio \\\\\n\\end{tabular}\n\\[ E = m c^2 \\]'), 4000), await text('lezione.tex'));
  await done('tabletex'); await until(async () => await sel('editortex') === 'true', 4000);

  // --- la scheda del file si chiude mentre il ponte è aperto ---
  await f.click('#tabs .tab[data-rel="cap/tabella.tex"]');
  await until(() => f.evaluate(() => Editor.current() === 'cap/tabella.tex'));
  await caret(5, 25);
  await win.keyboard.press(`${MOD}+e`);
  await until(async () => !!(await ponte('mathtex')), 15000);
  check('E4: la formula $0$ della tabella in MathTeX', await srcOf('mathtex') === '0', await srcOf('mathtex'));
  await f.evaluate(() => Editor.close(Editor.tab('cap/tabella.tex')));
  await setSrc('mathtex', "setSource('v_0')");
  check('E4: se la scheda si è chiusa, il file si riapre e la modifica arriva lo stesso', await until(async () => (await f.evaluate(() => Editor.tabs().some(t => t.rel === 'cap/tabella.tex'))) && (await text('cap/tabella.tex')).includes('Rettilineo uniforme & $v_0$'), 5000), await text('cap/tabella.tex'));
  await done('mathtex'); await until(async () => await sel('editortex') === 'true', 4000);

  // --- messaggi estranei ---
  await f.click('#tabs .tab[data-rel="lezione.tex"]'); await caret(14, 5);
  await fresh('tikz'); await until(async () => !!(await ponte('tikz')), 15000);
  const bid = await win.evaluate(() => TavoloStudio.frames.tikz.contentWindow.__ponte.id);
  const s0 = await text('lezione.tex');
  await f.evaluate(id => window.dispatchEvent(new MessageEvent('message', { data: { type: 'tavolo:snippet', id, kind: 'tikz', tex: 'ALTRA ORIGINE' }, origin: 'http://altro.example', source: window.parent })), bid);
  await f.evaluate(id => window.postMessage({ type: 'tavolo:snippet', id, kind: 'tikz', tex: 'FINESTRA SCONOSCIUTA' }, '*'), bid);
  await win.evaluate(() => TavoloStudio.frames.editortex.contentWindow.postMessage({ type: 'tavolo:snippet', id: 'sconosciuto', tex: 'ID SCONOSCIUTO' }, location.origin));
  await sleep(500);
  check('E4: ignorati: altra origine, finestra sconosciuta, id sconosciuto', await text('lezione.tex') === s0);
  await done('tikz'); await until(async () => await sel('editortex') === 'true', 4000);
  const kept = await saved();
  check('E4: dopo tutti i ponti il lavoro salvato di TikZ, MathTeX e TableTeX è ancora quello di prima', JSON.stringify(kept) === JSON.stringify({ ...SAVED, 'tl-doc': null }), kept);

  // --- e nel PDF, dopo la compilazione ---
  const eng = await require('../compile.js').find();
  if (eng){
    await f.click('#c-compile');
    check('E4: compilando, le modifiche fatte negli altri editor sono nel PDF', await until(async () => { const t = await f.evaluate(() => Pdf.text()); return /Rettilineo uniforme/.test(t) && /Tempo/.test(t) && /Spazio/.test(t); }, 90000), await f.evaluate(() => [Pdf.text(), document.getElementById('st-msg').textContent]));
  } else console.log('(pdflatex non trovato: la prova del PDF si salta)');

  check('E4: nessun errore nella pagina', !errors.length, errors);
  await app.close();
} finally {
  for (const d of [data, proj]) rmSync(d, { recursive: true, force: true });
}

const bad = results.filter(r => !r[1]);
console.log(`\n${results.length - bad.length}/${results.length} OK`);
process.exit(bad.length ? 1 : 0);
