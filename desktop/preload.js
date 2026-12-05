/* ============ IL PONTE TRA L'APP E IL FRONTEND ============
   Il frontend (gli stessi file del sito) vede solo window.tavoloDesktop, niente Node né Electron.
   info() → {version, platform, engine:{path, version, miktex}|null}; compile(req) → il risultato di desktop/compile.js.
   Senza pdflatex (engine null) Compiler (apps/beamer/js/17-compile.js) non vede un compilatore e Tavolo funziona come
   sul sito. Il preload gira solo nella finestra principale: gli editor nei loro iframe (stessa origine) lo trovano
   nella cornice dello Studio.
   folder (fase A2+, la cartella di lavoro): state() → {dir, name, files:[{rel, kind, beamer}], file, text} | null;
   choose() apre la finestra «Apri cartella»; open(rel) sceglie il file; write(rel, testo) lo salva sul disco;
   on(cb) → funzione per smettere: cb({type:'state', state}) | cb({type:'changed', rel, text}). */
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
    on: cb => {
      /* chi ascolta può essere un editor in un iframe che poi si ricarica: un errore non ferma gli altri */
      const h = (e, ev) => { try { cb(ev); } catch (err) {} };
      ipcRenderer.on('tavolo:folder', h);
      return () => ipcRenderer.removeListener('tavolo:folder', h);
    },
  }),
}));
