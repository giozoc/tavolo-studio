/* Prove del salvataggio alla chiusura (desktop/main.js, evento close della finestra): si scrive nell'EditorTeX e
   si chiude subito, prima dei 0,7 s del salvataggio automatico. Chiudendo la finestra e uscendo dall'app (Esci) il
   testo deve essere sul disco. cd desktop && node tests/test_chiusura.mjs */
import { _electron as electron } from 'playwright';
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DESK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
function check(name, ok, detail = ''){
  results.push([name, !!ok]);
  console.log((ok ? 'OK   ' : 'FAIL ') + name + (ok ? '' : '  → ' + JSON.stringify(detail).slice(0, 600)));
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 10000) => { for (let t = 0; t < ms; t += 100){ try { if (await fn()) return true; } catch (e) {} await sleep(100); } return false; };

const data = mkdtempSync(path.join(tmpdir(), 'tavolo-prove-'));
const proj = mkdtempSync(path.join(tmpdir(), 'tavolo-progetto-'));
const TEX = '\\documentclass{article}\n\\begin{document}\nCiao.\n\\end{document}\n';
writeFileSync(path.join(proj, 'lezione.tex'), TEX);
const disk = () => readFileSync(path.join(proj, 'lezione.tex'), 'utf8');

/* l'app con la cartella di prova e lezione.tex aperto; poi si scrive in fondo, senza aspettare il salvataggio */
async function openAndType(words){
  const app = await electron.launch({ args: [DESK], env: { ...process.env, TAVOLO_USERDATA: data, TAVOLO_FOLDER_PICK: proj, TAVOLO_PDFLATEX: 'none' } });
  const win = await app.firstWindow();
  await win.waitForLoadState('load');
  await app.evaluate(({ Menu }) => Menu.getApplicationMenu().getMenuItemById('folder').click());
  let f = null;
  await until(async () => { f = win.frames().find(x => x.url().includes('/apps/editortex/')); return f && await f.evaluate('!!(window.EditorTeX && EditorTeX.ready)'); }, 30000);
  await until(() => f.evaluate(() => !!document.querySelector('.ti[data-rel="lezione.tex"]')));
  await f.evaluate(() => Editor.open('lezione.tex'));
  await until(() => f.evaluate(() => Editor.current() === 'lezione.tex'));
  const dirty = await f.evaluate(w => {
    const ed = Editor.editor(), mo = ed.getModel(), end = mo.getFullModelRange().getEndPosition();
    ed.setPosition(end); ed.focus();
    ed.trigger('prova', 'type', { text: w });
    return Editor.tabs().find(t => t.rel === 'lezione.tex').dirty;
  }, words);
  return { app, win, dirty };
}

try {
  /* chiudere la finestra */
  let { app, dirty } = await openAndType('% chiusa la finestra\n');
  check('scritto qualcosa: il file è da salvare, sul disco non c\'è ancora', dirty && !disk().includes('chiusa la finestra'));
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
  check('chiudendo la finestra subito dopo, il testo è sul disco', await until(() => disk().includes('% chiusa la finestra'), 6000), disk());
  check('la finestra si chiude davvero', await until(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length === 0).catch(() => true), 6000));
  await app.close().catch(() => {});

  /* uscire dall'app (Cmd+Q, Esci) */
  ({ app, dirty } = await openAndType('% uscita dall\'app\n'));
  const proc = app.process();
  const exited = new Promise(r => proc.once('exit', () => r(true)));
  await app.evaluate(({ app }) => { app.quit(); });
  const out = await Promise.race([exited, sleep(10000).then(() => false)]);
  check('uscendo dall\'app subito dopo, il testo è sul disco', dirty && disk().includes('% uscita dall\'app') && disk().includes('% chiusa la finestra'), disk());
  check('l\'app esce davvero (l\'uscita riprende dopo il salvataggio)', out);
  if (!out) await app.close().catch(() => {});

  /* la stessa cartella riaperta dal menu mentre è già aperta: prima il guscio dimenticava i file letti dall'EditorTeX
     e rifiutava i loro salvataggi («Il file non è aperto») */
  let win;
  ({ app, win } = await openAndType('% dopo Apri cartella di nuovo\n'));
  await app.evaluate(({ Menu }) => Menu.getApplicationMenu().getMenuItemById('folder').click());
  await sleep(500);
  const f = win.frames().find(x => x.url().includes('/apps/editortex/'));
  await f.evaluate(() => Editor.flushAll());
  check('riaperta la stessa cartella, i file aperti si salvano ancora', disk().includes('% dopo Apri cartella di nuovo'), disk());
  await app.close().catch(() => {});
} finally {
  await sleep(500);
  for (const d of [data, proj]) try { rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch (e) {}
}

const bad = results.filter(r => !r[1]);
console.log(`\n${results.length - bad.length}/${results.length} OK`);
process.exit(bad.length ? 1 : 0);
