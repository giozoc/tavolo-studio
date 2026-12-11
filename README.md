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
| **EditorTeX** | Solo nell'app per PC: cartella del progetto, codice e PDF compilato con il LaTeX del computer; formule, tabelle e figure si modificano negli altri tre editor. Sul sito la scheda porta a «Scarica la versione desktop» (l'[ultima versione](https://github.com/giozoc/tavolo-studio/releases/latest); vedi [Installazione](#installazione)). | [apps/editortex](apps/editortex/README.md) |

Si passa da un editor all'altro con le schede in alto. Ciascun editor ha un indirizzo diretto: `#tikz`, `#mathtex`, `#tabletex` o `#editortex`. Lo Studio riapre l'ultimo editor usato.

**Insieme** gli editor fanno qualcosa in più:
- **un solo tema**, chiaro o scuro, per tutti, dal pulsante nella barra delle schede
- **il ponte tra gli editor**: un oggetto si apre nell'editor che lo sa modificare, ogni modifica torna da dove è partita e «Fatto» riporta indietro
  * in **TableTeX**, «Apri in Tavolo MathTeX» porta la formula di una cella nella scheda MathTeX
  * in **TikZ**, sotto il testo di un nodo, «Apri in Tavolo MathTeX» apre la sua formula
  * l'altro editor ritrova poi il lavoro su cui stavi lavorando
  * nell'**EditorTeX** la formula, la tabella o la figura sotto il cursore si apre nell'editor giusto (le icone ∿ Σ ▦ a sinistra, o Cmd/Ctrl+E) e ogni modifica torna nel codice
- ogni editor **salva da solo** il proprio lavoro nel browser, con chiavi separate (`tz-`, `tl-`, `tt-`, `et-`), così non si disturbano; l'EditorTeX salva i file sul disco, nella cartella del progetto

---

## Come è fatto

Ogni editor è un'applicazione a sé, in `apps/<nome>/`, fatta di script classici senza moduli né bundler. Si può ancora aprire da solo, per esempio da `apps/tikz/index.html`.

Lo Studio (`index.html`, `css/studio.css`, `js/studio.js`) è una cornice leggera:
- carica ciascun editor in un `iframe` della stessa origine, la prima volta che se ne apre la scheda. Così i nomi globali degli editor non si scontrano
- sa se gira nell'app per PC (`window.tavoloDesktop`, dal preload): lì la scheda EditorTeX carica `apps/editortex/`; sul sito mostra invece la pagina `#etx` di `index.html`, senza iframe. Aperto da solo fuori dall'app, `apps/editortex/index.html` rimanda a quella pagina
- nasconde negli editor il nome e il pulsante del tema, che sono già nella barra dello Studio
- inoltra i messaggi del ponte tra gli editor (qui sotto). Lo Studio accetta solo messaggi della propria origine che vengono dai propri iframe

### Chiavi nel browser

Ogni editor salva in `localStorage` con il suo prefisso: `tz-` (TikZ), `tl-` (MathTeX), `tt-` (TableTeX), `et-` (EditorTeX), `ts-` (lo Studio: tema e ultima scheda). Il tema comune scrive anche `tz-theme`, `tl-theme`, `tt-theme` ed `et-theme`. Un'ultima scheda (`ts-app`) che non c'è più porta alla pagina iniziale.

### Il ponte tra gli editor

Un editor può aprire un oggetto in un altro: TableTeX apre le formule delle celle in MathTeX, EditorTeX apre figure, formule e tabelle del codice in TikZ, MathTeX e TableTeX. Dentro lo Studio passa tutto dalla cornice; fuori dallo Studio si apre una finestra (`window.open`) e i messaggi vanno a `window.opener`.

```text
editor → Studio   {type:'studio:open', app, hash:'#<da>=<base64 di {id, tex, origin, where, …}>'}
editor → Studio   {type:'tavolo:snippet', id, kind:'tikz'|'formula'|'tabella', tex}   (verso EditorTeX)
                  {type:'tavolo:formula', id, tex}                                  (MathTeX verso TableTeX e TikZ)
editor → Studio   {type:'studio:done', id, app}   («Fatto»)
Studio → editor   gli stessi messaggi, solo all'editor che ha aperto quel ponte; con «Fatto» anche {type:'tavolo:done', id}
```

- Percorsi ammessi: TableTeX → MathTeX, TikZ → MathTeX, EditorTeX → TikZ, MathTeX e TableTeX. Da EditorTeX il frammento è `#editortex=…` (con il file in `where` e la riga in `line`). Lo Studio ricorda chi ha aperto ogni ponte (`id` → editor di partenza) e inoltra le risposte solo a quello, così possono esserci due ponti aperti insieme (EditorTeX → TableTeX → MathTeX).
- «Fatto» riporta alla scheda di partenza e ricarica l'altro editor com'era: il lavoro che aveva salvato (`tz-src`, `tl-src`, `tt-src`, `tt-doc`) non viene toccato durante il ponte.
- Si accettano solo messaggi della propria origine che vengono dai propri iframe (o dalla finestra aperta), con un `id` noto.

```text
tavolo-studio/
├── index.html              # cornice con le schede e la pagina iniziale
├── manifest.webmanifest    # per installare lo Studio come app (telefono e computer)
├── icons/                  # icona in SVG e PNG
├── css/studio.css
├── js/studio.js            # schede, tema comune, ponte tra gli editor
├── js/nucleo.js            # utilità comuni agli editor del browser (toast, modale, tema, divisore, MathJax…)
├── js/ponte.js             # la parte comune del ponte di chi riceve un oggetto (frammento, invio, barra «Fatto»)
├── apps/
│   ├── tikz/               # Tavolo TikZ (con js/21-ponte.js e js/22-mathtex.js)
│   ├── mathtex/            # Tavolo MathTeX (con js/11-ponte.js)
│   ├── tabletex/           # Tavolo TableTeX (con js/14-ponte.js)
│   └── editortex/          # Tavolo EditorTeX, solo nell'app per PC (con Monaco e pdf.js in vendor/)
├── desktop/                # l'app per PC (Electron): guscio, compilazione, cartella di lavoro; libs.js serve MathJax,
│                           #   MathLive e i caratteri dai pacchetti npm dell'app, così funziona anche senza rete
├── tests/
│   ├── avvio.py            # il browser delle prove, comune allo Studio e ai tre editor (file serviti, CDN da LOCAL_LIBS)
│   ├── harness.py          # avvio dello Studio in Chromium headless
│   ├── requirements.txt    # playwright, pymupdf
│   ├── test_studio.py      # schede, tema, ponte, versioni dei file, nessun file rimasto di vecchi editor
│   └── readme_shot.py      # immagine del README (docs/studio.png)
├── docs/studio.png
├── .github/workflows/prove.yml   # prove automatiche su GitHub
├── eslint.config.mjs       # controllo del codice (npm run lint)
└── LICENSE
```

---

## Installazione

L'app per PC (Tavolo EditorTeX e i tre editor del sito, anche senza rete) si scarica dall'**[ultima versione](https://github.com/giozoc/tavolo-studio/releases/latest)** su GitHub:

| Computer | File |
|---|---|
| Mac con processore Apple (M1 e successivi) | `Tavolo-Studio-<versione>-mac-arm64.dmg` |
| Windows 10 e 11 (64 bit) | `Tavolo-Studio-<versione>-windows-x64.exe` |

L'app è gratuita e non ha una firma a pagamento (né l'account sviluppatore di Apple né un certificato per Windows): la prima volta il sistema chiede una conferma, poi non più.

**Mac**

1. Apri il `.dmg` e trascina **Tavolo Studio** nella cartella **Applicazioni**.
2. Apri l'app. macOS dice che non può verificare che sia priva di malware: chiudi il messaggio.
3. Impostazioni di Sistema → **Privacy e sicurezza**: in fondo c'è «Tavolo Studio è stato bloccato…» → **Apri comunque**, poi conferma con la password o Touch ID.

**Windows**

1. Apri l'`.exe`. Se compare «Windows ha protetto il PC», scegli **Ulteriori informazioni** → **Esegui comunque**.
2. L'installazione è per il tuo utente: non servono i permessi di amministratore. Si può scegliere la cartella; ci sono il collegamento sul desktop e nel menu Start.

**LaTeX.** Per compilare serve LaTeX installato: [MiKTeX](https://miktex.org/) su Windows, [MacTeX](https://www.tug.org/mactex/) o MiKTeX su Mac, oppure [TeX Live](https://www.tug.org/texlive/). L'app lo trova da sola (o con File → «Compilatore LaTeX…»). Con MiKTeX conviene scegliere in MiKTeX Console → Impostazioni «Installa sempre i pacchetti mancanti». Senza LaTeX TikZ, MathTeX e TableTeX funzionano lo stesso.

**Aggiornamenti.** All'avvio l'app guarda se c'è una versione nuova (e a mano da «Cerca aggiornamenti…», nel menu Tavolo Studio sul Mac e nel menu File su Windows). Su Windows la scarica da sola e chiede se riavviare; altrimenti si installa quando chiudi l'app. Sul Mac avvisa e porta alla pagina della versione: si scarica il `.dmg` nuovo e si trascina l'app in Applicazioni al posto di quella di prima. Il lavoro salvato e le impostazioni restano.

Le pagine dell'app (gli editor, lo Studio) si aggiornano anche da sole, senza reinstallare: l'app scarica le nuove, controlla che siano firmate da Tavolo Studio e chiede se ricaricarle (con «Più tardi» compaiono alla prossima apertura). Su Mac e Windows allo stesso modo.

**Dove sono i dati.** I documenti stanno nelle tue cartelle. Il lavoro dei tre editor e le impostazioni stanno in `~/Library/Application Support/Tavolo Studio` (Mac) e in `%APPDATA%\Tavolo Studio` (Windows): disinstallando l'app restano, si possono cancellare a mano.

**Disinstallare.** Mac: trascina Tavolo Studio dalle Applicazioni nel Cestino. Windows: Impostazioni → App → App installate → Tavolo Studio → Disinstalla.

**Controllare i file scaricati** (facoltativo): accanto agli installatori c'è `SHA256SUMS.txt` con le loro impronte. Mac: `shasum -a 256 Tavolo-Studio-*.dmg`; Windows (prompt dei comandi): `certutil -hashfile Tavolo-Studio-<versione>-windows-x64.exe SHA256`.

### Pubblicare una versione dell'app

Gli installatori li costruisce la GitHub Action `.github/workflows/desktop.yml` (electron-builder, configurazione in `desktop/electron-builder.config.js`) e li mette nella Release, con `latest.yml` per l'aggiornamento di Windows. Dalla cartella principale:

```bash
cd desktop && npm version 0.1.2 --no-git-tag-version && cd ..   # la versione nuova, in desktop/
git add desktop/package.json desktop/package-lock.json
git commit -m "App per PC: versione 0.1.2"
git push
git tag desktop-v0.1.2              # lo stesso numero di desktop/package.json
git push origin desktop-v0.1.2      # parte la costruzione; la Release esce dopo una decina di minuti
```

Con «Run workflow» (scheda Actions, «App per PC») si costruisce soltanto, senza pubblicare: gli installatori si scaricano dagli Artifacts. In locale: `cd desktop && npm run dist:mac` (`.dmg`) o `npm run dist:win` (`.exe`, anche dal Mac), in `desktop/dist/`; `node tests/test_pacchetto.mjs` prova l'app costruita.

### Pubblicare le pagine nuove (senza una versione nuova dell'app)

Le pagine (i file del sito: Studio ed editor) l'app installata le scarica da sola dalle Release `web-v<versione>`: un archivio `tavolo-web-<versione>.tar.gz` e `manifest.json`, firmato con una chiave ed25519 (`desktop/contenuti.js`). Li costruisce la GitHub Action `.github/workflows/contenuti.yml`. La versione delle pagine e quella minima dell'app che le sa mostrare stanno in `contenuti.json`, nella radice:

```bash
# in contenuti.json: "versione": "1.0.1" (e "guscio" più alto solo se le pagine usano qualcosa di nuovo dell'app)
git add contenuti.json
git commit -m "Pagine dell'app: versione 1.0.1"
git push
git tag web-v1.0.1                  # lo stesso numero di contenuti.json
git push origin web-v1.0.1
```

La Release dei contenuti non diventa «latest», così il sito continua a portare all'ultima versione dell'app. Le app installate prendono le pagine nuove all'avvio, ogni 6 ore o con «Cerca aggiornamenti…»; un'app che ne include di più nuove (perché costruita dopo) usa le sue.

**La chiave, una volta sola.** Dalla cartella `desktop`: `node pacchetto/chiavi.cjs <file fuori dal repository>` (per esempio `~/Documenti/tavolo-web.pem`, su Windows `%USERPROFILE%\Documents\tavolo-web.pem`). Scrive la chiave privata in quel file e la pubblica in `desktop/chiavi/contenuti.pub`, che va nel repository. Il testo della privata va nel segreto `TAVOLO_WEB_KEY` del repository su GitHub (Settings → Secrets and variables → Actions → New repository secret); poi il file si tiene in un posto sicuro o si cancella. Senza la chiave pubblica nell'app, l'app non scarica pagine; con un'altra chiave le rifiuta.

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

**Cache del browser**: ogni script e foglio di stile locale porta la versione nell'indirizzo (`js/…?v=2026-12-01`), anche negli `index.html` degli editor e in `js/studio.js`. A ogni rilascio si cambia quella data in tutti i file (una prova controlla che sia la stessa ovunque), così il browser non usa script vecchi dalla cache.

**GitHub Pages**: si attiva Pages sul ramo `main`, cartella radice. L'indirizzo pubblico diventa `https://giozoc.github.io/tavolo-studio/`.

---

## Prove automatiche

Servono Python e Playwright (`pip install -r tests/requirements.txt && playwright install chromium`). Su GitHub le prove partono da sole a ogni push (`.github/workflows/prove.yml`), anche quelle dell'app per PC su Linux e Windows; quelle con `pdflatex` si avviano a mano dalla scheda Actions.

Il controllo del codice con ESLint si lancia dalla cartella principale: `npm install && npm run lint`. Trova i nomi che nessuno script dichiara e quelli dichiarati in due script della stessa app. Gli editor sono script classici che condividono i nomi globali, e `eslint.config.mjs` li ricava dall'ordine degli script negli `index.html`.

```bash
cd tests && python test_studio.py           # cornice: schede, pagina dell'EditorTeX, tema, ponte delle formule
cd apps/tikz/tests && python test_ui.py     # ogni editor ha le sue prove: vedi il suo README
cd apps/mathtex/tests && python test_ui.py
cd apps/tabletex/tests && python test_ui.py && python test_ponte.py
cd desktop && npm test                       # l'app per PC (Electron), compreso Tavolo EditorTeX
```

Le prove con `pdflatex` (`test_pdflatex.py` di ciascun editor e quelle dell'app) richiedono LaTeX installato; dove non c'è, quelle dell'app che compilano si saltano.

---

## Storia

Tavolo TikZ e Tavolo MathTeX erano due repository separati. La loro storia è conservata qui, sotto `apps/tikz` e `apps/mathtex`: `git log -- apps/tikz` mostra tutti i commit di Tavolo TikZ. Tavolo TableTeX entra nello Studio dalla prima versione. La quarta scheda era all'inizio un editor «a vista» delle presentazioni beamer; Tavolo EditorTeX l'ha sostituito (il piano di lavoro è in `PIANO-EDITORTEX.md`, il suo codice è nella storia di Git).

## Licenza

Questo progetto è distribuito sotto licenza **GNU GPL v3.0**.
