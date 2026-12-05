/* Prove del lettore SyncTeX e della ricerca del testo del PDF nel codice (apps/editortex/js/12-synctex.js), in Node.
   Sono le parti delle fasi C3 e C4+ di PIANO-COMPILAZIONE.md tenute per la fase E3 di PIANO-EDITORTEX.md (rimandata):
   le prove sono quelle di allora, con un .synctex di più file. node tests/test_synctex.mjs */
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DESK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { SyncTeX, PdfText } = createRequire(import.meta.url)(path.join(DESK, '..', 'apps', 'editortex', 'js', '12-synctex.js'));
const results = [];
function check(name, ok, detail = ''){
  results.push([name, !!ok]);
  console.log((ok ? 'OK   ' : 'FAIL ') + name + (ok ? '' : '  → ' + JSON.stringify(detail).slice(0, 600)));
}
const near = (a, b) => Math.abs(a - b) < 0.01;

/* un .synctex scritto a mano: due file (il principale e un capitolo incluso), coordinate in sp */
const SP = 65536 * 72.27 / 72;
const sp = v => Math.round(v * SP);
const SYN = ['SyncTeX Version:1', 'Input:1:./lezione.tex', 'Output:pdf', 'Magnification:1000', 'Unit:1', 'X Offset:0', 'Y Offset:0', 'Content:',
  '!100', '{1', `[1,5:0,0:${sp(400)},${sp(200)},0`, `(1,7:${sp(10)},${sp(50)}:${sp(100)},${sp(8)},${sp(2)}`,
  `x1,7:${sp(10)},${sp(50)}`, `g1,7:${sp(40)},${sp(50)}`, `k1,8:${sp(105)},${sp(50)}:${sp(1)}`, ')',
  'Input:2:./cap/uno.tex', `x2,3:${sp(20)},${sp(80)}`, ']', '}1', 'Postamble:'].join('\n');

const s = SyncTeX.parse(SYN);
const p1 = s.pages.get(1);
check('C3: il lettore trova i file (anche quelli che compaiono in mezzo) e i record della pagina',
  JSON.stringify([...s.inputs]) === JSON.stringify([[1, './lezione.tex'], [2, './cap/uno.tex']]) && p1.length === 6, [[...s.inputs], p1.length]);
const h = p1.find(r => r.t === '(');
check('C3: coordinate in punti PDF (da sp), linea di base dall\'alto', near(h.x, 10) && near(h.y, 50) && near(h.W, 100) && near(h.H, 8) && near(h.D, 2), h);
const inc = p1.find(r => r.tag === 2);
check('C3: il record del file incluso ha la sua riga', inc && inc.line === 3, inc);
check('C3: dal punto alla riga (la crenatura di fine riga, della riga dopo, non conta)', SyncTeX.lineAt(s, 1, 30, 48) === 7 && SyncTeX.lineAt(s, 1, 104, 48) === 7,
  [SyncTeX.lineAt(s, 1, 30, 48), SyncTeX.lineAt(s, 1, 104, 48)]);
const bx = SyncTeX.boxes(s, 1, 7);
check('C3: dalla riga al riquadro, alto quanto la scatola', bx.length === 1 && near(bx[0].x, 10) && near(bx[0].y, 42) && near(bx[0].h, 10), bx);
/* più file: lineMap porta (file, riga) a una chiave del progetto; null per i file da ignorare */
const m = SyncTeX.parse(SYN, (f, l) => f.endsWith('uno.tex') ? 'cap/uno.tex:' + l : f.endsWith('lezione.tex') ? 'lezione.tex:' + l : null);
check('E6: con lineMap ogni record sa file e riga (anche nel file incluso)', m.pages.get(1).find(r => r.tag === 2).sl === 'cap/uno.tex:3' && m.pages.get(1).find(r => r.t === 'x').sl === 'lezione.tex:7');
check('E6: pagina che non c\'è: nessuna riga, nessun riquadro', SyncTeX.lineAt(s, 9, 10, 10) === null && SyncTeX.boxes(s, 9, 7).length === 0);
check('E6: un .synctex vuoto o rotto non fa danni', SyncTeX.parse('').pages.size === 0 && SyncTeX.parse('Content:\n{1\nxx,yy\n}1').pages.get(1).length === 0);

/* ---------- il testo del PDF nel codice (fase C4+) ---------- */
check('C4+: confronto senza accenti, maiuscole, spazi né legature', PdfText.normText('Perché è Difficile') === PdfText.normText('perche e dicile'), PdfText.normText('Perché è Difficile'));
const SRC = String.raw`\documentclass{article}
\title{La legge oraria}
\begin{document}
Il moto \textbf{rettilineo} uniforme.
% un commento con moto
Qui c'è \emph{un'altra} riga \label{sec:moto} con efficienza.
\end{document}
`;
const n = PdfText.normSrc(SRC, SRC.indexOf('Il moto'), SRC.indexOf('% un'));
check('C4+: nel codice si tolgono i comandi ma resta il loro testo', n.t === 'ilmotorettilineouniforme', n.t);
check('C4+: e ogni carattere sa da dove viene', SRC[n.map[n.t.indexOf('rettilineo')]] === 'r' && SRC.slice(n.map[n.t.indexOf('rettilineo')]).startsWith('rettilineo'));
const c = PdfText.normSrc(SRC, SRC.indexOf('% un'), SRC.indexOf('\\end{document}'));
check('C4+: commenti e argomenti che non si vedono (\\label) restano fuori', !c.t.includes('commento') && !c.t.includes('secmoto') && c.t.includes('unaltra'), c.t);
const L = SRC.split('\n').findIndex(l => l.startsWith('Il moto')) + 1;
const hit = PdfText.locate(SRC, PdfText.normText('moto rettilineo'), L);
check('C4+: il testo del PDF si trova vicino alla riga di SyncTeX', hit && hit.exact && SRC.slice(hit.s, hit.e) === 'moto \\textbf{rettilineo', hit && SRC.slice(hit.s, hit.e));
const lig = PdfText.locate(SRC, PdfText.normText('con eciena'), L + 2);
check('C4+: pdf.js perde le legature (ffi): si trova lo stesso', lig && SRC.slice(lig.s, lig.e).startsWith('con e'), lig && SRC.slice(lig.s, lig.e));
const tit = PdfText.locate(SRC, PdfText.normText('La legge oraria'), null);
check('C4+: senza riga si cerca nel preambolo (il titolo)', tit && SRC.slice(tit.s, tit.e) === 'La legge oraria', tit && SRC.slice(tit.s, tit.e));
const fz = PdfText.locate(SRC, PdfText.normText('Il moto rettilinio uniforme'), L);
check('C4+: dove non c\'è uguale esatto, la parte comune più lunga (solo vicino alla riga)', fz && !fz.exact && SRC.slice(fz.s, fz.e).startsWith('Il moto'), fz && SRC.slice(fz.s, fz.e));
check('C4+: niente di simile: null', PdfText.locate(SRC, PdfText.normText('zzzz qqqq'), L) === null);

/* pezzi di getTextContent() già in punti della pagina: quello sotto il punto e la sua «corsa» sulla stessa linea */
const items = [
  { str: 'Il moto', x: 50, base: 100, w: 30, y: 92, h: 10, fs: 10 },
  { str: 'rettilineo', x: 83, base: 100, w: 40, y: 92, h: 10, fs: 10 },
  { str: 'uniforme.', x: 126, base: 100, w: 38, y: 92, h: 10, fs: 10 },
  { str: '3', x: 300, base: 100, w: 5, y: 92, h: 10, fs: 10 },
  { str: 'Qui', x: 50, base: 120, w: 15, y: 112, h: 10, fs: 10 },
];
const it = PdfText.itemAt(items, 90, 96);
check('C4+: il pezzo sotto il punto', it && it.str === 'rettilineo', it);
const run = PdfText.runOf(items, it);
check('C4+: la corsa: i pezzi vicini sulla stessa linea (non il numero di pagina lontano né la riga sotto)', run.map(x => x.str).join(' ') === 'Il moto rettilineo uniforme.', run.map(x => x.str));
const b = PdfText.boxOf(run);
check('C4+: il riquadro della corsa', near(b.x, 50) && near(b.w, 114) && near(b.y, 92), b);
check('C4+: lontano da tutto: nessun pezzo', PdfText.itemAt(items, 500, 500) === null);

const bad = results.filter(r => !r[1]);
console.log(`\n${results.length - bad.length}/${results.length} OK`);
process.exit(bad.length ? 1 : 0);
