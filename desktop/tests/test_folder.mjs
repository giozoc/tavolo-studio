/* Prove della cartella di lavoro (PIANO-COMPILAZIONE.md, fase A2+), in Node, senza Electron.
   Elenco dei file, percorsi pericolosi rifiutati (anche con link simbolici), scrittura sicura che conserva i fine riga;
   con pdflatex vero: compilazione nella cartella, immagini e \input presi da lì, file di servizio solo in .tavolo,
   PDF del documento accanto al .tex. Per Tavolo EditorTeX (PIANO-EDITORTEX.md, fase E1): sottocartelle nell'elenco,
   file di testo, nuovo file e cartella, rinomina, mai fuori dalla cartella. node tests/test_folder.mjs */
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync, readdirSync, existsSync, writeFileSync, readFileSync, mkdirSync, symlinkSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const DESK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const folder = require(path.join(DESK, 'folder.js'));
const tex = require(path.join(DESK, 'compile.js'));
/* le cartelle di lavoro di LaTeX in una cartella delle prove, non in quella temporanea vera */
process.env.TAVOLO_BUILD_ROOT = mkdtempSync(path.join(tmpdir(), 'tavolo-prove-build-'));
const results = [];
function check(name, ok, detail = ''){
  results.push([name, !!ok]);
  console.log((ok ? 'OK   ' : 'FAIL ') + name + (ok ? '' : '  → ' + JSON.stringify(detail).slice(0, 600)));
}
const WIN = process.platform === 'win32';
const LEZ = String.raw`\documentclass[aspectratio=169]{beamer}
\begin{document}
\begin{frame}[fragile]{Nella cartella}
  \includegraphics[width=1cm]{img/logo.png}
  \input{cap/uno}
  Ciao
\end{frame}
\end{document}
`;
const tree = d => { const out = []; (function w(a, r){ for (const e of readdirSync(a, { withFileTypes: true })){ const x = r ? r + '/' + e.name : e.name; if (e.isDirectory()) w(path.join(a, e.name), x); else out.push(x); } })(d, ''); return out.sort(); };

const work = mkdtempSync(path.join(tmpdir(), 'tavolo-prove-a2bis-'));
try {
  const dir = path.join(work, 'progetto');
  mkdirSync(path.join(dir, 'img'), { recursive: true }); mkdirSync(path.join(dir, 'cap')); mkdirSync(path.join(dir, '.git')); mkdirSync(path.join(dir, 'node_modules'));
  writeFileSync(path.join(dir, 'lezione.tex'), LEZ);
  writeFileSync(path.join(dir, 'articolo.tex'), '\\documentclass{article}\n\\begin{document}x\\end{document}\n');
  writeFileSync(path.join(dir, 'cap', 'uno.tex'), 'Testo dal capitolo\n');
  copyFileSync(path.join(DESK, '..', 'icons', 'icon-192.png'), path.join(dir, 'img', 'logo.png'));
  writeFileSync(path.join(dir, 'dati.csv'), 't,v\n0,1\n');
  writeFileSync(path.join(dir, '.git', 'HEAD'), 'x'); writeFileSync(path.join(dir, 'node_modules', 'a.js'), 'x'); writeFileSync(path.join(dir, '.nascosto.tex'), 'x');
  writeFileSync(path.join(work, 'segreto.txt'), 'segreto');

  // --- elenco ---
  const l = folder.list(dir);
  const rels = l.files.map(f => f.rel);
  check('A2+: l\'elenco ha i .tex, le immagini e i dati, anche nelle sottocartelle', ['articolo.tex', 'cap/uno.tex', 'dati.csv', 'img/logo.png', 'lezione.tex'].every(r => rels.includes(r)), rels);
  check('A2+: niente cartelle e file nascosti (.git, .tavolo) né node_modules', !rels.some(r => /(^|\/)\.|node_modules/.test(r)), rels);
  const kinds = Object.fromEntries(l.files.map(f => [f.rel, f.kind]));
  check('A2+: il tipo di ogni file (.tex, immagine, dati)', kinds['lezione.tex'] === 'tex' && kinds['articolo.tex'] === 'tex' && kinds['img/logo.png'] === 'img' && kinds['dati.csv'] === 'data', kinds);

  // --- percorsi ---
  const bad = ['../segreto.txt', '/etc/passwd', 'C:/x.tex', 'cap\\uno.tex', 'cap/../../segreto.txt', '', '.git/HEAD', 'cap/./uno.tex', '.nascosto.tex'];
  check('A2+: percorsi pericolosi o nascosti rifiutati', bad.every(r => folder.resolve(dir, r) === null), bad.filter(r => folder.resolve(dir, r) !== null));
  check('A2+: percorsi normali ammessi', folder.resolve(dir, 'cap/uno.tex') && folder.resolve(dir, 'nuovo.tex'));
  if (!WIN){
    symlinkSync(path.join(work, 'segreto.txt'), path.join(dir, 'link.tex'));
    symlinkSync(work, path.join(dir, 'fuori'));
    check('A2+: un link simbolico che porta fuori dalla cartella è rifiutato', folder.resolve(dir, 'link.tex') === null && folder.resolve(dir, 'fuori/segreto.txt') === null);
    let err = null; try { await folder.read(dir, 'link.tex'); } catch (e) { err = e.message; }
    check('A2+: e non si legge', /non ammesso/.test(err || ''), err);
  }

  // --- lettura e scrittura ---
  check('A2+: lettura del .tex', (await folder.read(dir, 'lezione.tex')) === LEZ);
  await folder.save(dir, 'lezione.tex', LEZ.replace('Ciao', 'Ciao dal disco'));
  check('A2+: scrittura del .tex', readFileSync(path.join(dir, 'lezione.tex'), 'utf8').includes('Ciao dal disco'));
  check('A2+: nessun file temporaneo rimasto dopo la scrittura', !readdirSync(dir).some(n => n.includes('tavolo-')), readdirSync(dir));
  writeFileSync(path.join(dir, 'win.tex'), 'a\r\nb\r\n');
  check('A2+: un file con \\r\\n si legge con \\n', (await folder.read(dir, 'win.tex')) === 'a\nb\n');
  await folder.save(dir, 'win.tex', 'a\nb\nc\n');
  check('A2+: e si riscrive con \\r\\n, come era', readFileSync(path.join(dir, 'win.tex'), 'utf8') === 'a\r\nb\r\nc\r\n');
  let e1 = null; try { await folder.save(dir, 'img/logo.png', 'x'); } catch (e) { e1 = e.message; }
  let e2 = null; try { await folder.save(dir, '../fuori.tex', 'x'); } catch (e) { e2 = e.message; }
  check('A2+: si scrivono solo file di testo dentro la cartella', /solo file di testo/.test(e1 || '') && /non ammesso/.test(e2 || '') && !existsSync(path.join(work, 'fuori.tex')), [e1, e2]);

  // --- dove lavora LaTeX ---
  const real = (await import('node:fs')).realpathSync(dir);
  const b = folder.buildDir(dir, 'lezione.tex', 'frame');
  check('A2+: i file di servizio vanno fuori dal progetto, nella cartella temporanea di Tavolo', b.dir.startsWith(folder.buildRoot() + path.sep) && path.basename(b.dir) === 'frame' && existsSync(b.dir) && !b.dir.startsWith(real) && b.pdf === path.join(real, 'lezione.pdf'), b);
  const b2 = folder.buildDir(dir, 'cap/uno.tex', 'documento');
  check('A2+: ogni .tex ha la sua cartella di lavoro; il PDF va accanto al .tex', b2.root !== b.root && path.basename(b2.dir) === 'documento' && b2.texDir === path.join(real, 'cap') && b2.pdf === path.join(real, 'cap', 'uno.pdf'), b2);
  check('A2+: lo stesso .tex ha sempre la stessa cartella di lavoro (i file di servizio servono la volta dopo)', folder.buildDir(dir, 'cap/uno.tex', 'documento').dir === b2.dir);
  check('A2+: nome del lavoro: quello del file, se semplice', folder.jobName('lezione.tex') === 'lezione' && folder.jobName('main.tex') === 'main');
  {
    const a = folder.jobName('cap/la mia lezione.tex'), b = folder.jobName('Relazione è.tex'), c = folder.jobName('论文.tex');
    check('A2+: nome del lavoro con spazi o accenti: solo suo, stabile, mai «documento» per tutti',
      /^la_mia_lezione-[0-9a-f]{6}$/.test(a) && /^Relazione_e-[0-9a-f]{6}$/.test(b) && /^documento-[0-9a-f]{6}$/.test(c)
      && a === folder.jobName('altra/la mia lezione.tex') && folder.jobName('Tesi finale.tex') !== folder.jobName('Tesi  finale.tex'), [a, b, c]);
  }
  const dd = folder.docDir(dir, 'cap/uno.tex');
  check('E2: il documento si compila nella cartella del suo .tex (lì i file di servizio e il PDF)', dd.dir === path.join(real, 'cap') && dd.texDir === dd.dir && dd.pdf === path.join(real, 'cap', 'uno.pdf'), dd);
  check('A2+: removeBuild toglie la cartella di lavoro, e solo dentro quella di Tavolo', folder.removeBuild(b2.root) && !existsSync(b2.root) && !folder.removeBuild(real) && existsSync(real));
  /* la vecchia .tavolo accanto al .tex (copia delle sottocartelle e del PDF) si toglie */
  mkdirSync(path.join(dir, 'cap', '.tavolo', 'uno', 'documento', 'img'), { recursive: true });
  writeFileSync(path.join(dir, 'cap', '.tavolo', 'uno', 'documento', 'uno.pdf'), 'x');
  check('A2+: removeLegacy toglie la vecchia .tavolo/<nome>, e .tavolo se resta vuota', folder.removeLegacy(dir, 'cap/uno.tex') && !existsSync(path.join(dir, 'cap', '.tavolo')) && existsSync(path.join(dir, 'cap', 'uno.tex')));
  mkdirSync(path.join(dir, '.tavolo'), { recursive: true });   /* per le prove dell'osservatore qui sotto */

  // --- osservare la cartella ---
  const seen = { list: 0, files: [] };
  const w = new folder.Watch(dir, { onList: () => { seen.list++; }, onFile: r => seen.files.push(r) });
  await new Promise(r => setTimeout(r, 200));
  writeFileSync(path.join(dir, 'lezione.tex'), LEZ);
  writeFileSync(path.join(dir, '.tavolo', 'rumore.aux'), 'x');
  await new Promise(r => setTimeout(r, 900));
  w.close();
  check('A2+: si vede quando un file cambia fuori da Tavolo', seen.files.includes('lezione.tex') && seen.list >= 1, seen);
  check('A2+: i cambiamenti dentro .tavolo non contano', !seen.files.some(r => r.includes('.tavolo')), seen.files);

  // --- con pdflatex vero ---
  // --- E1: l'EditorTeX (sottocartelle, file di testo, nuovo, rinomina) ---
  {
    const l = folder.list(dir);
    check('E1: l\'elenco ha anche le sottocartelle, non quelle nascoste', JSON.stringify(l.dirs) === JSON.stringify(['cap', 'img']), l.dirs);
    check('E1: file di testo: .tex, .bib, .sty, .csv sì; immagini e PDF no',
      ['a.tex', 'b.bib', 'c.sty', 'd.csv', 'e.cls', 'cap/f.txt'].every(folder.isText) && !['a.png', 'a.pdf', 'a', 'a.exe', 'tex'].some(folder.isText));
    await folder.create(dir, 'cap/nuovo.tex', 'file');
    check('E1: nuovo file vuoto nella sottocartella', readFileSync(path.join(dir, 'cap', 'nuovo.tex'), 'utf8') === '');
    await folder.create(dir, 'figure', 'dir');
    check('E1: nuova cartella', existsSync(path.join(dir, 'figure')) && folder.list(dir).dirs.includes('figure'));
    const no = async f => { try { await f(); return false; } catch (e) { return true; } };
    check('E1: niente nuovo file sopra uno che c\'è già', await no(() => folder.create(dir, 'lezione.tex')) && readFileSync(path.join(dir, 'lezione.tex'), 'utf8') === LEZ);
    check('E1: niente nuovi file fuori dalla cartella o con nomi strani',
      await no(() => folder.create(dir, '../fuori.tex')) && await no(() => folder.create(dir, '/tmp/x.tex')) && await no(() => folder.create(dir, '.nascosto.tex'))
      && await no(() => folder.create(dir, 'a:b.tex')) && await no(() => folder.create(dir, 'manca/dentro.tex')) && !existsSync(path.join(work, 'fuori.tex')));
    check('E1: si creano solo file di testo', await no(() => folder.create(dir, 'virus.exe')) && await no(() => folder.create(dir, 'img/x.png')));
    await folder.save(dir, 'cap/nuovo.tex', 'Ciao\n');
    await folder.rename(dir, 'cap/nuovo.tex', 'cap/secondo.tex');
    check('E1: rinomina un file', !existsSync(path.join(dir, 'cap', 'nuovo.tex')) && readFileSync(path.join(dir, 'cap', 'secondo.tex'), 'utf8') === 'Ciao\n');
    await folder.rename(dir, 'figure', 'disegni');
    check('E1: rinomina una cartella', existsSync(path.join(dir, 'disegni')) && !existsSync(path.join(dir, 'figure')));
    check('E1: la rinomina non va sopra un file che c\'è, né fuori, né dentro se stessa',
      await no(() => folder.rename(dir, 'cap/secondo.tex', 'lezione.tex')) && await no(() => folder.rename(dir, 'cap/secondo.tex', '../via.tex'))
      && await no(() => folder.rename(dir, 'cap', 'cap/dentro')) && await no(() => folder.rename(dir, 'nonc-e.tex', 'x.tex'))
      && readFileSync(path.join(dir, 'lezione.tex'), 'utf8') === LEZ);
    check('E1: save scrive i file di testo, non gli altri', await no(() => folder.save(dir, 'img/logo.png', 'x')) && await no(() => folder.save(dir, '../x.tex', 'x')));
    await folder.save(dir, 'dati.csv', 't,v\n0,2\n');
    check('E1: save scrive anche i dati (.csv)', readFileSync(path.join(dir, 'dati.csv'), 'utf8') === 't,v\n0,2\n');
    rmSync(path.join(dir, 'cap', 'secondo.tex')); rmSync(path.join(dir, 'disegni'), { recursive: true });
    writeFileSync(path.join(dir, 'dati.csv'), 't,v\n0,1\n');
  }

  const en = await tex.find();
  if (!en) console.log('(pdflatex non c\'è: le prove con il compilatore vero si saltano)');
  else {
    /* un altro editor ha compilato qui: main.aux e lezione.aux rotti accanto ai .tex, che Tavolo non deve leggere */
    writeFileSync(path.join(dir, 'main.aux'), '\\rottissimo{'); writeFileSync(path.join(dir, 'lezione.aux'), '\\rottissimo{');
    writeFileSync(path.join(dir, 'main.tex'), '\\documentclass{article}\\begin{document}SBAGLIATO\\end{document}');
    const before = tree(dir);
    const fb = folder.buildDir(dir, 'lezione.tex', 'frame');
    const r = await tex.compile({ tex: LEZ, synctex: true, timeout: 120000 }, en, { folder: { dir: fb.dir, texDir: fb.texDir, job: 'main', pdf: null } });
    check('A2+: il frame si compila nella cartella, ignorando main.tex e main.aux di un altro editor', r.ok && /beamer\.cls/.test(r.log) && !/rottissimo/.test(r.log) && Buffer.from(r.pdf.slice(0, 5)).toString() === '%PDF-', [r.error, r.log.slice(-400)]);
    /* nel log del frame le righe vanno a capo a 79 caratteri (anche dentro un percorso lungo) e su Windows le barre sono «\» */
    const flat = r.log.replace(/\r?\n/g, '');
    check('A2+: l\'immagine e il capitolo si prendono dalla cartella del .tex', /img[\\/]logo\.png/.test(flat) && /cap[\\/]uno\.tex/.test(flat), r.log.slice(-600));
    const inBuild = readdirSync(fb.dir);
    check('A2+: i file di servizio restano nella cartella di lavoro (aux, log, synctex, vrb…)', ['main.aux', 'main.log', 'main.synctex.gz', 'main.vrb', 'main.pdf'].every(n => inBuild.includes(n)), inBuild);
    const after = tree(dir).filter(x => !x.startsWith('.tavolo/'));
    check('A2+: fuori da .tavolo la cartella non cambia', JSON.stringify(after) === JSON.stringify(before.filter(x => !x.startsWith('.tavolo/'))), [before, after]);
    writeFileSync(path.join(fb.dir, 'main.aux'), '\\rotto{');
    const r2 = await tex.compile({ tex: LEZ, synctex: true, timeout: 120000 }, en, { folder: { dir: fb.dir, texDir: fb.texDir, job: 'main', pdf: null } });
    check('A2+: un .aux rotto del frame precedente non conta (si riparte pulito)', r2.ok, r2.log.slice(-300));

    const db = folder.buildDir(dir, 'lezione.tex', 'documento');
    const d = await tex.compile({ tex: LEZ, synctex: false, passes: 2, job: 'documento', timeout: 180000 }, en, { folder: { dir: db.dir, texDir: db.texDir, job: folder.jobName('lezione.tex'), pdf: db.pdf } });
    check('A2+: il documento si compila e il PDF va accanto al .tex', d.ok && !/rottissimo/.test(d.log) && d.saved === 'lezione.pdf' && readFileSync(path.join(dir, 'lezione.pdf')).subarray(0, 5).toString() === '%PDF-', [d.error, d.saved]);
    check('A2+: i file di servizio del documento nella sua cartella di lavoro', readdirSync(db.dir).includes('lezione.aux') && readdirSync(db.dir).includes('lezione.log'), readdirSync(db.dir));
    const ed = await tex.compile({ tex: LEZ.replace('Ciao', 'Ciao \\foo'), synctex: false, passes: 2, job: 'documento', timeout: 180000 }, en, { folder: { dir: db.dir, texDir: db.texDir, job: 'lezione', pdf: db.pdf } });
    check('A2+: con un errore il PDF vecchio accanto al .tex resta, e l\'.aux si toglie', !ed.ok && !ed.saved && existsSync(path.join(dir, 'lezione.pdf')) && !existsSync(path.join(db.dir, 'lezione.aux')), [ed.ok, ed.saved]);

    // sicurezza: le stesse regole della fase A2
    const out = path.join(work, 'fuori.txt'), sh = path.join(work, 'shell.txt');
    const SEC = String.raw`\documentclass{article}
\begin{document}
\immediate\write18{touch ${sh}}
\newwrite\w \immediate\openout\w=${out} \immediate\write\w{x}\immediate\closeout\w
x
\end{document}
`;
    await tex.compile({ tex: SEC, synctex: false, timeout: 120000 }, en, { folder: { dir: fb.dir, texDir: fb.texDir, job: 'main', pdf: null } });
    check('A2+: nella cartella niente shell escape né scritture fuori', !existsSync(sh) && !existsSync(out));
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
const failed = results.filter(r => !r[1]);
console.log(`\n${results.length - failed.length}/${results.length} OK`);
rmSync(process.env.TAVOLO_BUILD_ROOT, { recursive: true, force: true });
process.exit(failed.length ? 1 : 0);
