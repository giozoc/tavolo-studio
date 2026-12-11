/* Prove dell'app aperta due volte (desktop/main.js, requestSingleInstanceLock): con la stessa cartella dei dati il
   secondo avvio si chiude da solo e la finestra del primo torna davanti, anche se era ridotta a icona; il lavoro salvato
   resta quello del primo. Con un'altra cartella dei dati le due app convivono (le prove girano così).
   cd desktop && node tests/test_istanza.mjs */
import { _electron as electron } from 'playwright';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ELECTRON = require('electron');   /* il percorso del programma */
const DESK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
function check(name, ok, detail = ''){
  results.push([name, !!ok]);
  console.log((ok ? 'OK   ' : 'FAIL ') + name + (ok ? '' : '  → ' + JSON.stringify(detail).slice(0, 600)));
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 10000) => { for (let t = 0; t < ms; t += 100){ try { if (await fn()) return true; } catch (e) {} await sleep(100); } return false; };

/* un secondo avvio, fuori da Playwright: → {code, ms}, o {code:'vivo'} se dopo ms non si è chiuso (e allora si ferma) */
function second(userData, ms = 20000){
  return new Promise(res => {
    const t0 = Date.now();
    const p = spawn(ELECTRON, [DESK], { env: { ...process.env, TAVOLO_USERDATA: userData, TAVOLO_PDFLATEX: 'none' }, stdio: 'ignore' });
    /* su Windows kill non ferma i processi figli di Electron (che terrebbero occupata la cartella dei dati): taskkill /T */
    const stop = () => { if (process.platform === 'win32') spawn('taskkill', ['/pid', String(p.pid), '/T', '/F'], { stdio: 'ignore' }); else p.kill('SIGKILL'); };
    const t = setTimeout(() => { stop(); res({ code: 'vivo', ms }); }, ms);
    p.on('exit', code => { clearTimeout(t); res({ code, ms: Date.now() - t0 }); });
  });
}

const data = mkdtempSync(path.join(tmpdir(), 'tavolo-prove-'));
const other = mkdtempSync(path.join(tmpdir(), 'tavolo-prove-'));
try {
  const app = await electron.launch({ args: [DESK], env: { ...process.env, TAVOLO_USERDATA: data, TAVOLO_PDFLATEX: 'none' } });
  const win = await app.firstWindow();
  await win.waitForLoadState('load');
  await win.evaluate(() => localStorage.setItem('ts-prova', 'primo'));
  await app.evaluate(({ app }) => { global.__second = 0; app.on('second-instance', () => { global.__second++; }); });
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].minimize());
  await until(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isMinimized()), 5000);

  const r = await second(data);
  check('stessa cartella dei dati: il secondo avvio si chiude da solo, senza errore', r.code === 0, r);
  check('il primo lo sa (second-instance)', await until(() => app.evaluate(() => global.__second === 1)), await app.evaluate(() => global.__second));
  check('la finestra del primo torna davanti, non più ridotta a icona', await until(() => app.evaluate(({ BrowserWindow }) => !BrowserWindow.getAllWindows()[0].isMinimized())));
  check('sempre una sola finestra', (await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)) === 1);
  check('il lavoro salvato del primo resta, e si può ancora scrivere', await win.evaluate(() => { localStorage.setItem('ts-prova2', 'ancora'); return localStorage.getItem('ts-prova') + localStorage.getItem('ts-prova2'); }) === 'primoancora');

  /* un'altra cartella dei dati: è un'altra app, resta aperta */
  const o = await second(other, 4000);
  check('un\'altra cartella dei dati: le due app convivono', o.code === 'vivo', o);
  await app.close();
} finally {
  await sleep(1000);
  for (const d of [data, other]) try { rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch (e) {}
}

const bad = results.filter(r => !r[1]);
console.log(`\n${results.length - bad.length}/${results.length} OK`);
process.exit(bad.length ? 1 : 0);
