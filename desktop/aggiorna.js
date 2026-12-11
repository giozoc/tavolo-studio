/* ============ C'È UNA VERSIONE NUOVA DELL'APP? (PIANO-COMPILAZIONE.md, fase A4) ============
   Modulo Node puro (niente Electron), così si prova da solo: node tests/test_aggiorna.mjs. Il guscio (main.js) lo usa
   all'avvio, ogni 6 ore e da «Cerca aggiornamenti…»:
   - check({current, fetch}) legge le Release del repository (API di GitHub) e sceglie l'ultima dell'app: tag
     desktop-v<x.y.z>, pubblicata (non bozza né prerelease). Le Release dei contenuti (web-v*, fase A3) non contano.
     → {status: 'nuova'|'ultima'|'errore', current, version, tag, url (la pagina della Release), feed, win, mac, error}
   - feed: la cartella dei file di quella Release, da cui electron-updater legge latest.yml e scarica l'.exe (Windows);
     win: la Release ha l'.exe e latest.yml (si aggiorna da sola); mac: ha il .dmg (si scarica a mano, l'avviso porta
     alla pagina: senza firma Apple l'aggiornamento automatico del Mac non è affidabile).
   Per le prove: TAVOLO_UPDATE_API al posto dell'indirizzo dell'API, TAVOLO_UPDATE_FEED al posto della cartella dei file. */
const REPO = 'giozoc/tavolo-studio';
const API = () => process.env.TAVOLO_UPDATE_API || `https://api.github.com/repos/${REPO}/releases?per_page=30`;
const FEED = tag => process.env.TAVOLO_UPDATE_FEED || `https://github.com/${REPO}/releases/download/${tag}`;
const TAG = /^desktop-v(\d+)\.(\d+)\.(\d+)$/;

/* '1.2.3' → [1, 2, 3], oppure null (le versioni con un suffisso, come 1.0.0-beta, non contano) */
const parse = v => { const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(v || '').trim()); return m ? m.slice(1).map(Number) : null; };
/* > 0 se a è più nuova di b */
function compare(a, b){
  const x = parse(a), y = parse(b);
  if (!x || !y) return 0;
  for (let k = 0; k < 3; k++) if (x[k] !== y[k]) return x[k] - y[k];
  return 0;
}

/* l'ultima Release dell'app in una lista dell'API, o null */
function pick(list){
  let best = null;
  for (const r of Array.isArray(list) ? list : []){
    if (!r || r.draft || r.prerelease) continue;
    const m = TAG.exec(String(r.tag_name || ''));
    if (!m) continue;
    const version = m.slice(1).join('.');
    if (!best || compare(version, best.version) > 0){
      const names = (r.assets || []).map(a => String(a && a.name || ''));
      best = { version, tag: r.tag_name, url: String(r.html_url || `https://github.com/${REPO}/releases/tag/${r.tag_name}`),
        win: names.includes('latest.yml') && names.some(n => /-windows-x64\.exe$/.test(n)),
        mac: names.some(n => /-mac-arm64\.dmg$/.test(n)) };
    }
  }
  return best;
}

/* le Release del repository (API di GitHub) → lista, oppure un errore con un messaggio chiaro. Anche per contenuti.js.
   fetch: quello del guscio (net.fetch) o di Node; timeout in ms */
async function releases({ fetch: f = globalThis.fetch, timeout = 15000 } = {}){
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), timeout);
  try {
    const r = await f(API(), { headers: { accept: 'application/vnd.github+json' }, signal: ctl.signal });
    if (!r.ok) throw new Error(`GitHub risponde ${r.status}`);
    return await r.json();
  } catch (e) {
    throw new Error(e && e.name === 'AbortError' ? 'GitHub non risponde' : String(e && e.message || e));
  } finally { clearTimeout(t); }
}

async function check({ current, fetch: f = globalThis.fetch, timeout = 15000, list = null } = {}){
  const base = { current };
  if (!list){
    try { list = await releases({ fetch: f, timeout }); }
    catch (e) { return { ...base, status: 'errore', error: e.message }; }
  }
  const best = pick(list);
  if (!best || compare(best.version, current) <= 0) return { ...base, status: 'ultima', ...(best || {}) };
  return { ...base, status: 'nuova', ...best, feed: FEED(best.tag) };
}

module.exports = { check, releases, pick, compare, parse, REPO };
