# Tavolo Studio

[![Demo](https://img.shields.io/badge/demo-online-blue)](https://giozoc.github.io/tavolo-studio/)
[![JavaScript](https://img.shields.io/badge/JavaScript-vanilla-blue)](#come-è-fatto)
[![LaTeX](https://img.shields.io/badge/LaTeX-TikZ%20%7C%20amsmath%20%7C%20booktabs-blue)](#gli-editor)
[![Licenza](https://img.shields.io/badge/license-GPL--3.0-blue.svg)](#licenza)

![Tavolo Studio: la pagina iniziale con i tre editor del browser e Tavolo EditorTeX](docs/studio.png)

---

Tavolo Studio riunisce in un'unica applicazione gli **editor visuali per LaTeX della famiglia Tavolo**. I tre editor del sito funzionano interamente nel browser, senza installare nulla e senza backend. Hanno la stessa interfaccia a due ante: il codice a sinistra, la figura, la formula o la tabella a destra, **sincronizzati nei due sensi**. Quando modifichi dalla vista, il codice cambia solo nel tratto toccato.

Il quarto, **Tavolo EditorTeX**, è l'editor LaTeX per il computer: la cartella del progetto, il codice e il PDF vero, compilato con il LaTeX installato. Formule, tabelle e figure si aprono negli altri tre editor. Gira solo nell'app per PC (`desktop/`); sul sito la sua scheda spiega che cos'è e porta a «Scarica la versione desktop». Il piano di lavoro è in `PIANO-EDITORTEX.md`.

👉 <https://giozoc.github.io/tavolo-studio/>

## Gli editor

| Scheda | Cosa fa | Documentazione |
|---|---|---|
| **TikZ** | Figure TikZ e grafici pgfplots: disegni, sposti e ruoti gli elementi e il codice si aggiorna. Anche UML (tikz-uml), automi, diagrammi commutativi (tikz-cd), circuiti (circuitikz) e dati da CSV. | [apps/tikz](apps/tikz/README.md) |
| **MathTeX** | Formule: scrivi il codice o modifichi la formula direttamente (MathLive), con simboli, strutture, macro personali e tutte le formule di un file `.tex`. | [apps/mathtex](apps/mathtex/README.md) |
| **TableTeX** | Tabelle `tabular`, `tabularx`, `longtable` con `booktabs` e `siunitx`, modificate come in un foglio di calcolo; incolla da Excel e LibreOffice, tutte le tabelle di un file `.tex`. | [apps/tabletex](apps/tabletex/README.md) |
| **EditorTeX** | Solo nell'app per PC: cartella del progetto, codice e PDF compilato con il LaTeX del computer; formule, tabelle e figure si modificano negli altri tre editor. Sul sito la scheda porta a «Scarica la versione desktop» (le [Releases](https://github.com/giozoc/tavolo-studio/releases); finché gli installatori non ci sono, si prova dal repository con `cd desktop && npm install && npm start`). | [apps/editortex](apps/editortex/README.md) |

Si passa da un editor all'altro con le schede in alto. Ciascun editor ha un indirizzo diretto: `#tikz`, `#mathtex`, `#tabletex` o `#editortex`. Lo Studio riapre l'ultimo editor usato.

**Tavolo Beamer** non ha più la scheda: l'EditorTeX lo sostituisce e l'indirizzo `#beamer` porta lì. Il suo codice (`apps/beamer/`) resta finché l'EditorTeX non ne ha preso le parti che servono (fase E6 del piano); fino ad allora si apre solo da `TavoloStudio.show('beamer')`, per le prove e per la cartella di lavoro dell'app.

**Insieme** gli editor fanno qualcosa in più:
- **un solo tema**, chiaro o scuro, per tutti, dal pulsante nella barra delle schede
- **il ponte tra gli editor**: un oggetto si apre nell'editor che lo sa modificare, ogni modifica torna da dove è partita e «Fatto» riporta indietro
  * in **TableTeX**, «Apri in Tavolo MathTeX» porta la formula di una cella nella scheda MathTeX
  * in **TikZ**, sotto il testo di un nodo, «Apri in Tavolo MathTeX» apre la sua formula
  * l'altro editor ritrova poi il lavoro su cui stavi lavorando
  * nell'**EditorTeX** la formula, la tabella o la figura sotto il cursore si apre nell'editor giusto (le icone ∿ Σ ▦ a sinistra, o Cmd/Ctrl+E) e ogni modifica torna nel codice
- ogni editor **salva da solo** il proprio lavoro nel browser, con chiavi separate (`tz-`, `tl-`, `tt-`), così non si disturbano

---

## Come è fatto

Ogni editor è un'applicazione a sé, in `apps/<nome>/`, fatta di script classici senza moduli né bundler. Si può ancora aprire da solo, per esempio da `apps/tikz/index.html`.

Lo Studio (`index.html`, `css/studio.css`, `js/studio.js`) è una cornice leggera:
- carica ciascun editor in un `iframe` della stessa origine, la prima volta che se ne apre la scheda. Così i nomi globali degli editor non si scontrano
- sa se gira nell'app per PC (`window.tavoloDesktop`, dal preload): lì la scheda EditorTeX carica `apps/editortex/`; sul sito mostra invece la pagina `#etx` di `index.html`, senza iframe. Aperto da solo fuori dall'app, `apps/editortex/index.html` rimanda a quella pagina
- nasconde negli editor il nome e il pulsante del tema, che sono già nella barra dello Studio, e permette lo schermo intero («Presenta» di Beamer)
- inoltra i messaggi del ponte tra gli editor (qui sotto). Lo Studio accetta solo messaggi della propria origine che vengono dai propri iframe

### Chiavi nel browser

Ogni editor salva in `localStorage` con il suo prefisso: `tz-` (TikZ), `tl-` (MathTeX), `tt-` (TableTeX), `bm-` (Beamer), `et-` (EditorTeX), `ts-` (lo Studio: tema e ultima scheda). Il tema comune scrive anche `tz-theme`, `tl-theme`, `tt-theme`, `et-theme` e `bm-theme`. Sul sito, chi aveva lasciato Beamer come ultima scheda (`ts-app`) ritrova l'EditorTeX. Beamer legge, senza scriverle, le chiavi degli altri per «Inserisci nel frame» (`tz-src`, `tz-data`, `tl-src`, `tl-doc`, `tt-src`, `tt-doc`); le sue sono:

| Chiave | Che cosa |
|---|---|
| `bm-src`, `bm-name`, `bm-clean` | la presentazione, il nome del file, l'impronta dell'ultima versione esportata |
| `bm-files`, `bm-data` | immagini e file di dati aperti con il `.tex` |
| `bm-tikz-thumbs` | miniature delle figure salvate da Tavolo TikZ (ponte) |
| `bm-new`, `bm-blockmode` | le ultime scelte di «Nuova presentazione» e il modo dei blocchi colorati |
| `bm-theme`, `bm-code`, `bm-split`, `bm-zoom`, `bm-props`, `bm-insert` | tema, codice nascosto, divisore, zoom, pannelli aperti |

### Il ponte tra gli editor

Un editor può aprire un oggetto in un altro: TableTeX apre le formule delle celle in MathTeX, EditorTeX (e Beamer, fino alla fase E6) apre figure, formule e tabelle del codice in TikZ, MathTeX e TableTeX. Dentro lo Studio passa tutto dalla cornice; fuori dallo Studio si apre una finestra (`window.open`) e i messaggi vanno a `window.opener`.

```text
editor → Studio   {type:'studio:open', app, hash:'#<da>=<base64 di {id, tex, origin, where, …}>'}
editor → Studio   {type:'tavolo:snippet', id, kind:'tikz'|'formula'|'tabella', tex}   (verso EditorTeX e Beamer)
                  {type:'tavolo:formula', id, tex}                                  (MathTeX verso TableTeX e TikZ)
editor → Studio   {type:'studio:done', id, app}   («Fatto»)
Studio → editor   gli stessi messaggi, solo all'editor che ha aperto quel ponte; con «Fatto» anche {type:'tavolo:done', id}
```

- Percorsi ammessi: TableTeX → MathTeX, TikZ → MathTeX, EditorTeX e Beamer → TikZ, MathTeX e TableTeX. Il frammento è `#editortex=…` (con il file in `where` e la riga in `line`) o `#beamer=…`. Lo Studio ricorda chi ha aperto ogni ponte (`id` → editor di partenza) e inoltra le risposte solo a quello, così possono esserci due ponti aperti insieme (EditorTeX → TableTeX → MathTeX).
- «Fatto» riporta alla scheda di partenza e ricarica l'altro editor com'era: il lavoro che aveva salvato (`tz-src`, `tl-src`, `tt-src`, `tt-doc`) non viene toccato durante il ponte.
- Si accettano solo messaggi della propria origine che vengono dai propri iframe (o dalla finestra aperta), con un `id` noto.

```text
tavolo-studio/
├── index.html              # cornice con le schede e la pagina iniziale
├── manifest.webmanifest    # per installare lo Studio come app (telefono e computer)
├── icons/                  # icona in SVG e PNG
├── css/studio.css
├── js/studio.js            # schede, tema comune, ponte tra gli editor
├── apps/
│   ├── tikz/               # Tavolo TikZ (con js/21-ponte.js e js/22-mathtex.js)
│   ├── mathtex/            # Tavolo MathTeX (con js/11-ponte.js)
│   ├── tabletex/           # Tavolo TableTeX (con js/14-ponte.js)
│   ├── editortex/          # Tavolo EditorTeX, solo nell'app per PC (con Monaco e pdf.js in vendor/)
│   └── beamer/             # Tavolo Beamer, senza scheda: esce con la fase E6
├── desktop/                # l'app per PC (Electron): guscio, compilazione, cartella di lavoro
├── tests/
│   ├── harness.py          # avvio dello Studio in Chromium headless
│   ├── requirements.txt    # playwright, pymupdf
│   ├── test_studio.py      # schede, tema, ponte, versioni dei file
│   └── readme_shot.py      # immagine del README (docs/studio.png)
├── docs/studio.png
├── .github/workflows/prove.yml   # prove automatiche su GitHub
└── LICENSE
```

---

## Avvio

**Online**: <https://giozoc.github.io/tavolo-studio/>

**In locale**:

```bash
git clone https://github.com/giozoc/tavolo-studio.git
cd tavolo-studio
python3 -m http.server 8000
```

e apri il browser su `http://localhost:8000`. Serve un server statico qualsiasi. Aprendo `index.html` direttamente dal disco, il browser isola gli iframe e tema comune e ponte delle formule non funzionano. I singoli editor invece funzionano anche così.

**Cache del browser**: ogni script e foglio di stile locale porta la versione nell'indirizzo (`js/…?v=2026-12-01`), anche negli `index.html` degli editor, in `apps/beamer/tikz.html` e in `js/studio.js`. A ogni rilascio si cambia quella data in tutti i file (una prova controlla che sia la stessa ovunque), così il browser non usa script vecchi dalla cache.

**GitHub Pages**: si attiva Pages sul ramo `main`, cartella radice. L'indirizzo pubblico diventa `https://giozoc.github.io/tavolo-studio/`.

---

## Prove automatiche

Servono Python e Playwright (`pip install -r tests/requirements.txt && playwright install chromium`). Su GitHub le prove partono da sole a ogni push (`.github/workflows/prove.yml`); quelle con `pdflatex` si avviano a mano dalla scheda Actions.

```bash
cd tests && python test_studio.py           # cornice: schede, pagina dell'EditorTeX, tema, ponte delle formule
cd apps/tikz/tests && python test_ui.py     # ogni editor ha le sue prove: vedi il suo README
cd apps/mathtex/tests && python test_ui.py
cd apps/tabletex/tests && python test_ui.py && python test_ponte.py
cd apps/beamer/tests && python test_ui.py && python test_scan.py && python test_fuzz.py && python test_ponte.py
cd desktop && npm test                       # l'app per PC (Electron), compreso Tavolo EditorTeX
```

Le prove con `pdflatex` (`test_pdflatex.py` di ciascun editor) richiedono LaTeX installato; quelle di Beamer anche beamer, tcolorbox, pgfplots, siunitx, babel italiano e `pdftotext`.

---

## Storia

Tavolo TikZ e Tavolo MathTeX erano due repository separati. La loro storia è conservata qui, sotto `apps/tikz` e `apps/mathtex`: `git log -- apps/tikz` mostra tutti i commit di Tavolo TikZ. Tavolo TableTeX entra nello Studio dalla prima versione; Tavolo Beamer è nato qui, come quarta scheda (il piano di lavoro è in `PIANO-BEAMER.md`).

## Licenza

Questo progetto è distribuito sotto licenza **GNU GPL v3.0**.
