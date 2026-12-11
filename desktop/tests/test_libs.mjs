/* Prove delle librerie dei CDN dentro l'app (desktop/libs.js): MathJax, MathLive e i caratteri si servono dai pacchetti
   di desktop/node_modules. Prima in Node: ogni indirizzo CDN scritto negli editor ha la sua copia, con la stessa SRI
   (se si cambia versione negli HTML e non in desktop/package.json, qui si vede); i percorsi che escono non passano.
   Poi l'app vera senza rete (TAVOLO_OFFLINE=1): MathTeX, TableTeX e TikZ partono, MathJax disegna una formula con i
   suoi caratteri, MathLive c'è, i caratteri dell'interfaccia sono quelli di Tavolo. cd desktop && node tests/test_libs.mjs */
import { _electron as electron } from 'playwright';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const libs = require('../libs.js');
const DESK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = path.resolve(DESK, '..');
const results = [];
function check(name, ok, detail = ''){
  results.push([name, !!ok]);
  console.log((ok ? 'OK   ' : 'FAIL ') + name + (ok ? '' : '  → ' + JSON.stringify(detail).slice(0, 600)));
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 15000) => { for (let t = 0; t < ms; t += 100){ try { if (await fn()) return true; } catch (e) {} await sleep(100); } return false; };

// ---------- in Node: gli indirizzi degli editor ----------
const pages = ['index.html', ...readdirSync(path.join(REPO, 'apps')).map(a => `apps/${a}/index.html`)];
const refs = new Map();   /* indirizzo → integrity | '' */
for (const p of pages){
  let html; try { html = readFileSync(path.join(REPO, p), 'utf8'); } catch (e) { continue; }
  for (const m of html.matchAll(/<script[^>]*\bsrc="(https:\/\/cdn\.jsdelivr\.net\/[^"]+)"[^>]*>/g)){
    const sri = /\bintegrity="([^"]+)"/.exec(m[0]);
    refs.set(m[1], sri ? sri[1] : '');
  }
}
check('gli editor caricano MathJax e MathLive da jsDelivr (altrimenti questa prova non serve più)', [...refs.keys()].some(u => /mathjax@/.test(u)) && [...refs.keys()].some(u => /mathlive@/.test(u)), [...refs.keys()]);
for (const [u, sri] of refs){
  const hit = libs.lookup(u);
  check(`copia nell'app: ${u.replace('https://cdn.jsdelivr.net/npm/', '')}`, hit && hit.file, 'manca in desktop/node_modules, o con un\'altra versione: aggiorna desktop/package.json');
  if (hit && hit.file && sri){
    const [alg, want] = sri.split('-');
    const got = createHash(alg).update(readFileSync(hit.file)).digest('base64');
    check(`stessa SRI del CDN: ${path.basename(hit.file)}`, got === want, { got, want });
  }
}
const ml = 'https://cdn.jsdelivr.net/npm/mathlive@' + libs.installed('mathlive');
check('i caratteri di MathLive (fontsDirectory)', !!(libs.lookup(ml + '/fonts/KaTeX_Main-Regular.woff2') || {}).file);
const nc = libs.lookup('https://cdn.jsdelivr.net/npm/@mathjax/mathjax-newcm-font/svg/dynamic/calligraphic.js');
check('i caratteri di MathJax, chiesti senza versione', nc && nc.file && nc.type === 'text/javascript', nc);
check('una versione diversa da quella installata non si serve (va in rete)', libs.lookup('https://cdn.jsdelivr.net/npm/mathjax@3.2.2/tex-svg.js') === null);
check('un pacchetto che non è nella lista non si serve', libs.lookup('https://cdn.jsdelivr.net/npm/playwright@1.65.2/package.json') === null);
check('niente percorsi che escono dal pacchetto', [
  'https://cdn.jsdelivr.net/npm/mathlive/../playwright/package.json',
  'https://cdn.jsdelivr.net/npm/mathlive/%2e%2e/playwright/package.json',
  'https://cdn.jsdelivr.net/npm/mathlive/..%2f..%2fpackage.json',
  'https://cdn.jsdelivr.net/npm/mathlive/fonts%5c..%5c..%5cpackage.json',
  'https://cdn.jsdelivr.net/npm/mathlive/.bin/x',
  'https://fonts.gstatic.com/tavolo/fraunces/files/../../../../package.json',
  'https://fonts.gstatic.com/tavolo/../mathlive/package.json',
  'http://cdn.jsdelivr.net/npm/mathlive/package.json',
].every(u => libs.lookup(u) === null));

const FONTS_URL = /href="(https:\/\/fonts\.googleapis\.com\/css2\?[^"]+)"/.exec(readFileSync(path.join(REPO, 'index.html'), 'utf8'))[1].replace(/&amp;/g, '&');
const css = libs.lookup(FONTS_URL);
const faces = css ? [...css.body.matchAll(/font-family: '([^']+)';\s*font-style: (\w+);[^}]*font-weight: (\d+);/g)].map(m => `${m[1]} ${m[2]} ${m[3]}`) : [];
const want = ['JetBrains Mono normal 400', 'JetBrains Mono normal 600', 'Schibsted Grotesk normal 400', 'Schibsted Grotesk normal 500', 'Schibsted Grotesk normal 600', 'Schibsted Grotesk normal 700', 'Fraunces italic 600'];
check('Google Fonts: il CSS con le famiglie e i pesi chiesti dagli editor', css && want.every(w => faces.includes(w)), faces);
const file = css && /url\((https:\/\/fonts\.gstatic\.com\/[^)]+\.woff2)\)/.exec(css.body);
const f = file && libs.lookup(file[1]);
check('Google Fonts: i file dei caratteri si servono da fonts.gstatic.com/tavolo/…', f && f.file && f.type === 'font/woff2', file && file[1]);

// ---------- l'app vera, senza rete ----------
const data = mkdtempSync(path.join(tmpdir(), 'tavolo-prove-'));
try {
  const app = await electron.launch({ args: [DESK], env: { ...process.env, TAVOLO_USERDATA: data, TAVOLO_OFFLINE: '1', TAVOLO_PDFLATEX: 'none' } });
  const win = await app.firstWindow();
  const errors = [];
  win.on('pageerror', e => errors.push(String(e)));
  win.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await win.waitForLoadState('load');
  const frame = async name => {
    await win.evaluate(n => TavoloStudio.show(n), name);
    let fr = null;
    await until(async () => { fr = win.frames().find(x => x.url().includes(`/apps/${name}/`)); return fr && await fr.evaluate('document.readyState') === 'complete'; });
    return fr;
  };

  const mt = await frame('mathtex');
  check('senza rete: MathTeX ha MathLive', mt && await until(() => mt.evaluate('typeof MathfieldElement === "function" && !!document.querySelector("math-field")')));
  check('senza rete: MathTeX ha MathJax', mt && await until(() => mt.evaluate('window.__mjReady === true')));
  /* \mathcal chiede a MathJax un file di caratteri in più (svg/dynamic), che arriva da sé dal CDN */
  const svg = mt && await mt.evaluate(async () => { if (!window.MathJax || !MathJax.tex2svgPromise) return 0; const n = await MathJax.tex2svgPromise('\\mathcal{L} = \\int_0^1 f', { display: true }); return n.querySelector('svg') && !n.querySelector('[data-mjx-error]') ? n.querySelector('svg').outerHTML.length : 0; });
  check('senza rete: MathJax disegna una formula con i caratteri che carica da sé', svg > 500, svg);
  /* fonts.load carica davvero i caratteri (senza rete solo se arrivano dall'app) e dà le facce caricate */
  const loaded = mt && await mt.evaluate(async () => {
    const out = [];
    for (const f of ['600 14px "Schibsted Grotesk"', '400 14px "JetBrains Mono"', 'italic 600 14px Fraunces'])
      out.push((await document.fonts.load(f, 'Tavolo')).filter(x => x.status === 'loaded').length);
    return out;
  });
  check('senza rete: i caratteri dell\'interfaccia (Schibsted Grotesk, JetBrains Mono, Fraunces)', loaded && loaded.every(n => n > 0), loaded);

  const tt = await frame('tabletex');
  check('senza rete: TableTeX ha MathJax e MathLive', tt && await until(() => tt.evaluate('window.__mjReady === true && typeof MathfieldElement === "function"')));
  const tz = await frame('tikz');
  check('senza rete: TikZ ha MathJax', tz && await until(() => tz.evaluate('window.__mjReady === true')));
  check('senza rete: nessun errore nelle pagine', !errors.length, errors);
  await app.close();
} finally {
  rmSync(data, { recursive: true, force: true });
}

const bad = results.filter(r => !r[1]);
console.log(`\n${results.length - bad.length}/${results.length} OK`);
process.exit(bad.length ? 1 : 0);
