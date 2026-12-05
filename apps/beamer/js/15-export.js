/* ============ FILE ACCANTO AL .TEX, ESPORTAZIONE E STAMPA ============
   - Apri: un .tex, anche insieme alle sue immagini e ai suoi file di dati (CSV per pgfplots), da «Apri» o trascinando
     tutto nella finestra. Immagini e dati si ricordano nel browser (bm-files, bm-data) e si vedono nella slide.
   - Esporta: il .tex intero; un .zip con il .tex, i CSV che le figure usano (anche quelli di Tavolo TikZ, tz-data) e
     le immagini caricate; la slide corrente in SVG o PNG; la stampa, una slide per pagina.
     È un'anteprima: il PDF vero si ottiene compilando il .tex (pdflatex).
   Lo .zip si scrive qui, senza librerie: file memorizzati senza compressione, con il loro CRC-32. */
const Files = (()=>{
  const IMG = /\.(png|jpe?g|gif|svg|webp)$/i, DATA = /\.(csv|dat|tsv|txt|data|tab)$/i, PDF = /\.pdf$/i;
  const LIMIT = 3.5e6;   /* oltre, il browser potrebbe non ricordarli */
  const read = k => { try { return JSON.parse(store.get(k)||'{}')||{}; } catch(e){ return {}; } };
  const base = n => String(n).trim().replace(/^.*[\\/]/,'');
  let files=read('bm-files'), data=read('bm-data');
  function save(){
    const size=JSON.stringify(files).length+JSON.stringify(data).length;
    if (size>LIMIT) toast('File molto grandi: potrebbero non essere ricordati alla prossima apertura', 3200);
    try { localStorage.setItem('bm-files', JSON.stringify(files)); localStorage.setItem('bm-data', JSON.stringify(data)); } catch(e){}
  }
  /* l'immagine di \includegraphics{nome}: come graphicx, anche senza estensione */
  function image(name){
    const b=base(name); if (!b) return null;
    const keys=Object.keys(files);
    const k = keys.find(x=>x===b) || keys.find(x=>x.toLowerCase()===b.toLowerCase()) || keys.find(x=>x.replace(/\.[^.]+$/,'').toLowerCase()===b.replace(/\.[^.]+$/,'').toLowerCase());
    return k ? {name:k, url:files[k]} : null;
  }
  /* i dati per l'interprete di TikZ: quelli aperti con il .tex e quelli di Tavolo TikZ */
  function allData(){ let tz={}; try { tz=JSON.parse(store.get('tz-data')||'{}')||{}; } catch(e){} return {...tz, ...data}; }
  const readAs = (f, how) => new Promise((res, rej)=>{ const r=new FileReader(); r.onload=()=>res(r.result); r.onerror=rej; how==='url' ? r.readAsDataURL(f) : r.readAsText(f); });
  /* più file insieme: il .tex si apre, immagini e dati si conservano */
  async function open(list){
    list=[...list]; let tex=null, ni=0, nd=0, skipped=[];
    for (const f of list){
      if (/\.(tex|ltx)$/i.test(f.name) && !tex){ tex={name:f.name, text:String(await readAs(f,'text'))}; continue; }
      if (IMG.test(f.name)){ files[f.name]=String(await readAs(f,'url')); ni++; continue; }
      if (PDF.test(f.name)){ skipped.push(f.name); continue; }
      if (DATA.test(f.name)){ data[f.name]=String(await readAs(f,'text')); nd++; continue; }
      if (/\.txt$/i.test(f.name) && !tex){ tex={name:f.name, text:String(await readAs(f,'text'))}; continue; }
      skipped.push(f.name);
    }
    if (ni||nd) save();
    if (tex) loadText(tex.text, tex.name);
    else if (ni||nd){ Render.draw(); Frames.render(); }
    const parts=[]; if (ni) parts.push(`${ni} ${ni===1?'immagine':'immagini'}`); if (nd) parts.push(`${nd} ${nd===1?'file di dati':'file di dati'}`);
    if (parts.length) toast((tex?'Aperto '+tex.name+' con ':'Aggiunti ')+parts.join(' e ')+(skipped.length?` · non usati: ${skipped.join(', ')} (le immagini PDF non si vedono nell'anteprima)`:''), 3600);
    else if (!tex) toast('Serve un file .tex, oppure immagini e file di dati da mettere accanto');
  }
  function remove(name){ delete files[name]; delete data[name]; save(); Render.draw(); }
  return {open, image, allData, remove, list:()=>({files:{...files}, data:{...data}})};
})();

/* ---------- .zip senza compressione ---------- */
const Zip = (()=>{
  const T=new Uint32Array(256); for (let n=0;n<256;n++){ let c=n; for (let k=0;k<8;k++) c = c&1 ? 0xEDB88320^(c>>>1) : c>>>1; T[n]=c>>>0; }
  const crc = b => { let c=0xFFFFFFFF; for (let i=0;i<b.length;i++) c=T[(c^b[i])&255]^(c>>>8); return (c^0xFFFFFFFF)>>>0; };
  const enc=new TextEncoder();
  const bytes = x => typeof x==='string' ? enc.encode(x) : x;
  function fromDataURL(u){ const b64=u.slice(u.indexOf(',')+1); const s=atob(b64); const a=new Uint8Array(s.length); for (let i=0;i<s.length;i++) a[i]=s.charCodeAt(i); return a; }
  /* entries: [{name, data: stringa o Uint8Array}] → Blob application/zip */
  function make(entries){
    const parts=[], central=[]; let off=0;
    const d=new Date(); const time=(d.getHours()<<11)|(d.getMinutes()<<5)|(d.getSeconds()>>1), date=((d.getFullYear()-1980)<<9)|((d.getMonth()+1)<<5)|d.getDate();
    for (const e of entries){
      const name=enc.encode(e.name), data=bytes(e.data), c=crc(data);
      const h=new DataView(new ArrayBuffer(30));
      h.setUint32(0,0x04034b50,true); h.setUint16(4,20,true); h.setUint16(6,0x0800,true); h.setUint16(8,0,true); h.setUint16(10,time,true); h.setUint16(12,date,true);
      h.setUint32(14,c,true); h.setUint32(18,data.length,true); h.setUint32(22,data.length,true); h.setUint16(26,name.length,true); h.setUint16(28,0,true);
      parts.push(new Uint8Array(h.buffer), name, data);
      const cd=new DataView(new ArrayBuffer(46));
      cd.setUint32(0,0x02014b50,true); cd.setUint16(4,20,true); cd.setUint16(6,20,true); cd.setUint16(8,0x0800,true); cd.setUint16(10,0,true); cd.setUint16(12,time,true); cd.setUint16(14,date,true);
      cd.setUint32(16,c,true); cd.setUint32(20,data.length,true); cd.setUint32(24,data.length,true); cd.setUint16(28,name.length,true); cd.setUint32(42,off,true);
      central.push(new Uint8Array(cd.buffer), name);
      off+=30+name.length+data.length;
    }
    const csize=central.reduce((a,x)=>a+x.length,0);
    const end=new DataView(new ArrayBuffer(22));
    end.setUint32(0,0x06054b50,true); end.setUint16(8,entries.length,true); end.setUint16(10,entries.length,true); end.setUint32(12,csize,true); end.setUint32(16,off,true);
    return new Blob([...parts, ...central, new Uint8Array(end.buffer)], {type:'application/zip'});
  }
  return {make, crc, fromDataURL};
})();

const Export = (()=>{
  const name = () => ((typeof Cartella!=='undefined' && Cartella.name()) || store.get('bm-name')||'presentazione.tex').replace(/\.(txt|ltx)$/i,'.tex');
  const stem = () => name().replace(/\.tex$/i,'');
  /* i file che servono al .tex: i CSV citati dalle figure e le immagini di \includegraphics */
  function needed(doc){
    const src=doc.src, out={data:[], images:[], missing:[]};
    const D=Files.allData();
    const refs=new Set();
    for (const m of src.matchAll(/\\addplot[^;]*?table\s*(?:\[[^\]]*\])?\s*\{([^}]+)\}/g)) refs.add(m[1].trim());
    for (const m of src.matchAll(/\\pgfplotstableread\s*(?:\[[^\]]*\])?\s*\{([^}]+)\}/g)) refs.add(m[1].trim());
    for (const r of refs){ const b=r.replace(/^.*[\\/]/,''); const k=Object.keys(D).find(x=>x===b || x.toLowerCase()===b.toLowerCase()); if (k) out.data.push({name:r, text:D[k]}); else if (/\.[a-z]+$/i.test(r)) out.missing.push(r); }
    for (const m of src.matchAll(/\\includegraphics\s*(?:<[^>]*>)?\s*(?:\[[^\]]*\])?\s*\{([^}]+)\}/g)){ const im=Files.image(m[1]); if (im){ if (!out.images.some(x=>x.name===im.name)) out.images.push({name:/\.[a-z]+$/i.test(m[1].trim()) ? m[1].trim() : im.name, url:im.url}); } else out.missing.push(m[1].trim()); }
    return out;
  }
  function zip(){
    const n=needed(St.doc);
    const entries=[{name:name(), data:St.src}, ...n.data.map(d=>({name:d.name, data:d.text})), ...n.images.map(i=>({name:i.name, data:Zip.fromDataURL(i.url)}))];
    return {blob:Zip.make(entries), entries, missing:n.missing};
  }
  /* ---------- la slide corrente come SVG (HTML in un foreignObject, con lo stile della slide) e PNG ---------- */
  function slideCSS(){
    let css='';
    for (const sh of document.styleSheets){ let rules; try { rules=sh.cssRules; } catch(e){ continue; } for (const r of rules) if (r.selectorText && /\.slide|\.tikz-ph|\.m-wait/.test(r.selectorText)) css+=r.cssText+'\n'; }
    const root=getComputedStyle(document.documentElement);
    const vars=['--f-slide','--f-code','--paper','--sel'].map(v=>`${v}:${root.getPropertyValue(v)}`).join(';');
    return `:root{${vars}} ${css}`;
  }
  function svg(){
    const el=$('slide'); const w=el.offsetWidth, h=el.offsetHeight;
    const clone=el.cloneNode(true); clone.style.transform='none'; clone.style.margin='0'; clone.removeAttribute('id');
    clone.querySelectorAll('.bobj.on,.esel').forEach(x=>x.classList.remove('on','esel'));
    const html=new XMLSerializer().serializeToString(clone);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><foreignObject x="0" y="0" width="${w}" height="${h}"><div xmlns="http://www.w3.org/1999/xhtml"><style>${slideCSS().replace(/<\/style/gi,'')}</style>${html}</div></foreignObject></svg>`;
  }
  function png(scale=2){
    const s=svg(); const el=$('slide'); const w=el.offsetWidth, h=el.offsetHeight;
    return new Promise((res, rej)=>{
      const img=new Image();
      img.onload=()=>{ const c=document.createElement('canvas'); c.width=w*scale; c.height=h*scale; const g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,c.width,c.height); g.drawImage(img,0,0,c.width,c.height); try { c.toBlob(b=>b?res(b):rej(new Error('PNG non disponibile')), 'image/png'); } catch(e){ rej(e); } };
      img.onerror=()=>rej(new Error('immagine non disegnata'));
      img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(s);
    });
  }
  /* ---------- stampa: una slide per pagina, tutti i passi visibili (come un handout) ---------- */
  function preparePrint(){
    const doc=St.doc; const box=$('print'); box.innerHTML='';
    const [w,h]=Render.size(doc);
    for (let i=0;i<doc.frames.length;i++){ const pg=document.createElement('div'); pg.className='print-page'; const el=document.createElement('div'); pg.appendChild(el); box.appendChild(pg); Render.paint(el, doc, i, {thumb:true}); }
    let st=$('print-size'); if (!st){ st=document.createElement('style'); st.id='print-size'; document.head.appendChild(st); }
    st.textContent=`@page{size:${w}px ${h}px;margin:0} @media print{.print-page{width:${w}px;height:${h}px}}`;
    return doc.frames.length;
  }
  function print(){ if (!St.doc.frames.length){ toast('Niente da stampare'); return; } preparePrint(); setTimeout(()=>window.print(), 50); }
  window.addEventListener('afterprint', ()=>{ $('print').innerHTML=''; });

  function dialog(){
    if (!St.src.trim()){ toast('Niente da esportare'); return; }
    const n=needed(St.doc); const L=Files.list();
    const inZip=[name(), ...n.data.map(d=>d.name), ...n.images.map(i=>i.name)];
    /* con un compilatore (l'app per PC, 17-compile.js) c'è anche il PDF vero del documento intero */
    const pdf = typeof Compiler!=='undefined' && !!Compiler.kind();
    modal('Esporta', `
      <p>${pdf ? 'Il PDF vero si compila qui con pdfLaTeX; le altre voci sono come sempre.' : 'Quello che vedi qui è un\'anteprima: il PDF vero si ottiene compilando il .tex (per esempio con pdflatex).'}</p>
      <div class="exlist">
        ${pdf ? `<button class="ex" id="ex-pdf"><b>PDF compilato</b><span>Il documento intero compilato con pdfLaTeX, in due passaggi (indice e numeri dei frame).</span><code>${esc(stem())}.pdf</code></button>` : ''}
        <button class="ex" id="ex-tex"><b>Il .tex</b><span>La presentazione intera, così com'è nel codice.</span><code>${esc(name())}</code></button>
        <button class="ex" id="ex-zip"><b>Un .zip con i file</b><span>Il .tex con i dati delle figure e le immagini caricate: ${inZip.length} ${inZip.length===1?'file':'file'}.</span><code>${esc(inZip.join(', '))}</code></button>
        <button class="ex" id="ex-svg"><b>Questa slide in SVG</b><span>Frame ${St.cur+1}${St.step!=='all'?', passo '+St.step:''}, com'è nell'anteprima.</span><code>${esc(stem())}-${St.cur+1}.svg</code></button>
        <button class="ex" id="ex-png"><b>Questa slide in PNG</b><span>Due volte la dimensione dell'anteprima.</span><code>${esc(stem())}-${St.cur+1}.png</code></button>
        <button class="ex" id="ex-print"><b>Stampa</b><span>Una slide per pagina, con tutti i passi visibili (si può salvare come PDF dal browser).</span><code>${St.doc.frames.length} pagine</code></button>
      </div>
      ${n.missing.length?`<p class="warn">Non caricati (aprili insieme al .tex o trascinali nella finestra): ${esc([...new Set(n.missing)].join(', '))}</p>`:''}
      ${Object.keys(L.files).length+Object.keys(L.data).length ? `<p>File accanto al .tex in questo browser: ${Object.keys({...L.files, ...L.data}).map(k=>`<span class="fchip">${esc(k)} <button class="linkbtn" data-rm="${esc(k)}" aria-label="Togli ${esc(k)}">togli</button></span>`).join(' ')}</p>` : ''}`);
    if (pdf) $('ex-pdf').onclick=()=>{ closeModal(); PdfExport.run(); };
    $('ex-tex').onclick=()=>{ download(name(), St.src, 'application/x-tex'); Clean.mark(); closeModal(); toast('Scaricato '+name()); };
    $('ex-zip').onclick=()=>{ const z=zip(); download(stem()+'.zip', z.blob, 'application/zip'); Clean.mark(); closeModal(); toast(`Scaricato ${stem()}.zip · ${z.entries.length} file`); };
    $('ex-svg').onclick=()=>{ download(`${stem()}-${St.cur+1}.svg`, svg(), 'image/svg+xml'); closeModal(); };
    $('ex-png').onclick=()=>{ png().then(b=>{ download(`${stem()}-${St.cur+1}.png`, b, 'image/png'); closeModal(); }, ()=>toast('Il browser non permette il PNG: usa l\'SVG')); };
    $('ex-print').onclick=()=>{ closeModal(); print(); };
    $('m-b').querySelectorAll('[data-rm]').forEach(b=>b.onclick=()=>{ Files.remove(b.dataset.rm); dialog(); });
  }
  $('b-export').onclick=dialog;
  return {dialog, needed, zip, svg, png, preparePrint, print, name, stem};
})();
