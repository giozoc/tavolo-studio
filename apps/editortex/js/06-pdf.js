/* ============ IL PDF A DESTRA (PIANO-EDITORTEX.md, fase E2) ============
   pdf.js 6.5.438 da vendor/ (gli stessi byte della versione sul CDN che usa Beamer: si controllano con la stessa SRI).
   È solo un modulo ES: si legge con fetch + integrity e si importa da un indirizzo blob:, come in Beamer.
   - tutte le pagine, una sotto l'altra; si disegnano solo quelle vicine a ciò che si vede (IntersectionObserver)
   - zoom: «Larghezza» (la pagina riempie il pannello) o una percentuale; Cmd/Ctrl+rotella; si ricorda (et-zoom)
   - la pagina corrente in alto («3 / 12»)
   - dopo una ricompilazione si resta nello stesso punto: stessa pagina, stessa frazione della pagina. Il PDF vecchio
     resta finché il nuovo non è disegnato. */
const Pdf = (() => {
  const V = '6.5.438', BASE = `vendor/pdfjs-dist-${V}/`;
  const SRI = { lib: 'sha384-6MTG6VynDVMfHzijur0VKc9BdrA6HaXHZd+pK6iGWh2acDj3CibR0CRwHizMoy1N',
                worker: 'sha384-/+r9qqXFj/8aZJ0d2yiuf6sqAR9T1UyN6NdZoI8cMvzccicdUNx62wDS8JsPedce' };
  let libP = null;
  /* pdf.js 6: si chiude il loadingTask (il documento non ha più destroy) */
  const drop = d => { try { d && d.loadingTask && d.loadingTask.destroy(); } catch (e) {} };
  async function blobURL(u, sri){
    const r = await fetch(u, { integrity: sri });
    if (!r.ok) throw new Error('pdf.js: ' + r.status);
    return URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: 'text/javascript' }));
  }
  function lib(){
    if (!libP) libP = (async () => {
      const [l, w] = await Promise.all([blobURL(BASE + 'pdf.min.mjs', SRI.lib), blobURL(BASE + 'pdf.worker.min.mjs', SRI.worker)]);
      const m = await import(l);
      m.GlobalWorkerOptions.workerSrc = w;
      return m;
    })().catch(e => { libP = null; throw e; });
    return libP;
  }

  const box = $('pdf');
  const ZOOMS = [0.5, 0.67, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3];
  let zoom = store.get('zoom') || 'fit';      /* 'fit' o un numero (1 = 100%) */
  if (zoom !== 'fit'){ zoom = +zoom; if (!(zoom >= 0.25 && zoom <= 4)) zoom = 'fit'; }
  let doc = null, pages = null, sizes = [], obs = null, gen = 0, shown = null;

  const scaleFor = w => zoom === 'fit' ? Math.max(0.25, (box.clientWidth - 32) / w) : zoom;

  /* dove si è: la pagina in alto e quanto ne è già passato */
  function where(){
    if (!pages) return null;
    const top = box.scrollTop;
    for (const [i, el] of [...pages.children].entries()){
      if (el.offsetTop + el.offsetHeight > top + 1) return { page: i, frac: Math.max(0, (top - el.offsetTop) / el.offsetHeight) };
    }
    return { page: pages.children.length - 1, frac: 0 };
  }
  function goTo(pos){
    if (!pages || !pos) return;
    const el = pages.children[Math.min(pos.page, pages.children.length - 1)];
    if (el) box.scrollTop = el.offsetTop + pos.frac * el.offsetHeight;
  }
  function current(){
    if (!pages || !pages.children.length) return 0;
    const mid = box.scrollTop + box.clientHeight / 3;
    let k = 0;
    for (const [i, el] of [...pages.children].entries()){ if (el.offsetTop <= mid) k = i; else break; }
    return k;
  }
  function info(){
    const n = doc ? doc.numPages : 0;
    $('p-page').textContent = n ? `${current() + 1} / ${n}` : '';
    $('p-zoom').textContent = zoom === 'fit' ? 'Larghezza' : Math.round(zoom * 100) + '%';
    for (const id of ['p-out', 'p-in', 'p-zoom', 'p-fit']) $(id).disabled = !doc;
    $('p-fit').setAttribute('aria-pressed', String(zoom === 'fit'));
  }

  /* una pagina: il segnaposto ha già la misura giusta, il disegno arriva quando si avvicina */
  async function draw(el, g){
    if (el.dataset.drawn === String(el.dataset.scale) || !doc) return;
    const i = +el.dataset.i, scale = +el.dataset.scale;
    el.dataset.drawn = String(scale);
    const page = await doc.getPage(i + 1);
    if (g !== gen) return;
    const vp = page.getViewport({ scale });
    const dpr = window.devicePixelRatio || 1;
    const c = document.createElement('canvas');
    c.width = Math.floor(vp.width * dpr); c.height = Math.floor(vp.height * dpr);
    c.style.width = vp.width + 'px'; c.style.height = vp.height + 'px';
    try { await page.render({ canvas: c, canvasContext: c.getContext('2d'), viewport: vp, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null }).promise; }
    catch (e) { if (g === gen) el.dataset.drawn = ''; return; }
    if (g !== gen || el.dataset.scale !== String(scale)) return;
    el.replaceChildren(c);
  }
  function layout(container, g){
    for (const [i, el] of [...container.children].entries()){
      const s = sizes[i], scale = scaleFor(s.w);
      el.dataset.scale = String(scale);
      el.style.width = Math.round(s.w * scale) + 'px'; el.style.height = Math.round(s.h * scale) + 'px';
    }
    if (obs) obs.disconnect();
    obs = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) draw(e.target, g); }, { root: box, rootMargin: '600px 0px' });
    for (const el of container.children) obs.observe(el);
  }

  /* un PDF nuovo (Uint8Array). Torna quando si vede */
  async function show(bytes){
    const g = ++gen;
    const m = await lib();
    const d = await m.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false }).promise;
    if (g !== gen){ drop(d); return false; }
    const sz = [];
    for (let i = 1; i <= d.numPages; i++){ const p = await d.getPage(i); const v = p.getViewport({ scale: 1 }); sz.push({ w: v.width, h: v.height }); }
    if (g !== gen){ drop(d); return false; }
    const pos = where();
    const old = pages, oldDoc = doc;
    const next = document.createElement('div'); next.className = 'pages';
    for (let i = 0; i < d.numPages; i++){ const el = document.createElement('div'); el.className = 'pg'; el.dataset.i = String(i); el.setAttribute('aria-label', `Pagina ${i + 1}`); next.appendChild(el); }
    doc = d; sizes = sz;
    /* il nuovo si prepara sotto il vecchio, invisibile; si disegnano prima le pagine che si vedranno */
    next.style.visibility = 'hidden'; next.style.position = 'absolute'; next.style.left = '0'; next.style.right = '0'; next.style.top = '0';
    box.appendChild(next);
    for (const [i, el] of [...next.children].entries()){ const s = scaleFor(sz[i].w); el.dataset.scale = String(s); el.style.width = Math.round(sz[i].w * s) + 'px'; el.style.height = Math.round(sz[i].h * s) + 'px'; }
    const first = pos ? Math.min(pos.page, d.numPages - 1) : 0;
    await Promise.all([first, first + 1].filter(k => k < d.numPages).map(k => draw(next.children[k], g)));
    if (g !== gen){ next.remove(); return false; }
    if (old) old.remove();
    $('pdf-msg').hidden = true;
    next.style.cssText = '';
    pages = next; box.classList.add('has');
    layout(next, g);
    goTo(pos);
    drop(oldDoc);
    shown = Date.now();
    info();
    return true;
  }
  function clear(msg){
    gen++;
    if (obs) obs.disconnect();
    if (pages) pages.remove();
    drop(doc);
    doc = null; pages = null; sizes = [];
    box.classList.remove('has');
    $('pdf-msg').hidden = false; $('pdf-msg').textContent = msg || 'Il PDF compilato si vedrà qui.';
    info();
  }
  function setZoom(z){
    const pos = where();
    zoom = z; store.set('zoom', String(z));
    if (pages){ for (const el of pages.children) el.dataset.drawn = ''; layout(pages, gen); goTo(pos); }
    info();
  }
  const step = dir => {
    const cur = zoom === 'fit' && sizes.length ? scaleFor(sizes[0].w) : (zoom === 'fit' ? 1 : zoom);
    const z = dir > 0 ? ZOOMS.find(x => x > cur + 0.01) : [...ZOOMS].reverse().find(x => x < cur - 0.01);
    if (z) setZoom(z);
  };
  $('p-in').onclick = () => step(1);
  $('p-out').onclick = () => step(-1);
  $('p-zoom').onclick = () => setZoom(1);
  $('p-fit').onclick = () => setZoom(zoom === 'fit' ? 1 : 'fit');
  box.addEventListener('scroll', () => info(), { passive: true });
  box.addEventListener('wheel', e => { if ((e.ctrlKey || e.metaKey) && doc){ e.preventDefault(); step(e.deltaY < 0 ? 1 : -1); } }, { passive: false });
  /* il pannello cambia larghezza: con «Larghezza» le pagine lo seguono */
  let rt = null;
  new ResizeObserver(() => { if (zoom !== 'fit' || !pages) return; clearTimeout(rt); rt = setTimeout(() => { if (zoom === 'fit') setZoom('fit'); }, 120); }).observe(box);
  info();

  /* il testo del PDF, pagina per pagina (per le prove, e per la ricerca della fase E3) */
  async function text(){
    if (!doc) return '';
    const out = [];
    for (let i = 1; i <= doc.numPages; i++){ const c = await (await doc.getPage(i)).getTextContent(); out.push(c.items.map(x => x.str).join(' ')); }
    return out.join('\n');
  }
  return { show, clear, lib, text, pages: () => doc ? doc.numPages : 0, page: current, zoom: () => zoom, setZoom, where, shown: () => shown };
})();
