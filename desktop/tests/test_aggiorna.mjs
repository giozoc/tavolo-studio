/* Prove dell'aggiornamento dell'app (desktop/aggiorna.js e main.js, fase A4). Prima in Node: quale Release si sceglie
   (l'ultima desktop-v*, non bozze, prerelease né web-v*), il confronto delle versioni, nuova/aggiornata/errore/tempo
   scaduto. Poi l'app vera con un GitHub finto (un server locale al posto dell'API): l'avviso automatico all'avvio con
   «Apri la pagina», e «Cerca aggiornamenti…» quando l'app è aggiornata e quando GitHub non risponde.
   L'installazione vera su Windows (electron-updater) si prova pubblicando due versioni. cd desktop && node tests/test_aggiorna.mjs */
import { _electron as electron } from 'playwright';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const A = require('../aggiorna.js');
const VERSION = require('../package.json').version;
const DESK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
function check(name, ok, detail = ''){
  results.push([name, !!ok]);
  console.log((ok ? 'OK   ' : 'FAIL ') + name + (ok ? '' : '  → ' + JSON.stringify(detail).slice(0, 600)));
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 10000) => { for (let t = 0; t < ms; t += 100){ try { if (await fn()) return true; } catch (e) {} await sleep(100); } return false; };

const asset = n => ({ name: n });
const rel = (tag, extra = {}, names = null) => ({ tag_name: tag, html_url: `https://github.com/giozoc/tavolo-studio/releases/tag/${tag}`, draft: false, prerelease: false,
  assets: (names || [`Tavolo-Studio-${tag.slice(9)}-mac-arm64.dmg`, `Tavolo-Studio-${tag.slice(9)}-windows-x64.exe`, 'latest.yml', 'SHA256SUMS.txt']).map(asset), ...extra });
/* una versione più nuova di quella dell'app */
const NEXT = (() => { const [a, b] = A.parse(VERSION); return `${a}.${b + 1}.0`; })();
const LIST = [
  rel('web-v99.0.0', {}, ['tavolo-web-99.0.0.zip']),
  rel('desktop-v98.0.0', { draft: true }),
  rel('desktop-v97.0.0', { prerelease: true }),
  rel('desktop-v1.0.0-beta'),
  rel(`desktop-v${NEXT}`),
  rel(`desktop-v${VERSION}`),
];

// ---------- in Node ----------
check('confronto delle versioni come numeri (0.10.0 dopo 0.9.0), suffissi ignorati', A.compare('0.10.0', '0.9.0') > 0 && A.compare('1.2.3', '1.2.3') === 0 && A.compare('1.0.0', '1.0.1') < 0 && A.parse('1.0.0-beta') === null);
const best = A.pick(LIST);
check('si sceglie l\'ultima desktop-v* pubblicata: non le bozze, le prerelease, i suffissi né web-v*', best && best.version === NEXT && best.tag === `desktop-v${NEXT}`, best);
check('si sa se la Release ha l\'.exe con latest.yml (Windows) e il .dmg (Mac)', best && best.win && best.mac);
check('senza latest.yml Windows non si aggiorna da sola (solo l\'avviso)', A.pick([rel('desktop-v5.0.0', {}, ['Tavolo-Studio-5.0.0-windows-x64.exe'])]).win === false);
const res = body => async () => ({ ok: true, status: 200, json: async () => body });
let r = await A.check({ current: VERSION, fetch: res(LIST) });
check('versione nuova: status, pagina e cartella dei file della Release', r.status === 'nuova' && r.version === NEXT && r.url.endsWith(`/tag/desktop-v${NEXT}`) && r.feed === `https://github.com/giozoc/tavolo-studio/releases/download/desktop-v${NEXT}`, r);
r = await A.check({ current: NEXT, fetch: res(LIST) });
check('già l\'ultima', r.status === 'ultima', r);
r = await A.check({ current: VERSION, fetch: res([rel('web-v1.0.0', {}, [])]) });
check('nessuna Release dell\'app: già l\'ultima, senza errori', r.status === 'ultima', r);
r = await A.check({ current: VERSION, fetch: async () => ({ ok: false, status: 403, json: async () => ({}) }) });
check('GitHub risponde con un errore', r.status === 'errore' && /403/.test(r.error), r);
r = await A.check({ current: VERSION, timeout: 300, fetch: (u, o) => new Promise((ok, ko) => o.signal.addEventListener('abort', () => { const e = new Error('abort'); e.name = 'AbortError'; ko(e); })) });
check('GitHub non risponde: si smette dopo il tempo limite', r.status === 'errore' && r.error === 'GitHub non risponde', r);

// ---------- l'app vera, con un GitHub finto ----------
let body = LIST, code = 200;
const server = createServer((req, res) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(code === 200 ? body : { message: 'no' })); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const API = `http://127.0.0.1:${server.address().port}/repos/giozoc/tavolo-studio/releases`;
const data = mkdtempSync(path.join(tmpdir(), 'tavolo-prove-agg-'));
try {
  const app = await electron.launch({ args: [DESK], env: { ...process.env, TAVOLO_USERDATA: data, TAVOLO_PDFLATEX: 'none',
    TAVOLO_UPDATE_API: API, TAVOLO_UPDATE_DELAY: '500', TAVOLO_DIALOG_PICK: '1', TAVOLO_NOOPEN: '1' } });
  const win = await app.firstWindow();
  await win.waitForLoadState('load');
  const dialogs = () => app.evaluate(() => global.tavoloDialogs || []);
  check('all\'avvio l\'app guarda da sola se c\'è una versione nuova', await until(async () => (await dialogs()).length >= 1));
  let d = (await dialogs())[0] || {};
  check('l\'avviso dice la versione nuova e quella che c\'è', d.message === `C'è una versione nuova di Tavolo Studio: ${NEXT} (hai la ${VERSION}).` && JSON.stringify(d.buttons) === '["Più tardi","Apri la pagina"]', d);
  check('«Apri la pagina» apre la pagina della Release nel browser', await until(async () => JSON.stringify(await app.evaluate(() => global.tavoloOpened || [])) === JSON.stringify([`https://github.com/giozoc/tavolo-studio/releases/tag/desktop-v${NEXT}`])), await app.evaluate(() => global.tavoloOpened));
  check('«Cerca aggiornamenti…» nel menu', await app.evaluate(({ Menu }) => !!Menu.getApplicationMenu().getMenuItemById('updates')));

  body = [rel(`desktop-v${VERSION}`)];
  await app.evaluate(({ Menu }) => Menu.getApplicationMenu().getMenuItemById('updates').click());
  check('a mano, con l\'app aggiornata: lo dice', await until(async () => (await dialogs()).some(x => x.message.startsWith(`Tavolo Studio è aggiornato (versione ${VERSION}`))), await dialogs());
  code = 500;
  await app.evaluate(({ Menu }) => Menu.getApplicationMenu().getMenuItemById('updates').click());
  check('a mano, con GitHub che non va: lo dice, con il motivo', await until(async () => (await dialogs()).some(x => /Non riesco a controllare/.test(x.message) && /500/.test(x.detail))), await dialogs());
  await app.close();
} finally {
  server.close();
  await sleep(300);
  try { rmSync(data, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch (e) {}
}

const bad = results.filter(r => !r[1]);
console.log(`\n${results.length - bad.length}/${results.length} OK`);
process.exit(bad.length ? 1 : 0);
