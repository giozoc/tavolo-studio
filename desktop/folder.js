/* ============ LA CARTELLA DI LAVORO (PIANO-COMPILAZIONE.md, fase A2+), come in Visual Studio Code ============
   Modulo Node puro (niente Electron), così si prova da solo: node tests/test_folder.mjs.
   - list(dir): i file della cartella (.tex, immagini, dati) e le sue sottocartelle, senza quelle nascoste (.git, .tavolo)
     né node_modules
   - isText(rel): i file che si aprono e si scrivono come testo (Tavolo EditorTeX): .tex, .bib, .sty, .cls, dati…
   - create(dir, rel, kind) e rename(dir, da, a): nuovo file o cartella, rinomina; mai fuori dalla cartella, mai sopra un
     file che c'è già (EditorTeX, PIANO-EDITORTEX.md fase E1; il cestino lo usa il guscio, con shell.trashItem)
   - resolve(dir, rel): il percorso vero di un file della cartella, oppure null (niente percorsi assoluti, «..», link
     simbolici che portano fuori)
   - read/save: un file di testo sul disco; la scrittura passa da un file temporaneo e un rename (mai un file mezzo scritto)
   - docDir(dir, rel): dove LaTeX compila il documento (Tavolo EditorTeX): nella cartella del .tex, come LaTeX da solo;
     i file di servizio (.aux, .log, .toc, .bbl, .synctex.gz…) e il PDF restano lì, accanto al .tex
   - buildDir(dir, rel, job): una cartella di lavoro fuori dal progetto (<tmp>/tavolo-studio-build/…) per compile.js,
     che ci scrive un suo .tex; removeBuild(root) la toglie
   - removeLegacy(dir, rel): la vecchia .tavolo accanto al .tex (fino a dicembre 2026), che si toglie
   - Watch: avvisa quando la cartella cambia fuori da Tavolo (un altro editor, Git), ignorando .tavolo e le nostre scritture */
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');

const os = require('os');
const crypto = require('crypto');

const BUILD = '.tavolo';   /* la vecchia cartella dei file di servizio accanto al .tex (fino a dicembre 2026) */
/* per le prove: TAVOLO_BUILD_ROOT al posto della cartella temporanea del sistema */
const buildRoot = () => path.join(process.env.TAVOLO_BUILD_ROOT || os.tmpdir(), 'tavolo-studio-build');
const MAX_FILES = 3000, MAX_DEPTH = 8, MAX_TEXT = 5 * 1024 * 1024;
const KIND = [
  [/\.(tex|ltx)$/i, 'tex'], [/\.(sty|cls|bib|bst)$/i, 'tex-aux'],
  [/\.(png|jpe?g|pdf|eps|svg|gif)$/i, 'img'], [/\.(csv|tsv|dat|txt)$/i, 'data'],
];
const kindOf = n => (KIND.find(([re]) => re.test(n)) || [null, 'other'])[1];
const TEXT = /\.(tex|ltx|sty|cls|bib|bst|bbx|cbx|lbx|dtx|ins|def|cfg|clo|tikz|pgf|txt|csv|tsv|dat|md)$/i;
const isText = rel => TEXT.test(String(rel || ''));
const skipName = n => n.startsWith('.') || n === 'node_modules' || n === '__pycache__';

/* → {files: [{rel, kind}], dirs: [rel], truncated}, in ordine alfabetico; rel con «/» anche su Windows */
function list(dir){
  const out = [], dirs = [];
  let truncated = false;
  (function walk(abs, rel, depth){
    if (depth > MAX_DEPTH || out.length >= MAX_FILES){ truncated = true; return; }
    let ents = [];
    try { ents = fs.readdirSync(abs, { withFileTypes: true }); } catch (e) { return; }
    ents.sort((a, b) => a.name.localeCompare(b.name, 'it', { sensitivity: 'base' }));
    for (const e of ents){
      if (skipName(e.name)) continue;
      const r = rel ? rel + '/' + e.name : e.name;
      if (e.isDirectory()){ dirs.push(r); walk(path.join(abs, e.name), r, depth + 1); }
      else if (e.isFile()){
        if (out.length >= MAX_FILES){ truncated = true; return; }
        out.push({ rel: r, kind: kindOf(e.name) });
      }
    }
  })(dir, '', 0);
  return { files: out, dirs, truncated };
}

/* il percorso vero di rel dentro dir, o null */
function resolve(dir, rel){
  rel = String(rel || '');
  if (!rel || rel.length > 400 || rel.includes('\0')) return null;
  if (path.isAbsolute(rel) || /^[a-z]:/i.test(rel) || rel.includes('\\')) return null;
  const parts = rel.split('/');
  if (parts.some(p => p === '' || p === '.' || p === '..' || p.startsWith('.'))) return null;
  let root;
  try { root = fs.realpathSync(dir); } catch (e) { return null; }
  const abs = path.resolve(root, ...parts);
  if (!abs.startsWith(root + path.sep)) return null;
  /* un link simbolico (del file o di una cartella in mezzo) non deve portare fuori */
  try {
    const real = fs.realpathSync(abs);
    if (!real.startsWith(root + path.sep)) return null;
  } catch (e) {
    /* il file non c'è ancora: basta che la sua cartella sia dentro */
    try { const rd = fs.realpathSync(path.dirname(abs)); if (rd !== root && !rd.startsWith(root + path.sep)) return null; } catch (e2) { return null; }
  }
  return abs;
}

async function read(dir, rel){
  const abs = resolve(dir, rel); if (!abs) throw new Error('File non ammesso: ' + rel);
  const st = await fsp.stat(abs);
  if (st.size > MAX_TEXT) throw new Error('File troppo grande');
  /* i fine riga come nell'editor (\n); write rimette \r\n se il file li aveva */
  return (await fsp.readFile(abs, 'utf8')).replace(/^﻿/, '').replace(/\r\n?/g, '\n');
}

/* scrittura sicura: file temporaneo accanto, poi rename; i fine riga restano quelli che il file aveva (\r\n su Windows) */
/* un file di testo della cartella (EditorTeX): .tex, .bib, dati…; mantiene i ritorni a capo di Windows se c'erano */
async function save(dir, rel, text){
  if (!isText(rel)) throw new Error('Si scrivono solo file di testo: ' + rel);
  const abs = resolve(dir, rel); if (!abs) throw new Error('File non ammesso: ' + rel);
  text = String(text);
  if (Buffer.byteLength(text) > MAX_TEXT) throw new Error('File troppo grande');
  let crlf = false;
  try { const old = await fsp.readFile(abs, 'utf8'); crlf = /\r\n/.test(old); } catch (e) {}
  const data = crlf ? text.replace(/\r?\n/g, '\r\n') : text;
  const tmp = path.join(path.dirname(abs), `.${path.basename(abs)}.tavolo-${process.pid}-${Date.now()}`);
  await fsp.writeFile(tmp, data, 'utf8');
  try { await fsp.rename(tmp, abs); }
  catch (e) { await fsp.rm(tmp, { force: true }).catch(() => {}); throw e; }
  return { ok: true };
}

/* un nome di file o cartella accettabile: niente separatori, niente nomi nascosti o riservati */
function okName(n){
  return typeof n === 'string' && n.length > 0 && n.length <= 120 && !/[\/\\:*?"<>|\0]/.test(n) && !n.startsWith('.') && n.trim() === n
    && !/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(n);
}
const exists = abs => { try { fs.lstatSync(abs); return true; } catch (e) { return false; } };

/* nuovo file (vuoto, solo di testo) o nuova cartella; la cartella che lo contiene deve esserci già */
async function create(dir, rel, kind = 'file'){
  rel = String(rel || '');
  const name = rel.split('/').pop();
  if (!okName(name)) throw new Error('Nome non valido: ' + name);
  if (kind === 'file' && !isText(rel)) throw new Error('Si creano solo file di testo (.tex, .bib, …)');
  const abs = resolve(dir, rel); if (!abs) throw new Error('Percorso non ammesso: ' + rel);
  if (!fs.existsSync(path.dirname(abs))) throw new Error('La cartella non c\'è');
  if (exists(abs)) throw new Error('C\'è già «' + name + '»');
  if (kind === 'dir') await fsp.mkdir(abs);
  else await fsp.writeFile(abs, '', { encoding: 'utf8', flag: 'wx' });
  return { ok: true, rel };
}

/* rinomina (anche spostando in un'altra cartella della stessa cartella di lavoro); mai sopra qualcosa che c'è già */
async function rename(dir, from, to){
  const a = resolve(dir, from); if (!a || !exists(a)) throw new Error('Non trovato: ' + from);
  const name = String(to || '').split('/').pop();
  if (!okName(name)) throw new Error('Nome non valido: ' + name);
  const b = resolve(dir, to); if (!b) throw new Error('Percorso non ammesso: ' + to);
  const st = fs.statSync(a);
  if (st.isFile() && isText(from) && !isText(to) && !/\.[a-z0-9]+$/i.test(name)) throw new Error('Manca l\'estensione (.tex, .bib, …)');
  if (a.toLowerCase() !== b.toLowerCase() && exists(b)) throw new Error('C\'è già «' + name + '»');
  if (st.isDirectory() && (b + path.sep).startsWith(a + path.sep)) throw new Error('Una cartella non va dentro se stessa');
  if (!fs.existsSync(path.dirname(b))) throw new Error('La cartella non c\'è');
  await fsp.rename(a, b);
  return { ok: true, rel: to };
}

/* il nome del lavoro per LaTeX: il nome del file se è semplice. Con spazi, accenti o altri caratteri (che pdflatex
   e xelatex non trattano allo stesso modo in -jobname) un nome solo suo: le lettere senza accenti, i trattini bassi e
   un'impronta del nome vero («Tesi finale.tex» → Tesi_finale-3fa2c1). Sempre lo stesso per lo stesso file (i file di
   servizio servono la volta dopo) e mai quello di un altro documento della cartella: prima era «documento» per tutti,
   e compilando «Tesi finale.tex» si cancellava il documento.pdf di un documento.tex accanto */
const stemOf = rel => path.posix.basename(rel).replace(/\.(tex|ltx)$/i, '');
const jobName = rel => {
  const s = stemOf(rel);
  if (/^[\w.-]{1,80}$/.test(s)) return s;
  const ascii = s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.-]+/g, '_').replace(/^[_.]+|_+$/g, '').slice(0, 60);
  return (ascii || 'documento') + '-' + crypto.createHash('sha1').update(s).digest('hex').slice(0, 6);
};

/* il documento si compila nella cartella del suo .tex: lì restano i file di servizio e il PDF */
function docDir(dir, rel){
  const abs = resolve(dir, rel); if (!abs) throw new Error('File non ammesso: ' + rel);
  return { dir: path.dirname(abs), texDir: path.dirname(abs), pdf: path.join(path.dirname(abs), stemOf(rel) + '.pdf') };
}
/* per compile.js (che scrive un suo .tex): <tmp>/tavolo-studio-build/<impronta>/<frame|documento>, fuori dal progetto */
function buildDir(dir, rel, job){
  const abs = resolve(dir, rel); if (!abs) throw new Error('File non ammesso: ' + rel);
  let real = abs; try { real = fs.realpathSync(abs); } catch (e) {}
  const safe = stemOf(rel).replace(/[^\w.-]+/g, '_').slice(0, 40) || 'documento';
  const root = path.join(buildRoot(), safe + '-' + crypto.createHash('sha1').update(real).digest('hex').slice(0, 12));
  const d = path.join(root, job === 'documento' ? 'documento' : 'frame');
  fs.mkdirSync(d, { recursive: true });
  return { dir: d, root, texDir: path.dirname(abs), pdf: path.join(path.dirname(abs), stemOf(rel) + '.pdf') };
}
/* toglie una cartella di lavoro: solo se sta davvero dentro quella di Tavolo */
function removeBuild(root){
  const base = buildRoot(), r = path.resolve(String(root || ''));
  if (path.dirname(r) !== base) return false;
  try { fs.rmSync(r, { recursive: true, force: true }); return true; } catch (e) { return false; }
}
/* la vecchia .tavolo/<nome> accanto al .tex (con dentro una copia delle sottocartelle e del PDF): si toglie, e
   .tavolo stessa se resta vuota. Dentro c'erano solo file di servizio scritti da Tavolo */
function removeLegacy(dir, rel){
  const abs = resolve(dir, rel); if (!abs) return false;
  const base = path.join(path.dirname(abs), BUILD);
  const safe = stemOf(rel).replace(/[^\w.-]+/g, '_').slice(0, 80) || 'documento';
  const mine = path.join(base, safe);
  if (!fs.existsSync(mine)) return false;
  for (const j of ['documento', 'frame']) try { fs.rmSync(path.join(mine, j), { recursive: true, force: true }); } catch (e) {}
  try { fs.rmdirSync(mine); } catch (e) {}
  try { fs.rmdirSync(base); } catch (e) {}
  return !fs.existsSync(mine);
}

/* ---------- osservare la cartella ---------- */
class Watch {
  /* onChange({files}) quando cambia l'elenco; onFile(rel) quando cambia un file (non in .tavolo né nascosto) */
  constructor(dir, { onList, onFile }){
    this.dir = dir; this.t = null; this.touched = new Set();
    try {
      this.w = fs.watch(dir, { recursive: true }, (ev, name) => {
        const rel = String(name || '').split(path.sep).join('/');
        if (rel && rel.split('/').some(skipName)) return;
        if (rel) this.touched.add(rel);
        clearTimeout(this.t);
        this.t = setTimeout(() => {
          const t = [...this.touched]; this.touched.clear();
          try { onList(list(dir)); } catch (e) {}
          for (const r of t) try { onFile(r); } catch (e) {}
        }, 250);
      });
      this.w.on('error', () => {});
    } catch (e) { this.w = null; }
  }
  close(){ clearTimeout(this.t); try { this.w && this.w.close(); } catch (e) {} }
}

module.exports = { list, resolve, read, save, create, rename, isText, okName, docDir, buildDir, removeBuild, removeLegacy, buildRoot, jobName, stemOf, Watch, BUILD };
