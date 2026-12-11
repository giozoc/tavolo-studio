/* Prove dell'aggiornamento dei contenuti (desktop/contenuti.js e main.js, fase A3). Prima in Node: l'archivio (sempre
   uguale, letto come scritto, niente percorsi fuori posto né collegamenti), la firma (cambiare un campo o la chiave la
   rompe), la scelta della Release web-v*, update() con un GitHub finto (nuovi, già gli ultimi, firma falsa, archivio
   cambiato, guscio troppo vecchio, senza chiave) e quali contenuti si usano all'avvio. Poi l'app vera: scarica i
   contenuti nuovi, «Ricarica ora» li mostra, «Più tardi» li mostra al prossimo avvio, le versioni vecchie si tolgono.
   cd desktop && node tests/test_contenuti.mjs */
import { _electron as electron } from 'playwright';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const C = require('../contenuti.js');
const VERSION = require('../package.json').version;
const DESK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = path.resolve(DESK, '..');
const results = [];
function check(name, ok, detail = ''){
  results.push([name, !!ok]);
  console.log((ok ? 'OK   ' : 'FAIL ') + name + (ok ? '' : '  → ' + JSON.stringify(detail).slice(0, 600)));
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 15000) => { for (let t = 0; t < ms; t += 100){ try { if (await fn()) return true; } catch (e) {} await sleep(100); } return false; };
const tmp = [];
const mkd = n => { const d = fs.mkdtempSync(path.join(tmpdir(), `tavolo-prove-web-${n}-`)); tmp.push(d); return d; };

const keys = () => { const k = crypto.generateKeyPairSync('ed25519'); return { priv: k.privateKey.export({ type: 'pkcs8', format: 'pem' }), pub: k.publicKey.export({ type: 'spki', format: 'pem' }) }; };
const K = keys(), K2 = keys();
/* una cartella di contenuti piccola: versione, guscio e un segno nella pagina */
function site(versione, guscio = '0.1.0', mark = versione){
  const d = mkd('sito');
  fs.writeFileSync(path.join(d, 'contenuti.json'), JSON.stringify({ versione, guscio }));
  fs.writeFileSync(path.join(d, 'index.html'), `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Prova ${mark}</title></head><body><p id="segno">${mark}</p></body></html>`);
  fs.mkdirSync(path.join(d, 'css')); fs.writeFileSync(path.join(d, 'css', 'a.css'), 'p{color:red}');
  fs.mkdirSync(path.join(d, 'apps', 'x', 'tests'), { recursive: true });
  fs.writeFileSync(path.join(d, 'apps', 'x', 'index.html'), 'x'); fs.writeFileSync(path.join(d, 'apps', 'x', 'tests', 't.js'), 't');
  fs.writeFileSync(path.join(d, 'apps', 'x', 'README.md'), 'r'); fs.writeFileSync(path.join(d, 'apps', 'x', 'LICENSE'), 'l');
  fs.writeFileSync(path.join(d, 'segreto.txt'), 's');
  return d;
}
/* un tar a mano, per gli archivi cattivi */
function tar(items){
  const parts = [];
  for (const { name, data = 'x', type = '0' } of items){
    const b = Buffer.from(data), h = C.header('index.html', b.length);
    h.fill(0, 0, 100); h.write(name, 0, 100);
    h.write(type, 156);
    h.write('        ', 148); let sum = 0; for (const x of h) sum += x; h.write(sum.toString(8).padStart(6, '0') + '\0 ', 148);
    parts.push(h, b, Buffer.alloc((512 - b.length % 512) % 512));
  }
  parts.push(Buffer.alloc(1024));
  return zlib.gzipSync(Buffer.concat(parts));
}
const rejects = async (gz, re) => { const d = path.join(mkd('x'), 'out'); try { await C.unpack(gz, d); return false; } catch (e) { return re.test(e.message) && !fs.existsSync(path.join(d, '..', 'fuori')); } };

try {
  // ---------- l'archivio ----------
  const f = C.files(REPO);
  check('i file dei contenuti: contenuti.json, index.html, apps; non prove, README, desktop/', f[0] === 'contenuti.json' && f.includes('index.html') && f.some(x => x.startsWith('apps/editortex/'))
    && !f.some(x => /(^|\/)tests\/|\.md$|^desktop\/|^\.git/.test(x)), f.slice(0, 5));
  check('le licenze delle librerie restano nell\'archivio', f.some(x => /LICENSE/.test(x)));
  const a1 = C.pack(REPO);
  check('l\'archivio è sempre uguale per gli stessi file', a1.equals(C.pack(REPO)));
  const out = path.join(mkd('estr'), 'c');
  const got = await C.unpack(a1, out);
  check('si estrae tutto, uguale all\'originale', got.length === f.length && f.every(x => fs.readFileSync(path.join(out, x)).equals(fs.readFileSync(path.join(REPO, x)))));
  const long = 'apps/' + 'cartella-dal-nome-lungo/'.repeat(5) + 'file.js';
  const lr = mkd('lungo'); fs.mkdirSync(path.dirname(path.join(lr, long)), { recursive: true }); fs.writeFileSync(path.join(lr, long), 'ok');
  fs.writeFileSync(path.join(lr, 'contenuti.json'), '{}');
  check('percorsi lunghi più di 100 caratteri (campo prefix)', C.entries(C.pack(lr)).some(e => e.rel === long && e.data.toString() === 'ok'));
  check('rifiuta «..» nel percorso', await rejects(tar([{ name: 'apps/../../fuori' }]), /non ammesso/));
  check('rifiuta un percorso assoluto', await rejects(tar([{ name: '/etc/fuori' }]), /non ammesso/));
  check('rifiuta un file fuori dalle cartelle dei contenuti (desktop/main.js)', await rejects(tar([{ name: 'desktop/main.js' }]), /non ammesso/));
  check('rifiuta i collegamenti simbolici', await rejects(tar([{ name: 'apps/l', type: '2' }]), /non è un file/));
  check('rifiuta «\\» nel percorso', await rejects(tar([{ name: 'apps\\..\\..\\fuori' }]), /non ammesso/));
  const broken = zlib.gunzipSync(tar([{ name: 'index.html' }])); broken[10] ^= 1;
  check('rifiuta un archivio rovinato', await rejects(zlib.gzipSync(broken), /checksum/));
  const d0 = path.join(mkd('x'), 'out');
  let threw = false; try { await C.unpack(tar([{ name: 'index.html' }, { name: 'apps/../../fuori' }]), d0); } catch (e) { threw = true; }
  check('con un file cattivo non si scrive niente, neanche i file buoni', threw && !fs.existsSync(d0));

  // ---------- la firma ----------
  const s1 = site('1.0.1');
  const b = C.build(s1, K.priv);
  check('il manifest: versione, guscio, file, sha256, dimensione, firma', b.manifest.versione === '1.0.1' && b.manifest.guscio === '0.1.0' && b.manifest.file === 'tavolo-web-1.0.1.tar.gz'
    && b.manifest.sha256 === C.sha256(b.archive) && b.manifest.dimensione === b.archive.length);
  check('la firma si verifica con la chiave pubblica', C.verify(b.manifest, K.pub));
  check('non con un\'altra chiave', !C.verify(b.manifest, K2.pub));
  const changed = ['versione:1.0.2', 'guscio:0.0.1', 'sha256:' + '0'.repeat(64), 'dimensione:5', 'file:tavolo-web-1.0.2.tar.gz'].every(kv => { const [k, v] = kv.split(':'); return !C.verify({ ...b.manifest, [k]: k === 'dimensione' ? +v : v }, K.pub); });
  check('cambiando un campo qualsiasi la firma non vale più', changed);
  check('una chiave rotta o una firma mancante non fanno danni', !C.verify(b.manifest, 'niente') && !C.verify({ ...b.manifest, firma: undefined }, K.pub) && !C.verify(null, K.pub));

  // ---------- la Release ----------
  const ra = (tag, extra = {}, names) => ({ tag_name: tag, draft: false, prerelease: false, ...extra,
    assets: (names || ['manifest.json', `tavolo-web-${tag.slice(5)}.tar.gz`]).map(n => ({ name: n, browser_download_url: `http://x/${tag}/${n}` })) });
  const p = C.pick([ra('web-v1.0.1'), ra('web-v3.0.0', { draft: true }), ra('web-v2.0.0', { prerelease: true }), ra('web-v1.5.0', {}, ['manifest.json']),
    { tag_name: 'desktop-v9.0.0', assets: [] }, ra('web-v1.2.0'), ra('web-v1.10.0-beta')]);
  check('si sceglie l\'ultima web-v* completa: non bozze, prerelease, senza archivio, desktop-v*', p && p.versione === '1.2.0' && p.manifest === 'http://x/web-v1.2.0/manifest.json', p);

  // ---------- update() con un GitHub finto ----------
  const bundled = site('1.0.0', '0.1.0', 'inclusi');
  let files = {};
  const serveF = async (u) => { const x = files[u]; return x ? { ok: true, status: 200, arrayBuffer: async () => x } : { ok: false, status: 404 }; };
  const publish = (bld, tag = 'web-v' + bld.manifest.versione, man = bld.manifest, arc = bld.archive) => {
    files[`http://x/${tag}/manifest.json`] = Buffer.from(JSON.stringify(man)); files[`http://x/${tag}/${bld.manifest.file}`] = arc;
    return [ra(tag)];
  };
  const user = mkd('dati');
  const up = (list, extra = {}) => C.update({ userData: user, bundled, shell: '0.1.0', current: '1.0.0', fetch: serveF, list, key: K.pub, ...extra });
  let r = await up(publish(C.build(site('1.0.2', '0.1.0', 'falsi'), K2.priv)));
  check('firma di un\'altra chiave: non si installa', r.status === 'errore' && /firma/.test(r.error) && !fs.existsSync(path.join(user, 'content', '1.0.2')), r);
  const b2 = C.build(site('1.0.2'), K.priv);
  const evil = Buffer.from(b2.archive); evil[evil.length - 5] ^= 1;
  r = await up(publish(b2, undefined, undefined, evil));
  check('archivio cambiato dopo la firma: non si installa', r.status === 'errore' && /non è quello firmato/.test(r.error) && !fs.existsSync(path.join(user, 'content', '1.0.2')), r);
  r = await up(publish(b2, 'web-v1.0.3'));
  check('manifest di un\'altra versione della Release: non si installa', r.status === 'errore', r);
  r = await up(publish(C.build(site('1.0.4', '9.0.0'), K.priv)));
  check('contenuti per un guscio più nuovo: non si scaricano, lo si dice', r.status === 'guscio' && r.guscio === '9.0.0' && !fs.existsSync(path.join(user, 'content', '1.0.4')), r);
  check('senza chiave pubblica: niente aggiornamenti', (await up([], { key: null })).status === 'nochiave');
  check('niente di nuovo: già gli ultimi', (await up([ra('web-v1.0.0')])).status === 'ultimi');
  check('prima di un aggiornamento riuscito si usano quelli inclusi', C.active({ userData: user, bundled, shell: '0.1.0' }).da === 'inclusi');
  r = await up(publish(b2));
  check('contenuti nuovi e firmati: si estraggono nei dati dell\'app', r.status === 'nuovi' && r.versione === '1.0.2'
    && fs.readFileSync(path.join(user, 'content', '1.0.2', 'index.html'), 'utf8').includes('1.0.2') && !fs.existsSync(path.join(user, 'content', '1.0.2', 'segreto.txt'))
    && !fs.existsSync(path.join(user, 'content', '1.0.2', 'apps', 'x', 'tests')), r);
  check('nessun resto di scaricamenti nella cartella', fs.readdirSync(path.join(user, 'content')).sort().join() === '1.0.2,attivi.json');
  let act = C.active({ userData: user, bundled, shell: '0.1.0' });
  check('all\'avvio si usano gli scaricati', act.da === 'scaricati' && act.versione === '1.0.2' && act.root === path.join(user, 'content', '1.0.2'), act);
  check('ma non se l\'app costruita ne include di più nuovi', C.active({ userData: user, bundled: site('1.1.0'), shell: '0.1.0' }).da === 'inclusi');
  check('né con un guscio più vecchio di quello che chiedono', C.active({ userData: user, bundled, shell: '0.0.9' }).da === 'inclusi');
  fs.renameSync(path.join(user, 'content', '1.0.2', 'index.html'), path.join(user, 'content', '1.0.2', 'x.html'));
  check('né se mancano dei file', C.active({ userData: user, bundled, shell: '0.1.0' }).da === 'inclusi');
  fs.renameSync(path.join(user, 'content', '1.0.2', 'x.html'), path.join(user, 'content', '1.0.2', 'index.html'));
  fs.mkdirSync(path.join(user, 'content', '0.9.0')); fs.mkdirSync(path.join(user, 'content', '.scarico-1.0.5-1-2'));
  C.prune(user, ['1.0.2']);
  check('prune toglie le altre versioni e i resti, tiene quella in uso', fs.readdirSync(path.join(user, 'content')).sort().join() === '1.0.2,attivi.json');

  // ---------- l'app vera ----------
  const sites = {};
  for (const [v, m] of [['1.0.1', 'pagine-1.0.1'], ['1.0.2', 'pagine-1.0.2']]) sites[v] = C.build(site(v, '0.1.0', m), K.priv);
  let list = [];
  const files2 = {};
  const server = createServer((req, res) => {
    if (req.url.startsWith('/repos/')){ res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(list)); return; }
    const x = files2[req.url]; res.writeHead(x ? 200 : 404); res.end(x || '');
  });
  await new Promise(r2 => server.listen(0, '127.0.0.1', r2));
  const base = `http://127.0.0.1:${server.address().port}`;
  const release = v => {
    const bb = sites[v];
    files2[`/web-v${v}/manifest.json`] = JSON.stringify(bb.manifest); files2[`/web-v${v}/${bb.manifest.file}`] = bb.archive;
    return { tag_name: `web-v${v}`, draft: false, prerelease: false, assets: ['manifest.json', bb.manifest.file].map(n => ({ name: n, browser_download_url: `${base}/web-v${v}/${n}` })) };
  };
  const desk = { tag_name: `desktop-v${VERSION}`, draft: false, prerelease: false, html_url: 'x', assets: [] };
  const data = mkd('app');
  const launch = pick => electron.launch({ args: [DESK], env: { ...process.env, TAVOLO_USERDATA: data, TAVOLO_PDFLATEX: 'none', TAVOLO_CONTENT: bundled,
    TAVOLO_UPDATE_API: `${base}/repos/giozoc/tavolo-studio/releases`, TAVOLO_UPDATE_DELAY: '300', TAVOLO_DIALOG_PICK: String(pick), TAVOLO_NOOPEN: '1', TAVOLO_WEB_PUBKEY: K.pub } });
  const text = w => w.evaluate(() => document.getElementById('segno')?.textContent);
  const dialogs = app => app.evaluate(() => global.tavoloDialogs || []);
  try {
    list = [release('1.0.1'), desk];
    let app = await launch(0);
    let win = await app.firstWindow(); await win.waitForLoadState('load');
    check('all\'avvio dell\'app ci sono le pagine incluse', await text(win) === 'inclusi');
    check('l\'app scarica i contenuti nuovi e chiede se ricaricare', await until(async () => (await dialogs(app)).some(d => /contenuti 1\.0\.1/.test(d.message) && d.buttons.join() === 'Più tardi,Ricarica ora')), await dialogs(app));
    await sleep(500);
    check('con «Più tardi» le pagine restano quelle di prima', await text(win) === 'inclusi');
    await app.close();
    app = await launch(1);
    win = await app.firstWindow(); await win.waitForLoadState('load');
    check('al prossimo avvio ci sono le pagine nuove', await text(win) === 'pagine-1.0.1');
    await app.evaluate(({ Menu }) => Menu.getApplicationMenu().getMenuItemById('updates').click());
    check('«Cerca aggiornamenti…» dice anche la versione dei contenuti', await until(async () => (await dialogs(app)).some(d => d.message === `Tavolo Studio è aggiornato (versione ${VERSION}, contenuti 1.0.1).`)), await dialogs(app));
    list = [release('1.0.2'), release('1.0.1'), desk];
    await app.evaluate(({ Menu }) => Menu.getApplicationMenu().getMenuItemById('updates').click());
    check('con «Ricarica ora» le pagine nuove compaiono subito', await until(async () => await text(win) === 'pagine-1.0.2'));
    check('la versione di prima si toglie dai dati dell\'app', await until(() => fs.readdirSync(path.join(data, 'content')).sort().join() === '1.0.2,attivi.json'), fs.readdirSync(path.join(data, 'content')));
    await app.close();
  } finally { server.close(); }
} finally {
  await sleep(300);
  for (const d of tmp) try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch (e) {}
}

const bad = results.filter(r => !r[1]);
console.log(`\n${results.length - bad.length}/${results.length} OK`);
process.exit(bad.length ? 1 : 0);
