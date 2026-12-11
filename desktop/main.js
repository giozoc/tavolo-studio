/* ============ TAVOLO STUDIO PER PC: il guscio (PIANO-COMPILAZIONE.md, strada A) ============
   Fase A1: la finestra, il protocollo tavolo://, la sicurezza, il menu. Il lavoro salvato (localStorage degli
   editor) sta nella cartella dei dati dell'app (userData), che gli aggiornamenti dei contenuti non toccano.
   Il frontend vede solo window.tavoloDesktop (preload.js); tutto il resto resta nel processo principale. */
const { app, BrowserWindow, Menu, protocol, net, shell, ipcMain, session, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const content = require('./content');
const tex = require('./compile');
const folder = require('./folder');
const build = require('./build');
const libs = require('./libs');
const aggiorna = require('./aggiorna');
const contenuti = require('./contenuti');

const SCHEME = 'tavolo', HOST = 'app';
const ORIGIN = `${SCHEME}://${HOST}`;
const HOME = `${ORIGIN}/index.html`;

/* per le prove: una cartella dei dati a parte (così si controlla che il lavoro resti tra un avvio e l'altro) */
if (process.env.TAVOLO_USERDATA) app.setPath('userData', path.resolve(process.env.TAVOLO_USERDATA));

/* una sola app per cartella dei dati: aprendo Tavolo una seconda volta (Windows lo permette) il secondo processo
   avrebbe il localStorage bloccato dal primo (il lavoro degli editor non si salverebbe) e scriverebbe anche lui
   impostazioni.json. Il secondo si chiude e porta in primo piano la finestra del primo. Dopo setPath: il blocco vale
   per la cartella dei dati, così le prove con cartelle diverse girano insieme */
const primary = app.requestSingleInstanceLock();
if (!primary) app.quit();

/* tavolo:// come un sito vero: origine propria, sicura, con fetch, CORS e localStorage */
protocol.registerSchemesAsPrivileged([{ scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }]);

const isOurs = u => { try { const x = new URL(u); return x.protocol === SCHEME + ':' && x.host === HOST; } catch (e) { return false; } };
const isWeb = u => /^https?:\/\//i.test(u) || /^mailto:/i.test(u);

const WEB_PREFS = {
  preload: path.join(__dirname, 'preload.js'),
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: true,
  webSecurity: true,
  spellcheck: false,
};

/* i contenuti in uso (contenuti.js): quelli inclusi nell'app o, se più nuovi, gli ultimi scaricati e firmati.
   Gli scaricati valgono solo nell'app costruita (in sviluppo si vede la cartella del repository), o nelle prove con
   TAVOLO_UPDATE_API. Cambiano solo ricaricando tutte le pagine (reloadContent), mai a metà */
const downloads = () => app.isPackaged || !!process.env.TAVOLO_UPDATE_API;
let shown = null;
function pickContent(){
  const bundled = content.root(app);
  shown = downloads() ? contenuti.active({ userData: app.getPath('userData'), bundled, shell: app.getVersion() })
    : { root: bundled, ...(contenuti.info(bundled) || { versione: '0.0.0', guscio: '0.0.0' }), da: 'inclusi' };
  return shown;
}
function serve(){
  pickContent();
  protocol.handle(SCHEME, req => {
    const base = shown.root;
    const u = new URL(req.url);
    if (u.host !== HOST) return new Response('', { status: 404 });
    const file = content.resolve(base, u.pathname);
    if (!file) return new Response('Non trovato', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    return net.fetch(pathToFileURL(file).toString());
  });
  /* MathJax, MathLive e i caratteri: dai pacchetti dell'app invece che dai CDN (libs.js), così gli editor funzionano
     anche senza rete; il resto va in rete come prima. Gli script del CDN hanno integrity e crossorigin: le risposte
     dicono che ogni origine può leggerle, come jsDelivr. Per le prove: TAVOLO_OFFLINE=1 fa come se la rete non ci fosse */
  protocol.handle('https', async req => {
    const hit = libs.lookup(req.url);
    if (hit){
      const headers = { 'content-type': hit.type, 'access-control-allow-origin': '*', 'cache-control': 'max-age=31536000, immutable' };
      try { return new Response(hit.body != null ? hit.body : await fs.promises.readFile(hit.file), { status: 200, headers }); }
      catch (e) { return new Response('', { status: 404 }); }
    }
    if (process.env.TAVOLO_OFFLINE) return new Response('', { status: 503 });
    return net.fetch(req, { bypassCustomProtocolHandlers: true });
  });
}

/* ogni finestra: niente navigazione fuori da tavolo://, i link esterni nel browser di sistema */
function guard(wc){
  wc.setWindowOpenHandler(({ url }) => {
    if (isOurs(url)) return { action: 'allow', overrideBrowserWindowOptions: { width: 1280, height: 860, webPreferences: WEB_PREFS } };
    if (isWeb(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  wc.on('will-navigate', (e, url) => {
    if (isOurs(url)) return;
    e.preventDefault();
    if (isWeb(url)) shell.openExternal(url);
  });
  wc.on('will-attach-webview', e => e.preventDefault());
}

/* il testo dell'EditorTeX di una finestra va sul disco (al massimo 5 s: una pagina bloccata non deve fermare tutto) */
function flushEditor(win){
  const f = !win.isDestroyed() && etxFrame(win.webContents.mainFrame);
  if (!f) return Promise.resolve();
  const save = f.executeJavaScript('typeof Editor !== "undefined" && Editor.flushAll ? Editor.flushAll().then(() => true) : false').catch(() => false);
  return Promise.race([save, new Promise(r => setTimeout(r, 5000))]);
}

function createWindow({ restore = false } = {}){
  const win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 900, minHeight: 600,
    title: 'Tavolo Studio',
    backgroundColor: '#e9ecf1',
    show: false,
    webPreferences: WEB_PREFS,
  });
  win.once('ready-to-show', () => win.show());
  /* chiudendo (anche con Esci da Tavolo Studio) il testo dell'EditorTeX va prima sul disco: si salva da solo 0,7 s dopo
     l'ultima battitura, e il salvataggio di beforeunload è asincrono, con la finestra che intanto se ne va (e la sua
     cartella di lavoro con lei). Si ferma la chiusura, si aspetta Editor.flushAll() (al massimo 5 s: una pagina bloccata
     non deve tenere aperta la finestra) e si chiude di nuovo; se si stava uscendo dall'app, si riprende l'uscita */
  let flushed = false;
  win.on('close', e => {
    if (flushed) return;
    if (!etxFrame(win.webContents.mainFrame)) return;
    e.preventDefault();
    flushed = true;
    flushEditor(win).then(() => {
      if (win.isDestroyed()) return;
      if (quitting) app.quit(); else win.close();
    });
  });
  /* con una cartella aperta il titolo della finestra è il suo nome (come in Visual Studio Code), non quello della scheda */
  win.on('page-title-updated', e => { if (spaces.has(win.webContents.id)) e.preventDefault(); });
  /* la prima finestra riapre l'ultima cartella, come Visual Studio Code (i file aperti li ricorda l'EditorTeX) */
  if (restore){ const u = settings().ultima; if (u && u.dir && fs.existsSync(u.dir)) openFolder(win, u.dir); }
  win.loadURL(HOME);
  return win;
}

/* ---------- il menu: Apri ed Esporta premono il pulsante dell'editor attivo (nel suo iframe) ----------
   Nuovo file, Salva, Compila e Preferenze… sono di Tavolo EditorTeX (PIANO-EDITORTEX.md, fase E1): si passa alla sua
   scheda (Salva no: salva solo se l'EditorTeX è aperto) e si chiama EditorTeX.command(cmd) nel suo iframe. */
const BUTTON = { open: 'b-open', export: 'b-export' };
const ETX = new Set(['newfile', 'newdir', 'save', 'compile', 'preferences', 'object']);
const etxFrame = main => main.frames.find(f => { try { return new URL(f.url).pathname.startsWith('/apps/editortex/'); } catch (e) { return false; } }) || null;
async function editortex(cmd, win){
  const main = win.webContents.mainFrame;
  if (cmd !== 'save') await main.executeJavaScript(`window.TavoloStudio && TavoloStudio.show('editortex')`);
  for (let k = 0; k < 150; k++){
    const f = etxFrame(main);
    if (f){ try { if (await f.executeJavaScript('!!(window.EditorTeX && EditorTeX.ready)')) return f.executeJavaScript(`EditorTeX.command(${JSON.stringify(cmd)})`, true); } catch (e) {} }
    else if (cmd === 'save') return false;
    await new Promise(r => setTimeout(r, 100));
  }
  return false;
}
async function command(cmd, win = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0]){
  if (!win) return false;
  if (ETX.has(cmd)) return editortex(cmd, win);
  const wc = win.webContents;
  const main = wc.mainFrame;
  /* l'editor attivo dello Studio; fuori dallo Studio (un editor da solo nella sua finestra) è la pagina stessa */
  const active = await main.executeJavaScript(`(()=>{ const f=document.querySelector('#frames iframe:not(.off)'); return f ? f.dataset.app : (window.TavoloStudio ? '' : null); })()`);
  let frame = main;
  if (active){
    frame = main.frames.find(f => { try { return new URL(f.url).pathname.startsWith(`/apps/${active}/`); } catch (e) { return false; } }) || null;
    if (!frame) return false;
  } else if (active === '') {
    return false;   /* pagina iniziale dello Studio: nessun editor aperto */
  }
  /* con il gesto dell'utente: «Apri» deve poter aprire la finestra di scelta dei file */
  return frame.executeJavaScript(`(()=>{ const b=document.getElementById(${JSON.stringify(BUTTON[cmd])}); if (!b || b.disabled) return false; b.click(); return true; })()`, true);
}

function menu(){
  const mac = process.platform === 'darwin';
  const tpl = [
    ...(mac ? [{ label: 'Tavolo Studio', submenu: [
      { role: 'about', label: 'Informazioni su Tavolo Studio' },
      { id: 'updates', label: 'Cerca aggiornamenti…', click: () => updates({ manual: true }) }, { type: 'separator' },
      { id: 'preferences', label: 'Preferenze…', accelerator: 'CmdOrCtrl+,', click: () => command('preferences') }, { type: 'separator' },
      { role: 'hide', label: 'Nascondi Tavolo Studio' }, { role: 'hideOthers', label: 'Nascondi altre' }, { role: 'unhide', label: 'Mostra tutte' },
      { type: 'separator' }, { role: 'quit', label: 'Esci da Tavolo Studio' }] }] : []),
    { label: 'File', id: 'file', submenu: [
      { id: 'folder', label: 'Apri cartella…', accelerator: 'CmdOrCtrl+Shift+O', click: () => chooseFolder(undefined, { show: true }) },
      { id: 'recent', label: 'Apri recenti', submenu: recentMenu() },
      { id: 'newfile', label: 'Nuovo file', accelerator: 'CmdOrCtrl+N', click: () => command('newfile') },
      { id: 'newdir', label: 'Nuova cartella', click: () => command('newdir') },
      /* il salvataggio è automatico: Cmd+S salva subito, senza aspettare */
      { id: 'save', label: 'Salva', accelerator: 'CmdOrCtrl+S', click: () => command('save') },
      { id: 'compile', label: 'Compila', accelerator: 'CmdOrCtrl+Enter', click: () => command('compile') },
      /* fase E4: Cmd/Ctrl+E lo tiene la pagina dell'EditorTeX, non il menu (in TableTeX serve per la formula della cella) */
      { id: 'object', label: 'Apri l\'oggetto nel suo editor (Cmd/Ctrl+E)', click: () => command('object') },
      { type: 'separator' },
      { id: 'reveal', label: process.platform === 'darwin' ? 'Mostra nel Finder' : 'Mostra nella cartella', click: () => reveal() },
      { id: 'closefolder', label: 'Chiudi cartella', click: () => closeFolder(BrowserWindow.getFocusedWindow()) },
      { type: 'separator' },
      /* per i tre editor del browser */
      { id: 'open', label: 'Apri…', accelerator: 'CmdOrCtrl+O', click: () => command('open') },
      { id: 'export', label: 'Esporta…', click: () => command('export') },
      { type: 'separator' },
      { id: 'latex', label: 'Compilatore LaTeX…', click: () => latexDialog() },
      ...(mac ? [] : [{ id: 'updates', label: 'Cerca aggiornamenti…', click: () => updates({ manual: true }) }]),
      ...(mac ? [] : [{ type: 'separator' }, { id: 'preferences', label: 'Preferenze…', accelerator: 'CmdOrCtrl+,', click: () => command('preferences') },
        { type: 'separator' }, { role: 'quit', label: 'Esci' }])] },
    /* niente Annulla e Ripeti qui: Ctrl+Z e Ctrl+Y restano agli editor, che hanno la loro cronologia */
    { label: 'Modifica', submenu: [
      { role: 'cut', label: 'Taglia' }, { role: 'copy', label: 'Copia' }, { role: 'paste', label: 'Incolla' },
      { role: 'selectAll', label: 'Seleziona tutto' }] },
    { label: 'Vista', submenu: [
      { id: 'reload', role: 'reload', label: 'Ricarica' },
      { id: 'devtools', role: 'toggleDevTools', label: 'Strumenti per sviluppatori' },
      { type: 'separator' },
      { role: 'resetZoom', label: 'Dimensioni reali' }, { role: 'zoomIn', label: 'Ingrandisci' }, { role: 'zoomOut', label: 'Riduci' },
      { type: 'separator' }, { role: 'togglefullscreen', label: 'Schermo intero' }] },
    { label: 'Finestra', role: 'window', submenu: [
      { role: 'minimize', label: 'Riduci a icona' }, { role: 'zoom', label: 'Ridimensiona' },
      ...(mac ? [{ type: 'separator' }, { role: 'front', label: 'Porta tutto in primo piano' }] : [{ role: 'close', label: 'Chiudi' }])] },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(tpl));
}

/* ---------- impostazioni (nella cartella dei dati dell'app): per ora il pdflatex scelto a mano ---------- */
const settingsFile = () => path.join(app.getPath('userData'), 'impostazioni.json');
function settings(){ try { return JSON.parse(fs.readFileSync(settingsFile(), 'utf8')) || {}; } catch (e) { return {}; } }
function saveSettings(s){ fs.mkdirSync(path.dirname(settingsFile()), { recursive: true }); fs.writeFileSync(settingsFile(), JSON.stringify(s, null, 2)); }
/* le Preferenze dell'EditorTeX (decisioni 2 e 3): valgono per tutte le cartelle */
const ENGINES = ['pdflatex', 'xelatex', 'lualatex'];
const PREFS0 = { engine: 'pdflatex', autoCompile: false };
function prefs(){
  const p = { ...PREFS0, ...(settings().editortex || {}) };
  if (!ENGINES.includes(p.engine)) p.engine = PREFS0.engine;
  p.autoCompile = p.autoCompile === true;
  return { engine: p.engine, autoCompile: p.autoCompile };
}
function setPrefs(patch){
  const p = prefs();
  if (patch && ENGINES.includes(patch.engine)) p.engine = patch.engine;
  if (patch && typeof patch.autoCompile === 'boolean') p.autoCompile = patch.autoCompile;
  saveSettings({ ...settings(), editortex: p });
  for (const w of BrowserWindow.getAllWindows()) try { w.webContents.send('tavolo:prefs', p); } catch (e) {}
  return p;
}

/* ---------- pdflatex: si cerca una volta (e di nuovo a richiesta) ---------- */
let engineP = null;
function engine(again = false){
  if (again || !engineP){
    /* per le prove: TAVOLO_PDFLATEX=<percorso> usa solo quello, TAVOLO_PDFLATEX=none fa come se LaTeX non ci fosse */
    const forced = process.env.TAVOLO_PDFLATEX;
    engineP = forced === 'none' ? Promise.resolve(null) : forced ? tex.version(forced) : tex.find({ manual: settings().pdflatex || null });
  }
  return engineP;
}
/* ---------- Tavolo EditorTeX (fase E2): il documento intero, con il motore delle Preferenze ----------
   xelatex e lualatex si cercano accanto a pdflatex (la stessa distribuzione), poi nei posti soliti. Una compilazione
   alla volta per finestra: chi arriva mentre un'altra lavora aspetta (l'EditorTeX ne chiede al massimo una in più). */
const engines = new Map();
async function engineFor(name){
  const base = await engine();
  if (name === 'pdflatex' || !ENGINES.includes(name)) return base;
  if (process.env.TAVOLO_PDFLATEX === 'none') return null;
  const key = name + '|' + (base && base.path || '');
  if (!engines.has(key)) engines.set(key, (async () => { const p = build.findTool(name, base); return p ? tex.version(p) : null; })());
  return engines.get(key);
}
const builds = new Map();   /* webContents.id → la promessa dell'ultima compilazione */
function buildDocument(wc, rel){
  const ws = spaces.get(wc.id);
  const run = async () => {
    if (!ws || spaces.get(wc.id) !== ws) return { ok: false, error: 'Nessuna cartella aperta' };
    if (!/\.(tex|ltx)$/i.test(rel) || !ws.files.some(f => f.rel === rel)) return { ok: false, error: 'Non è un file .tex della cartella: ' + rel };
    const p = prefs();
    const eng = await engineFor(p.engine);
    let b;
    /* nella cartella del .tex, come LaTeX da solo: lì restano i file di servizio e il PDF */
    try { b = folder.docDir(ws.dir, rel); } catch (e) { return { ok: false, error: String(e.message) }; }
    const texRel = path.posix.dirname(rel) === '.' ? '' : path.posix.dirname(rel);
    const timeout = +process.env.TAVOLO_BUILD_TIMEOUT || 180000;
    const r = await build.compileDocument({ dir: b.dir, texDir: b.texDir, main: path.posix.basename(rel), job: folder.jobName(rel), pdf: b.pdf,
      engine: eng, engineName: p.engine, timeout });
    /* nel log i percorsi sono quelli veri (su macOS /private/var/… per /var/…): così diventano relativi alla cartella */
    let root = ws.dir; try { root = fs.realpathSync(ws.dir); } catch (e) {}
    /* la vecchia .tavolo accanto al .tex (con la copia delle sottocartelle e del PDF) non serve più */
    if (r.ok) try { folder.removeLegacy(ws.dir, rel); } catch (e) {}
    return { ...r, rel, engineName: p.engine, engine: eng ? eng.version : null, root, texRel,
      pdfRel: (texRel ? texRel + '/' : '') + path.basename(b.pdf), files: ws.files.map(f => f.rel) };
  };
  const prev = builds.get(wc.id) || Promise.resolve();
  const next = prev.then(run, run).catch(e => ({ ok: false, error: String(e && e.message || e) }));
  builds.set(wc.id, next);
  return next;
}

/* ---------- la cartella di lavoro (fase A2+): una per finestra ----------
   spaces: webContents.id → {dir, files, dirs, truncated, watch, texts}. Tavolo EditorTeX tiene aperti più file insieme
   (ws.texts: rel → il testo letto o scritto da Tavolo). Al frontend arriva l'evento «tavolo:folder» {type:'state', state}
   (cartella aperta, chiusa, elenco cambiato), {type:'changed', rel, text} (un file aperto è cambiato fuori da Tavolo)
   o {type:'removed', rel} (un file aperto è sparito). Si scrivono solo i file che l'EditorTeX ha letto. */
const spaces = new Map();
function stateOf(ws){
  if (!ws) return null;
  return { dir: ws.dir, name: path.basename(ws.dir), files: ws.files, dirs: ws.dirs, truncated: ws.truncated };
}
function send(win, ev){ try { if (win && !win.isDestroyed()) win.webContents.send('tavolo:folder', ev); } catch (e) {} }
function remember(dir){
  const s = settings();
  s.recenti = [dir, ...(s.recenti || []).filter(d => d !== dir)].slice(0, 8);
  s.ultima = { dir };
  saveSettings(s); menu();
}
async function openFolder(win, dir){
  if (!win) return null;
  /* la stessa cartella di nuovo (Apri cartella…, Apri recenti, quella riaperta all'avvio): resta com'è. Rifarla da capo
     dimenticherebbe i file che l'EditorTeX ha letto (ws.texts), e i loro salvataggi verrebbero rifiutati */
  const cur = spaces.get(win.webContents.id);
  if (cur && path.resolve(cur.dir) === path.resolve(dir)){
    remember(dir);
    send(win, { type: 'state', state: stateOf(cur) });
    return stateOf(cur);
  }
  closeFolder(win, { silent: true });
  const wcid = win.webContents.id;
  const l = folder.list(dir);
  const ws = { dir, files: l.files, dirs: l.dirs, truncated: l.truncated, texts: new Map() };
  ws.watch = new folder.Watch(dir, {
    onList: x => { ws.files = x.files; ws.dirs = x.dirs; ws.truncated = x.truncated; send(win, { type: 'state', state: stateOf(ws) }); },
    onFile: async rel => {
      if (!ws.texts.has(rel)) return;
      let t;
      try { t = await folder.read(dir, rel); }
      catch (e) { const abs = folder.resolve(dir, rel); if (ws.texts.has(rel) && (!abs || !fs.existsSync(abs))) { ws.texts.set(rel, null); send(win, { type: 'removed', rel }); } return; }
      if (ws.texts.has(rel) && t !== ws.texts.get(rel)){ ws.texts.set(rel, t); send(win, { type: 'changed', rel, text: t }); }
    },
  });
  spaces.set(wcid, ws);
  win.webContents.once('destroyed', () => { const w = spaces.get(wcid); if (w) w.watch.close(); spaces.delete(wcid); });
  remember(dir);
  win.setRepresentedFilename && win.setRepresentedFilename(dir);
  win.setTitle(`${path.basename(dir)} — Tavolo Studio`);
  send(win, { type: 'state', state: stateOf(ws) });   /* a una pagina che si sta ancora caricando non arriva: chiederà lo stato */
  return stateOf(ws);
}
function closeFolder(win, { silent = false } = {}){
  if (!win) return;
  const ws = spaces.get(win.webContents.id); if (!ws) return;
  ws.watch.close(); spaces.delete(win.webContents.id);
  win.setRepresentedFilename && win.setRepresentedFilename('');
  win.setTitle('Tavolo Studio');
  if (!silent){ const s = settings(); delete s.ultima; saveSettings(s); send(win, { type: 'state', state: null }); }
}
/* show: dal menu si passa all'EditorTeX, che lavora sulla cartella */
async function chooseFolder(win = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0], { show = false } = {}){
  if (!win) return null;
  /* per le prove: TAVOLO_FOLDER_PICK dà la cartella senza la finestra di scelta */
  let dir = process.env.TAVOLO_FOLDER_PICK || null;
  if (!dir){
    const r = await dialog.showOpenDialog(win, { title: 'Apri cartella', properties: ['openDirectory', 'createDirectory'] });
    if (r.canceled || !r.filePaths[0]) return null;
    dir = r.filePaths[0];
  }
  const st = await openFolder(win, dir);
  if (show) win.webContents.mainFrame.executeJavaScript(`window.TavoloStudio && TavoloStudio.show('editortex')`).catch(() => {});
  return st;
}
function recentMenu(){
  const r = (settings().recenti || []).filter(d => { try { return fs.statSync(d).isDirectory(); } catch (e) { return false; } });
  if (!r.length) return [{ label: 'Nessuna cartella recente', enabled: false }];
  return [...r.map(d => ({ label: d, click: async () => { const w = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0]; await openFolder(w, d); w && w.webContents.mainFrame.executeJavaScript(`window.TavoloStudio && TavoloStudio.show('editortex')`).catch(() => {}); } })),
    { type: 'separator' }, { label: 'Svuota l\'elenco', click: () => { const s = settings(); s.recenti = []; saveSettings(s); menu(); } }];
}
function reveal(win = BrowserWindow.getFocusedWindow()){
  const ws = win && spaces.get(win.webContents.id); if (!ws) return;
  shell.openPath(ws.dir);
}

/* ---------- ponte con il frontend (preload.js) ---------- */
const MENU_ROLES = new Set(['cut', 'copy', 'paste', 'selectAll']);
function bridge(){
  const ours = e => { if (!isOurs(e.senderFrame.url)) throw new Error('origine non ammessa'); };
  ipcMain.handle('tavolo:info', async e => {
    ours(e);
    const en = await engine();
    return { version: app.getVersion(), content: shown ? shown.versione : null, platform: process.platform, engine: en ? { path: en.path, version: en.version, miktex: en.miktex } : null };
  });
  const winOf = e => BrowserWindow.fromWebContents(e.sender);
  const wsOf = e => spaces.get(e.sender.id) || null;
  ipcMain.handle('tavolo:folder:state', e => { ours(e); return stateOf(wsOf(e)); });
  ipcMain.handle('tavolo:folder:choose', async e => { ours(e); return chooseFolder(winOf(e)); });
  ipcMain.handle('tavolo:folder:close', e => { ours(e); closeFolder(winOf(e)); return null; });
  /* --- Tavolo EditorTeX: più file aperti, nuovo, rinomina, elimina (nel cestino, con conferma) --- */
  const need = e => { const ws = wsOf(e); if (!ws) throw new Error('Nessuna cartella aperta'); return ws; };
  const relist = (e, ws) => { const l = folder.list(ws.dir); ws.files = l.files; ws.dirs = l.dirs; ws.truncated = l.truncated; send(winOf(e), { type: 'state', state: stateOf(ws) }); return stateOf(ws); };
  ipcMain.handle('tavolo:folder:read', async (e, rel) => {
    ours(e);
    const ws = need(e);
    if (!folder.isText(rel)) throw new Error('Non è un file di testo: ' + rel);
    const text = await folder.read(ws.dir, rel);
    ws.texts.set(rel, text);
    return text;
  });
  ipcMain.handle('tavolo:folder:save', async (e, rel, text) => {
    ours(e);
    const ws = need(e);
    if (!ws.texts.has(rel)) throw new Error('Il file non è aperto: ' + rel);
    ws.texts.set(rel, String(text));   /* prima di scrivere: così l'osservatore non lo prende per un cambiamento esterno */
    await folder.save(ws.dir, rel, text);
    return { ok: true };
  });
  ipcMain.handle('tavolo:folder:forget', (e, rel) => { ours(e); const ws = wsOf(e); if (ws) ws.texts.delete(rel); return null; });
  ipcMain.handle('tavolo:folder:create', async (e, rel, kind) => {
    ours(e);
    const ws = need(e);
    await folder.create(ws.dir, rel, kind === 'dir' ? 'dir' : 'file');
    return relist(e, ws);
  });
  ipcMain.handle('tavolo:folder:rename', async (e, from, to) => {
    ours(e);
    const ws = need(e);
    await folder.rename(ws.dir, from, to);
    /* i file aperti dentro (o uguali a) quello rinominato cambiano nome anche qui */
    for (const [r, t] of [...ws.texts]) if (r === from || r.startsWith(from + '/')){ ws.texts.delete(r); ws.texts.set(to + r.slice(from.length), t); }
    return relist(e, ws);
  });
  ipcMain.handle('tavolo:folder:delete', async (e, rel) => {
    ours(e);
    const ws = need(e);
    const abs = folder.resolve(ws.dir, rel); if (!abs || !fs.existsSync(abs)) throw new Error('Non trovato: ' + rel);
    const isDir = fs.statSync(abs).isDirectory();
    const name = path.basename(abs);
    const { response } = await dialog.showMessageBox(winOf(e), { type: 'warning', title: 'Elimina',
      message: isDir ? `Eliminare la cartella «${name}» e tutto quello che contiene?` : `Eliminare «${name}»?`,
      detail: 'Va nel Cestino: da lì si può recuperare.',
      buttons: ['Annulla', 'Elimina'], defaultId: 0, cancelId: 0, noLink: true });
    if (response !== 1) return { ok: false, state: stateOf(ws) };
    /* per le prove: TAVOLO_TRASH è una cartella che fa da cestino */
    if (process.env.TAVOLO_TRASH) fs.renameSync(abs, path.join(process.env.TAVOLO_TRASH, `${Date.now()}-${name}`));
    else await shell.trashItem(abs);
    for (const r of [...ws.texts.keys()]) if (r === rel || r.startsWith(rel + '/')) ws.texts.delete(r);
    return { ok: true, state: relist(e, ws) };
  });
  ipcMain.handle('tavolo:folder:build', async (e, rel) => { ours(e); return buildDocument(e.sender, String(rel || '')); });
  /* fase E5: i .tex e i .bib della cartella, in sola lettura (etichette, voci della bibliografia, struttura): non
     diventano file «aperti», quindi non si possono scrivere. known: {rel: mtime} già letti → tornano solo quelli cambiati */
  ipcMain.handle('tavolo:folder:peek', async (e, rels, known) => {
    ours(e);
    const ws = wsOf(e); if (!ws) throw new Error('Nessuna cartella aperta');
    const out = {}, k = known && typeof known === 'object' ? known : {};
    for (const rel of (Array.isArray(rels) ? rels : []).slice(0, 400)){
      const r = String(rel);
      if (!/\.(tex|ltx|bib)$/i.test(r) || !ws.files.some(f => f.rel === r)) continue;
      const abs = folder.resolve(ws.dir, r);
      let st; try { st = abs && fs.statSync(abs); } catch (err) { st = null; }
      if (!st || !st.isFile() || st.size > 2 * 1024 * 1024){ out[r] = null; continue; }
      if (k[r] === st.mtimeMs) continue;
      try { out[r] = { m: st.mtimeMs, text: await fs.promises.readFile(abs, 'utf8') }; } catch (err) { out[r] = null; }
    }
    return out;
  });
  ipcMain.handle('tavolo:folder:openpdf', async (e, rel) => {
    ours(e);
    const ws = wsOf(e); if (!ws) throw new Error('Nessuna cartella aperta');
    const abs = folder.resolve(ws.dir, String(rel || ''));
    if (!abs || !/\.pdf$/i.test(abs) || !fs.existsSync(abs)) return { ok: false, error: 'Il PDF non c\'è ancora: compila prima' };
    /* per le prove: TAVOLO_NOOPEN dice solo quale file aprirebbe */
    if (process.env.TAVOLO_NOOPEN) return { ok: true, path: abs };
    const err = await shell.openPath(abs);
    return err ? { ok: false, error: err } : { ok: true, path: abs };
  });
  /* il menu del tasto destro: quello del sistema (macOS, Windows), come in Visual Studio Code. items: [{label, enabled,
     accelerator, role} | {type:'separator'}] → l'indice della voce scelta, -1 se il menu si chiude senza scelta.
     Taglia, Copia e Incolla sono voci del sistema (role): agiscono sul campo che ha il fuoco e non tornano indietro.
     Le scorciatoie si mostrano soltanto: le tiene già l'editor. Per le prove: TAVOLO_MENU_PICK=<etichetta> sceglie
     quella voce senza mostrare il menu (con un'etichetta che non c'è, nessuna scelta). */
  ipcMain.handle('tavolo:menu', (e, items) => {
    ours(e);
    const list = (Array.isArray(items) ? items : []).slice(0, 60);
    if (process.env.TAVOLO_MENU_PICK !== undefined) return list.findIndex(it => it && it.label === process.env.TAVOLO_MENU_PICK && it.enabled !== false);
    const win = winOf(e);
    return new Promise(res => {
      let done = false;
      const end = k => { if (!done){ done = true; res(k); } };
      const tpl = keys => list.map((it, i) => !it || it.type === 'separator' ? { type: 'separator' } : {
        label: String(it.label || ''), enabled: it.enabled !== false,
        ...(MENU_ROLES.has(it.role) ? { role: it.role } : { click: () => end(i) }),
        ...(keys && it.accelerator ? { accelerator: String(it.accelerator), registerAccelerator: false } : {}),
      });
      let m;
      try { m = Menu.buildFromTemplate(tpl(true)); } catch (err) { m = Menu.buildFromTemplate(tpl(false)); }
      /* la scelta arriva prima della chiusura; senza scelta resta -1 */
      m.popup({ window: win, callback: () => setTimeout(() => end(-1), 50) });
    });
  });
  ipcMain.handle('tavolo:prefs:get', e => { ours(e); return prefs(); });
  ipcMain.handle('tavolo:prefs:set', (e, patch) => { ours(e); return setPrefs(patch); });
}

/* ---------- aggiornamento dell'app (PIANO-COMPILAZIONE.md, fase A4) ----------
   All'avvio (dopo qualche secondo) e ogni 6 ore, solo nell'app costruita; a mano da «Cerca aggiornamenti…». La Release
   la sceglie aggiorna.js (l'ultima desktop-v*). Windows: electron-updater scarica l'.exe nuovo da quella Release (con
   l'impronta di latest.yml) e chiede se riavviare; altrimenti si installa all'uscita. macOS (o Windows senza latest.yml):
   un avviso che porta alla pagina della Release, perché senza firma Apple l'app non si può sostituire da sola.
   Ogni versione si annuncia una volta per avvio; senza rete il controllo automatico tace.
   Per le prove: TAVOLO_UPDATE_API (aggiorna.js) attiva il controllo anche fuori dall'app costruita, TAVOLO_UPDATE_DELAY
   è l'attesa iniziale in ms, TAVOLO_NOUPDATE lo spegne; TAVOLO_DIALOG_PICK=<n> risponde ai messaggi con il pulsante n
   (e li ricorda in global.tavoloDialogs), TAVOLO_NOOPEN ricorda gli indirizzi in global.tavoloOpened senza aprirli. */
async function ask(win, opts){
  if (process.env.TAVOLO_DIALOG_PICK !== undefined){
    (global.tavoloDialogs = global.tavoloDialogs || []).push({ message: opts.message, detail: opts.detail || '', buttons: opts.buttons });
    return { response: +process.env.TAVOLO_DIALOG_PICK };
  }
  return win && !win.isDestroyed() ? dialog.showMessageBox(win, opts) : dialog.showMessageBox(opts);
}
function openWeb(url){
  if (process.env.TAVOLO_NOOPEN){ (global.tavoloOpened = global.tavoloOpened || []).push(url); return; }
  shell.openExternal(url);
}
const announced = new Set();
let updaterP = null;   /* electron-updater si carica solo quando serve (Windows, versione nuova) */
function winUpdater(){
  if (!updaterP) updaterP = Promise.resolve().then(() => {
    const { autoUpdater } = require('electron-updater');
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;   /* «Più tardi»: si installa uscendo dall'app */
    autoUpdater.allowDowngrade = false;
    autoUpdater.on('error', e => console.error('aggiornamento:', e && e.message || e));
    return autoUpdater;
  });
  return updaterP;
}
/* i contenuti nuovi (contenuti.js): si scaricano senza chiedere (sono firmati), poi si chiede se ricaricare le pagine;
   con «Più tardi» si usano dal prossimo avvio. pending: la versione già scaricata e non ancora mostrata */
let pending = null;
async function reloadContent(){
  const wins = BrowserWindow.getAllWindows();
  await Promise.all(wins.map(flushEditor));
  pickContent();
  pending = null;
  contenuti.prune(app.getPath('userData'), [shown.versione]);
  for (const w of wins) if (!w.isDestroyed()) w.webContents.reload();
}
async function contentUpdates(list, { manual, win }){
  if (!downloads() || !list) return null;
  const c = await contenuti.update({ userData: app.getPath('userData'), bundled: content.root(app), shell: app.getVersion(),
    current: pending || shown.versione, fetch: (u, o) => net.fetch(u, o), list });
  if (c.status === 'errore') console.error('contenuti:', c.error);
  if (c.status !== 'nuovi') return c;
  pending = c.versione;
  const { response } = await ask(win, { type: 'info', title: 'Aggiornamenti',
    message: `Ci sono pagine nuove di Tavolo Studio (contenuti ${c.versione}).`,
    detail: 'Ricarica ora per usarle (il lavoro è salvato), oppure si useranno la prossima volta che apri l\'app.',
    buttons: ['Più tardi', 'Ricarica ora'], defaultId: 1, cancelId: 0, noLink: true });
  if (response === 1) await reloadContent();
  return c;
}
async function updates({ manual = false } = {}){
  const win = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];
  const f = (u, o) => net.fetch(u, o);
  /* una sola richiesta a GitHub per le due cose: il guscio (desktop-v*) e i contenuti (web-v*) */
  let list = null, err = null;
  try { list = await aggiorna.releases({ fetch: f }); } catch (e) { err = String(e && e.message || e); }
  const c = await contentUpdates(list, { manual, win });
  const r = list ? await aggiorna.check({ current: app.getVersion(), list }) : { status: 'errore', error: err };
  if (r.status === 'errore'){
    if (manual) await ask(win, { type: 'warning', title: 'Aggiornamenti', message: 'Non riesco a controllare se c\'è una versione nuova.', detail: r.error, buttons: ['Chiudi'], noLink: true });
    return r;
  }
  if (r.status === 'ultima'){
    if (manual && !(c && c.status === 'nuovi')){
      const note = !c ? '' : c.status === 'errore' ? `Le pagine nuove non si sono potute scaricare: ${c.error}`
        : c.status === 'guscio' ? `Le pagine nuove (contenuti ${c.versione}) chiedono Tavolo Studio ${c.guscio} o più nuovo.` : '';
      await ask(win, { type: note ? 'warning' : 'info', title: 'Aggiornamenti',
        message: `Tavolo Studio è aggiornato (versione ${r.current}${shown ? `, contenuti ${pending || shown.versione}` : ''}).`,
        detail: note, buttons: ['Chiudi'], noLink: true });
    }
    return r;
  }
  if (announced.has(r.version) && !manual) return r;
  announced.add(r.version);
  if (process.platform === 'win32' && r.win && app.isPackaged){
    const up = await winUpdater();
    up.setFeedURL(r.feed);
    up.removeAllListeners('update-downloaded');
    up.once('update-downloaded', async info => {
      const w = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];
      const { response } = await ask(w, { type: 'info', title: 'Aggiornamento pronto',
        message: `Tavolo Studio ${info && info.version || r.version} è pronto.`,
        detail: 'Riavvia ora per installarlo (il lavoro è salvato), oppure si installerà la prossima volta che chiudi l\'app.',
        buttons: ['Più tardi', 'Riavvia ora'], defaultId: 1, cancelId: 0, noLink: true });
      /* silenzioso (senza le pagine dell'installatore, come quando si installa all'uscita), poi l'app si riapre */
      if (response === 1) setImmediate(() => up.quitAndInstall(true, true));
    });
    if (manual) ask(win, { type: 'info', title: 'Aggiornamenti', message: `C'è Tavolo Studio ${r.version}: lo scarico.`, detail: 'Ti avviso quando è pronto da installare.', buttons: ['OK'], noLink: true });
    try { await up.checkForUpdates(); }
    catch (e) { announced.delete(r.version); if (manual) ask(win, { type: 'warning', title: 'Aggiornamenti', message: 'Lo scaricamento non è riuscito.', detail: String(e && e.message || e), buttons: ['Chiudi'], noLink: true }); }
    return r;
  }
  const { response } = await ask(win, { type: 'info', title: 'Aggiornamenti',
    message: `C'è una versione nuova di Tavolo Studio: ${r.version} (hai la ${r.current}).`,
    detail: process.platform === 'darwin' ? 'Scarica il .dmg dalla pagina della versione e trascina l\'app in Applicazioni, al posto di quella di adesso: il lavoro salvato e le impostazioni restano.' : 'Scarica l\'installatore dalla pagina della versione: il lavoro salvato e le impostazioni restano.',
    buttons: ['Più tardi', 'Apri la pagina'], defaultId: 1, cancelId: 0, noLink: true });
  if (response === 1) openWeb(r.url);
  return r;
}
function scheduleUpdates(){
  if (process.env.TAVOLO_NOUPDATE || !(app.isPackaged || process.env.TAVOLO_UPDATE_API)) return;
  const delay = process.env.TAVOLO_UPDATE_DELAY ? +process.env.TAVOLO_UPDATE_DELAY : 10000;
  setTimeout(() => updates().catch(() => {}), delay);
  setInterval(() => updates().catch(() => {}), 6 * 3600 * 1000).unref();
}

/* ---------- «Compilatore LaTeX…»: che cosa c'è, scelta a mano, ricerca di nuovo ---------- */
async function latexDialog(win = BrowserWindow.getFocusedWindow()){
  const en = await engine();
  const detail = en
    ? [`${en.version}`, en.path + (en.manual ? ' (scelto a mano)' : ''), '', ...tex.engineNotes(en)].join('\n')
    : ['Tavolo non trova pdflatex: i tre editor del browser funzionano come sempre, la compilazione dell\'EditorTeX no.', '',
       'Installa MiKTeX (miktex.org) o, su Mac, MacTeX (tug.org/mactex), poi «Cerca di nuovo».', 'Se è installato in un posto insolito, «Scegli pdflatex…».'].join('\n');
  const buttons = ['Chiudi', 'Scegli pdflatex…', 'Cerca di nuovo'];
  if (settings().pdflatex) buttons.push('Torna alla ricerca automatica');
  const { response } = await dialog.showMessageBox(win, { type: en ? 'info' : 'warning', title: 'Compilatore LaTeX',
    message: en ? 'pdflatex trovato' : 'pdflatex non trovato', detail, buttons, defaultId: 0, cancelId: 0, noLink: true });
  if (response === 1){
    const r = await dialog.showOpenDialog(win, { title: 'Scegli pdflatex', properties: ['openFile'],
      filters: process.platform === 'win32' ? [{ name: 'pdflatex', extensions: ['exe'] }] : [] });
    if (r.canceled || !r.filePaths[0]) return;
    const v = await tex.version(r.filePaths[0]);
    if (!v){ await dialog.showMessageBox(win, { type: 'error', title: 'Compilatore LaTeX', message: 'Questo file non risponde come pdflatex.', buttons: ['Chiudi'] }); return; }
    saveSettings({ ...settings(), pdflatex: r.filePaths[0] });
  } else if (response === 3){
    const s = settings(); delete s.pdflatex; saveSettings(s);
  } else if (response !== 2) return;
  await engine(true);
  /* le pagine cercano il compilatore all'avvio: si ricaricano (il lavoro è salvato) */
  for (const w of BrowserWindow.getAllWindows()) w.webContents.reload();
}

app.setName('Tavolo Studio');
app.on('web-contents-created', (e, wc) => guard(wc));
/* Esci: le finestre fermano la chiusura per salvare (createWindow), poi l'uscita riprende */
let quitting = false;
app.on('before-quit', () => { quitting = true; });
/* il secondo avvio: la finestra che c'è torna davanti (anche se ridotta a icona); senza finestre (macOS) se ne apre una */
app.on('second-instance', () => {
  if (!app.isReady()) return;
  const w = BrowserWindow.getAllWindows()[0];
  if (!w){ createWindow(); return; }
  if (w.isMinimized()) w.restore();
  w.show(); w.focus();
});
app.whenReady().then(() => {
  if (!primary) return;
  /* i permessi del browser: solo appunti e schermo intero, solo per le nostre pagine */
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb, details) => {
    cb(isOurs(details.requestingUrl || wc.getURL()) && ['clipboard-read', 'clipboard-sanitized-write', 'fullscreen'].includes(perm));
  });
  serve();
  if (downloads()) contenuti.prune(app.getPath('userData'), [shown.versione]);
  bridge();
  engine();
  /* per le prove: i download (Esporta) vanno in una cartella, senza la finestra «Salva» */
  if (process.env.TAVOLO_DOWNLOADS) session.defaultSession.on('will-download', (e, item) => item.setSavePath(path.join(process.env.TAVOLO_DOWNLOADS, item.getFilename())));
  menu();
  createWindow({ restore: true });
  scheduleUpdates();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

module.exports = { command, ORIGIN, HOME, engine, latexDialog, openFolder, closeFolder, chooseFolder, updates };
