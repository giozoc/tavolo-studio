# Tavolo EditorTeX

L'editor LaTeX per il computer della famiglia Tavolo, nello stile di Visual Studio Code e Overleaf. A sinistra c'è la cartella del progetto, al centro il codice e a destra il PDF compilato con il LaTeX del computer. Gira solo nell'app per PC (`desktop/`). Sul sito la scheda EditorTeX dello Studio mostra la pagina «Scarica la versione desktop», e aperto da solo `apps/editortex/index.html` rimanda lì.

Il piano di lavoro è in [`PIANO-EDITORTEX.md`](../../PIANO-EDITORTEX.md). Questa è la fase **E1**: cartella, schede e codice. La compilazione vera arriva con la fase E2.

## Com'è fatto

```text
┌────┬──────────────┬──────────────────────────────┬────────────────────────┐
│ 🗀 │ Fisica 3B    │ lezione.tex ●  uno.tex       │ ▶ Compila lezione.tex  │
│ ☰  │ ▾ cap/       │──────────────────────────────│                        │
│────│   uno.tex    │ 12  \begin{frame}{Il moto}   │   (il PDF, fase E2)    │
│ ∿  │ lezione.tex  │ 13    \[ s = \tfrac12 at^2 \] │                        │
│ Σ  │ main.bib     │                              │                        │
│ ▦  │              │──────────────────────────────│                        │
│ ⚙  │              │ Riga 13, colonna 7           │                        │
└────┴──────────────┴──────────────────────────────┴────────────────────────┘
```

- **Barra delle attività**: solo icone, ciascuna con il suo suggerimento e il nome per i lettori di schermo.
  - In alto File e Struttura: un clic apre il pannello, un altro clic lo chiude. La Struttura arriva con la fase E5.
  - Poi le icone di TikZ, MathTeX e TableTeX, che dalla fase E4 si accendono quando il cursore è dentro l'oggetto giusto.
  - In fondo ⚙, le Impostazioni.
- **Barra dei file**: la cartella aperta, con le sottocartelle che si aprono e si chiudono. `.tavolo/` e i file nascosti non si vedono.
  - Un clic su un file di testo lo apre: `.tex`, `.bib`, `.sty`, `.cls`, `.csv` e simili.
  - **Nuovo file** (Cmd/Ctrl+N; senza estensione diventa `.tex`), **nuova cartella**, **rinomina** (F2) ed **elimina** (Canc). Si fanno dai pulsanti in alto, dal menu contestuale e dalla tastiera.
  - Il file nuovo va nella cartella selezionata, o in quella del file aperto.
  - Eliminare manda nel cestino del sistema, dopo la conferma.
  - Si scrive solo dentro la cartella aperta.
- **Codice**: [Monaco Editor](https://github.com/microsoft/monaco-editor) 0.58.0 (decisione 1), il motore di Visual Studio Code.
  - Un modello per file, così Annulla vale per file, con la sua scheda e il segno «modificato» (●).
  - Il testo si salva da solo sul disco poco dopo l'ultima battitura; Cmd/Ctrl+S salva subito.
  - Se un file aperto cambia fuori da Tavolo (un altro editor, Git), si ricarica cambiando solo il tratto diverso, così il cursore resta dov'è. Se lo stavi modificando, resta la versione di Tavolo.
  - Ricerca e sostituzione di Monaco, in italiano. La minimappa è spenta.
- **Compila** (Cmd/Ctrl+Invio, decisione 4): si compila il file aperto, se ha `\documentclass`.
  - Un capitolo incluso con `\input` compila l'ultimo documento compilato o aperto nella stessa cartella, e il tasto lo dice: «Compila lezione.tex».
  - In questa fase il tasto dice solo quale file compilerebbe.
- **Impostazioni** (⚙, o Preferenze… nel menu dell'app, Cmd/Ctrl+,):
  - il motore: pdfLaTeX, XeLaTeX o LuaLaTeX;
  - la compilazione automatica, spenta all'inizio.

  Si salvano in `impostazioni.json`, nella cartella dei dati dell'app, sotto `editortex`, e valgono per tutte le cartelle.
- Le misure dei pannelli, il pannello aperto e le schede aperte di ogni cartella si ricordano.

## File

```text
apps/editortex/
  index.html
  css/style.css
  vendor/monaco-editor-0.58.0/   # la distribuzione «min» di Monaco (AMD, con loader.js), con LICENSE e ThirdPartyNotices.txt
  js/latex-monarch.js            # la lingua LaTeX (e BibTeX) per Monaco e i temi tavolo-chiaro e tavolo-scuro
  js/01-core.js                  # app, memoria (et-), avvisi, tema, divisori, barra delle attività, comandi del menu
  js/02-files.js                 # barra dei file: albero, nuovo, rinomina, elimina, menu contestuale
  js/03-editor.js                # Monaco: modelli per file, schede, salvataggio automatico, cambiamenti esterni
  js/05-compile.js               # quale file si compila (il tasto Compila)
  js/11-settings.js              # Impostazioni
  js/12-start.js                 # avvio
```

**Monaco in `vendor/`.** È la cartella `min/` del pacchetto npm `monaco-editor@0.58.0`, senza bundler. Si carica con il suo loader AMD, che Monaco dà per deprecato ma è la strada senza bundler scelta dal piano. Rispetto al pacchetto mancano due cose che l'EditorTeX non usa:
- i servizi di JavaScript, CSS, HTML e JSON (`min/vs/assets/{ts,css,html,json}.worker-*.js`, circa 9 MB);
- le traduzioni diverse dall'italiano.

La traduzione `min/vs/nls/lang/it.js` si carica con un `<script>` prima del loader. Non va passata come `availableLanguages`, perché non è un modulo AMD e il loader la aspetterebbe per sempre.

Per cambiare versione:
1. `npm pack monaco-editor@<versione>` e si copia `package/min`, con `LICENSE` e `ThirdPartyNotices.txt`, in `vendor/monaco-editor-<versione>/`;
2. si tolgono gli stessi file;
3. si aggiorna il percorso in `index.html` e in `js/03-editor.js`.

## Il guscio

Dall'iframe, l'EditorTeX usa `parent.tavoloDesktop` (`desktop/preload.js`):
- `folder.read(rel)` e `folder.save(rel, testo)`: si scrivono solo i file di testo già letti;
- `folder.forget(rel)`;
- `folder.create(rel, 'file'|'dir')`, `folder.rename(da, a)`, `folder.remove(rel)` (conferma e cestino nel guscio);
- gli eventi `changed` e `removed` per ogni file aperto;
- `prefs.get()`, `prefs.set(patch)`, `prefs.on(cb)`.

Nuovo file, Nuova cartella, Salva, Compila e Preferenze… del menu chiamano `EditorTeX.command(cmd)` nell'iframe (`desktop/main.js`).

## Prove

```bash
cd desktop && npm test                        # tutte le prove dell'app, compresa tests/test_editortex.mjs
TAVOLO_APPUNTI=1 node tests/test_editortex.mjs  # anche Copia e Incolla (usa gli appunti veri, poi rimette il testo di prima)
```
