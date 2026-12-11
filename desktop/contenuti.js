/* ============ L'AGGIORNAMENTO DEI CONTENUTI (PIANO-COMPILAZIONE.md, fase A3) ============
   I contenuti sono i file del sito che l'app mostra (content.js). Cambiano più spesso del guscio: si aggiornano da soli,
   senza reinstallare l'app, e solo se sono firmati con la chiave dei contenuti (ed25519, gratis: niente firma Apple).
   Modulo Node puro (niente Electron), così si prova da solo: node tests/test_contenuti.mjs.

   Pubblicare (GitHub Action contenuti.yml, al tag web-v<versione>; pacchetto/contenuti-web.cjs):
   - contenuti.json nella radice del repository: {versione, guscio} = la versione dei contenuti e quella minima dell'app
     che li sa mostrare (si alza quando i contenuti usano qualcosa di nuovo del guscio)
   - pack(radice) → tavolo-web-<versione>.tar.gz: gli stessi file che l'app costruita include (content.ENTRIES, senza prove,
     docs, README) più contenuti.json; tar «ustar» con date a zero, quindi sempre gli stessi byte per gli stessi file
   - manifest.json = {versione, guscio, file, sha256, dimensione, firma}: la firma ed25519 copre tutti gli altri campi
     (message), con la chiave privata che sta solo nei segreti di GitHub; la pubblica è in chiavi/contenuti.pub

   Nell'app (main.js), all'avvio e ogni 6 ore con il controllo del guscio, e da «Cerca aggiornamenti…»:
   - update(): l'ultima Release web-v* (non bozza né prerelease) → manifest (firma, versione uguale al tag, nome del file)
     → se è più nuova di quella in uso e il guscio basta: l'archivio (dimensione e sha256 come nel manifest) si estrae in
     <dati dell'app>/content/<versione>/ (prima in una cartella a parte, poi un rename) e attivi.json dice di usarla.
     Se qualcosa non torna, nessun cambiamento: restano i contenuti di prima.
   - active(): quali contenuti usare all'avvio: gli scaricati se ci sono tutti, se sono più nuovi di quelli inclusi
     nell'app e se il guscio basta; altrimenti quelli inclusi (anche dopo un aggiornamento dell'app che ne porta di più nuovi)
   - prune(): toglie le versioni scaricate che non servono più (tiene quella in uso e quella nuova).
   Per le prove: TAVOLO_WEB_PUBKEY (la chiave pubblica in PEM) al posto di chiavi/contenuti.pub. */
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const content = require('./content');
const aggiorna = require('./aggiorna');

const INFO = 'contenuti.json';
const STATE = 'attivi.json';
const DIR = 'content';
const MAX_ARCHIVE = 100 * 1024 * 1024, MAX_UNPACKED = 400 * 1024 * 1024, MAX_FILES = 6000, MAX_MANIFEST = 64 * 1024;
/* come content.SKIP, ma le licenze restano: vanno distribuite con i file (tavolo:// non le serve) */
const PACK_SKIP = /(^|\/)(tests|docs|node_modules)(\/|$)|(^|\/)\.|\.md$/;
const SEMVER = /^\d+\.\d+\.\d+$/;
const TAG = /^web-v(\d+\.\d+\.\d+)$/;
const FILE = /^tavolo-web-\d+\.\d+\.\d+\.tar\.gz$/;

/* ---------- la versione dei contenuti ---------- */
function info(root){
  try {
    const j = JSON.parse(fs.readFileSync(path.join(root, INFO), 'utf8'));
    return j && SEMVER.test(j.versione) && SEMVER.test(j.guscio) ? { versione: j.versione, guscio: j.guscio } : null;
  } catch (e) { return null; }
}

/* ---------- i file dei contenuti: quelli di ENTRIES, in ordine, con «/» ---------- */
function files(root){
  const out = [INFO];
  const walk = rel => {
    const abs = path.join(root, ...rel.split('/'));
    let st; try { st = fs.statSync(abs); } catch (e) { return; }
    if (st.isDirectory()){ for (const n of fs.readdirSync(abs).sort()) { const r = rel + '/' + n; if (!PACK_SKIP.test(r)) walk(r); } }
    else if (st.isFile() && !PACK_SKIP.test(rel)) out.push(rel);
  };
  for (const e of content.ENTRIES) walk(e);
  return out;
}
/* un percorso dell'archivio accettabile: relativo, senza «..», dentro ENTRIES (o contenuti.json) */
function okPath(rel){
  if (typeof rel !== 'string' || !rel || rel.length > 400 || rel.includes('\\') || rel.includes('\0')) return false;
  const parts = rel.split('/');
  if (parts.some(p => !p || p === '.' || p === '..')) return false;
  return rel === INFO || content.ENTRIES.includes(parts[0]);
}

/* ---------- tar ustar, scritto e letto qui (niente librerie) ---------- */
function header(name, size){
  const h = Buffer.alloc(512);
  let pre = '', nm = name;
  if (Buffer.byteLength(nm) > 100){
    /* nome lungo: la parte iniziale va nel campo prefix (fino a 155 byte), separata a una «/» */
    const k = name.lastIndexOf('/', name.length - 1);
    let cut = -1;
    for (let i = k; i > 0; i = name.lastIndexOf('/', i - 1)){ if (Buffer.byteLength(name.slice(i + 1)) <= 100 && Buffer.byteLength(name.slice(0, i)) <= 155){ cut = i; break; } }
    if (cut < 0) throw new Error('Percorso troppo lungo per l\'archivio: ' + name);
    pre = name.slice(0, cut); nm = name.slice(cut + 1);
  }
  h.write(nm, 0, 100, 'utf8');
  h.write('0000644\0', 100); h.write('0000000\0', 108); h.write('0000000\0', 116);
  h.write(size.toString(8).padStart(11, '0') + '\0', 124);
  h.write('00000000000\0', 136);            /* data: zero, così l'archivio è sempre uguale */
  h.write('        ', 148);                 /* il checksum si calcola con il suo campo a spazi */
  h.write('0', 156);
  h.write('ustar\0', 257); h.write('00', 263);
  h.write(pre, 345, 155, 'utf8');
  let sum = 0; for (const b of h) sum += b;
  h.write(sum.toString(8).padStart(6, '0') + '\0 ', 148);
  return h;
}
function pack(root){
  const parts = [];
  for (const rel of files(root)){
    const data = fs.readFileSync(path.join(root, ...rel.split('/')));
    parts.push(header(rel, data.length), data, Buffer.alloc((512 - data.length % 512) % 512));
  }
  parts.push(Buffer.alloc(1024));
  return zlib.gzipSync(Buffer.concat(parts), { level: 9 });
}
const field = (h, a, n) => { const s = h.subarray(a, a + n); const z = s.indexOf(0); return (z < 0 ? s : s.subarray(0, z)).toString('utf8'); };
/* → [{rel, data}]; si ferma (eccezione) con tutto quello che non è un file normale con un percorso ammesso */
function entries(gz){
  const tar = zlib.gunzipSync(gz, { maxOutputLength: MAX_UNPACKED });
  const out = [];
  for (let p = 0; p + 512 <= tar.length;){
    const h = tar.subarray(p, p + 512);
    if (h.every(b => b === 0)) break;
    let sum = 0; for (let i = 0; i < 512; i++) sum += i >= 148 && i < 156 ? 32 : h[i];
    if (sum !== parseInt(field(h, 148, 8).trim(), 8)) throw new Error('Archivio rovinato (checksum)');
    const type = String.fromCharCode(h[156] || 48);
    const pre = field(h, 345, 155), name = field(h, 0, 100);
    const rel = pre ? pre + '/' + name : name;
    const size = parseInt(field(h, 124, 12).trim() || '0', 8);
    if (!(size >= 0) || p + 512 + size > tar.length) throw new Error('Archivio rovinato (dimensione)');
    if (type === '5'){ p += 512; continue; }
    if (type !== '0') throw new Error('Nell\'archivio c\'è qualcosa che non è un file: ' + rel);
    if (!okPath(rel)) throw new Error('Percorso non ammesso nell\'archivio: ' + rel);
    out.push({ rel, data: tar.subarray(p + 512, p + 512 + size) });
    if (out.length > MAX_FILES) throw new Error('Troppi file nell\'archivio');
    p += 512 + Math.ceil(size / 512) * 512;
  }
  return out;
}
/* estrae in dest (che non deve esserci); tutti i percorsi si controllano prima di scrivere */
async function unpack(gz, dest){
  const list = entries(gz);
  const base = path.resolve(dest);
  await fsp.mkdir(base, { recursive: false });
  for (const { rel, data } of list){
    const f = path.resolve(base, ...rel.split('/'));
    if (!f.startsWith(base + path.sep)) throw new Error('Percorso non ammesso nell\'archivio: ' + rel);
    await fsp.mkdir(path.dirname(f), { recursive: true });
    await fsp.writeFile(f, data, { flag: 'wx' });
  }
  return list.map(x => x.rel);
}

/* ---------- la firma ---------- */
const message = m => ['tavolo-web/1', m.versione, m.guscio, m.file, m.sha256, m.dimensione].join('\n');
const sign = (m, privatePem) => crypto.sign(null, Buffer.from(message(m)), crypto.createPrivateKey(privatePem)).toString('base64');
function verify(m, publicPem){
  try {
    if (!m || !SEMVER.test(m.versione) || !SEMVER.test(m.guscio) || !FILE.test(m.file) || !/^[0-9a-f]{64}$/.test(m.sha256)
      || !Number.isInteger(m.dimensione) || m.dimensione <= 0 || m.file !== `tavolo-web-${m.versione}.tar.gz` || typeof m.firma !== 'string') return false;
    return crypto.verify(null, Buffer.from(message(m)), crypto.createPublicKey(publicPem), Buffer.from(m.firma, 'base64'));
  } catch (e) { return false; }
}
const sha256 = b => crypto.createHash('sha256').update(b).digest('hex');
/* il manifest e l'archivio di una cartella di contenuti (per la GitHub Action) */
function build(root, privatePem){
  const i = info(root); if (!i) throw new Error(`${INFO} mancante o senza versione e guscio validi`);
  const archive = pack(root);
  const m = { versione: i.versione, guscio: i.guscio, file: `tavolo-web-${i.versione}.tar.gz`, sha256: sha256(archive), dimensione: archive.length };
  m.firma = sign(m, privatePem);
  return { manifest: m, archive };
}

/* la chiave pubblica: TAVOLO_WEB_PUBKEY (prove) o chiavi/contenuti.pub; null se non c'è (allora niente aggiornamenti) */
function publicKey(){
  if (process.env.TAVOLO_WEB_PUBKEY) return process.env.TAVOLO_WEB_PUBKEY;
  try { return fs.readFileSync(path.join(__dirname, 'chiavi', 'contenuti.pub'), 'utf8'); } catch (e) { return null; }
}

/* ---------- quali contenuti usare ---------- */
const store = userData => path.join(userData, DIR);
function readState(userData){ try { const j = JSON.parse(fs.readFileSync(path.join(store(userData), STATE), 'utf8')); return j && SEMVER.test(j.versione) ? j : null; } catch (e) { return null; } }
/* → {root, versione, guscio, da: 'scaricati'|'inclusi'} */
function active({ userData, bundled, shell }){
  const inc = info(bundled) || { versione: '0.0.0', guscio: '0.0.0' };
  const fallback = { root: bundled, ...inc, da: 'inclusi' };
  const st = readState(userData); if (!st) return fallback;
  const dir = path.join(store(userData), st.versione);
  const i = info(dir);
  if (!i || i.versione !== st.versione || aggiorna.compare(i.versione, inc.versione) <= 0 || aggiorna.compare(shell, i.guscio) < 0) return fallback;
  if (!fs.existsSync(path.join(dir, 'index.html'))) return fallback;
  return { root: dir, ...i, da: 'scaricati' };
}
/* toglie le cartelle di versione che non sono in keep (e i resti di scaricamenti interrotti) */
function prune(userData, keep){
  const s = store(userData);
  let names = []; try { names = fs.readdirSync(s); } catch (e) { return; }
  for (const n of names){
    if (n === STATE || keep.includes(n)) continue;
    if (SEMVER.test(n) || n.startsWith('.scarico-')) try { fs.rmSync(path.join(s, n), { recursive: true, force: true }); } catch (e) {}
  }
}

/* l'ultima Release dei contenuti in una lista dell'API → {versione, tag, manifest (indirizzo), archivio (indirizzo)} | null */
function pick(list){
  let best = null;
  for (const r of Array.isArray(list) ? list : []){
    if (!r || r.draft || r.prerelease) continue;
    const m = TAG.exec(String(r.tag_name || '')); if (!m) continue;
    const a = n => ((r.assets || []).find(x => x && x.name === n) || {}).browser_download_url || null;
    const man = a('manifest.json'), arc = a(`tavolo-web-${m[1]}.tar.gz`);
    if (!man || !arc) continue;
    if (!best || aggiorna.compare(m[1], best.versione) > 0) best = { versione: m[1], tag: r.tag_name, manifest: man, archivio: arc };
  }
  return best;
}

async function download(f, url, max, timeout){
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), timeout);
  try {
    const r = await f(url, { signal: ctl.signal });
    if (!r.ok) throw new Error(`${path.basename(new URL(url).pathname)}: ${r.status}`);
    const b = Buffer.from(await r.arrayBuffer());
    if (b.length > max) throw new Error('File troppo grande');
    return b;
  } catch (e) { throw new Error(e && e.name === 'AbortError' ? 'Lo scaricamento non finisce' : String(e && e.message || e)); }
  finally { clearTimeout(t); }
}

/* opt: {userData, bundled, shell (versione dell'app), current (la versione dei contenuti in uso), fetch, list?, key?}
   → {status: 'nuovi'|'ultimi'|'guscio'|'nochiave'|'errore', versione, guscio, error, root} */
async function update({ userData, bundled, shell, current, fetch: f = globalThis.fetch, list = null, key = publicKey(), timeout = 120000 }){
  if (!key) return { status: 'nochiave' };
  try {
    if (!list) list = await aggiorna.releases({ fetch: f });
    const rel = pick(list);
    if (!rel || aggiorna.compare(rel.versione, current) <= 0) return { status: 'ultimi', versione: current };
    const raw = await download(f, rel.manifest, MAX_MANIFEST, 20000);
    let m; try { m = JSON.parse(raw.toString('utf8')); } catch (e) { throw new Error('manifest.json non è valido'); }
    if (!verify(m, key)) throw new Error('La firma dei contenuti non è valida: non si installano');
    if (m.versione !== rel.versione) throw new Error(`Il manifest dice ${m.versione}, la Release ${rel.versione}`);
    if (aggiorna.compare(shell, m.guscio) < 0) return { status: 'guscio', versione: m.versione, guscio: m.guscio };
    const arc = await download(f, rel.archivio, MAX_ARCHIVE, timeout);
    if (arc.length !== m.dimensione || sha256(arc) !== m.sha256) throw new Error('L\'archivio scaricato non è quello firmato');
    const s = store(userData);
    await fsp.mkdir(s, { recursive: true });
    const tmp = path.join(s, `.scarico-${m.versione}-${process.pid}-${Date.now()}`);
    const dest = path.join(s, m.versione);
    try {
      await unpack(arc, tmp);
      const i = info(tmp);
      if (!i || i.versione !== m.versione || i.guscio !== m.guscio || !fs.existsSync(path.join(tmp, 'index.html'))) throw new Error('I contenuti scaricati sono incompleti');
      await fsp.rm(dest, { recursive: true, force: true });
      await fsp.rename(tmp, dest);
    } catch (e) { await fsp.rm(tmp, { recursive: true, force: true }).catch(() => {}); throw e; }
    const st = path.join(s, STATE), t2 = st + '.tmp';
    await fsp.writeFile(t2, JSON.stringify({ versione: m.versione, data: new Date().toISOString() }));
    await fsp.rename(t2, st);
    return { status: 'nuovi', versione: m.versione, guscio: m.guscio, root: dest };
  } catch (e) {
    return { status: 'errore', error: String(e && e.message || e) };
  }
}

module.exports = { info, files, pack, entries, unpack, message, sign, verify, build, sha256, publicKey, active, prune, pick, update, okPath, INFO, header };
