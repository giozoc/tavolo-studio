/* ============ LE ICONE DELL'APP: dal disegno di icons/icon.svg ============
   Si lancia con Electron (che sa disegnare l'SVG senza altri programmi): cd desktop && npx electron pacchetto/icone.cjs
   Scrive in pacchetto/ (la cartella delle risorse di electron-builder, electron-builder.config.js):
   - icon-mac.png  1024×1024, nella forma delle app di macOS: il quadrato arrotondato con il margine e l'ombra della
     griglia di Apple (824 px su 1024); electron-builder ne fa l'.icns
   - icon-win.png  1024×1024, il quadrato arrotondato quasi a tutto campo; electron-builder ne fa l'.ico
   Si rifà solo quando cambia il disegno: i due PNG stanno nel repository. */
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, '..', '..', 'icons', 'icon.svg');
/* il disegno senza lo sfondo quadrato (il primo <rect> a tutto campo): lo sfondo lo mette la forma di ogni sistema */
const art = fs.readFileSync(SRC, 'utf8').replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '')
  .replace(/<!--[\s\S]*?-->/g, '').replace(/<rect width="512" height="512"[^>]*\/>/, '');
const BLUE = '#2453c4';

/* x, y, lato, raggio della forma su 1024; ombra sì o no */
function svg({ x, s, r, shadow }){
  const k = s / 512;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs><filter id="o" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#000" flood-opacity=".28"/></filter></defs>
  <rect x="${x}" y="${x}" width="${s}" height="${s}" rx="${r}" fill="${BLUE}"${shadow ? ' filter="url(#o)"' : ''}/>
  <g transform="translate(${x} ${x}) scale(${k})">${art}</g>
</svg>`;
}
const OUT = [
  ['icon-mac.png', svg({ x: 100, s: 824, r: 185, shadow: true })],
  ['icon-win.png', svg({ x: 24, s: 976, r: 176, shadow: false })],
];

app.whenReady().then(async () => {
  /* una sola finestra per tutte: una seconda finestra fuori schermo, dopo aver chiuso la prima, non carica */
  const win = new BrowserWindow({ show: false, width: 1024, height: 1024, useContentSize: true, frame: false, transparent: true,
    webPreferences: { offscreen: true, zoomFactor: 1 } });
  for (const [name, code] of OUT){
    const tmp = path.join(require('os').tmpdir(), `tavolo-${name}.html`);
    fs.writeFileSync(tmp, `<!doctype html><style>html,body{margin:0;background:transparent;overflow:hidden}svg{display:block}</style>${code}`);
    await win.loadFile(tmp);
    fs.rmSync(tmp, { force: true });
    await new Promise(r => setTimeout(r, 300));
    let img = await win.webContents.capturePage({ x: 0, y: 0, width: 1024, height: 1024 });
    const sz = img.getSize();
    if (sz.width !== 1024) img = img.resize({ width: 1024, height: 1024, quality: 'best' });
    fs.writeFileSync(path.join(__dirname, name), img.toPNG());
    console.log(name, img.getSize());
  }
  win.destroy();
  app.quit();
});
