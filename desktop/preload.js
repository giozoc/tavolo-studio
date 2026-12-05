/* ============ IL PONTE TRA L'APP E IL FRONTEND ============
   Il frontend (gli stessi file del sito) vede solo window.tavoloDesktop, niente Node né Electron.
   info() → {version, platform, engine:{path, version, miktex}|null}; compile(req) → il risultato di desktop/compile.js.
   Senza pdflatex (engine null) Compiler (apps/beamer/js/17-compile.js) non vede un compilatore e Tavolo funziona come
   sul sito. Il preload gira solo nella finestra principale: gli editor nei loro iframe (stessa origine) lo trovano
   nella cornice dello Studio.
   folder (fase A2+, la cartella di lavoro): state() → {dir, name, files:[{rel, kind, beamer}], file, text} | null;
   choose() apre la finestra «Apri cartella»; open(rel) sceglie il file; write(rel, testo) lo salva sul disco;
   on(cb) → funzione per smettere: cb({type:'state', state}) | cb({type:'changed', rel, text}) | cb({type:'removed', rel}).
   Per Tavolo EditorTeX (PIANO-EDITORTEX.md, fase E1), più file aperti insieme: read(rel) → testo (e il file si osserva),
   save(rel, testo), forget(rel) quando la scheda si chiude; create(rel, 'file'|'dir'), rename(da, a), remove(rel) (nel
   cestino, dopo la conferma del sistema) → stato nuovo. Fase E2: build(rel) compila il documento con il motore delle
   Preferenze (desktop/build.js) → {ok, pdf, log, blg, passes, …}; openPdf(rel) apre il PDF con il programma del sistema. Fase E5: peek(rels, known) legge in sola lettura i .tex e i .bib
   della cartella (solo quelli cambiati rispetto a known: {rel: mtime}) → {rel: {m, text} | null}. prefs: get() → {engine, autoCompile}, set(patch), on(cb). */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('tavoloDesktop', Object.freeze({
  info: () => ipcRenderer.invoke('tavolo:info'),
  compile: req => ipcRenderer.invoke('tavolo:compile', req),
  folder: Object.freeze({
    state: () => ipcRenderer.invoke('tavolo:folder:state'),
    choose: () => ipcRenderer.invoke('tavolo:folder:choose'),
    close: () => ipcRenderer.invoke('tavolo:folder:close'),
    open: rel => ipcRenderer.invoke('tavolo:folder:open', String(rel)),
    closeFile: () => ipcRenderer.invoke('tavolo:folder:closefile'),
    write: (rel, text) => ipcRenderer.invoke('tavolo:folder:write', String(rel), String(text)),
    read: rel => ipcRenderer.invoke('tavolo:folder:read', String(rel)),
    save: (rel, text) => ipcRenderer.invoke('tavolo:folder:save', String(rel), String(text)),
    forget: rel => ipcRenderer.invoke('tavolo:folder:forget', String(rel)),
    create: (rel, kind) => ipcRenderer.invoke('tavolo:folder:create', String(rel), kind === 'dir' ? 'dir' : 'file'),
    rename: (from, to) => ipcRenderer.invoke('tavolo:folder:rename', String(from), String(to)),
    remove: rel => ipcRenderer.invoke('tavolo:folder:delete', String(rel)),
    build: rel => ipcRenderer.invoke('tavolo:folder:build', String(rel)),
    openPdf: rel => ipcRenderer.invoke('tavolo:folder:openpdf', String(rel)),
    peek: (rels, known) => ipcRenderer.invoke('tavolo:folder:peek', (Array.isArray(rels) ? rels : []).map(String), known && typeof known === 'object' ? JSON.parse(JSON.stringify(known)) : {}),
    on: cb => {
      /* chi ascolta può essere un editor in un iframe che poi si ricarica: un errore non ferma gli altri */
      const h = (e, ev) => { try { cb(ev); } catch (err) {} };
      ipcRenderer.on('tavolo:folder', h);
      return () => ipcRenderer.removeListener('tavolo:folder', h);
    },
  }),
  prefs: Object.freeze({
    get: () => ipcRenderer.invoke('tavolo:prefs:get'),
    set: patch => ipcRenderer.invoke('tavolo:prefs:set', { engine: patch && patch.engine, autoCompile: patch && patch.autoCompile }),
    on: cb => {
      const h = (e, p) => { try { cb(p); } catch (err) {} };
      ipcRenderer.on('tavolo:prefs', h);
      return () => ipcRenderer.removeListener('tavolo:prefs', h);
    },
  }),
}));
