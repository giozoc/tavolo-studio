/* La coppia di chiavi ed25519 dei contenuti (contenuti.js, fase A3). Si fa una volta sola, a mano:
     node pacchetto/chiavi.cjs <file della chiave privata, fuori dal repository>
   - la chiave privata va in quel file (solo per te) e poi nel segreto TAVOLO_WEB_KEY del repository su GitHub
     (Settings → Secrets and variables → Actions); dopo si può cancellare il file, o tenerlo in un posto sicuro
   - la chiave pubblica va in chiavi/contenuti.pub, che si mette nel repository: l'app accetta solo i contenuti firmati
     con la privata corrispondente.
   Se chiavi/contenuti.pub c'è già, si ferma: con una chiave nuova le app già installate non accettano più i contenuti
   firmati con la nuova finché non ricevono un guscio che la contiene. Per sostituirla davvero: --sostituisci. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const args = process.argv.slice(2);
const replace = args.includes('--sostituisci');
const out = args.find(a => !a.startsWith('--'));
const repo = path.resolve(__dirname, '..', '..');
const pub = path.join(__dirname, '..', 'chiavi', 'contenuti.pub');
const fail = m => { console.error(m); process.exit(1); };

if (!out) fail('Uso: node pacchetto/chiavi.cjs <file della chiave privata, fuori dal repository> [--sostituisci]');
const priv = path.resolve(out);
if (priv === repo || priv.startsWith(repo + path.sep)) fail('La chiave privata non va dentro il repository: scegli un file fuori (per esempio nella cartella Documenti).');
if (fs.existsSync(priv)) fail('Il file c\'è già: ' + priv + '\nScegli un altro nome (non sovrascrivo una chiave).');
if (fs.existsSync(pub) && !replace) fail('chiavi/contenuti.pub c\'è già. Con una chiave nuova le app installate rifiutano i contenuti firmati con lei\nfinché non hanno un guscio nuovo. Se è proprio quello che vuoi, ripeti con --sostituisci.');

const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
fs.writeFileSync(priv, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600, flag: 'wx' });
fs.mkdirSync(path.dirname(pub), { recursive: true });
fs.writeFileSync(pub, publicKey.export({ type: 'spki', format: 'pem' }));
console.log('Chiave privata: ' + priv + '  (copiala nel segreto TAVOLO_WEB_KEY su GitHub, tutto il testo dalle righe -----BEGIN a -----END)');
console.log('Chiave pubblica: ' + pub + '  (va nel commit)');
