# Compilazione vera — piano di lavoro per Claude Code

Oggi Tavolo Studio mostra la slide (e la figura, la formula, la tabella) con un'**anteprima HTML**, senza compilare: è veloce, non scarica nulla e funziona ovunque. Questo piano aggiunge, **accanto** all'anteprima, il **PDF vero** compilato con pdfLaTeX, **senza perdere la modifica diretta**: doppio clic sul PDF → SyncTeX dice la riga → l'albero del lettore trova il nodo → si riscrive solo quel tratto → si ricompila.

Due strade, che possono anche convivere:

- **A. App per PC (Electron)**: compila con il LaTeX già installato (MiKTeX, MacTeX, TeX Live). Gratis, i documenti restano sul computer.
- **B. Server di compilazione** (container con TeX Live, per esempio su Google Cloud Run): la compilazione vera anche nella versione online su GitHub Pages, per chi non ha LaTeX.

> Non si fa: un motore TeX in WebAssembly nel browser (decisione 3 di `PIANO-BEAMER.md`, confermata). Non si usa Altervista per compilare: è hosting PHP condiviso, non può lanciare `pdflatex`.

---

## 0. Come usare questo file

Scegli le risposte della sezione 5, scrivile in cima alla sezione, poi:

```text
Leggi PIANO-COMPILAZIONE.md, le decisioni della sezione 5 e il README dello Studio.
Lavora una fase alla volta, nell'ordine del piano, solo le fasi della strada scelta.
Alla fine di ogni fase fai girare le prove della fase e tutte quelle esistenti,
aggiorna la casella [ ] → [x] e fermati per farmi vedere il risultato.
Non fare commit: alla fine indicami i comandi Git per un unico commit.
```

---

## 1. Regole (valgono per tutte le fasi)

- **L'anteprima HTML resta** e resta la vista predefinita. Il PDF è un'aggiunta: se non c'è un compilatore, Tavolo funziona esattamente come oggi e lo dice con garbo.
- **Il frontend resta statico** e su GitHub Pages: JavaScript vanilla, script numerati, niente bundler. Il codice degli editor è lo stesso nel browser e nell'app.
- **Un'unica interfaccia di compilazione** nel frontend (`Compiler`), con due fornitori: l'app (A) e il server (B). Gli editor non sanno quale c'è.
- **Il codice cambia solo nel tratto toccato**, anche quando si modifica dal PDF: è la regola di tutta la famiglia Tavolo.
- **Sicurezza di TeX**: mai `-shell-escape`; `openin_any=p` e `openout_any=p` (TeX non legge né scrive fuori dalla cartella di lavoro); limite di tempo; cartella temporanea cancellata dopo ogni compilazione.
- **Niente costi fissi**: niente account Apple Developer; servizi gratuiti o quasi.
- Interfaccia e commenti in italiano, accessibilità come negli altri editor, prove automatiche per ogni fase.

---

## 2. Parte comune: il PDF nel frontend

Serve a tutte e due le strade. Si scrive una volta.

```text
apps/beamer/js/17-compile.js     # interfaccia Compiler, fornitori, vista PDF, SyncTeX
apps/beamer/js/18-pdfedit.js     # modifica diretta sul PDF (doppio clic → nodo → campo di modifica)
```

### Fase C1 — Interfaccia `Compiler`
- [x] `Compiler.available()` → `null` | `{kind:'desktop'|'server', version}`; `Compiler.compile({tex, files, synctex:true, timeout})` → `{ok, pdf (ArrayBuffer), synctex (testo), log, ms}`.
- [x] Fornitore **desktop**: `window.tavoloDesktop.compile(...)`, esposto dall'app (fase A2).
- [x] Fornitore **server**: `fetch(URL_DEL_SERVER + '/compile')` con il `.tex`, le immagini e i CSV (fase B1). L'indirizzo è in una costante del frontend; se il server non risponde entro pochi secondi, si considera assente.
- [x] Senza fornitore: il pulsante del PDF non compare. Nessun errore.

### Fase C2 — Vista PDF della slide
- [x] Interruttore **HTML · PDF** sopra la slide (vetro, come la barra dei passi). In PDF la slide è disegnata da **pdf.js** (decisione 2) sullo stesso fondo pieno, con lo stesso zoom.
- [x] Si compila **solo il frame corrente**: preambolo + quel frame + `\setcounter{framenumber}{n-1}` (così piè di pagina e numeri sono giusti). Dopo una modifica si ricompila con un piccolo ritardo (es. 600 ms dall'ultima battitura); mentre compila resta il PDF precedente con un segno «in compilazione».
- [x] **Overlay**: le pagine del frame compilato sono i suoi passi; la barra 1 · 2 · 3 · Tutti sceglie la pagina («Tutti» mostra l'ultima).
- [x] Cache per testo (preambolo + frame): tornando su un frame già compilato non si ricompila.
- [x] **Errori**: si legge il `.log`; le righe `! …` con `l.<n>` diventano messaggi sotto il codice, sulla riga giusta del sorgente (la riga nel file temporaneo si riporta a quella del documento).
- [x] Stato: «PDF · compilato in N ms» oppure «PDF · 2 errori».

### Fase C3 — SyncTeX
- [x] Si chiede a pdfLaTeX `-synctex=1` e si legge il file `.synctex` (testo; se arriva compresso si apre con `DecompressionStream('gzip')`, che c'è in Chromium).
- [x] Lettore SyncTeX in JavaScript: per ogni pagina le scatole (`h`, `v`, `x`, `k`, `g`) con riga, colonna quando c'è, posizione e dimensioni.
- [x] Da un punto del PDF → riga (e colonna) del file temporaneo → posizione nel sorgente del documento.
- [x] Dal cursore nel codice → riquadro nel PDF (si evidenzia come oggi l'oggetto selezionato).
- [x] *Scoperto facendo*: dentro un frame beamer legge il corpo tutto insieme, e SyncTeX (come gli errori) dice sempre la riga di `\end{frame}`. Rimedio: il frame si compila come `[fragile]`, così beamer scrive il corpo in `main.vrb` e lo rilegge con le righe vere; la regola .vrb → documento è misurata con pdflatex. Dove `fragile` non si può (`\end{frame}` non a inizio riga, forma `\frame{…}`) si resta alla precisione del frame. Nemmeno in un frame vuoto (solo spazi o commenti): beamer si ferma con «File ended while scanning use of \next».

### Fase C4 — Modifica diretta sul PDF
- [x] Doppio clic sul PDF → SyncTeX → posizione → **nodo dell'albero** (voce, titolo, blocco, formula, figura, tabella) con `Model.nodeAt`. Se sulla stessa riga ci sono più nodi, si sceglie confrontando il testo che pdf.js legge in quel punto.
- [x] Testo (titolo, voce, blocco): si apre **lo stesso campo di modifica di oggi** (`TextEdit`), appoggiato sopra il PDF nel punto giusto; alla conferma si riscrive solo quel tratto e si ricompila.
- [x] Oggetti: doppio clic su una figura, una formula o una tabella → **ponte** con TikZ, MathTeX, TableTeX, come oggi.
- [x] Clic semplice: seleziona (contorno sul riquadro SyncTeX, tratto evidenziato nel codice). Trascinare le miniature, ribbon, proprietà, blocchi colorati, overlay: tutto come oggi, la vista PDF si ricompila.
- [x] Prove: con un compilatore finto (che restituisce un PDF e un `.synctex` preparati) si provano tutte le interazioni senza LaTeX; con `pdflatex` vero, nelle prove pdflatex.

### Fase C4+ — Clic sul PDF affidabile (richiesta prima di A3)
- [x] Il testo cliccato (la «corsa» di pezzi di pdf.js sulla stessa linea) si **cerca nel codice** confrontando solo lettere e cifre (senza comandi, accenti, legature fi/fl/ff che pdf.js perde): prima vicino alla riga di SyncTeX, poi nel frame, poi nel preambolo. Prima bastava la riga di SyncTeX, e i titoli dei blocchi aprivano il corpo, le colonne il titolo del frame.
- [x] Si modificano anche i testi che nella slide HTML non hanno una casella: paragrafi (anche dalla seconda riga), testo nelle colonne, dopo `\centering`, titolo del teorema `[…]`, termine di `description`, titolo breve `\title[…]`, data con `\today`. Il numero di un `enumerate` sceglie la sua voce.
- [x] Testo che scrive LaTeX (numeri di pagina, «Proof.», titoli di `\newtheorem`): nessun campo, un messaggio che lo dice.
- [x] Il campo di modifica sul PDF copre **tutte le righe** del testo, va a capo, è opaco, con caratteri grandi circa come la slide.
- [x] Prove: ogni testo di un documento con tutti i casi porta al suo tratto del codice; modifiche dal PDF di paragrafo, colonna, termine, teorema, testo centrato, titolo breve.

### Fase C5 — PDF vero in Esporta
- [x] *Aggiunto*: `Compiler.compile` accetta `passes` (2 per il documento intero: indice e totale dei frame dall'.aux) e `job` (`frame` | `documento`): l'app per PC (fase A2) non deve mai scartare un `documento` in coda.
- [x] In «Esporta» si aggiunge **«PDF compilato»** (documento intero) quando c'è un compilatore; la stampa HTML resta per chi non ce l'ha.
- [ ] Gli altri editor (TikZ, MathTeX, TableTeX) possono usare la stessa interfaccia per un'anteprima «PDF» della figura, della formula o della tabella (facoltativo, decisione 7). *Rinviato: per la decisione 7 per ora solo Beamer.*

---

## 3. Strada A — App per PC (Electron)

```text
desktop/
├── package.json            # electron, electron-builder; versione dell'app (il «guscio»)
├── main.js                 # finestra, menu, controllo degli aggiornamenti
├── preload.js              # contextBridge: window.tavoloDesktop = {compile, info, …}
├── compile.js              # trova pdflatex, compila in una cartella temporanea
├── update.js               # aggiornamento dei contenuti firmati
├── keys/public.ed25519     # chiave pubblica per verificare i contenuti (la privata è un secret di GitHub)
└── tests/                  # Playwright con _electron.launch
.github/workflows/desktop.yml   # costruzione e pubblicazione per macOS e Windows
```

L'app è divisa in due:

- il **guscio** (Electron + `preload.js` + `compile.js`): cambia di rado, si installa una volta;
- i **contenuti** (i file statici di Tavolo Studio, gli stessi di GitHub Pages): cambiano spesso, si aggiornano da soli, **firmati con una chiave tua** (gratis). Per macOS sono dati, non programmi: niente firma Apple.

### Fase A1 — Il guscio
- [x] Finestra Electron che apre i contenuti dalla cartella dell'app (`file://` con un protocollo personalizzato, es. `tavolo://`, così iframe, `postMessage` e `localStorage` funzionano come su un sito: stessa origine per tutti gli editor).
- [x] `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`; il frontend vede solo `window.tavoloDesktop`. Link esterni nel browser di sistema.
- [x] Menu dell'app in italiano (Apri, Esporta, Presenta, Ricarica, Strumenti per sviluppatori).
- [x] Il lavoro salvato (`localStorage` dei quattro editor) resta nella cartella dei dati dell'app, che gli aggiornamenti non toccano.

### Fase A2 — Il ponte di compilazione
- [x] **Trovare pdflatex**: `PATH`, poi i posti soliti — macOS `/Library/TeX/texbin`, `/usr/local/texlive/*/bin/*`, `/opt/homebrew/bin`; Windows `%LOCALAPPDATA%\Programs\MiKTeX\miktex\bin\x64`, `%ProgramFiles%\MiKTeX\miktex\bin\x64`, `C:\texlive\*\bin\windows`. Si può anche scegliere a mano nelle impostazioni.
- [x] `compile({tex, files})`: cartella temporanea, file scritti dentro (nomi controllati: niente `..` né percorsi assoluti), `pdflatex -interaction=nonstopmode -halt-on-error -synctex=1 -no-shell-escape`, variabili `openin_any=p` `openout_any=p`, limite di tempo (es. 60 s) con arresto del processo, risultato `{pdf, synctex, log}`, cartella cancellata.
- [x] **MiKTeX e i pacchetti mancanti**: alla prima compilazione MiKTeX può volerli scaricare (lento, e a volte con una finestra di conferma). L'app lo spiega e propone di attivare «installa i pacchetti mancanti senza chiedere» nella console di MiKTeX; nel log si riconosce il caso e si mostra un messaggio chiaro.
- [x] Una compilazione alla volta per finestra (la successiva aspetta e sostituisce quelle in coda).
- [x] *Scoperto facendo*: **MiKTeX ignora `openin_any`/`openout_any`**. Nega già le scritture fuori dalla cartella e la shell è chiusa (`-no-shell-escape`), ma un documento può **leggere** file fuori dalla cartella di lavoro. Si limita solo con l'impostazione generale di MiKTeX `[Core]AllowUnsafeInputFiles=false` (`initexmf --set-config-value=…`), che vale per tutto il LaTeX del computer: l'app la spiega in «Compilatore LaTeX…» e non la cambia da sola. Con TeX Live e MacTeX le due variabili funzionano.

### Fase A2+ — Cartella di lavoro, come in Visual Studio Code (richiesta prima di A3)
*Decisioni*: file di servizio in `.tavolo/` nascosta; salvataggio automatico; prima solo Beamer; PDF accanto al `.tex` senza chiedere.
- [x] File → «Apri cartella…» (e il pulsante con la cartella nello Studio), «Apri recenti», «Mostra nel Finder», «Chiudi cartella»: una barra laterale con i file della cartella (`.tex`, immagini, CSV, senza cartelle nascoste né `node_modules`); un clic su una presentazione beamer la apre in Beamer. Gli altri `.tex` si vedono ma per ora non si aprono. L'app riapre l'ultima cartella e l'ultimo file all'avvio.
- [x] Il `.tex` si legge e si scrive **sul disco** (da solo, 0,7 s dopo l'ultima modifica; scrittura con file temporaneo e rename; i fine riga `\r\n` restano); il lavoro del browser (`bm-src`) resta da parte e torna chiudendo il file. Se il file cambia fuori da Tavolo si ricarica; se intanto lo si modificava qui, resta la versione di Tavolo e lo si dice. Apri, Nuova ed Esempi lasciano il file com'è e tornano al lavoro del browser.
- [x] Si compila **nella cartella**: `<cartella del .tex>/.tavolo/<nome>/frame` (il frame) e `…/documento` (Esporta); immagini, CSV e `\input` si prendono dalla cartella del `.tex` (`TEXINPUTS`), senza copiarli. Nient'altro cambia nella cartella.
- [x] Il PDF di «Esporta → PDF compilato» va accanto al `.tex` (`nome.pdf`), senza passare dai download.
- [x] Stesse regole di sicurezza della fase A2; in più i percorsi dal frontend si controllano anche contro i link simbolici che portano fuori dalla cartella, e si scrivono solo file `.tex`.
- [x] Senza cartella aperta tutto resta come prima (dati dell'app, cartella temporanea cancellata dopo ogni compilazione).
- [x] Prove: `desktop/tests/test_folder.mjs` (Node, 27, con pdflatex vero) e la sessione A2+ di `test_guscio.mjs` (app vera, 22).
- [x] *Scoperto facendo*: LaTeX cercava i file prima nella cartella del `.tex` e poi in quella di lavoro, quindi compilava il `.tex` del disco invece del testo dell'editor, e avrebbe letto i `main.aux`/`nome.aux` vecchi lasciati da un altro editor. Ora prima viene la cartella di lavoro, e i file di servizio che mancano (`.aux`, `.toc`, `.nav`…) si creano vuoti.
- [ ] *Da verificare con TeX Live/MacTeX* (qui c'è solo MiKTeX): la compilazione in `.tavolo/` con `openin_any=p`. Le prove `test_folder.mjs` lo controllano dove c'è TeX Live (fase A5 sulle macchine di GitHub).

### Fase A3 — Aggiornamento dei contenuti (senza firma Apple)
- [x] La GitHub Action `contenuti.yml`, a ogni tag `web-v*` (decisione 3: tag, non ogni push), impacchetta i file del sito in `tavolo-web-<versione>.tar.gz` (tar.gz invece di zip: Node lo legge da solo, senza librerie; sempre gli stessi byte per gli stessi file) e pubblica accanto `manifest.json` = `{versione, guscio, file, sha256, dimensione, firma ed25519}` (`desktop/pacchetto/contenuti-web.cjs`, con la chiave privata del segreto `TAVOLO_WEB_KEY`; si ferma se il tag non è la versione di `contenuti.json` o se la firma non si verifica con `desktop/chiavi/contenuti.pub`).
- [x] All'avvio, ogni 6 ore e con «Cerca aggiornamenti…» (una sola richiesta a GitHub con il guscio) l'app legge il manifest, **verifica la firma**, scarica l'archivio, controlla dimensione e sha256, lo estrae in `<dati dell'app>/content/<versione>/` (prima in una cartella a parte: percorsi fuori posto e collegamenti rifiutati) e chiede «Ricarica ora» / «Più tardi» (al prossimo avvio). Se qualcosa non torna resta la versione di prima o quella inclusa; quella inclusa vince se è più nuova (app aggiornata). Le versioni vecchie si tolgono. Prova `desktop/tests/test_contenuti.mjs`.
- [x] Le Release `web-v*` si pubblicano con `--latest=false`, così il tasto «Scarica la versione desktop» (`releases/latest`) porta sempre all'app.
- [x] Se una versione dei contenuti chiede un guscio più nuovo non si scarica; l'avviso della versione nuova dell'app arriva dal controllo del guscio (e «Cerca aggiornamenti…» lo dice).
- [ ] Chiave ed25519 creata (`node pacchetto/chiavi.cjs`), `desktop/chiavi/contenuti.pub` nel repository, segreto `TAVOLO_WEB_KEY` su GitHub; prima Release `web-v*` provata con un'app installata. *Gli aggiornamenti dei contenuti funzionano dalle app che hanno la chiave pubblica, cioè dalla prossima versione dell'app.*

### Fase A4 — Costruzione e pubblicazione
- [x] *Prima parte, in locale*: `desktop/electron-builder.config.js` (i contenuti del sito in `resources/content` con la lista di `content.js`; nell'`app.asar` il guscio e solo i file di MathJax, MathLive e dei caratteri che `libs.js` serve), icone in `desktop/pacchetto/` (rifatte da `icons/icon.svg` con `pacchetto/icone.cjs`), `npm run dist:mac` → `.dmg` arm64 con firma ad hoc, `npm run dist:win` → `.exe` NSIS per l'utente (si costruisce anche dal Mac). Prova `tests/test_pacchetto.mjs` sull'app costruita, senza rete.
- [x] *Seconda parte*: `.github/workflows/desktop.yml` — al tag `desktop-v<versione>` (uguale a quella di `desktop/package.json`) costruisce su `macos-latest` e `windows-latest`, prova l'app costruita (`test_pacchetto.mjs`) e pubblica la Release con `.dmg`, `.exe` e `SHA256SUMS.txt`; con «Run workflow» costruisce soltanto (installatori negli Artifacts). Provata con le Release `desktop-v0.1.0` e `desktop-v0.1.1` (dicembre 2026).
- [x] `.github/workflows/desktop.yml`: al tag `desktop-v*`, su macchine GitHub macOS e Windows, `electron-builder` produce `.dmg` (decisione 4: solo Apple Silicon) e `.exe` (NSIS), con la sola firma «ad hoc» gratuita su macOS, e li pubblica nella Release.
- [x] Windows: aggiornamento automatico del guscio con `electron-updater` (funziona anche senza firma). macOS: senza firma Apple l'aggiornamento automatico del guscio non è affidabile → avviso e download manuale (raro).
  *Fatto così*: `desktop/aggiorna.js` sceglie dalle Release l'ultima `desktop-v*` pubblicata (le `web-v*` della fase A3 non contano), all'avvio e ogni 6 ore nell'app costruita e da «Cerca aggiornamenti…». Windows: `electron-updater` dalla cartella dei file di quella Release (`latest.yml` con l'impronta SHA-512, pubblicato dal workflow), poi «Riavvia ora» o installazione all'uscita. Mac (e Windows senza `latest.yml`): avviso con «Apri la pagina». Prova `tests/test_aggiorna.mjs`. Verificata su Windows dalla 0.1.0 alla 0.1.1 (dicembre 2026).
- [x] Pagina «Installazione» nel README: Mac (Privacy e sicurezza → «Apri comunque», una volta), Windows (SmartScreen → «Esegui comunque», una volta), dove scaricare MiKTeX o MacTeX. *Fatta*: con aggiornamenti, dove sono i dati, disinstallare, impronte SHA-256 e «Pubblicare una versione dell'app»; sul sito il tasto porta a `releases/latest` e la pagina dell'EditorTeX spiega la prima apertura.
- [ ] Facoltativo: firma gratuita per progetti open source su Windows (es. SignPath Foundation), per togliere l'avviso di SmartScreen. *Rimandata (dicembre 2026)*: serve la domanda su signpath.org/apply (accettazione a loro discrezione), con autenticazione a due fattori, approvazione a mano di ogni Release su SignPath, la sezione «Code signing policy» nel README e nella pagina dei download (con «Free code signing provided by SignPath.io, certificate by SignPath Foundation», ruoli e privacy); l'editore mostrato sarebbe «SignPath Foundation». Il workflow (azione `signpath/github-action-submit-signing-request`, due giri: l'.exe dell'app prima dell'installatore, poi l'installatore, e `latest.yml` con l'impronta ricalcolata) si scrive dopo l'approvazione, con i nomi del progetto SignPath.

### Fase A5 — Prove
- [ ] Playwright avvia l'app (`_electron.launch`): finestra, quattro editor, `localStorage` che resta tra un avvio e l'altro.
- [ ] Compilazione vera di un esempio (dove c'è `pdflatex`), errore con riga giusta, limite di tempo, nomi di file pericolosi rifiutati.
- [ ] Aggiornamento dei contenuti: zip firmato accettato, zip con firma sbagliata o sha256 diverso rifiutato, ritorno alla versione precedente.

---

## 4. Strada B — Server di compilazione

```text
server/
├── Dockerfile              # TeX Live (schema ridotto + i pacchetti della famiglia Tavolo) + un piccolo server HTTP
├── app.py (o server.js)    # POST /compile, GET /health
├── tests/
└── README.md               # come si mette online, limiti, privacy
.github/workflows/server.yml    # costruisce l'immagine e la mette online
```

### Fase B1 — Il servizio
- [ ] `POST /compile` (multipart: `main.tex` + immagini + CSV, al massimo es. 10 MB in tutto) → `{pdf, synctex, log}` oppure errore con il log. `GET /health` per sapere se c'è.
- [ ] Stesse regole di sicurezza della fase A2 (cartella temporanea, niente shell escape, `openin_any=p`, limite di tempo, nomi controllati), più: utente senza privilegi nel container, niente rete per pdflatex, memoria limitata.
- [ ] **CORS** solo per `https://giozoc.github.io` (e `http://localhost:8000` per le prove).
- [ ] Immagine Docker con TeX Live «basic» + `tlmgr install` dei pacchetti che servono a Tavolo (beamer, pgfplots, tikz-cd, circuitikz, tcolorbox, siunitx, booktabs, babel-italian, metropolis, cm-super…): più piccola dell'immagine completa, quindi avvii più rapidi.

### Fase B2 — Messa online
- [ ] **Google Cloud Run** (decisione 6): si spegne quando non serve, al massimo 1–2 istanze, una compilazione per istanza alla volta, **avviso di spesa** nel progetto Google Cloud (es. 1 €) e tetto alle istanze per non avere sorprese. In alternativa una macchina virtuale gratuita (es. Oracle Cloud «Always Free») con Docker.
- [ ] La GitHub Action costruisce l'immagine e la pubblica a ogni tag `server-v*`.
- [ ] L'indirizzo del server va nella costante del frontend (fase C1).

### Fase B3 — Abusi e privacy
- [ ] Limiti: dimensione, tempo, compilazioni al minuto per indirizzo IP; risposta 429 quando si superano.
- [ ] Facoltativo: verifica «non sono un robot» invisibile (es. Cloudflare Turnstile, gratuito) prima della prima compilazione.
- [ ] Il server **non conserva nulla** (né file né log dei contenuti). Nel frontend, la prima volta: «Per compilare, la presentazione viene inviata al server di Tavolo e cancellata subito dopo».
- [ ] Se il server è spento, lento o ha finito la quota: si resta sull'anteprima HTML, con un messaggio.

### Fase B4 — Prove
- [ ] Prove del servizio nel container (compilazione, errore, limite di tempo, file troppo grandi, nomi pericolosi, CORS).
- [ ] Prova del frontend contro il server locale (`docker run`), e una prova settimanale contro quello online (solo `/health` e un frame piccolo).

---

## 5. Decisioni da prendere (scrivimi le risposte qui)

> **Decise il 05/12/2026**
> 1. Strada **A** (app per PC); l'interfaccia `Compiler` resta pronta per B.
> 2. **pdf.js**: sì — nel guscio per l'app, da jsDelivr con versione fissa e SRI online.
> 3. Aggiornamento dei contenuti **solo con tag `web-v*`**.
> 4. macOS: **solo Apple Silicon** (arm64).
> 5. Codice dell'app in **`desktop/`** in questo repository.
> 6. — (niente server per ora).
> 7. Vista «PDF» **prima solo in Beamer**.
> 8. **Solo il frame corrente** in tempo reale; il documento intero solo in «Esporta».

1. **Quale strada**: solo **A** (app per PC), solo **B** (server), o **A poi B**? *Proposta: A; l'interfaccia `Compiler` resta pronta per B.*
2. **pdf.js** per disegnare il PDF: nell'app si include nei file del guscio; nella versione online da jsDelivr, con versione fissa e SRI come MathJax (un CDN nuovo). *Proposta: sì.*
3. **Aggiornamento dei contenuti dell'app**: a ogni push su `main` o solo con un tag `web-v*`? *Proposta: tag, così decidi tu quando esce.*
4. **macOS**: app universale (Intel + Apple Silicon) o solo Apple Silicon? *Proposta: universale (più pesante, ma va su tutti i Mac).*
5. **Dove sta il codice dell'app**: cartella `desktop/` in questo repository o un repository a parte? *Proposta: `desktop/` qui, così contenuti e guscio vanno insieme.*
6. **Server** (solo strada B): Cloud Run o macchina virtuale gratuita? Nome e indirizzo.
7. **Altri editor**: anche TikZ, MathTeX e TableTeX con la vista «PDF», o per ora solo Beamer? *Proposta: prima Beamer.*
8. **Compilazione**: solo il frame corrente in tempo reale (proposta) e il documento intero solo in «Esporta», o anche il documento intero in sottofondo?

---

## 6. Costi, tempi, rischi

| | A. App per PC | B. Server |
|---|---|---|
| Costi | zero (niente account Apple; GitHub Actions e Releases gratuite per i repository pubblici) | quasi zero con poco uso; da sorvegliare con avvisi di spesa |
| Chi può compilare | chi installa l'app e ha LaTeX | chiunque usi la versione online |
| Privacy | i documenti restano sul computer | i documenti passano dal server (non conservati) |
| Velocità | solo pdfLaTeX locale (≈ 0,5–2 s per frame) | rete + pdfLaTeX + eventuale avvio a freddo (prima compilazione lenta) |
| Manutenzione | quasi nessuna; aggiornare Electron ogni tanto | aggiornare l'immagine, sorvegliare abusi e quota |
| Prima installazione | Mac: «Apri comunque» una volta; Windows: SmartScreen una volta | nessuna |

Rischi e attenzioni:

- **MiKTeX** che scarica pacchetti alla prima compilazione (minuti, e a volte una finestra di conferma): va spiegato all'utente e riconosciuto nel log.
- **SyncTeX lavora per righe**: preciso quando ogni voce o titolo sta su una riga sua; con più elementi sulla stessa riga serve il confronto con il testo di pdf.js.
- **Ricompilare a ogni modifica**: ritardo dopo l'ultima battitura, una compilazione alla volta, cache per testo; l'anteprima HTML resta per il lavoro istantaneo.
- **Sicurezza di TeX**: niente shell escape, `openin_any`/`openout_any` paranoici, limite di tempo, cartella temporanea; sul server anche utente senza privilegi e niente rete.
- **Le offerte gratuite cambiano** (Cloud Run, macchine virtuali): verificarle prima della fase B2.
- **Aggiornare Electron** periodicamente (sicurezza del Chromium incluso): una versione nuova del guscio ogni tanto, che su Mac si scarica a mano.
