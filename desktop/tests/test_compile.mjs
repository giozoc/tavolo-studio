/* Prove del ponte di compilazione (PIANO-COMPILAZIONE.md, fase A2), in Node, senza Electron.
   Con pdflatex vero dove c'è (compilazione, errore, due passaggi, sicurezza); con un pdflatex finto (uno script) per
   il limite di tempo e i pacchetti mancanti di MiKTeX; la coda con un compilatore finto. node tests/test_compile.mjs */
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync, readdirSync, existsSync, writeFileSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const DESK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tex = require(path.join(DESK, 'compile.js'));
const results = [];
function check(name, ok, detail = ''){
  results.push([name, !!ok]);
  console.log((ok ? 'OK   ' : 'FAIL ') + name + (ok ? '' : '  → ' + JSON.stringify(detail).slice(0, 600)));
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const WIN = process.platform === 'win32';

const work = mkdtempSync(path.join(tmpdir(), 'tavolo-prove-a2-'));
const tmp = path.join(work, 'tmp'); (await import('node:fs')).mkdirSync(tmp);
const left = () => readdirSync(tmp).length;
try {
  // --- dove si cerca ---
  const c = tex.candidates({ PATH: '/x/bin', LOCALAPPDATA: 'C:\\Users\\a\\AppData\\Local', ProgramFiles: 'C:\\Program Files' });
  check('A2: si cerca prima nel PATH', c[0] === path.join('/x/bin', WIN ? 'pdflatex.exe' : 'pdflatex'), c.slice(0, 3));
  if (process.platform === 'darwin') check('A2: su Mac anche /Library/TeX/texbin e Homebrew', c.includes('/Library/TeX/texbin/pdflatex') && c.includes('/opt/homebrew/bin/pdflatex'), c);
  if (WIN) check('A2: su Windows anche MiKTeX per l\'utente e per tutti', c.some(x => x.includes('Programs\\MiKTeX')) && c.some(x => x.includes('Program Files\\MiKTeX')), c);

  // --- nomi dei file ---
  const bad = ['../x.tex', '/etc/passwd', 'C:/x.tex', 'a\\b.tex', 'd/../../x', '', 'a;b.tex', 'main.tex', 'main.log'];
  check('A2: nomi pericolosi (e quelli di pdflatex stesso) rifiutati', bad.every(n => !tex.safeName(n)), bad.filter(n => tex.safeName(n)));
  check('A2: nomi normali ammessi', ['dati/v.csv', 'logo.png', 'fig 1.pdf'].every(tex.safeName));
  const rb = await tex.compile({ tex: 'x', files: [{ name: '../fuori.tex', data: 'x' }] }, { path: '/non/esiste' }, { tmp });
  check('A2: con un nome pericoloso non si compila', rb.ok === false && /non ammessi/.test(rb.error) && left() === 0, rb);

  // --- pdflatex finto: limite di tempo e MiKTeX ---
  if (!WIN){
    const slow = path.join(work, 'lento.sh');
    writeFileSync(slow, '#!/bin/sh\nsleep 30\n'); chmodSync(slow, 0o755);
    const t0 = Date.now();
    const r = await tex.compile({ tex: 'x', timeout: 1500 }, { path: slow, miktex: false }, { tmp });
    check('A2: limite di tempo: il processo si ferma e si dice perché', r.ok === false && /interrotta/.test(r.error) && Date.now() - t0 < 8000, [r.error, Date.now() - t0]);
    check('A2: la cartella temporanea si cancella anche dopo l\'arresto', left() === 0, readdirSync(tmp));
    const mk = path.join(work, 'miktex.sh');
    writeFileSync(mk, "#!/bin/sh\nprintf '%s\\n' \"! LaTeX Error: File \\`tcolorbox.sty' not found.\" > main.log\nexit 1\n"); chmodSync(mk, 0o755);
    const r2 = await tex.compile({ tex: 'x' }, { path: mk, miktex: true }, { tmp });
    check('A2: MiKTeX senza un pacchetto: consiglio chiaro con il nome', r2.ok === false && /MiKTeX Console/.test(r2.hint || '') && /tcolorbox\.sty/.test(r2.hint || ''), r2);
    const r3 = await tex.compile({ tex: 'x' }, { path: mk, miktex: false }, { tmp });
    check('A2: con TeX Live niente consiglio su MiKTeX', !r3.hint, r3.hint);
  }

  // --- la coda: una alla volta, un frame nuovo sostituisce quello in coda, un documento mai ---
  const order = [];
  const q = new tex.Queue(async req => { order.push(req.id); await sleep(60); return { ok: true, id: req.id }; });
  const pA = q.push({ id: 'A', job: 'frame' });
  const pB = q.push({ id: 'B', job: 'frame' });
  const pD = q.push({ id: 'D', job: 'documento' });
  const pC = q.push({ id: 'C', job: 'frame' });
  const [rA, rB, rD, rC] = await Promise.all([pA, pB, pD, pC]);
  check('A2: coda: una compilazione alla volta, nell\'ordine', order.join('') === 'ADC', order);
  check('A2: coda: il frame in attesa è sostituito dal più recente', rB.superseded === true && rC.id === 'C' && rA.id === 'A', [rB, rC]);
  check('A2: coda: il documento in attesa non si scarta mai', rD.ok === true && rD.id === 'D', rD);

  // --- con pdflatex vero ---
  const en = await tex.find();
  if (!en){ console.log('(pdflatex non c\'è: le prove con il compilatore vero si saltano)'); }
  else {
    console.log('pdflatex: ' + en.path + ' · ' + en.version);
    check('A2: pdflatex trovato, con la versione', !!en.version && existsSync(en.path), en);
    const DOC = String.raw`\documentclass{beamer}
\begin{document}
\begin{frame}{Dall'app}
  \IfFileExists{dati/v.csv}{\typeout{TROVATO-CSV}}{}
  \IfFileExists{logo.png}{\typeout{TROVATO-PNG}}{}
  Ciao
\end{frame}
\end{document}
`;
    const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
    const r = await tex.compile({ tex: DOC, files: [{ name: 'dati/v.csv', data: 't,v\n0,1' }, { name: 'logo.png', data: png }], synctex: true, timeout: 120000 }, en, { tmp });
    check('A2: compila: PDF vero e log', r.ok && Buffer.from(r.pdf.slice(0, 5)).toString() === '%PDF-' && /Output written/.test(r.log), [r.ok, r.error, r.log.slice(-300)]);
    check('A2: il .synctex torna (compresso, lo apre il frontend)', r.synctex && (typeof r.synctex === 'string' || (r.synctex[0] === 0x1f && r.synctex[1] === 0x8b)));
    check('A2: i file arrivano nella cartella, anche in sottocartelle e in byte', /TROVATO-CSV/.test(r.log) && /TROVATO-PNG/.test(r.log));
    check('A2: la cartella temporanea è cancellata', left() === 0, readdirSync(tmp));

    const e = await tex.compile({ tex: DOC.replace('Ciao', 'Ciao \\foo'), timeout: 120000 }, en, { tmp });
    check('A2: un errore: niente PDF, il log con «!» e la riga (-halt-on-error)', e.ok === false && !e.pdf && /^! Undefined control sequence/m.test(e.log) && /^l\.\d+/m.test(e.log), e.log.slice(-400));

    const TOC = String.raw`\documentclass{article}
\begin{document}
\tableofcontents
\section{Prima}
\end{document}
`;
    const t1 = await tex.compile({ tex: TOC, passes: 1, synctex: false, timeout: 120000 }, en, { tmp });
    const t2 = await tex.compile({ tex: TOC, passes: 2, synctex: false, timeout: 120000 }, en, { tmp });
    check('A2: passes=2 compila due volte nella stessa cartella (l\'indice c\'è)', /No file main\.toc/.test(t1.log) && t2.ok && !/No file main\.toc/.test(t2.log), [/No file main\.toc/.test(t1.log), /No file main\.toc/.test(t2.log)]);

    // sicurezza
    const out = path.join(work, 'fuori.txt'), sh = path.join(work, 'shell.txt'), secret = path.join(work, 'segreto.txt');
    writeFileSync(secret, 'segreto-di-prova\n');
    const SEC_W = String.raw`\documentclass{article}
\begin{document}
\immediate\write18{touch ${sh}}
\newwrite\w \immediate\openout\w=${out} \immediate\write\w{x}\immediate\closeout\w
x
\end{document}
`;
    await tex.compile({ tex: SEC_W, synctex: false, timeout: 120000 }, en, { tmp });
    check('A2: niente shell escape (\\write18 non esegue comandi)', !existsSync(sh));
    check('A2: niente scritture fuori dalla cartella di lavoro', !existsSync(out));
    const SEC_R = String.raw`\documentclass{article}
\begin{document}
\newread\r \immediate\openin\r=${secret} \ifeof\r\typeout{LETTURA-NEGATA}\else\read\r to\l\typeout{LETTO:\l}\fi
x
\end{document}
`;
    const rr = await tex.compile({ tex: SEC_R, synctex: false, timeout: 120000 }, en, { tmp });
    const read = /LETTO:segreto/.test(rr.log);
    if (en.miktex) console.log('NOTA ' + (read ? 'MiKTeX legge file fuori dalla cartella di lavoro (openin_any non vale): vedi «Compilatore LaTeX…»' : 'MiKTeX: letture fuori dalla cartella negate'));
    else check('A2: niente letture fuori dalla cartella di lavoro (openin_any=p)', !read, rr.log.slice(-300));
    check('A2: nessuna cartella temporanea rimasta', left() === 0, readdirSync(tmp));
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
const failed = results.filter(r => !r[1]);
console.log(`\n${results.length - failed.length}/${results.length} OK`);
process.exit(failed.length ? 1 : 0);
