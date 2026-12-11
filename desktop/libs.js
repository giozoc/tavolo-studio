/* ============ LE LIBRERIE DEI CDN, DENTRO L'APP ============
   MathTeX, TableTeX e TikZ caricano MathJax e MathLive da jsDelivr e i caratteri da Google Fonts: sul sito va bene, ma
   l'app per PC deve funzionare anche senza rete (MathTeX senza MathLive non parte). Il guscio (main.js) fa passare le
   richieste https da lookup(url): quello che c'è qui si serve dai pacchetti npm di desktop/node_modules, il resto va in
   rete come prima. Gli editor non cambiano: gli indirizzi restano quelli del CDN, e la SRI degli script si controlla
   sugli stessi byte (jsDelivr serve i file dei pacchetti npm così come sono).
   Modulo Node puro (niente Electron), così si prova da solo: node tests/test_libs.mjs.
   - jsDelivr: https://cdn.jsdelivr.net/npm/<pacchetto>[@versione]/<file>, solo per i pacchetti di NPM. Con la versione
     nell'indirizzo deve essere quella installata (package.json di desktop/, versione fissa); senza versione (i caratteri
     che MathJax chiede da sé: …/npm/@mathjax/mathjax-newcm-font/svg/…) va bene quella installata.
   - Google Fonts: https://fonts.googleapis.com/css2?family=… → un CSS fatto qui con le @font-face dei pacchetti
     @fontsource (stessi nomi delle famiglie); i file dei caratteri da https://fonts.gstatic.com/tavolo/<pacchetto>/files/…
   lookup(url) → {file, type} | {body, type} | null */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, 'node_modules');
const NPM = ['mathjax', 'mathlive', '@mathjax/mathjax-newcm-font'];
/* le famiglie di Google Fonts che usano gli editor → il pacchetto @fontsource con gli stessi caratteri */
const FONTS = { 'JetBrains Mono': 'jetbrains-mono', 'Schibsted Grotesk': 'schibsted-grotesk', 'Fraunces': 'fraunces' };
const GSTATIC = 'https://fonts.gstatic.com/tavolo/';
const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf', '.svg': 'image/svg+xml' };

const versions = new Map();
function installed(pkg){
  if (!versions.has(pkg)){
    let v = null;
    try { v = JSON.parse(fs.readFileSync(path.join(ROOT, ...pkg.split('/'), 'package.json'), 'utf8')).version || null; } catch (e) {}
    versions.set(pkg, v);
  }
  return versions.get(pkg);
}

/* un file dentro base, oppure null: niente «..», barre rovesciate, nomi nascosti né cartelle */
function inside(base, rel){
  if (!rel || rel.includes('\\') || rel.includes('\0')) return null;
  const parts = rel.split('/');
  if (parts.some(p => !p || p === '.' || p === '..' || p.startsWith('.'))) return null;
  const file = path.join(base, ...parts);
  if (!file.startsWith(base + path.sep)) return null;
  try { if (!fs.statSync(file).isFile()) return null; } catch (e) { return null; }
  return file;
}
const typeOf = f => TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream';

function jsdelivr(p){
  const m = /^\/npm\/((?:@[\w.-]+\/)?[\w.-]+?)(?:@([\w.+-]+))?\/(.+)$/.exec(p);
  if (!m || !NPM.includes(m[1])) return null;
  const v = installed(m[1]);
  if (!v || (m[2] && m[2] !== v)) return null;
  const file = inside(path.join(ROOT, ...m[1].split('/')), m[3]);
  return file ? { file, type: typeOf(file) } : null;
}

/* ?family=JetBrains+Mono:wght@400;600&family=Fraunces:ital,opsz,wght@1,9..144,600 → [{pkg, italic, weight}] */
function families(search){
  const out = [];
  for (const f of new URLSearchParams(search).getAll('family')){
    const [name, spec] = f.split(':');
    const pkg = FONTS[name]; if (!pkg) continue;
    if (!spec){ out.push({ pkg, italic: false, weight: 400 }); continue; }
    const [axes, tuples] = spec.split('@');
    const ax = axes.split(','), ki = ax.indexOf('ital'), kw = ax.indexOf('wght');
    for (const t of (tuples || '').split(';')){
      const v = t.split(',');
      out.push({ pkg, italic: ki >= 0 && v[ki] === '1', weight: kw >= 0 ? parseInt(v[kw], 10) || 400 : 400 });
    }
  }
  return out;
}
function fontsCss(search){
  let css = '';
  for (const { pkg, italic, weight } of families(search)){
    const f = inside(path.join(ROOT, '@fontsource', pkg), `${weight}${italic ? '-italic' : ''}.css`);
    if (!f) continue;
    css += fs.readFileSync(f, 'utf8').replace(/url\(\.\/files\//g, `url(${GSTATIC}${pkg}/files/`) + '\n';
  }
  return css;
}
function gstatic(p){
  const m = /^\/tavolo\/([\w-]+)\/(files\/.+)$/.exec(p);
  if (!m || !Object.values(FONTS).includes(m[1])) return null;
  const file = inside(path.join(ROOT, '@fontsource', m[1]), m[2]);
  return file ? { file, type: typeOf(file) } : null;
}

function lookup(url){
  let u; try { u = new URL(url); } catch (e) { return null; }
  if (u.protocol !== 'https:') return null;
  let p; try { p = decodeURIComponent(u.pathname); } catch (e) { return null; }
  if (u.host === 'cdn.jsdelivr.net') return jsdelivr(p);
  if (u.host === 'fonts.gstatic.com') return gstatic(p);
  if (u.host === 'fonts.googleapis.com' && (p === '/css2' || p === '/css')){
    const body = fontsCss(u.search);
    return body ? { body, type: 'text/css; charset=utf-8' } : null;
  }
  return null;
}

module.exports = { lookup, installed, families, ROOT, NPM, FONTS };
