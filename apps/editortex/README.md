# Tavolo EditorTeX

L'editor LaTeX per il computer della famiglia Tavolo, nello stile di Visual Studio Code e Overleaf. A sinistra c'è la cartella del progetto, al centro il codice e a destra il PDF compilato con il LaTeX del computer. Gira solo nell'app per PC (`desktop/`). Sul sito la scheda EditorTeX dello Studio mostra la pagina «Scarica la versione desktop», e aperto da solo `apps/editortex/index.html` rimanda lì.

Il piano di lavoro è in [`PIANO-EDITORTEX.md`](../../PIANO-EDITORTEX.md). Fatte le fasi **E1** (cartella, schede e codice), **E2** (Compila: passaggi, bibliografia, PDF, errori e avvisi) **E4** (formule, tabelle e figure negli altri editor) ed **E5** (completamento, Struttura, piegatura, commenti, vai alla definizione). La fase E3 (dal PDF al codice e ritorno, con SyncTeX) è rimandata.

## Com'è fatto

```text
┌────┬──────────────┬──────────────────────────────┬────────────────────────┐
│ 🗀 │ Fisica 3B    │ lezione.tex ●  uno.tex       │ ▶ Compila  1/4 − + ⤢   │
│ ☰  │ ▾ cap/       │──────────────────────────────│                        │
│────│   uno.tex    │ 12  \begin{frame}{Il moto}   │   (il PDF, pdf.js)     │
│ ∿  │ lezione.tex  │ 13    \[ s = \tfrac12 at^2 \] │                        │
│ Σ  │ main.bib     │                              │                        │
│ ▦  │              │ Errori 1 · Avvisi 2          │                        │
│ ⚙  │              │ ●1 ●2 Compilato · Riga 13    │                        │
└────┴──────────────┴──────────────────────────────┴────────────────────────┘
```

- **Barra delle attività**: solo icone, ciascuna con il suo suggerimento e il nome per i lettori di schermo.
  - In alto File e Struttura: un clic apre il pannello, un altro clic lo chiude.
  - Poi le icone di TikZ, MathTeX e TableTeX: si accendono quando il cursore è dentro l'oggetto giusto (vedi sotto).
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
- **Compila** (il tasto sopra il PDF, Cmd/Ctrl+Invio o il menu File, decisioni 2 e 4): si compila il file aperto, se ha `\documentclass`.
  - Un capitolo incluso con `\input` o `\include` compila l'ultimo documento compilato o aperto nella stessa cartella, e il tasto lo dice: «Compila lezione.tex».
  - Prima si salvano i file modificati. Durante la compilazione accanto al tasto c'è «in compilazione…» e il PDF di prima resta finché il nuovo non è pronto.
  - **I passaggi** li fa il guscio (`desktop/build.js`), come `latexmk`: si ricompila finché il log chiede «Rerun» o cambiano `.aux`, `.toc` e simili (al massimo 4 volte in più). Se il documento ha una bibliografia, si lancia **BibTeX** (o **Biber**, se c'è il `.bcf` di biblatex), ma solo quando cambiano le citazioni o i `.bib` (decisione 5).
  - **Il motore** è quello delle Impostazioni (decisione 3): pdfLaTeX, XeLaTeX o LuaLaTeX. Se manca lo si dice, con il consiglio di come installarlo; lo stesso per BibTeX, Biber e i pacchetti che MiKTeX o TeX Live non hanno.
  - Come nella fase A2: niente shell escape, letture e scritture solo nella cartella (`openin_any=p`, `openout_any=p`), limite di 3 minuti. Si compila nella cartella del `.tex`, come LaTeX da solo: lì restano i file di servizio (`.aux`, `.log`, `.toc`, `.bbl`, `.synctex.gz`…) e il PDF. Se la compilazione non riesce, il PDF di prima resta com'era. Nel log i file arrivano relativi alla cartella del `.tex` e `04-texlog.js` li riconosce. La vecchia `.tavolo/` accanto al `.tex` (che conteneva una copia delle sottocartelle e del PDF) si toglie alla prima compilazione riuscita.
  - Nella barra di stato com'è andata: «Compilato in 0,8 s · 4 passaggi (pdflatex, bibtex) · salvato lezione.pdf».
- **Compilazione automatica** (Impostazioni, spenta all'inizio): circa 1,5 s dopo l'ultima battitura, solo dopo una modifica (aprire un file non compila). Se ne arriva una mentre un'altra lavora, alla fine se ne fa una sola con il testo più recente.
- **Il PDF** a destra, con [pdf.js](https://mozilla.github.io/pdf.js/) 6.5.438: tutte le pagine (si disegnano quelle vicine a ciò che si vede), la pagina corrente («2 / 4»), zoom (−, +, un clic sulla percentuale per il 100%, «Larghezza» per seguire il pannello, Cmd/Ctrl+rotella). Dopo una ricompilazione si resta nello stesso punto. **Apri il PDF** (↗) lo apre con il programma del sistema.
- **Errori e avvisi** dal `.log` e dal `.blg` (`js/04-texlog.js`), con file e riga anche nei file inclusi:
  - nel pannello sotto il codice, con gli errori separati dagli avvisi (riferimenti e citazioni indefiniti, scatole troppo piene o vuote, avvisi dei pacchetti, BibTeX e Biber); un clic apre il file alla riga giusta. Con un errore il pannello si apre da solo;
  - nel margine del codice (rosso gli errori, giallo gli avvisi, blu le scatole);
  - nella barra di stato i conteggi, che aprono e chiudono il pannello.

  Errori con `-file-line-error`; gli avvisi prendono il file dalla pila delle parentesi del log, come in latexmk. Un limite di TeX: una scatola troppo piena in un paragrafo che finisce dopo la fine di un file incluso con `\input` risulta nel file che lo include.
- **Formule, tabelle e figure negli altri editor** (fase E4, decisioni 6 e 7):
  - Il lettore degli oggetti (`js/07-objects.js`) trova nel file le **formule** (`$…$`, `$$…$$`, `\(…\)`, `\[…\]`, `equation`, `align`, `gather`, `multline`, `flalign`, `alignat` e le versioni con `*`), le **tabelle** (`tabular`, `tabularx`, `longtable`, `tblr`…, con `table` intorno se c'è) e le **figure** (`tikzpicture`, anche con un `axis` di pgfplots, `tikzcd`, `circuitikz`). Salta commenti, `\verb`, gli ambienti verbatim e il preambolo.
  - Con il cursore dentro un oggetto il suo tratto si evidenzia appena e si accende l'icona dell'editor giusto: ∿ TikZ, Σ MathTeX, ▦ TableTeX. Con una formula dentro una tabella se ne accendono due.
  - Un clic sull'icona apre l'oggetto in quell'editor, nella sua scheda dello Studio. **Cmd/Ctrl+E** apre l'oggetto più interno; nel menu File c'è anche la voce «Apri l'oggetto nel suo editor». La scorciatoia la tiene l'EditorTeX e non il menu dell'app, perché in TableTeX Cmd/Ctrl+E serve per la formula della cella.
  - Senza un oggetto del suo tipo sotto il cursore l'icona è spenta e non si clicca: si accende (con il pallino giallo) solo quando c'è qualcosa da aprire. Gli editor da soli si aprono dalla barra in alto dello Studio.
  - **Un oggetto nuovo** si crea dal menu del tasto destro del codice: «Nuova formula qui», «Nuova tabella qui», «Nuova figura TikZ qui». Si apre l'editor giusto e l'oggetto entra al cursore alla prima modifica: una formula in display (`\[ … \]`) su una riga vuota e in linea (`$…$`) in mezzo al testo. Con «Fatto» senza aver scritto niente il codice non cambia.
  - **Ogni modifica torna subito nel codice**, al suo posto, e si salva da sola (con la compilazione automatica, ricompila). Le formule arrivano a MathTeX senza delimitatori e senza gli spazi ai bordi, così gli a capo intorno restano; `align` e simili arrivano interi.
  - Il ponte resta agganciato all'oggetto anche se intanto il codice intorno cambia: il tratto si segue con una decorazione di Monaco. Se la scheda del file si chiude, alla modifica successiva il file si riapre e l'oggetto si ritrova.
  - **«Fatto»** riporta all'EditorTeX con il cursore sull'oggetto. Da TableTeX una formula di una cella si apre ancora in MathTeX: la catena EditorTeX → TableTeX → MathTeX funziona.
  - Il doppio clic sull'oggetto nel PDF arriverà con la fase E3 (SyncTeX).
- **Comodità da editor** (fase E5):
  - **Completamento** con i suggerimenti di Monaco (`js/14-complete.js`). Scrivendo `\` compaiono i comandi comuni, con una riga che dice a cosa servono; quelli con argomenti arrivano con i posti da riempire, e Tab passa al successivo (`\frac{…}{…}`). Poi:
    - `\begin{` propone gli ambienti; scegliendone uno arriva anche il suo `\end{…}`, con il cursore dentro (e il primo `\item` negli elenchi). Un `\begin{center}` scritto a mano si chiude da solo premendo Invio, se non è già chiuso;
    - `\end{` propone l'ambiente ancora aperto;
    - `\ref{`, `\eqref{`, `\cref{` e simili propongono le `\label` del progetto, anche dei file non aperti, con il file e la riga;
    - `\cite{` (e `\citep`, `\textcite`…) propone le voci dei `.bib` della cartella, con autore e anno, anche dopo una virgola;
    - `\includegraphics{` propone le immagini della cartella (non i PDF compilati dai `.tex`), `\input{` e `\include{` i `.tex`, con i percorsi letti dalla cartella del documento principale.

    Nei commenti e nel testo normale non compare niente: niente parole del testo.
  - **Struttura** (☰ nella barra delle attività, `js/15-outline.js`): parti, capitoli, sezioni, sottosezioni e frame del documento che si compila, anche dei file inclusi con `\input` e `\include`. Un clic porta lì; la voce in cui si trova il cursore è evidenziata. Si aggiorna mentre si scrive. Salta commenti e verbatim; di `\section[breve]{lungo}` mostra il titolo lungo, senza i comandi.
  - **Piegatura** (`js/16-nav.js`): le frecce nel margine, al passaggio del mouse, piegano ogni ambiente (tranne `document`) e ogni sezione, fino alla successiva dello stesso livello.
  - **Commenta/scommenta** le righe selezionate con `%`: Cmd/Ctrl+/ e Cmd/Ctrl+Maiusc+7, che sulla tastiera italiana è lo stesso tasto.
  - **Vai alla definizione** (F12, Cmd/Ctrl+clic o il menu contestuale del codice): da `\ref{x}` alla `\label{x}`, anche in un altro file; da `\cite{x}` alla voce del `.bib`; da `\input{x}` e `\include{x}` al file.
  - Le etichette, le voci dei `.bib` e la struttura le legge `js/10-index.js` (gira anche in Node). I file non aperti si leggono dal guscio con `folder.peek`, solo quando cambiano.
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
  vendor/pdfjs-dist-6.5.438/     # pdf.min.mjs e pdf.worker.min.mjs di pdfjs-dist, con LICENSE
  js/04-texlog.js                # il log di LaTeX e il .blg: errori e avvisi con file e riga (gira anche in Node)
  js/05-compile.js               # Compila: quale file, la compilazione automatica, com'è andata
  js/06-pdf.js                   # il PDF con pdf.js: pagine, zoom, pagina corrente, stesso punto dopo la ricompilazione
  js/07-objects.js               # il lettore degli oggetti: formule, tabelle, figure (gira anche in Node)
  js/08-ponte.js                 # l'oggetto sotto il cursore, le icone, Cmd/Ctrl+E e il ponte con TikZ, MathTeX e TableTeX
  js/09-messages.js              # errori e avvisi: pannello, segni nel margine, conteggi
  js/10-index.js                 # l'indice: etichette, voci dei .bib, struttura (gira anche in Node)
  js/11-settings.js              # Impostazioni
  js/12-synctex.js               # SyncTeX e testo del PDF nel codice: pronto per la fase E3, non ancora caricato
  js/13-project.js               # il progetto: i testi dei file aperti e non, etichette, voci, immagini, percorsi
  js/14-complete.js              # il completamento e la chiusura di \begin{…} con Invio
  js/15-outline.js               # la Struttura
  js/16-nav.js                   # piegatura, commenta/scommenta, vai alla definizione
  js/19-start.js                 # avvio
```

**Monaco in `vendor/`.** È la cartella `min/` del pacchetto npm `monaco-editor@0.58.0`, senza bundler. Si carica con il suo loader AMD, che Monaco dà per deprecato ma è la strada senza bundler scelta dal piano. Rispetto al pacchetto mancano due cose che l'EditorTeX non usa:
- i servizi di JavaScript, CSS, HTML e JSON (`min/vs/assets/{ts,css,html,json}.worker-*.js`, circa 9 MB);
- le traduzioni diverse dall'italiano.

La traduzione `min/vs/nls/lang/it.js` si carica con un `<script>` prima del loader. Non va passata come `availableLanguages`, perché non è un modulo AMD e il loader la aspetterebbe per sempre.

Per cambiare versione:
1. `npm pack monaco-editor@<versione>` e si copia `package/min`, con `LICENSE` e `ThirdPartyNotices.txt`, in `vendor/monaco-editor-<versione>/`;
2. si tolgono gli stessi file;
3. si aggiorna il percorso in `index.html` e in `js/03-editor.js`.

**pdf.js in `vendor/`.** Sono i due file di `build/` del pacchetto npm `pdfjs-dist@6.5.438`, gli stessi byte della versione sul CDN: si leggono con `fetch` e la loro SRI, poi si importano da un indirizzo `blob:` (pdf.js è solo un modulo ES). Per cambiare versione si copiano i due file nuovi in `vendor/pdfjs-dist-<versione>/` e si aggiornano versione e SRI in `js/06-pdf.js`.

## Il guscio

Dall'iframe, l'EditorTeX usa `parent.tavoloDesktop` (`desktop/preload.js`):
- `folder.read(rel)` e `folder.save(rel, testo)`: si scrivono solo i file di testo già letti;
- `folder.forget(rel)`;
- `folder.create(rel, 'file'|'dir')`, `folder.rename(da, a)`, `folder.remove(rel)` (conferma e cestino nel guscio);
- gli eventi `changed` e `removed` per ogni file aperto;
- `folder.build(rel)`: compila il documento (`desktop/build.js`) e risponde con il PDF, il log, il `.blg`, i passaggi, l'errore e il consiglio;
- `folder.openPdf(rel)`: apre il PDF della cartella con il programma del sistema;
- `folder.peek(rels, noti)`: legge senza aprirli i `.tex`, `.ltx` e `.bib` della cartella (al massimo 2 MB l'uno) e risponde solo per quelli cambiati rispetto a `noti` (`{rel: mtime}`), per il completamento, la Struttura e Vai alla definizione;
- `prefs.get()`, `prefs.set(patch)`, `prefs.on(cb)`.

Nuovo file, Nuova cartella, Salva, Compila, «Apri l'oggetto nel suo editor» e Preferenze… del menu chiamano `EditorTeX.command(cmd)` nell'iframe (`desktop/main.js`).

Il ponte con gli altri editor passa dalla cornice dello Studio (`js/studio.js`): `{type:'studio:open', app, hash:'#editortex=<base64 di {id, tex, origin, where, line, kind, mode}>'}`; le modifiche tornano come `tavolo:snippet` e «Fatto» come `tavolo:done`. Si accettano solo messaggi della propria origine, dalla cornice, con un `id` noto.

## Prove

```bash
cd desktop && npm test                        # tutte le prove dell'app, compresi tests/test_editortex.mjs, test_editortex_e2.mjs, test_editortex_e4.mjs e test_editortex_e5.mjs
node tests/test_index.mjs                     # etichette, voci dei .bib e struttura (js/10-index.js)
node tests/test_synctex.mjs                   # lettore SyncTeX con più file e ricerca del testo del PDF nel codice (js/12-synctex.js)
node tests/test_build.mjs                     # passaggi, bibliografia, limite di tempo e il lettore del log (compilazioni vere se c'è pdflatex)
TAVOLO_APPUNTI=1 node tests/test_editortex.mjs  # anche Copia e Incolla (usa gli appunti veri, poi rimette il testo di prima)
```
