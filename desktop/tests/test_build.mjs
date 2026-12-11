/* Prove della compilazione del documento intero (PIANO-EDITORTEX.md, fase E2): desktop/build.js e il lettore del log
   apps/editortex/js/04-texlog.js. Prima log finti (scritti come quelli di pdflatex con -file-line-error), poi, dove c'è
   pdflatex, compilazioni vere: indice, riferimenti, bibliografia con BibTeX e un file incluso; un errore nel file
   incluso con la riga giusta; il limite di tempo; il motore che manca. cd desktop && node tests/test_build.mjs */
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, existsSync, readFileSync, statSync, realpathSync, readdirSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const build = require('../build.js');
const tex = require('../compile.js');
const folder = require('../folder.js');
const TexLog = require('../../apps/editortex/js/04-texlog.js');

/* le cartelle di lavoro di LaTeX in una cartella delle prove, non in quella temporanea vera */
process.env.TAVOLO_BUILD_ROOT = mkdtempSync(path.join(tmpdir(), 'tavolo-prove-build-'));
const results = [];
function check(name, ok, detail = ''){
  results.push([name, !!ok]);
  console.log((ok ? 'OK   ' : 'FAIL ') + name + (ok ? '' : '  → ' + JSON.stringify(detail).slice(0, 700)));
}

// ---------- il log: file e riga ----------
const R = '/Users/prova/Fisica 3B';
const FILES = ['lezione.tex', 'cap/uno.tex', 'cap/due con spazi.tex', 'main.bib'];
const LOG = [
  'This is pdfTeX, Version 3.141592653-2.6-1.40.27 (MiKTeX 26.5) (preloaded format=pdflatex 2026.5.1)',
  `(${R}/lezione.tex`,
  'LaTeX2e <2025-11-01>',
  '(/usr/local/texlive/2026/texmf-dist/tex/latex/base/article.cls',
  'Document Class: article 2024/06/29 v1.4n Standard LaTeX document class',
  '(/usr/local/texlive/2026/texmf-dist/tex/latex/base/size10.clo))',
  `(./lezione.aux (./cap/uno.aux))`,
  'LaTeX Warning: Reference `s:nessuna\' on page 1 undefined on input line 5.',
  '',
  `(${R}/cap/uno.tex`,
  'Overfull \\hbox (12.3pt too wide) in paragraph at lines 3--3',
  '[]\\OT1/cmr/m/n/10 Una riga (troppo) lunga con parentesi ) ) e altro',
  '',
  'Package hyperref Warning: Token not allowed in a PDF string (Unicode):',
  '(hyperref)                removing `math shift\' on input line 7.',
  '',
  `${R}/cap/uno.tex:9: Undefined control sequence.`,
  'l.9 Testo con \\comandosbagliato',
  '                                  {}',
  ')',
  `(${R}/cap/due con spazi.tex`,
  'LaTeX Warning: Citation `knuth\' on page 2 undefined on input line 4.',
  ')',
  'LaTeX Font Warning: Font shape `OT1/cmr/bx/sc\' undefined',
  '(Font)              using `OT1/cmr/bx/n\' instead on input line 12.',
  '',
  'LaTeX Warning: There were undefined references.',
  'LaTeX Warning: Label(s) may have changed. Rerun to get cross-references right.',
  ')',
].join('\n');
const it = TexLog.parse(LOG, { root: R, files: FILES });
const find = (kind, re) => it.find(x => x.kind === kind && re.test(x.msg));
let x = find('warning', /Reference `s:nessuna' on page 1 undefined/);
check('log: riferimento indefinito con file e riga (input line)', x && x.file === 'lezione.tex' && x.line === 5, it);
x = find('box', /troppo piena/);
check('log: scatola troppo piena nel file incluso, con la riga', x && x.file === 'cap/uno.tex' && x.line === 3 && /12\.3pt too wide/.test(x.msg), x);
x = find('warning', /^hyperref: Token not allowed/);
check('log: avviso di un pacchetto su due righe, con il nome del pacchetto e la riga', x && x.file === 'cap/uno.tex' && x.line === 7 && /removing `math shift'/.test(x.msg), x);
x = find('error', /Undefined control sequence/);
check('log: errore con -file-line-error nel file incluso, con la riga e il contesto', x && x.file === 'cap/uno.tex' && x.line === 9 && x.detail === 'Testo con \\comandosbagliato', x);
x = find('warning', /Citation `knuth'/);
check('log: le parentesi nel contenuto della scatola non confondono la pila; un file con spazi nel nome', x && x.file === 'cap/due con spazi.tex' && x.line === 4, x);
check('log: niente avvisi dei caratteri né «Rerun» (rumore)', !it.some(y => /Font shape|Label\(s\)|Rerun/.test(y.msg)), it.map(y => y.msg));
check('log: niente riassunto «riferimenti indefiniti» se c\'è già l\'avviso preciso', !it.some(y => /Ci sono riferimenti/.test(y.msg)));
check('log: i file di TeX non diventano file del progetto', it.every(y => !y.file || FILES.includes(y.file)), it);

const LOG2 = ['(./doc.tex', '! LaTeX Error: File `pacchettoinesistente.sty\' not found.', '', 'Type X to quit or <RETURN> to proceed,', 'l.3 \\usepackage', '               {pacchettoinesistente}', '! Emergency stop.', ')'].join('\n');
const it2 = TexLog.parse(LOG2, { root: R, files: FILES });
check('log: errore «!» senza file e riga del comando, e niente «Emergency stop»', it2.length === 1 && it2[0].kind === 'error' && it2[0].line === 3 && /pacchettoinesistente\.sty/.test(it2[0].msg), it2);
check('log: il pacchetto che manca', JSON.stringify(TexLog.missing(LOG2)) === '["pacchettoinesistente.sty"]');
check('log: un percorso relativo a un file del progetto', TexLog.relOf(`${R}/cap/uno.tex`, R) === 'cap/uno.tex' && TexLog.relOf(`${R}/.tavolo/lezione/documento/lezione.aux`, R) === null && TexLog.relOf('/altrove/x.tex', R) === null);
{
  /* si compila nella cartella del .tex: i percorsi possono essere relativi a lei, anche con il .tex in una sottocartella */
  const LOGR = ['(main.tex (./uno.tex', 'LaTeX Warning: Reference `x\' on page 1 undefined on input line 5.', ')', './uno.tex:7: Undefined control sequence.', 'l.7 \\foo', ')'].join('\n');
  const m = TexLog.parse(LOGR, { root: R, files: ['cap/main.tex', 'cap/uno.tex', 'altro.tex'], texDir: 'cap' });
  const wr = m.find(y => y.kind === 'warning'), er = m.find(y => y.kind === 'error');
  check('log: percorsi relativi alla cartella del .tex (anche in una sottocartella) → file del progetto', wr && wr.file === 'cap/uno.tex' && wr.line === 5 && er && er.file === 'cap/uno.tex' && er.line === 7, m);
  const m2 = TexLog.parse('(lezione.tex\nlezione.tex:3: Undefined control sequence.\n)', { root: R, files: ['lezione.tex'] });
  check('log: anche senza «./» davanti, se è un file del progetto', m2.some(y => y.kind === 'error' && y.file === 'lezione.tex' && y.line === 3), m2);
}
check('log: percorsi di Windows (barre rovesciate, maiuscole)', TexLog.relOf('C:\\Users\\Prova\\Corso\\cap\\uno.tex', 'c:/users/prova/corso') === 'cap/uno.tex');
check('log: solo il riassunto quando manca l\'avviso preciso', TexLog.parse('LaTeX Warning: There were undefined citations.\n', {}).some(y => y.msg === 'Ci sono citazioni indefinite'));

const BLG = ['This is BibTeX, Version 0.99d', 'Database file #1: main.bib', 'Warning--I didn\'t find a database entry for "nessuno"', 'Warning--empty journal in knuth', '--line 4 of file main.bib',
  'I was expecting a `,\' or a `}\'---line 12 of file main.bib', '(There were 2 warnings)'].join('\n');
const b1 = TexLog.parseBlg(BLG, 'bibtex', { root: R, texDir: '', files: FILES });
check('blg: BibTeX, citazione senza voce', b1.some(y => y.kind === 'warning' && y.msg === 'BibTeX: nessuna voce «nessuno» nei file .bib'), b1);
check('blg: BibTeX, avviso con riga del .bib', b1.some(y => y.kind === 'warning' && y.file === 'main.bib' && y.line === 4), b1);
check('blg: BibTeX, errore di sintassi nel .bib con la riga', b1.some(y => y.kind === 'error' && y.file === 'main.bib' && y.line === 12), b1);
const b2 = TexLog.parseBlg('[0] Config.pm:308> INFO - This is Biber 2.20\n[120] Biber.pm:4419> WARN - I didn\'t find a database entry for \'x\' (section 0)\n[130] Utils.pm:410> ERROR - BibTeX subsystem: /tmp/biber_tmp/main.bib_123.utf8, line 7, syntax error: found "}", expected ","\n', 'biber', { root: R, files: FILES });
check('blg: Biber, avviso ed errore con file e riga', b2.length === 2 && b2[0].kind === 'warning' && b2[1].kind === 'error' && b2[1].file === 'main.bib' && b2[1].line === 7, b2);

// ---------- pdf.js: i byte di vendor/ sono quelli della SRI di 06-pdf.js ----------
{
  const { createHash } = await import('node:crypto');
  const ETX = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '../../apps/editortex');
  const src = readFileSync(path.join(ETX, 'js', '06-pdf.js'), 'utf8');
  const V = /const V = '([^']+)'/.exec(src)[1];
  const want = { 'pdf.min.mjs': /lib: '([^']+)'/.exec(src)[1], 'pdf.worker.min.mjs': /worker: '([^']+)'/.exec(src)[1] };
  const got = {};
  for (const n of Object.keys(want)) got[n] = 'sha384-' + createHash('sha384').update(readFileSync(path.join(ETX, 'vendor', `pdfjs-dist-${V}`, n))).digest('base64');
  const crlf = Object.keys(want).some(n => readFileSync(path.join(ETX, 'vendor', `pdfjs-dist-${V}`, n)).includes('\r\n'));
  check('pdf.js: i file di vendor/ hanno i byte attesi (SRI)' + (crlf ? ' — hanno gli «a capo» CRLF: Git li ha convertiti, vedi .gitattributes' : ''), Object.keys(want).every(n => got[n] === want[n]), { want, got });
}

// ---------- il motore che manca ----------
/* il percorso vero (su macOS /var è /private/var): è quello che TeX scrive nel log, come nell'app (desktop/main.js) */
const tmp = realpathSync(mkdtempSync(path.join(tmpdir(), 'tavolo-build-')));
try {
  let r = await build.compileDocument({ dir: path.join(tmp, 'x'), texDir: tmp, main: 'a.tex', job: 'a', engine: null, engineName: 'xelatex' });
  check('motore: se manca lo si dice, con il consiglio di come installarlo', !r.ok && r.error === 'xelatex non trovato' && /xetex|pdfLaTeX/.test(r.hint), r);
  r = await build.compileDocument({ dir: path.join(tmp, 'x'), texDir: tmp, main: 'a.tex', job: 'a', engine: null, engineName: 'pdflatex' });
  check('motore: senza nessun LaTeX, il consiglio di installarne uno', !r.ok && /MiKTeX|MacTeX/.test(r.hint), r);
  check('motore: «Rerun» si riconosce nei messaggi di LaTeX e dei pacchetti', ['LaTeX Warning: Label(s) may have changed. Rerun to get cross-references right.', 'Package rerunfilecheck Warning: File `x.out\' has changed.\n(rerunfilecheck)                Rerun to get outlines right', 'Package biblatex Warning: Please rerun LaTeX.'].every(s => build.RERUN.test(s)) && !build.RERUN.test('Output written on a.pdf'));

  /* MiKTeX finto: i pacchetti che mancano si installano da soli (--enable-installer); se si ferma con il log tagliato
     (un pacchetto che non è riuscito a installare), il consiglio */
  if (process.platform !== 'win32'){
    const M = path.join(tmp, 'finto'); mkdirSync(M);
    writeFileSync(path.join(M, 'a.tex'), 'x');
    const fake = path.join(M, 'pdflatex.sh');
    writeFileSync(fake, '#!/bin/sh\necho "$@" > a.log\necho "(a.tex (/miktex/tex/latex/beamer/beamer.cls" >> a.log\nexit 1\n'); chmodSync(fake, 0o755);
    r = await build.compileDocument({ ...folder.docDir(M, 'a.tex'), main: 'a.tex', job: 'a', engine: { path: fake, miktex: true }, engineName: 'pdflatex', timeout: 10000 });
    check('MiKTeX: i pacchetti che mancano si installano da soli (--enable-installer)', /--enable-installer/.test(r.log.split('\n')[0]), r.log);
    check('MiKTeX: log tagliato senza errore → il consiglio (connessione, Aggiornamenti)', !r.ok && /MiKTeX si è fermato/.test(r.hint || ''), r.hint);
    r = await build.compileDocument({ ...folder.docDir(M, 'a.tex'), main: 'a.tex', job: 'a', engine: { path: fake, miktex: false }, engineName: 'pdflatex', timeout: 10000 });
    check('TeX Live: niente --enable-installer (è un\'opzione di MiKTeX)', !/--enable-installer/.test(r.log) && !/MiKTeX si è fermato/.test(r.hint || ''), r.log);
  }

  // ---------- compilazioni vere ----------
  const eng = process.env.TAVOLO_PDFLATEX === 'none' ? null : await tex.find();
  if (!eng) console.log('(pdflatex non trovato: le compilazioni vere si saltano)');
  else {
    console.log('pdflatex: ' + eng.version);
    const P = path.join(tmp, 'Corso di prova');   /* con uno spazio nel nome */
    mkdirSync(path.join(P, 'cap'), { recursive: true });
    const LEZ = String.raw`\documentclass{article}
\begin{document}
\tableofcontents
\section{Intro}\label{s:intro}
Vedi la sezione~\ref{s:due} e il libro~\cite{knuth}.
\include{cap/uno}
\bibliographystyle{plain}
\bibliography{refs}
\end{document}
`;
    const UNO = '\\section{Due}\\label{s:due}\nTorna alla sezione~\\ref{s:intro}.\n';
    writeFileSync(path.join(P, 'lezione.tex'), LEZ);
    writeFileSync(path.join(P, 'cap', 'uno.tex'), UNO);
    writeFileSync(path.join(P, 'refs.bib'), '@book{knuth, author={Donald Knuth}, title={The {\\TeX}book}, year={1984}, publisher={Addison-Wesley}}\n');
    const files = ['lezione.tex', 'cap/uno.tex', 'refs.bib'];
    const opt = () => { const b = folder.docDir(P, 'lezione.tex'); return { ...b, main: 'lezione.tex', job: 'lezione', engine: eng, engineName: 'pdflatex', timeout: 120000 }; };
    const o = opt();
    r = await build.compileDocument(o);
    check('vera: il documento con indice, riferimenti, bibliografia e un file incluso si compila', r.ok && r.pdf && r.pdf.length > 1000, { error: r.error, log: r.log.slice(-800) });
    check('vera: BibTeX lanciato da solo, poi i passaggi che servono (come latexmk)', r.bibTool === 'bibtex' && r.passes[0] === 'pdflatex' && r.passes.includes('bibtex') && r.passes.filter(p => p === 'pdflatex').length >= 3 && r.passes.length <= 7, r.passes);
    const aux = readFileSync(path.join(o.dir, 'lezione.aux'), 'utf8'), uaux = readFileSync(path.join(o.dir, 'cap', 'uno.aux'), 'utf8');
    check('vera: riferimenti e indice risolti (anche dal file incluso)', /\\newlabel\{s:due\}\{\{2\}/.test(uaux) && /\\contentsline \{section\}\{\\numberline \{2\}Due\}/.test(readFileSync(path.join(o.dir, 'lezione.toc'), 'utf8')) && /\\bibcite\{knuth\}\{1\}/.test(aux), [aux, uaux]);
    check('vera: la bibliografia c\'è (.bbl con la voce)', /Donald Knuth/.test(readFileSync(path.join(o.dir, 'lezione.bbl'), 'utf8')));
    const msgs = TexLog.parse(r.log, { root: P, files });
    check('vera: nessun avviso di riferimenti o citazioni alla fine', !msgs.some(y => /undefined|indefinit/.test(y.msg)), msgs);
    check('vera: il PDF accanto al .tex', r.saved === 'lezione.pdf' && existsSync(path.join(P, 'lezione.pdf')) && statSync(path.join(P, 'lezione.pdf')).size === r.pdf.length);
    check('vera: c\'è il .synctex per la fase E3, e i file di servizio stanno accanto al .tex (niente .tavolo)', !!r.synctex && o.dir === P && ['lezione.aux', 'lezione.log', 'lezione.toc', 'lezione.bbl', 'lezione.synctex.gz'].every(n => existsSync(path.join(P, n))) && existsSync(path.join(P, 'cap', 'uno.aux')) && !existsSync(path.join(P, '.tavolo')), readdirSync(P));
    check('vera: il .tex principale resta com\'era, e nessun file in più di Tavolo nella cartella', readFileSync(path.join(P, 'lezione.tex'), 'utf8') === LEZ && !readdirSync(P).some(n => /tavolo/i.test(n)), readdirSync(P));
    check('vera: nel log i file del progetto, relativi alla cartella del .tex', /\(lezione\.tex/.test(r.log) && /cap\/uno\.tex/.test(r.log), r.log.slice(0, 600));

    r = await build.compileDocument(opt());
    check('vera: senza cambiamenti basta un passaggio (BibTeX non si rilancia)', r.ok && JSON.stringify(r.passes) === '["pdflatex"]', r.passes);
    writeFileSync(path.join(P, 'refs.bib'), readFileSync(path.join(P, 'refs.bib'), 'utf8').replace('1984', '1986'));
    r = await build.compileDocument(opt());
    check('vera: cambiando il .bib si rilancia BibTeX', r.ok && r.passes.includes('bibtex') && /1986/.test(readFileSync(path.join(o.dir, 'lezione.bbl'), 'utf8')), r.passes);

    /* un riferimento che non c'è: avviso con file e riga, il PDF si fa lo stesso */
    writeFileSync(path.join(P, 'cap', 'uno.tex'), UNO + 'E poi~\\ref{s:nessuna}.\n');
    r = await build.compileDocument(opt());
    const w = TexLog.parse(r.log, { root: P, files }).find(y => y.kind === 'warning' && /s:nessuna/.test(y.msg));
    check('vera: riferimento indefinito nel file incluso → avviso con file e riga, PDF fatto', r.ok && w && w.file === 'cap/uno.tex' && w.line === 3, { w, ok: r.ok });
    check('vera: al massimo 4 passaggi in più di LaTeX', r.passes.filter(p => p === 'pdflatex').length <= 5, r.passes);

    /* un errore nel file incluso */
    const before = readFileSync(path.join(P, 'lezione.pdf'));
    writeFileSync(path.join(P, 'cap', 'uno.tex'), '\\section{Due}\\label{s:due}\nUna riga giusta.\nQui \\comandochenonce{} sbaglia.\n');
    r = await build.compileDocument(opt());
    const e = TexLog.parse(r.log, { root: P, files }).filter(y => y.kind === 'error');
    check('vera: errore nel file incluso → non riuscita, con il file e la riga giusti', !r.ok && e.length >= 1 && e[0].file === 'cap/uno.tex' && e[0].line === 3 && /Undefined control sequence/.test(e[0].msg), { e, err: r.error });
    check('vera: dopo l\'errore il PDF accanto al .tex resta quello di prima', readFileSync(path.join(P, 'lezione.pdf')).equals(before) && !r.pdf);
    check('vera: un .aux rotto non resta per la volta dopo', !existsSync(path.join(o.dir, 'lezione.aux')));
    writeFileSync(path.join(P, 'cap', 'uno.tex'), UNO);
    r = await build.compileDocument(opt());
    check('vera: corretto l\'errore, si ricompila con la bibliografia di prima (BibTeX non serve: le citazioni sono le stesse)', r.ok && !r.passes.includes('bibtex') && /\\bibcite\{knuth\}\{1\}/.test(readFileSync(path.join(o.dir, 'lezione.aux'), 'utf8')), r.passes);

    /* il limite di tempo: un documento che non finisce mai */
    const L = path.join(tmp, 'lungo'); mkdirSync(L);
    writeFileSync(path.join(L, 'infinito.tex'), '\\documentclass{article}\\begin{document}\\def\\x{\\x}\\x\\end{document}\n');
    const t0 = Date.now();
    r = await build.compileDocument({ ...folder.docDir(L, 'infinito.tex'), main: 'infinito.tex', job: 'infinito', engine: eng, engineName: 'pdflatex', timeout: 2500 });
    check('vera: limite di tempo — si ferma e lo dice', !r.ok && /interrotta dopo 3 s|interrotta dopo 2 s/.test(r.error) && Date.now() - t0 < 8000, { error: r.error, ms: Date.now() - t0 });

    /* un pacchetto che non c'è: il consiglio */
    writeFileSync(path.join(L, 'manca.tex'), '\\documentclass{article}\\usepackage{pacchettochenonesiste}\\begin{document}x\\end{document}\n');
    r = await build.compileDocument({ ...folder.docDir(L, 'manca.tex'), main: 'manca.tex', job: 'manca', engine: eng, engineName: 'pdflatex', timeout: 60000 });
    check('vera: pacchetto che manca → il consiglio (MiKTeX Console o tlmgr)', !r.ok && /pacchettochenonesiste\.sty/.test(r.hint || '') && /MiKTeX|tlmgr/.test(r.hint), { hint: r.hint, error: r.error });
    check('vera: senza un PDF di prima, una compilazione non riuscita non lascia un PDF a metà', !existsSync(path.join(L, 'manca.pdf')) && !existsSync(path.join(L, 'infinito.pdf')));

    /* un .tex con spazi nel nome accanto a un documento.tex: prima si compilava come «documento» e si cancellava il
       documento.pdf dell'altro, sovrascrivendone .aux e .log */
    const N = path.join(tmp, 'nomi'); mkdirSync(N);
    writeFileSync(path.join(N, 'documento.tex'), '\\documentclass{article}\\begin{document}Io sono documento.tex\\end{document}\n');
    r = await build.compileDocument({ ...folder.docDir(N, 'documento.tex'), main: 'documento.tex', job: folder.jobName('documento.tex'), engine: eng, engineName: 'pdflatex', timeout: 60000 });
    const docPdf = readFileSync(path.join(N, 'documento.pdf')), docAux = readFileSync(path.join(N, 'documento.aux'));
    writeFileSync(path.join(N, 'Tesi finale.tex'), '\\documentclass{article}\\begin{document}Tesi finale\\end{document}\n');
    r = await build.compileDocument({ ...folder.docDir(N, 'Tesi finale.tex'), main: 'Tesi finale.tex', job: folder.jobName('Tesi finale.tex'), engine: eng, engineName: 'pdflatex', timeout: 60000 });
    check('vera: un nome con spazi si compila, e il PDF va accanto al .tex con il suo nome', r.ok && r.saved === 'Tesi finale.pdf' && existsSync(path.join(N, 'Tesi finale.pdf')), { error: r.error, files: readdirSync(N) });
    check('vera: il documento.pdf e il documento.aux di un altro documento.tex restano com\'erano',
      existsSync(path.join(N, 'documento.pdf')) && readFileSync(path.join(N, 'documento.pdf')).equals(docPdf) && readFileSync(path.join(N, 'documento.aux')).equals(docAux), readdirSync(N));

    /* XeLaTeX, se c'è accanto a pdflatex */
    const xe = build.findTool('xelatex', eng);
    if (xe){
      const xv = await tex.version(xe);
      writeFileSync(path.join(L, 'xe.tex'), '\\documentclass{article}\\begin{document}Perché è così: àèìòù.\\end{document}\n');
      r = await build.compileDocument({ ...folder.docDir(L, 'xe.tex'), main: 'xe.tex', job: 'xe', engine: xv, engineName: 'xelatex', timeout: 120000 });
      check('vera: XeLaTeX scelto nelle Impostazioni', r.ok && JSON.stringify(r.passes) === '["xelatex"]' && /XeTeX/.test(r.log.split('\n')[0]), { error: r.error, log: r.log.slice(0, 300) });
    } else console.log('(xelatex non trovato: prova saltata)');
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

const bad = results.filter(r => !r[1]);
console.log(`\n${results.length - bad.length}/${results.length} OK`);
rmSync(process.env.TAVOLO_BUILD_ROOT, { recursive: true, force: true });
process.exit(bad.length ? 1 : 0);
