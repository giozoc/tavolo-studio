# Tavolo Beamer

[![Demo](https://img.shields.io/badge/demo-online-blue)](https://giozoc.github.io/tavolo-studio/#beamer)
[![JavaScript](https://img.shields.io/badge/JavaScript-vanilla-blue)](#stack-tecnologico)
[![LaTeX](https://img.shields.io/badge/LaTeX-beamer%20%7C%20overlay%20%7C%20tcolorbox-blue)](#funzionalità)
[![Licenza](https://img.shields.io/badge/license-GPL--3.0-blue.svg)](#licenza)

![Anteprima di Tavolo Beamer: le miniature dei frame, il codice con il tratto della figura evidenziato, e la slide con il grafico pgfplots selezionato, la tabella e il blocco al terzo passo di overlay](docs/anteprima.png)

> Fa parte di [**Tavolo Studio**](../../README.md), insieme agli altri editor della famiglia: si apre dalla scheda *Beamer* di <https://giozoc.github.io/tavolo-studio/>, oppure da solo da `apps/beamer/index.html`.

---

## Documentazione

Tavolo Beamer è un **editor bidirezionale di presentazioni beamer** che funziona interamente nel browser, senza installare nulla e senza backend. È il quarto della famiglia, dopo [Tavolo TikZ](../tikz/README.md), [Tavolo MathTeX](../mathtex/README.md) e [Tavolo TableTeX](../tabletex/README.md), e li tiene insieme: dentro i frame ci vanno figure TikZ, formule e tabelle, che si aprono negli altri tre editor e tornano nella slide.

- **Contenuto del repository**:

  * Editor del codice con evidenziazione, numeri di riga e messaggi del lettore
  * Lettore beamer che conserva **ogni carattere** del sorgente: leggere e riscrivere dà lo stesso testo, byte per byte
  * Anteprima della slide in HTML, nei temi default, Madrid, Boadilla, CambridgeUS, Warsaw e Metropolis, con i temi di colore
  * Miniature vere dei frame, da riordinare trascinando; testo modificabile direttamente nella slide; pannello delle proprietà
  * **Blocchi colorati** (definizioni, teoremi, esempi…) scritti solo con beamer o con tcolorbox, un colore per tipo
  * **Overlay** con gli stessi passi di beamer, verificati contro il PDF
  * **Ponte con gli altri editor**: figure, formule e tabelle si aprono in TikZ, MathTeX e TableTeX e le modifiche tornano nel frame
  * Pannello «Inserisci nel frame» con il lavoro salvato negli altri editor
  * «Nuova presentazione», «Presenta» a schermo intero con vista relatore, esportazione `.tex`, `.zip`, SVG, PNG e stampa
  * Esempi compilabili con pdfLaTeX e prove automatiche nel browser

---

## Panoramica del Progetto

Una presentazione beamer è un file lungo, fatto di frame, blocchi, elenchi e colonne, con dentro figure, formule e tabelle, e con gli overlay che decidono che cosa compare a ogni passo. Chi la scrive passa il tempo a compilare per vedere il risultato, e chi preferisce gli strumenti visuali perde il controllo del codice.

Tavolo Beamer tiene **il codice a sinistra e la slide a destra, sincronizzati nei due sensi**:

- ogni modifica al codice si vede **subito** nella slide, e il cursore nel codice sceglie il frame e l'oggetto in cui si trova
- dalla vista si aggiungono, duplicano, spostano ed eliminano frame, si inseriscono elenchi, colonne, blocchi e immagini, si scrive nei titoli e nelle voci, si cambiano opzioni e larghezze: **il codice cambia solo nel tratto toccato**, con il rientro del file
- una figura, una formula o una tabella si aprono con un doppio clic **nell'editor che le sa modificare**, e ogni modifica torna nel frame
- il risultato è **LaTeX standard**: lo si compila con pdfLaTeX come qualsiasi presentazione beamer

> La slide è una resa del codice, non un compilatore: disegna titoli, elenchi, colonne, blocchi, teoremi, frontespizio, indice e oggetti con i colori e le forme del tema, e mostra come riquadro grigio il codice che non conosce. Per la versione finale conviene comunque compilare con pdfLaTeX.

---

## Funzionalità

**Lettore beamer** (`js/02-scan.js`)
- `\documentclass` con le opzioni (`aspectratio`, `handout`, `italian`…), `\usetheme`, `\usecolortheme`, `\usefonttheme`, frontespizio (`\title`, `\subtitle`, `\author`, `\institute`, `\date`, `\titlegraphic`), `\section` e `\subsection`
- frame in tutte le forme: `<overlay>`, `[<+->]`, `[fragile]`, `[plain]`, `{titolo}{sottotitolo}`, `\frametitle`, `\frame{…}` e `\maketitle` fuori dai frame
- colonne (`\column` e `column`), elenchi con le voci e il loro overlay, `block`, `alertblock`, `exampleblock`, i teoremi di beamer e gli ambienti del file (`\newtheorem`, `\newenvironment<>`, `\newtcbtheorem`, `\newtcolorbox`), `tcolorbox`
- oggetti incorporati con le loro posizioni: `tikzpicture` (anche con `axis`), `tikzcd`, `circuitikz`, `tabular`, `tabularx`, `longtable` (con `table` intorno), formule `\[…\]`, `$$…$$`, `equation`, `align`, `$…$`, `\(…\)`
- commenti, `verbatim`, `\verb`, `\$`, `\def` e `\newcommand` con dentro ambienti finti, il frame dentro `\AtBeginSection`: niente lo inganna. Ogni nodo dell'albero ha inizio e fine nel sorgente, e i nodi coprono il testo senza buchi: l'albero riscritto è il sorgente identico

**Slide** (`js/05-themes.js`, `js/06-render.js`, `js/07-embed.js`)
- dimensioni di beamer (160×90 mm in 16:9, 128×96 mm in 4:3 e gli altri `aspectratio`), zoom e «Adatta»
- temi come oggetti: forma del titolo, piè di pagina, intestazione con le sezioni, blocchi, punti degli elenchi, frontespizio; 15 temi di colore; `\setbeamercolor` e `\setbeamertemplate{blocks}`; i temi non disegnati usano il più simile
- **figure TikZ** disegnate dall'interprete di Tavolo TikZ, caricato senza copiarlo in un iframe nascosto (`tikz.html`), anche con i dati CSV; se l'interprete non risponde resta la miniatura salvata da Tavolo TikZ o un riquadro
- **tabelle** booktabs e siunitx, **formule** MathJax 4 in SVG, immagini vere se aperte con il `.tex`
- teoremi con i nomi in italiano quando beamer li scriverebbe in italiano (opzione `italian` della classe o `\uselanguage{Italian}`: babel da solo non basta, e l'anteprima mostra l'inglese come il PDF)
- ogni oggetto si seleziona: contorno tratteggiato al passaggio, contorno arancio e etichetta di vetro «Apri in Tavolo …» quando è scelto; nel codice si evidenziano le stesse righe, e il cursore nel codice sceglie l'oggetto

**Modifica dalla vista** (`js/08-frames.js`, `js/09-ribbon.js`)
- miniature vere dei frame, aggiornate solo quando cambiano; aggiungi, duplica, elimina, sposta trascinando o con Alt+frecce (il blocco intero, commenti sopra compresi)
- barra: Frame, Titolo, Elenco, Colonne, Blocco, Immagine, Figura TikZ, Formula, Tabella, `\pause`, `<n->`, Proprietà; si inserisce al cursore del codice o nel frame corrente, con il rientro del file
- doppio clic (o Invio) su titolo, sottotitolo, voce, titolo e corpo di un blocco: il testo semplice si scrive nella slide, quello con comandi in un campo con il suo LaTeX; si riscrive solo quel tratto
- proprietà (vetro): `fragile`, `plain`, `allowframebreaks`, allineamento verticale, allineamento e larghezze delle colonne; sul telefono un foglio dal basso

**Blocchi colorati** (`js/16-blocks.js`)
- menu Blocco con anteprima colorata: Blocco, Attenzione, Esempio, Definizione, Teorema, Lemma, Corollario, Dimostrazione, Osservazione, Esercizio, Personalizzato…
- **solo beamer** (predefinito): `\newenvironment<>{defblock}[1][]{…\setbeamercolor…\begin{definition}#2[#1]}{\end{definition}}`, con overlay e nomi di babel; **tcolorbox**: `\newtcbtheorem` numerato; si passa da un modo all'altro riscrivendo definizioni e usi
- **un colore per tipo, in una riga** (`\colorlet{defcolor}{blue}`): cambiarlo riscrive solo quella; colore di un solo blocco con un gruppo commentato; stile `[rounded][shadow=true]` o `[default]`; raccolte Matematica, Fisica, Neutra

**Overlay** (`js/10-overlay.js`)
- `\pause`, `<n>`, `<n->`, `<-n>`, `<n-m>`, `<+->`, `<.->`, `<+(1)->`, `alert@…|uncover@…`, `\only`, `\uncover`, `\visible`, `\invisible`, `\onslide`, `\alert<n>`, `\alt`, `\item<n->`, `[<+->]` dell'elenco o del frame, `\begin{frame}<1-2>`
- le stesse regole di beamer, verificate con pdflatex: un blocco nascosto tiene il suo spazio, un teorema no; quello che segue un `\pause` vale insieme al proprio overlay
- barra dei passi 1 · 2 · 3 · Tutti; in «Tutti» le parti che non si vedono sempre sono attenuate; «\pause qui» e «Mostra da questo passo» sull'elemento scelto

**Ponte con gli altri editor** (`js/11-ponte.js`)
- doppio clic su una figura, una formula o una tabella: si apre in Tavolo TikZ, MathTeX o TableTeX (nello Studio nella sua scheda, da solo in una finestra), e ogni modifica torna nel frame, riscrivendo solo il tratto dell'oggetto
- «Fatto» torna al frame con l'oggetto selezionato; il lavoro salvato dell'altro editor resta com'era; dentro TableTeX le formule delle celle si aprono ancora in MathTeX (un ponte dentro l'altro)

**Inserisci nel frame** (`js/12-insert.js`)
- Figure TikZ · Formule · Tabelle: quello che gli altri editor hanno salvato (`tz-src`, `tl-src`, `tl-doc`, `tt-src`, `tt-doc`) e gli oggetti degli altri frame, con l'anteprima vera; si aggiorna quando un altro editor salva
- clic, Invio o trascinamento sulla slide; si aggiungono al preambolo i pacchetti che mancano e le librerie TikZ; una figura con `&` mette `[fragile]` al frame
- «Nuova figura / formula / tabella in Tavolo …»: un oggetto vuoto, aperto subito nell'altro editor

**Nuova presentazione, Presenta, Esporta** (`js/13-new.js`, `js/14-present.js`, `js/15-export.js`)
- **Nuova presentazione**: frontespizio, formato, sei temi con l'anteprima vera, tema di colore, sezioni, pacchetti, blocchi colorati; anteprima del frontespizio e del preambolo; chiede prima di sostituire un lavoro non esportato. Si apre al primo avvio
- **Presenta** (▶ o F5): schermo intero, frecce, spazio, PagSu e PagGiù, Home e Fine, passi di overlay, Esc; **vista relatore** (N) con la slide successiva, le `\note{}`, l'orologio e il tempo
- **Apri**: un `.tex` con le sue immagini e i suoi CSV, anche trascinandoli insieme
- **Esporta**: `.tex`; `.zip` con il `.tex`, i CSV delle figure e le immagini; la slide in SVG o PNG; stampa con una slide per pagina. È un'anteprima: il PDF vero si ottiene compilando

**Interfaccia**
- tema chiaro e scuro, vetro sui comandi e mai sulla slide, su schermi stretti le ante si impilano e i pannelli diventano fogli dal basso
- il browser ricorda la presentazione, il tema e le scelte (in `localStorage`, chiavi `bm-…`, solo su quel browser)

---

## Stack Tecnologico

- **Linguaggio**: JavaScript (ES2020), senza framework né passaggi di compilazione, come gli altri editor della famiglia
- **Lettore beamer e anteprima**: scritti per questo progetto, senza dipendenze
- **Figure TikZ**: l'interprete di Tavolo TikZ (`apps/tikz/js/01–13`), caricato da `tikz.html` in un iframe
- **Formule**: [MathJax](https://www.mathjax.org/) 4.1.3 (licenza Apache 2.0, da CDN, con lo stesso SRI degli altri editor)
- **Archivi .zip**: scritti qui, senza compressione e senza librerie
- **Pubblicazione**: sito statico, adatto a GitHub Pages

---

## Architettura

Come negli altri editor, tre livelli sempre separati:

1. **Sorgente** – il testo dell'utente, unica fonte di verità. Non si riscrive mai per intero
2. **Albero e modello** – il lettore (`js/02-scan.js`) fa un albero di nodi con le loro posizioni (inizio e fine del nodo e del contenuto), che coprono il sorgente senza buchi; il modello (`js/03-model.js`) ne ricava frame, sezioni, oggetti, ambienti del file. Non si conservano: si ricavano di nuovo dopo ogni cambio
3. **Vista** – la slide, le miniature, i pannelli, ricavati dal modello

Ogni comando della vista è una **funzione pura**: dal modello e dal sorgente dà il nuovo sorgente e il tratto toccato (`FrameOps`, `Ins`, `Opts`, `Blocks`, `Overlay`, `Insert`). Così si provano a migliaia, a caso, controllando che fuori dal tratto dichiarato il testo resti identico. Il tratto nuovo lampeggia nel codice, e ogni comando è un passo della cronologia.

### Ponte

Lo stesso protocollo del ponte TableTeX → MathTeX, generalizzato (vedi il [README dello Studio](../../README.md#il-ponte-tra-gli-editor)): Beamer chiede `studio:open` con l'oggetto nel frammento `#beamer=<base64 di {id, tex, origin, where, kind, mode}>`, l'altro editor rimanda `tavolo:snippet` con l'`id` e chiude con `studio:done`. Beamer accetta solo messaggi della propria origine, dalla cornice o dalla finestra aperta, con un `id` noto, e ritrova l'oggetto a ogni modifica anche se il sorgente intorno è cambiato.

---

## Struttura del Repository

```text
apps/beamer/
├── index.html              # pagina principale
├── tikz.html               # l'interprete di Tavolo TikZ, senza interfaccia, per l'anteprima delle figure
├── css/
│   └── style.css           # stile, temi chiaro e scuro, slide, stampa (il vetro è in ../../css/glass.css)
├── js/
│   ├── 01-core.js          # utilità, stato, sorgente, cronologia, MathJax, lavoro salvato
│   ├── 02-scan.js          # lettore beamer: albero con le posizioni
│   ├── 03-model.js         # modello del documento, righe e rientro
│   ├── 04-editor.js        # editor del codice, Apri, zoom
│   ├── 05-themes.js        # temi beamer come oggetti, colori xcolor
│   ├── 06-render.js        # la slide in HTML, testo LaTeX
│   ├── 07-embed.js         # tabelle, formule, figure TikZ, selezione
│   ├── 08-frames.js        # miniature e operazioni sui frame
│   ├── 09-ribbon.js        # barra, testo nella slide, proprietà
│   ├── 10-overlay.js       # passi di overlay
│   ├── 11-ponte.js         # ponte con TikZ, MathTeX e TableTeX
│   ├── 12-insert.js        # «Inserisci nel frame»
│   ├── 13-new.js           # esempi, «Nuova presentazione», avvio
│   ├── 14-present.js       # Presenta e vista relatore
│   ├── 15-export.js        # file accanto al .tex, .zip, SVG, PNG, stampa
│   └── 16-blocks.js        # blocchi colorati
├── esempi/
│   ├── cinematica.tex      # 6 frame: colonne, pgfplots, booktabs, blocchi con formule, overlay
│   ├── blocchi-colorati.tex
│   └── vuota-metropolis.tex
├── tests/
│   ├── harness.py          # avvio dell'editor in Chromium headless
│   ├── test_ui.py          # scenari con mouse e tastiera
│   ├── test_scan.py        # il lettore su esempi, file veri e casi strani
│   ├── test_fuzz.py        # modifiche casuali dalla vista
│   ├── test_ponte.py       # ponte con gli altri editor, dentro lo Studio
│   ├── test_pdflatex.py    # compilazione con pdfLaTeX, overlay confrontati con il PDF
│   ├── casi-overlay.tex    # i casi di overlay della prova con il PDF
│   ├── corpus/             # file beamer veri (vedi corpus/LEGGIMI.md)
│   └── readme_shot.py      # immagine del README
├── docs/
│   └── anteprima.png
└── LICENSE
```

I file in `js/` sono script classici caricati in ordine da `index.html`, senza moduli né bundler.

---

## Avvio

**Online**: [giozoc.github.io/tavolo-studio](<https://giozoc.github.io/tavolo-studio/#beamer>) (scheda *Beamer*)

**In locale**: dalla radice di Tavolo Studio

```bash
python3 -m http.server 8000
```

e apri `http://localhost:8000/#beamer` (nello Studio) oppure `http://localhost:8000/apps/beamer/` (da solo). Serve un server statico: l'anteprima delle figure TikZ e il ponte con gli altri editor usano iframe e finestre della stessa origine.

Per confrontare con LaTeX, compila gli esempi:

```bash
cd apps/beamer/esempi
pdflatex cinematica.tex
```

---

## Prove automatiche

Le prove usano Playwright con Chromium e si eseguono dalla cartella `tests`:

```bash
pip install -r ../../../tests/requirements.txt && playwright install chromium
cd tests
python test_ui.py
python test_scan.py
python test_fuzz.py          # FUZZ_N=400 per una corsa più lunga
python test_ponte.py
python test_pdflatex.py      # richiede pdflatex (con beamer, tcolorbox, pgfplots, siunitx, babel italiano) e pdftotext
python readme_shot.py ../docs/anteprima.png
```

| Prova | Cosa controlla |
|---|---|
| `test_ui.py` | scheletro e vetro; anteprima (frontespizio, indice, temi, 4:3, formule, figura TikZ, tabella, selezione nei due sensi e da tastiera); miniature e frame aggiunti, duplicati, eliminati, spostati trascinando e con Alt+frecce; ribbon dalla vista e dal codice; testo nella slide (caratteri speciali, campo LaTeX, Esc, corpo su più righe); proprietà; Annulla e Ripeti di tutto; blocchi colorati (menu, babel e translator, raccolte, colori in una riga, colore locale, stile, modi, overlay, personalizzato); barra dei passi, «Tutti», `\alert<2>`, spazio di blocchi e teoremi, `\pause qui`, `<n->`; «Inserisci» con i pacchetti e il trascinamento; «Nuova presentazione»; Presenta e vista relatore; Apri con più file; Esporta (`.zip` verificato, `.tex`, SVG, PNG) e stampa; nessun comando coperto a cinque larghezze; telefono |
| `test_scan.py` | andata e ritorno identica, byte per byte, sugli esempi e su 12 file beamer veri (anche con gli a capo di Windows); albero senza buchi; 22 casi strani |
| `test_fuzz.py` | migliaia di modifiche casuali dalla vista (frame, inserimenti, opzioni, colonne, testo, blocchi colorati, overlay, «Inserisci») su esempi e corpus: albero valido, testo identico fuori dal tratto toccato, nessun errore nuovo, commenti conservati, frame nell'ordine atteso |
| `test_ponte.py` | Beamer ↔ TikZ, MathTeX (in linea e `align*`), TableTeX nello Studio; ponte doppio Beamer → TableTeX → MathTeX; nodo di TikZ → MathTeX; «Nuova formula / tabella»; miniatura salvata senza interprete; messaggi estranei ignorati; finestra a parte fuori dallo Studio |
| `test_pdflatex.py` | compilano gli esempi, ogni tipo di blocco nei due modi (con i nomi in italiano nel PDF), le presentazioni di «Nuova presentazione», quelle riempite da «Inserisci», lo `.zip` esportato estratto, e i file dopo 50 modifiche casuali; **gli overlay**: per ogni frame e ogni passo, le parole visibili nell'editor sono quelle della pagina del PDF di beamer |

Ultimo risultato: `test_ui.py` 170/170, `test_scan.py` 53/53, `test_ponte.py` 41/41, `test_pdflatex.py` 22/22 (con MiKTeX). `test_fuzz.py` con `FUZZ_N=400`: 5995 modifiche casuali (4595 applicate) su 3 esempi e 12 file veri, zero problemi: nessun testo cambiato fuori dal tratto dichiarato, nessun commento perso, nessun errore nuovo del lettore; in media ogni modifica tocca il 4,9% del sorgente.

---

## Scorciatoie

Su Mac, Ctrl corrisponde a Cmd.

| Tasto | Azione |
|---|---|
| Ctrl+Z / Ctrl+Y (o Ctrl+Maiusc+Z) | Annulla / Ripeti (codice e vista condividono la cronologia) |
| F5 · Maiusc+F5 | Presenta dall'inizio · dal frame corrente |
| Doppio clic · Invio · F2 | Modifica il testo nella slide; su un oggetto, lo apre nell'altro editor |
| Esc | Chiude finestre, toglie la selezione, esce dalla presentazione |
| Frecce su e giù (miniature) · Alt+frecce · Canc | Frame precedente e successivo · sposta il frame · elimina il frame |
| Frecce (barra dei passi) | Passo precedente e successivo |

**Presenta**

| Tasto | Azione |
|---|---|
| → ↓ spazio PagGiù Invio · clic | Avanti di un passo |
| ← ↑ PagSu Backspace · clic destro | Indietro di un passo |
| Home · Fine | Inizio · fine |
| N | Vista relatore |
| Esc | Esce |

---

## Limiti Noti

- La slide non è un compilatore: caratteri, spaziature e larghezze sono approssimati; i comandi personali non si espandono; gli ambienti sconosciuti si vedono come «codice non mostrato».
- I temi disegnati sono sei; gli altri temi di beamer usano il più simile. I temi interni ed esterni (`\useinnertheme`, `\useoutertheme`) si leggono ma non cambiano la resa.
- Le figure TikZ hanno i limiti dell'interprete di Tavolo TikZ (per esempio i contatori LaTeX dentro `\foreach`).
- Le immagini PDF non si vedono nell'anteprima (si vedono PNG, JPEG, SVG, GIF, WebP).
- L'immagine SVG e PNG della slide e la stampa usano i caratteri del sistema; alcuni browser (Safari) non permettono il PNG.
- La presentazione e i file accanto al `.tex` sono conservati solo nel browser in uso: per non perdere il lavoro conviene esportare.

---

## Ringraziamenti

Interfaccia e impostazione riprese dagli altri editor della famiglia; figure con l'interprete di [Tavolo TikZ](../tikz/README.md), resa del testo e delle tabelle adattata da [Tavolo TableTeX](../tabletex/README.md). Formule con [MathJax](https://www.mathjax.org/). File veri per le prove dal repository di [beamer](https://github.com/josephwright/beamer) e dalla demo di [Metropolis](https://github.com/matze/mtheme).

---

## Licenza

Questo progetto è distribuito sotto licenza **GNU GPL v3.0**, come gli altri editor di Tavolo Studio.
