/* Il controllo del codice dello Studio con ESLint: npm install, poi npm run lint (dalla cartella principale).

   Gli editor sono script classici, senza moduli: ogni app carica i suoi script nell'ordine del suo index.html e i nomi
   dichiarati al primo livello di uno script (function, class, const, let, var) si vedono da tutti gli altri. Per non
   tenere a mano l'elenco di questi nomi, qui si leggono gli index.html e, per ogni script, i nomi degli altri script
   della stessa app diventano i suoi globali. Così:
   - no-undef trova un nome che nessuno script dell'app dichiara (un refuso, un nome rinominato solo in parte);
   - no-redeclare trova un nome dichiarato al primo livello in due script della stessa app: con const e let il secondo
     script non parte nemmeno («Identifier has already been declared»), con function vince l'ultimo senza avvisi. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as espree from 'espree';
import globals from 'globals';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const rel = p => path.relative(ROOT, p).split(path.sep).join('/');

/* i nomi dichiarati al primo livello di uno script classico */
function topLevelNames(file){
  const ast = espree.parse(fs.readFileSync(file, 'utf8'), { ecmaVersion: 'latest', sourceType: 'script' });
  const names = [];
  const pattern = p => {
    if (!p) return;
    if (p.type === 'Identifier') names.push(p.name);
    else if (p.type === 'ObjectPattern') p.properties.forEach(q => pattern(q.type === 'RestElement' ? q.argument : q.value));
    else if (p.type === 'ArrayPattern') p.elements.forEach(pattern);
    else if (p.type === 'RestElement') pattern(p.argument);
    else if (p.type === 'AssignmentPattern') pattern(p.left);
  };
  for (const n of ast.body) {
    if ((n.type === 'FunctionDeclaration' || n.type === 'ClassDeclaration') && n.id) names.push(n.id.name);
    else if (n.type === 'VariableDeclaration') n.declarations.forEach(d => pattern(d.id));
  }
  return names;
}

/* gli script locali di una pagina, nell'ordine in cui li carica (senza i CDN e senza vendor/) */
function pageScripts(html){
  const dir = path.dirname(html);
  return [...fs.readFileSync(html, 'utf8').matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)]
    .map(m => m[1].split('?')[0])
    .filter(s => !/^[a-z]+:/i.test(s) && !s.includes('vendor/'))
    .map(s => path.join(dir, s));
}

/* una voce della configurazione per ogni script di ogni pagina: i suoi globali sono i nomi degli altri script.
   Uno script condiviso (fuori da apps/<nome>/, come js/nucleo.js) vede solo gli altri script condivisi: non deve
   usare i nomi di un editor, e con quelli di tutti gli editor insieme no-undef non troverebbe più nulla. */
const PAGES = ['index.html', ...fs.readdirSync(path.join(ROOT, 'apps')).map(a => `apps/${a}/index.html`)]
  .map(p => path.join(ROOT, p)).filter(p => fs.existsSync(p));
const shared = f => !rel(f).startsWith('apps/');
const globalsOf = new Map();   // script → i suoi globali, uniti tra le pagine che lo caricano
for (const html of PAGES) {
  const files = pageScripts(html);
  const names = new Map(files.map(f => [f, topLevelNames(f)]));
  for (const f of files) {
    const g = globalsOf.get(f) || {};
    for (const [other, list] of names) if (other !== f && (!shared(f) || shared(other))) for (const n of list) g[n] = 'writable';
    globalsOf.set(f, g);
  }
}
const pageEntries = [...globalsOf].map(([f, g]) => ({ files: [rel(f)], languageOptions: { globals: g } }));

/* le librerie che arrivano dai CDN o da vendor/, prima degli script */
const LIBS = {
  MathJax: 'writable', MathfieldElement: 'readonly',   // MathTeX, TableTeX, TikZ
  monaco: 'readonly', require: 'readonly',             // EditorTeX: Monaco e il suo caricatore AMD
  pdfjsLib: 'readonly',
};
/* proprietà di window che gli script coprono apposta con un nome loro (function status nell'EditorTeX, const AI nella
   palette degli automi di TikZ): una dichiarazione al primo livello le sostituisce senza errori */
const COVERED = { status: 'off', AI: 'off' };

export default [
  { ignores: ['**/vendor/**', '**/node_modules/**', 'desktop/dist/**', '**/tests/out/**'] },

  /* gli script degli editor e dello Studio, nel browser */
  {
    files: ['js/**/*.js', 'apps/*/js/**/*.js'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'script', globals: { ...globals.browser, ...LIBS, ...COVERED } },
    rules: {
      'no-undef': 'error',
      'no-redeclare': ['error', { builtinGlobals: true }],
    },
  },
  ...pageEntries,
  /* gli script dell'EditorTeX che si provano anche in Node (desktop/tests): module.exports in fondo */
  {
    files: ['apps/editortex/js/04-texlog.js', 'apps/editortex/js/07-objects.js', 'apps/editortex/js/10-index.js', 'apps/editortex/js/12-synctex.js'],
    languageOptions: { globals: { module: 'writable' } },
  },

  /* l'app per PC: il guscio Electron (CommonJS) e le sue prove (moduli) */
  {
    files: ['desktop/**/*.js'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'commonjs', globals: globals.node },
    rules: { 'no-undef': 'error', 'no-redeclare': 'error' },
  },
  {
    files: ['desktop/**/*.mjs', 'eslint.config.mjs'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: globals.node },
    rules: { 'no-undef': 'error', 'no-redeclare': 'error' },
  },
  /* nelle prove molto codice sta in evaluate(() => …) e gira nella pagina, non in Node: lì no-undef non sa dire nulla */
  { files: ['desktop/tests/**/*.mjs'], rules: { 'no-undef': 'off' } },
];
