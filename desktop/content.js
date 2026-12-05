/* ============ I CONTENUTI: i file del sito che l'app mostra ============
   Sono gli stessi di GitHub Pages. Il guscio li serve con il protocollo tavolo://app/ (stessa origine per lo Studio e
   per i quattro editor, come su un sito). Si serve solo quello che c'è in ENTRIES: mai .git, desktop/, i test.
   La stessa lista dice che cosa va nello zip dei contenuti (fase A3) e nell'app costruita (fase A4). */
const path = require('path');
const fs = require('fs');

const ENTRIES = ['index.html', 'manifest.webmanifest', 'css', 'js', 'icons', 'apps'];
/* dentro apps/ non servono le prove, le immagini della documentazione, i README né le licenze (si vedono nel repository) */
const SKIP = /(^|\/)(tests|docs|node_modules)(\/|$)|(^|\/)\.|\.md$|(^|\/)LICENSE$/;

/* la cartella dei contenuti: in sviluppo la radice del repository; nell'app costruita resources/content */
function root(app){
  if (process.env.TAVOLO_CONTENT) return path.resolve(process.env.TAVOLO_CONTENT);
  return app && app.isPackaged ? path.join(process.resourcesPath, 'content') : path.resolve(__dirname, '..');
}

/* percorso dell'indirizzo (già senza query) → file dentro base, oppure null se non è ammesso */
function resolve(base, pathname){
  let rel;
  try { rel = decodeURIComponent(pathname); } catch (e) { return null; }
  rel = rel.replace(/^\/+/, '');
  if (!rel) rel = 'index.html';
  if (rel.includes('\0') || rel.includes('\\')) return null;
  const parts = rel.split('/');
  if (parts.some(p => p === '..' || p === '.')) return null;
  if (!ENTRIES.includes(parts[0])) return null;
  if (SKIP.test(rel)) return null;
  const file = path.resolve(base, rel);
  const b = path.resolve(base) + path.sep;
  if (!file.startsWith(b)) return null;
  let st;
  try { st = fs.statSync(file); } catch (e) { return null; }
  if (st.isDirectory()){
    const idx = path.join(file, 'index.html');
    return fs.existsSync(idx) ? idx : null;
  }
  return st.isFile() ? file : null;
}

module.exports = { ENTRIES, SKIP, root, resolve };
