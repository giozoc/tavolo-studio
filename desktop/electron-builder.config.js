/* ============ GLI INSTALLATORI (PIANO-COMPILAZIONE.md, fase A4): electron-builder ============
   cd desktop && npm run dist:mac   → dist/Tavolo-Studio-<versione>-mac-arm64.dmg       (decisione 4: solo Apple Silicon)
   cd desktop && npm run dist:win   → dist/Tavolo-Studio-<versione>-windows-x64.exe     (NSIS, per l'utente, senza admin)
   - L'app: i file del guscio (main.js e i suoi moduli) e le librerie che libs.js serve al posto dei CDN, dentro app.asar.
     Delle librerie solo quello che gli editor caricano: MathJax tex-svg.js con i suoi componenti, i caratteri SVG di
     MathJax, MathLive con i suoi caratteri, i .woff2 dei caratteri dell'interfaccia (le copie cjs/mjs/chtml no).
   - I contenuti: i file del sito in resources/content (content.root nell'app costruita), con la stessa lista che
     content.js serve (ENTRIES, senza tests, docs, README); le licenze delle librerie in vendor/ restano, come la
     licenza dell'app (resources/LICENSE.txt).
   - Firma: nessun account Apple né certificato. macOS: firma «ad hoc» gratuita (identity "-"), senza notarizzazione:
     la prima volta Privacy e sicurezza → «Apri comunque». Windows: nessuna firma, SmartScreen → «Esegui comunque».
   - Aggiornamento del guscio (fase A4): su Windows electron-updater con latest.yml; su macOS un avviso (aggiorna.js).
   - Le icone sono in pacchetto/ (pacchetto/icone.cjs le rifà da icons/icon.svg). */
const content = require('./content');

/* le voci di ENTRIES sono file (index.html) o cartelle (css, apps…); le esclusioni ripetono SKIP di content.js, tranne
   le licenze: nel pacchetto ci devono essere anche se tavolo:// non le serve */
const CONTENT = [
  ...content.ENTRIES.map(e => /\.\w+$/.test(e) ? e : `${e}/**/*`),
  /* la versione dei contenuti inclusi (contenuti.js): uno scaricato più nuovo prende il loro posto */
  'contenuti.json',
  '!**/tests/**', '!**/docs/**', '!**/node_modules/**', '!**/.*', '!**/*.md',
];

module.exports = {
  appId: 'io.github.giozoc.tavolostudio',
  productName: 'Tavolo Studio',
  copyright: 'Tavolo Studio · licenza GPL-3.0',
  directories: { output: 'dist', buildResources: 'pacchetto' },
  /* i file dell'app: il guscio e le librerie (le dipendenze di package.json, che electron-builder aggiunge da solo) */
  files: [
    /* tutti i moduli del guscio (main.js e quelli che richiede): un modulo nuovo non può restare fuori */
    'package.json', '*.js', '!electron-builder.config.js',
    /* la chiave pubblica dei contenuti (contenuti.js): senza, l'app non scarica pagine nuove */
    'chiavi/contenuti.pub',
    '!node_modules/**/*.{map,ts,md,markdown}', '!node_modules/**/{test,tests,docs,examples,ts,tsconfig}/**',
    '!node_modules/mathjax/{tex-chtml,tex-chtml-nofont,tex-mml-chtml,tex-mml-chtml-nofont,tex-mml-svg,tex-mml-svg-nofont,tex-svg-nofont,mml-chtml,mml-chtml-nofont,mml-svg,mml-svg-nofont}.js',
    '!node_modules/@mathjax/mathjax-newcm-font/{cjs,mjs,chtml,tsconfig}/**', '!node_modules/@mathjax/mathjax-newcm-font/{chtml,tex-mml-chtml-mathjax-newcm,tex-mml-svg-mathjax-newcm}.js',
    '!node_modules/mathlive/{*.mjs,mathlive.js,types,sounds}', '!node_modules/mathlive/**/*.d.ts',
    '!node_modules/@fontsource/*/files/*.woff', '!node_modules/@fontsource/*/{*.scss,scss,unicode.json}',
  ],
  extraResources: [
    { from: '..', to: 'content', filter: CONTENT },
    { from: '../LICENSE', to: 'LICENSE.txt' },
  ],
  asar: true,
  /* niente lingue di Chromium che l'app non usa: restano italiano e inglese */
  electronLanguages: ['it', 'en', 'en-US', 'en_GB'],

  mac: {
    target: [{ target: 'dmg', arch: ['arm64'] }],
    icon: 'pacchetto/icon-mac.png',
    category: 'public.app-category.education',
    identity: '-',               /* firma ad hoc: gratuita, senza account Apple */
    hardenedRuntime: false,      /* serve solo con la notarizzazione */
    gatekeeperAssess: false,
    darkModeSupport: true,
    artifactName: 'Tavolo-Studio-${version}-mac-${arch}.${ext}',
  },
  dmg: {
    title: 'Tavolo Studio ${version}',
    contents: [{ x: 150, y: 190, type: 'file' }, { x: 390, y: 190, type: 'link', path: '/Applications' }],
    window: { width: 540, height: 380 },
  },

  win: {
    target: [{ target: 'nsis', arch: ['x64'] }],
    icon: 'pacchetto/icon-win.png',
    artifactName: 'Tavolo-Studio-${version}-windows-${arch}.${ext}',
  },
  nsis: {
    oneClick: false,                          /* l'installatore con le pagine, non il clic unico */
    perMachine: false,                        /* per l'utente: niente permessi di amministratore */
    allowToChangeInstallationDirectory: true,
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
    shortcutName: 'Tavolo Studio',
    installerLanguages: ['it_IT'],
    language: '1040',                         /* italiano */
    deleteAppDataOnUninstall: false,          /* il lavoro salvato e le impostazioni restano */
  },

  /* la pubblicazione nella Release la fa la GitHub Action (fase A4), non questo comando (--publish never in package.json).
     Il provider serve a scrivere latest.yml (la versione e l'impronta SHA-512 dell'.exe, che electron-updater controlla)
     e resources/app-update.yml; la Release da cui aggiornare la sceglie l'app (aggiorna.js: l'ultima desktop-v*) */
  publish: { provider: 'github', owner: 'giozoc', repo: 'tavolo-studio', releaseType: 'release' },
};
