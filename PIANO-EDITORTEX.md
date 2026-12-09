# Tavolo EditorTeX — piano di lavoro per Claude Code

Tavolo Beamer cercava di rendere una presentazione LaTeX modificabile «a vista», come PowerPoint. LaTeX però non si presta: ogni tema, pacchetto o macro personale è un caso nuovo, e la slide modificabile ha sempre dei limiti. Questo piano lo **sostituisce** con **Tavolo EditorTeX**, un editor LaTeX «intelligente» per PC nello stile di Visual Studio Code e Overleaf:

- a sinistra la **cartella** del progetto, al centro il **codice**, a destra il **PDF compilato**, un tasto **Compila**;
- l'editor **capisce che cosa c'è sotto il cursore**: una **formula** si modifica in **Tavolo MathTeX**, una **tabella** in **Tavolo TableTeX**, una **figura** in **Tavolo TikZ**; la modifica torna nel codice al suo posto;
- vale per **qualsiasi** `.tex`: presentazioni beamer, articoli, tesi, esercizi, progetti con più file.

Il **sito** (GitHub Pages) resta con i **tre editor che funzionano nel browser** — TikZ, MathTeX, TableTeX — più una quarta scheda, **Tavolo EditorTeX**, che spiega che cos'è e porta a **«Scarica la versione desktop»**. Tavolo Beamer esce dal sito e dal repository; quello che serve all'EditorTeX si recupera prima.

> Questo piano continua `PIANO-COMPILAZIONE.md` (strada A, app per PC). Le fasi già fatte lì (C1–C5, C4+, A1, A2, A2+) sono la base: compilazione con il LaTeX del computer, cartella di lavoro, vista PDF con pdf.js, SyncTeX. Le fasi A3 (aggiornamento dei contenuti) e A4 (installatori) restano in quel piano e si fanno **dopo** l'EditorTeX (decisione 9).

---

## 0. Come usare questo file

Scegli le risposte della sezione 6, scrivile in cima alla sezione, poi:

```text
Leggi PIANO-EDITORTEX.md, le decisioni della sezione 6 e il README dello Studio.
Lavora una fase alla volta, nell'ordine del piano.
Alla fine di ogni fase fai girare le prove della fase e tutte quelle esistenti,
aggiorna la casella [ ] → [x] e fermati per farmi vedere il risultato.
Non fare commit: alla fine indicami i comandi Git per un unico commit.
```

Prima di cominciare conviene fare il commit del lavoro di adesso (compilazione, app per PC, cartella di lavoro), così l'EditorTeX parte da un punto salvato.

---

## 1. Regole (valgono per tutte le fasi)

- **Il codice è la verità.** L'EditorTeX non riscrive mai il documento da solo: cambia solo il tratto toccato (dalla tastiera o da un ponte), come in tutta la famiglia Tavolo.
- **Il PDF è quello vero**, compilato con il LaTeX del computer (MiKTeX, MacTeX, TeX Live). Niente anteprima HTML nell'EditorTeX.
- **Tutto sul disco, nella cartella del progetto**: il `.tex` si salva da solo; si compila nella cartella del `.tex`, come LaTeX da solo: i file di servizio e il PDF stanno accanto al `.tex` (fino a dicembre 2026 i file di servizio stavano in `.tavolo/`, con una copia delle sottocartelle e del PDF).
- **I tre editor del sito non cambiano** nel loro uso: ricevono un tratto di codice e lo restituiscono con il protocollo dei ponti che c'è già.
- **Frontend statico**: JavaScript vanilla, script numerati, niente bundler nel repository. **Monaco** (decisione 1) si include nella sua distribuzione già pronta (`min/vs`, con il suo loader), a versione fissa e con la licenza, dentro l'app: funziona anche senza rete.
- **Sicurezza di TeX** come nella fase A2: mai `-shell-escape`, `openin_any=p` e `openout_any=p`, limite di tempo, percorsi controllati.
- Interfaccia e commenti in italiano, accessibilità come negli altri editor, prove automatiche per ogni fase.

---

## 2. Che cosa si tiene di Tavolo Beamer e che cosa si toglie

| Di Beamer | Destino |
|---|---|
| `17-compile.js`: `Compiler`, fornitore dell'app, lettore SyncTeX, `PdfJs.load()` con SRI, lettura del `.log` (errori con riga, `parseLog`) | **si tiene**, spostato e generalizzato al documento intero e a più file (il lettore SyncTeX in `12-synctex.js`, per la fase E3) |
| `17-compile.js`: vista PDF di un solo frame, cache dei frame, compilazione «fragile» | si toglie (l'EditorTeX compila il documento intero) |
| `18-pdfedit.js`: dal punto del PDF al tratto del codice (testo sotto il mouse cercato nel codice, legature, accenti) | **si tiene**: diventa il clic sul PDF → riga e colonna nel codice |
| `19-cartella.js` e la barra laterale dello Studio (`js/cartella.js`) | **si tiene** la logica (lettura, salvataggio automatico, cambiamenti esterni); la barra dei file passa **dentro** l'EditorTeX |
| `02-scan.js`: il lettore che riconosce formule (`$…$`, `\[…\]`, `equation`, `align`…), tabelle (`tabular`, `table`…), figure (`tikzpicture`, `axis`…) con i loro tratti | **si tiene** la parte che trova gli oggetti, su tutto il documento (non solo dentro i frame) |
| `11-ponte.js`: il ponte verso TikZ, MathTeX e TableTeX (apri, modifiche che tornano, «Fatto») | **si tiene**, con il nome del ponte cambiato (`#beamer=` → `#editortex=`, sezione 4) |
| `04-editor.js`: evidenziazione del codice, numeri di riga, segni degli errori nel margine | sostituito da **Monaco** (decisione 1); i colori di Tavolo diventano il suo tema chiaro e scuro |
| `desktop/`: guscio, `compile.js`, `folder.js` | **si tiene tutto**; `compile.js` impara i passaggi automatici e la bibliografia (fase E2) |
| slide HTML, miniature dei frame, temi, blocchi colorati, overlay, Presenta, Nuova presentazione, esempi, Esporta `.zip`/PNG (`03`, `05`–`10`, `12`–`16`) | **si toglie** |
| prove di Beamer (`test_ui`, `test_scan`, `test_ponte`, `test_fuzz`, `test_compile`) | si tengono le prove delle parti riusate (SyncTeX, `parseLog`, clic sul PDF, ponte), spostate nell'EditorTeX; le altre si tolgono con il codice |

---

## 3. Com'è fatto l'EditorTeX

```text
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ Tavolo Studio   [TikZ] [MathTeX] [TableTeX] [EditorTeX]                          ◐   │
├────┬──────────────┬──────────────────────────────────┬───────────────────────────────┤
│ 🗀 │ Fisica 3B  ✕ │ lezione.tex ●  capitolo1.tex     │ ▶ Compila   ◀ 3/12 ▶   − 100% +│
│ ☰  │              │──────────────────────────────────│                               │
│────│ ▾ cap/       │ 12  \begin{frame}{Il moto}       │   ┌───────────────────────┐   │
│ ∿  │   uno.tex    │ 13    La legge oraria è          │   │  PDF vero, tutte le   │   │
│ Σ● │ ▾ img/       │ 14    \[ s = \tfrac12 a t^2 \]    │   │  pagine, si scorre    │   │
│ ▦  │   logo.png   │ 15    \begin{tabular}{ll}        │   │                       │   │
│    │ lezione.tex  │ ...                              │   └───────────────────────┘   │
│    │ main.bib     │──────────────────────────────────│                               │
│ ⚙  │              │ ⚠ 2 avvisi · ✕ 1 errore (r 27)   │                               │
└────┴──────────────┴──────────────────────────────────┴───────────────────────────────┘
```

- **Barra delle attività** (tutta a sinistra, **solo icone**, come in Visual Studio Code): in alto 🗀 File e ☰ Struttura (aprono e chiudono il pannello accanto); sotto, separate, le icone dei tre editor: **∿ TikZ, Σ MathTeX, ▦ TableTeX**; in fondo ⚙ Impostazioni. Ogni icona ha il suo suggerimento al passaggio del mouse e il nome per i lettori di schermo.
  - Quando il **cursore** è dentro una formula, una tabella o una figura, l'icona dell'editor giusto si **accende** (un punto colorato, come Σ● nello schizzo) e un clic apre l'oggetto in quell'editor.
  - Se il cursore non è dentro un oggetto, il clic sull'icona apre l'editor **vuoto** per crearne uno nuovo, che alla fine si **inserisce al cursore**.
- **Barra dei file** (accanto alle icone): la cartella aperta, con i file `.tex`, `.bib`, immagini, dati; nuovo file, rinomina ed elimina (con conferma). Si nasconde.
- **Codice** (al centro): l'editor **Monaco** (decisione 1) con le schede dei file aperti, evidenziazione LaTeX, numeri di riga, segni di errori e avvisi; il tratto dell'oggetto sotto il cursore si evidenzia appena.
- **PDF** (a destra): tutte le pagine, zoom, pagina corrente; dopo una compilazione resta nello stesso punto.
- **Pannello dei messaggi** (sotto il codice): errori e avvisi di LaTeX, ciascuno con file e riga; un clic porta lì.

File (gli script numerati come negli altri editor):

```text
apps/editortex/
  index.html
  css/style.css
  vendor/monaco-editor-<versione>/     # decisione 1: la distribuzione «min» di Monaco (si carica con il suo loader, senza bundler), con LICENSE
  js/latex-monarch.js                  # la lingua LaTeX per Monaco (Monaco non ce l'ha): colori, parentesi, commenti, ambienti
  js/01-core.js       # stato, store, toast, tema, divisori dei pannelli, barra delle attività
  js/02-files.js      # barra dei file, schede (dalla fase A2+)
  js/03-editor.js     # Monaco: modelli per file, evidenziazione, segni nel margine, cursore, salvataggio automatico
  js/04-scan.js       # oggetti del documento: formule, tabelle, figure, con i tratti (da Beamer 02-scan.js)
  js/05-compile.js    # Compiler, compilazione del documento, lettura del log (da Beamer 17-compile.js)
  js/06-pdf.js        # vista PDF con pdf.js: pagine, zoom, posizione (da 17-compile.js)
  js/07-synctex.js    # SyncTeX nei due sensi, più file (da 17-compile.js e 18-pdfedit.js)
  js/08-ponte.js      # gli strumenti: oggetto sotto il cursore → TikZ / MathTeX / TableTeX (da 11-ponte.js)
  js/09-messages.js   # pannello degli errori e degli avvisi
  js/10-assist.js     # completamento e comodità (fase E5)
  tests/
```

Sul sito la cartella `apps/editortex/` non si apre: la scheda dello Studio mostra la pagina «Scarica la versione desktop» (fase E0). Nell'app la scheda apre l'editor.

---

## 4. Fasi

### Fase E0 — Il sito con tre editor più uno
- [x] Pagina iniziale e schede dello Studio: **TikZ, MathTeX, TableTeX, EditorTeX**. Sul sito la scheda EditorTeX apre una pagina con che cos'è (immagine, tre righe: cartella · codice · PDF, formule/tabelle/figure negli altri editor), i requisiti (Mac Apple Silicon o Windows, LaTeX installato) e il tasto **«Scarica la versione desktop»** (decisione 10). Nell'app la stessa scheda apre l'editor.
- [x] L'indirizzo `#beamer` porta alla pagina dell'EditorTeX; README dello Studio aggiornato.
- [x] Prove dello Studio aggiornate (quattro schede, pagina di download sul sito, editor nell'app).

### Fase E1 — Lo scheletro nell'app: cartella, schede, codice
- [x] I tre pannelli con i divisori (si ricordano le misure), la barra dei file dentro l'EditorTeX (dalla fase A2+: lettura, salvataggio automatico, cambiamenti esterni, `.tavolo/` nascosta), schede dei file aperti con il segno «modificato».
- [x] **Monaco** (decisione 1) incluso nell'app: un modello per file (Annulla per file), la lingua LaTeX scritta per Monaco (`latex-monarch.js`: comandi, ambienti, formule, commenti, parentesi), i colori di Tavolo come tema chiaro e scuro, ricerca e sostituzione, minimappa spenta, italiano dove Monaco lo permette.
- [x] La **barra delle attività** con le sole icone (File, Struttura; TikZ, MathTeX, TableTeX; Impostazioni), suggerimenti e nomi accessibili; le icone dei tre editor sono già al loro posto (si accendono dalla fase E4).
- [x] **File da compilare** (decisione 4): è il file **aperto** (la scheda in primo piano). Se il file aperto non ha `\documentclass` (per esempio un capitolo incluso con `\input`), si compila l'ultimo file compilato, e il tasto lo dice («Compila lezione.tex»).
- [x] **Impostazioni** (icona ⚙ nella barra delle attività, e la voce **Preferenze…** del menu dell'app con Cmd/Ctrl+,): un pannello che per ora ha il **motore** (decisione 3) e la **compilazione automatica** (decisione 2); si salvano nelle impostazioni dell'app e valgono per tutte le cartelle.
- [x] Nuovo file, nuova cartella, rinomina ed elimina (nel cestino del sistema, con conferma); si scrivono solo dentro la cartella aperta.
- [x] Il menu dell'app: Apri cartella, Apri recenti, Nuovo file, Salva (già automatico: Cmd+S salva subito), Compila, Preferenze….
- [x] Prove: Playwright con l'app vera in una cartella di prova (aprire, modificare, salvare, file esterni, schede).

### Fase E2 — Compila
- [x] Tasto **Compila** in alto sopra il PDF e scorciatoia **Cmd/Ctrl+Invio** (decisione 2). Si compila il **file aperto** (decisione 4).
- [x] **Compilazione automatica** (decisione 2), se è accesa nelle Impostazioni: si compila da sola poco dopo che si smette di scrivere (circa 1,5 s), **solo dopo la prima modifica** del file (aprire un file non lo compila); se una compilazione è già in corso, si aspetta che finisca e se ne fa una sola con l'ultima versione.
- [x] **Passaggi automatici** come `latexmk`: si ricompila finché il log chiede «Rerun» (al massimo 4 volte); se c'è una bibliografia si lancia **BibTeX o Biber** (decisione 5) e si ricompila. Motore: decisione 3 (**pdflatex**, oppure xelatex o lualatex scelti nelle Impostazioni; se il motore scelto non è installato, lo si dice con il consiglio di come installarlo).
- [x] PDF a destra con pdf.js: tutte le pagine, zoom, pagina corrente, e dopo la ricompilazione si resta nello stesso punto. Il PDF vecchio resta finché il nuovo non è pronto («in compilazione…»).
- [x] **Errori e avvisi**: dal `.log` (riusa `parseLog`) con **file e riga** anche nei file inclusi; segni nel margine del codice; pannello dei messaggi; avvisi utili (riferimenti indefiniti, overfull box) separati dagli errori. MiKTeX e i pacchetti mancanti: il consiglio della fase A2.
- [x] Il PDF accanto al `.tex` principale dopo ogni compilazione riuscita; «Apri il PDF» con il programma del sistema.
- [x] Prove: compilazione vera (dove c'è pdflatex) di un documento con indice, riferimenti, bibliografia e un file incluso; errore nel file incluso con la riga giusta; limite di tempo.

### Fase E3 — SyncTeX nei due sensi
*Rimandata* (dicembre 2026): per ora non si fa; si passa alla fase E4.

- [ ] **Dal PDF al codice**: clic (o doppio clic) sul PDF → file e riga giusti, anche nei file inclusi, con la ricerca del testo sotto il mouse della fase C4+ per arrivare alla parola.
- [ ] **Dal codice al PDF**: un tasto (e Cmd/Ctrl+clic nel codice) porta il PDF alla posizione del cursore e la evidenzia per un attimo.
- [ ] Il lettore SyncTeX di Beamer, esteso a più file (la tabella `Input:` del `.synctex`) e ai percorsi in `.tavolo/`.
- [ ] Prove: punti noti in un documento di più pagine e più file, nei due sensi.

### Fase E4 — L'editor intelligente: formule, tabelle, figure negli altri editor
- [x] Il lettore degli oggetti (da Beamer `02-scan.js`) lavora su tutto il documento: **formule** (`$…$`, `\(…\)`, `\[…\]`, `$$…$$`, `equation`, `align`, `gather`, `multline` e le versioni con `*`), **tabelle** (`tabular`, `tabularx`, `longtable`, `array`, con `table` intorno se c'è), **figure** (`tikzpicture`, `axis` di pgfplots, `circuitikz`).
- [x] Quando il **cursore** è dentro un oggetto: il suo tratto si evidenzia appena e nella **barra delle attività** si accende l'icona dell'editor giusto (∿ TikZ, Σ MathTeX, ▦ TableTeX); un clic lo apre. Senza oggetto sotto il cursore, il clic apre l'editor vuoto e il nuovo oggetto si inserisce al cursore. Decisione 6 per doppio clic e scorciatoia.
- [x] Il **ponte** (da Beamer `11-ponte.js`): l'oggetto si apre nell'editor giusto (decisione 7), **ogni modifica torna subito nel codice** al suo posto, «Fatto» riporta all'EditorTeX con il cursore sull'oggetto. Il ponte resta agganciato anche se intanto il codice intorno cambia.
- [ ] *Rimandata con la fase E3*: anche **dal PDF**, doppio clic su una formula, una tabella o una figura nel PDF → SyncTeX → oggetto → stesso ponte.
- [x] Il nome del ponte nei tre editor passa da `#beamer=` a `#editortex=` (il messaggio «Tabella del frame … in Tavolo Beamer» diventa «… in Tavolo EditorTeX, riga N»); le prove dei ponti dei tre editor si aggiornano.
- [x] Prove (senza la parte «dal PDF», rimandata con E3): per ciascun tipo di oggetto, dal cursore e dal PDF, modifica nell'altro editor che torna nel codice e nel PDF dopo la compilazione; la catena TableTeX → MathTeX (una formula dentro una tabella) partendo dall'EditorTeX.

### Fase E5 — Comodità da editor (facoltativa, una voce alla volta)
- [x] Completamento (con i suggerimenti di Monaco): comandi e ambienti LaTeX comuni, `\begin{…}` che chiude da solo, `\ref{`/`\eqref{` con le `\label` del progetto, `\cite{` con le voci dei `.bib`, `\includegraphics{` con le immagini della cartella.
- [x] **Struttura** del documento (parti, capitoli, sezioni, frame) in una scheda della barra laterale: un clic porta lì.
- [x] Piegatura degli ambienti, commenta/scommenta righe (Cmd+/), vai alla definizione di una `\label`.
- [x] Prove per ogni voce.

### Fase E6 — Via Tavolo Beamer
- [x] Si toglie `apps/beamer/` dopo aver spostato nell'EditorTeX quello che serve (sezione 2); si tolgono le sue voci da prove, GitHub Actions (`prove.yml`), README, `content.js` dell'app, controllo della versione dei file (`?v=`).
  - `parseLog`, vista PDF, lettore degli oggetti e ponte erano già passati nell'EditorTeX (fasi E2 ed E4). Il lettore SyncTeX (con la tabella `Input:` per più file) e la ricerca del testo del PDF nel codice (legature, accenti, parte comune più lunga) vanno in `apps/editortex/js/12-synctex.js`, **non ancora caricato**: lo userà la fase E3; le loro prove passano in `desktop/tests/test_synctex.mjs` (Node).
  - Nei ponti di TikZ, MathTeX e TableTeX resta solo `#editortex=` (via `#beamer=` e `__ponteBeamer`). Lo Studio non ha più l'indirizzo `#beamer` (decisione 8: niente avviso): un indirizzo o un'ultima scheda che non c'è più porta alla pagina iniziale.
  - Dall'app escono le parti che servivano solo a Beamer: **Presenta** nel menu, `tavoloDesktop.compile`, `folder.open`/`write`/`closeFile` e il «file della finestra» (la cartella si riapre da sola, i file aperti li ricorda l'EditorTeX), il segno «presentazione beamer» nell'elenco dei file. `desktop/compile.js` resta (le prove di sicurezza della fase A2).
- [x] La barra della cartella nella cornice dello Studio (`js/cartella.js`) si toglie: la cartella sta nell'EditorTeX.
- [x] Tutte le prove verdi, sul sito e nell'app; nessun riferimento rimasto a Beamer (una prova lo controlla: `tests/test_studio.py`, fuori dai `PIANO-*.md`; «beamer» in minuscolo, la classe LaTeX, resta).

### Poi: installatori e aggiornamenti
Dal `PIANO-COMPILAZIONE.md`: **A4** (installatori `.dmg` per Mac Apple Silicon ed `.exe` per Windows, pagina «Installazione», il tasto «Scarica la versione desktop» punta alle Releases) e poi **A3** (aggiornamento dei contenuti firmato), con le prove della **A5**. Con l'EditorTeX anche **pdf.js e l'editor di codice dentro l'app**, così funziona senza rete.

---

## 5. Prove

- Sito (Chromium, come oggi): Studio con quattro schede, pagina di download, i tre editor invariati, i loro ponti con `#editortex=`.
- App (Playwright `_electron.launch`, come le fasi A1–A2+): cartella di prova creata dalla prova, editor, salvataggio, compilazione vera dove c'è `pdflatex` (risposte preparate dove non c'è, come `fakecompile.py`), SyncTeX, ponti verso i tre editor nell'app.
- Node (senza Electron): passaggi automatici e bibliografia in `desktop/compile.js`, scelta del motore, lettore degli oggetti, lettore SyncTeX con più file.
- Su GitHub: le prove del sito e quelle Node a ogni push; quelle dell'app con la fase A4/A5.

---

## 6. Decisioni

1. **Editor di codice.** *Deciso*: **Monaco Editor** (il motore di Visual Studio Code), incluso nell'app nella distribuzione `min`, con la lingua LaTeX scritta per lui.
2. **Quando compilare.** *Deciso*: tasto **Compila** e **Cmd/Ctrl+Invio**; nelle Impostazioni un'opzione **«Compilazione automatica»** (spenta all'inizio) che, accesa, compila da sola dopo le modifiche, solo dopo che il file è stato modificato una prima volta.
3. **Motore.** *Deciso*: **pdflatex**; si cambia (xelatex, lualatex) dalle **Impostazioni / Preferenze** dell'app desktop.
4. **File da compilare.** *Deciso*: il file **aperto**; con il tasto Compila si compila quello.
5. **Bibliografia.** *Deciso*: **BibTeX o Biber automatici** (si capisce dal log e dal `.bcf`), con lo stesso limite di tempo e nella stessa cartella `.tavolo/`.
6. **Come si aprono gli strumenti.** *Deciso*: **icone nella barra delle attività sul lato, solo icone, come in Visual Studio Code** (TikZ, MathTeX, TableTeX), che si accendono quando il cursore è dentro l'oggetto giusto, e la scorciatoia **Cmd/Ctrl+E** (anche nel menu dell'app) per l'oggetto sotto il cursore. Il doppio clic sull'oggetto nel PDF è rimandato con la fase E3.
7. **Dove si apre TikZ / MathTeX / TableTeX nell'app.** *Deciso*: nella **sua scheda dello Studio**, come oggi con Beamer; «Fatto» torna all'EditorTeX.
8. **Chi usava Tavolo Beamer nel browser.** *Deciso*: **niente avviso** (non l'ha usato nessuno); Beamer si toglie e basta.
9. **Ordine.** *Deciso*: **EditorTeX (E0–E4, E6) → A4 installatori → A3 aggiornamenti**; E5 quando si vuole.
10. **«Scarica la versione desktop».** *Deciso*: porta alla pagina delle **Releases** di GitHub (dove la fase A4 mette `.dmg` ed `.exe`); finché non ci sono, la pagina dice «in arrivo» e spiega come provarla dal repository (`npm start`).
11. **Nome.** *Deciso*: **Tavolo EditorTeX** (con «TeX» come MathTeX e TableTeX).

---

## 7. Tempi e rischi

- **Tempi**, a fasi: E0 piccola; E1 e E2 le più grandi (editor di codice, file, compilazione con bibliografia); E3 e E4 medie, perché SyncTeX, il clic sul PDF, il lettore degli oggetti e il ponte ci sono già; E6 piccola ma da fare con attenzione; E5 a pezzi.
- **Monaco**: è la sola libreria nuova, ed è pesante (qualche MB): si include solo nell'app, a versione fissa, con la licenza. Non ha la lingua LaTeX: la scriviamo noi (Monarch), con prove sui colori. Monaco dentro un iframe dello Studio va provato presto (fase E1) per tastiera, appunti e misure.
- **Documenti veri**: progetti con molti file, pacchetti insoliti, bibliografie, compilazioni lunghe. Si prova con documenti diversi (presentazione, articolo con bibliografia, tesi a più file) e c'è sempre il limite di tempo.
- **Ponti**: il lettore degli oggetti di Beamer conosceva bene i frame; fuori dai frame (articoli, tesi) va provato su molti casi (formule nel testo, tabelle con `\multicolumn`, figure con `\input` di un file `.tikz`).
- **TeX Live / MacTeX**: la compilazione in `.tavolo/` è provata solo con MiKTeX (fase A2+); va confermata sulle macchine di GitHub (fase A5).
