/* L'archivio firmato dei contenuti per la Release web-v<versione> (workflow contenuti.yml, fase A3):
     TAVOLO_WEB_KEY=<chiave privata PEM> node pacchetto/contenuti-web.cjs <cartella di uscita> [tag]
   Scrive tavolo-web-<versione>.tar.gz e manifest.json. Si ferma se il tag non è web-v<versione di contenuti.json>,
   se manca la chiave o se la firma non si verifica con chiavi/contenuti.pub (la chiave del segreto non è quella giusta). */
const fs = require('fs');
const path = require('path');
const contenuti = require('../contenuti');

const fail = m => { console.error('::error::' + m); process.exit(1); };
const [out, tag] = process.argv.slice(2);
if (!out) fail('Uso: node pacchetto/contenuti-web.cjs <cartella di uscita> [tag]');
const root = path.resolve(__dirname, '..', '..');
const i = contenuti.info(root);
if (!i) fail('contenuti.json manca o non ha «versione» e «guscio» nella forma 1.2.3');
if (tag && tag !== 'web-v' + i.versione) fail(`Il tag ${tag} non corrisponde alla versione di contenuti.json (${i.versione}): cambia la versione o il tag`);
const priv = process.env.TAVOLO_WEB_KEY;
if (!priv) fail('Manca la chiave privata (segreto TAVOLO_WEB_KEY)');
const pub = contenuti.publicKey();
if (!pub) fail('Manca desktop/chiavi/contenuti.pub');

let r;
try { r = contenuti.build(root, priv); } catch (e) { fail(String(e && e.message || e)); }
if (!contenuti.verify(r.manifest, pub)) fail('La firma non si verifica con desktop/chiavi/contenuti.pub: il segreto TAVOLO_WEB_KEY non è la chiave giusta');
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, r.manifest.file), r.archive);
fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(r.manifest, null, 2) + '\n');
console.log(`${r.manifest.file}: ${contenuti.files(root).length} file, ${(r.archive.length / 1048576).toFixed(1)} MB, sha256 ${r.manifest.sha256}`);
