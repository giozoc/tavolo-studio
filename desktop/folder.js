/* ============ LA CARTELLA DI LAVORO (PIANO-COMPILAZIONE.md, fase A2+), come in Visual Studio Code ============
   Modulo Node puro (niente Electron), così si prova da solo: node tests/test_folder.mjs.
   - list(dir): i file della cartella (.tex, immagini, dati) e le sue sottocartelle, senza quelle nascoste (.git, .tavolo)
     né node_modules; per ogni .tex se è una presentazione beamer
   - isText(rel): i file che si aprono e si scrivono come testo (Tavolo EditorTeX): .tex, .bib, .sty, .cls, dati…
   - create(dir, rel, kind) e rename(dir, da, a): nuovo file o cartella, rinomina; mai fuori dalla cartella, mai sopra un
     file che c'è già (EditorTeX, PIANO-EDITORTEX.md fase E1; il cestino lo usa il guscio, con shell.trashItem)
   - resolve(dir, rel): il percorso vero di un file della cartella, oppure null (niente percorsi assoluti, «..», link
     simbolici che portano fuori)
   - read/write: il .tex sul disco; la scrittura passa da un file temporaneo e un rename (mai un file mezzo scritto)
   - buildDir(dir, rel, job): dove LaTeX lavora per quel .tex: <cartella del .tex>/.tavolo/<nome>/<frame|documento>;
     tutti i file di servizio (.aux, .log, .synctex.gz, .nav, .snm, .toc, .out, .vrb) restano lì
   - Watch: avvisa quando la cartella cambia fuori da Tavolo (un altro editor, Git), ignorando .tavolo e le nostre scritture */
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');

const BUILD = '.tavolo';
const MAX_FILES = 3000, MAX_DEPTH = 8, MAX_TEXT = 5 * 1024 * 1024;
const KIND = [
  [/\.(tex|ltx)$/i, 'tex'], [/\.(sty|cls|bib|bst)$/i, 'tex-aux'],
  [/\.(png|jpe?g|pdf|eps|svg|gif)$/i, 'img'], [/\.(csv|tsv|dat|txt)$/i, 'data'],
];
const kindOf = n => (KIND.find(([re]) => re.test(n)) || [null, 'other'])[1];
const TEXT = /\.(tex|ltx|sty|cls|bib|bst|bbx|cbx|lbx|dtx|ins|def|cfg|clo|tikz|pgf|txt|csv|tsv|dat|md)$/i;
const isText = rel => TEXT.test(String(rel || ''));
const skipName = n => n.startsWith('.') || n === 'node_modules' || n === '__pycache__';

/* un .tex è una presentazione se nelle prime righe c'è \documentclass[…]{beamer} */
function isBeamer(abs){
  try {
    const fd = fs.openSync(abs, 'r'); const b = Buffer.alloc(8192);
    const n = fs.readSync(fd, b, 0, b.length, 0); fs.closeSync(fd);
    const head = b.slice(0, n).toString('utf8').replace(/%[^\n]*/g, '');
    return /\\documentclass\s*(\[[^\]]*\])?\s*\{beamer\}/.test(head);
  } catch (e) { return false; }
}

/* → {files: [{rel, kind, beamer?}], dirs: [rel], truncated}, in ordine alfabetico; rel con «/» anche su Windows */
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
        const k = kindOf(e.name);
        const f = { rel: r, kind: k };
        if (k === 'tex') f.beamer = isBeamer(path.join(abs, e.name));
        out.push(f);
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
async function write(dir, rel, text){
  const abs = resolve(dir, rel); if (!abs) throw new Error('File non ammesso: ' + rel);
  if (!/\.(tex|ltx)$/i.test(abs)) throw new Error('Si scrivono solo file .tex');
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

/* un testo qualsiasi della cartella (EditorTeX): come write, ma per tutti i file di testo */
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

/* il nome del lavoro per LaTeX: il nome del file se è semplice, altrimenti «documento» */
const stemOf = rel => path.posix.basename(rel).replace(/\.(tex|ltx)$/i, '');
const jobName = rel => { const s = stemOf(rel); return /^[\w.-]{1,80}$/.test(s) && !/^main$/i.test(s) ? s : 'documento'; };

/* <cartella del .tex>/.tavolo/<nome>/<job>; la crea, e su Windows nasconde .tavolo */
function buildDir(dir, rel, job){
  const abs = resolve(dir, rel); if (!abs) throw new Error('File non ammesso: ' + rel);
  const base = path.join(path.dirname(abs), BUILD);
  const fresh = !fs.existsSync(base);
  const safe = stemOf(rel).replace(/[^\w.-]+/g, '_').slice(0, 80) || 'documento';
  const d = path.join(base, safe, job === 'documento' ? 'documento' : 'frame');
  fs.mkdirSync(d, { recursive: true });
  if (fresh && process.platform === 'win32'){ try { require('child_process').spawn('attrib', ['+h', base], { windowsHide: true }); } catch (e) {} }
  return { dir: d, texDir: path.dirname(abs), pdf: path.join(path.dirname(abs), stemOf(rel) + '.pdf') };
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

module.exports = { list, resolve, read, write, save, create, rename, isText, okName, buildDir, jobName, stemOf, isBeamer, Watch, BUILD };
