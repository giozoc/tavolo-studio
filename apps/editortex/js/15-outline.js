/* ============ STRUTTURA DEL DOCUMENTO (PIANO-EDITORTEX.md, fase E5) ============
   Nella barra laterale (icona ☰): parti, capitoli, sezioni, sottosezioni e frame del documento che si compila, anche
   quelli dei file inclusi con \input e \include (letti, come fa LaTeX, dalla cartella del documento). Un clic porta lì;
   la voce in cui si trova il cursore è evidenziata. Si aggiorna mentre si scrive. */
const Outline = (() => {
  const box = $('outline');
  let items = [], main = null, timer = null;
  const visible = () => !$('p-outline').hidden && !$('app').classList.contains('noside');

  /* le voci del documento, seguendo gli \input (al massimo 12 livelli, ogni file una volta) */
  function collect(rel, seen = new Set(), depth = 0){
    if (!rel || seen.has(rel) || depth > 12) return [];
    seen.add(rel);
    const out = [];
    for (const it of Project.parsed(rel, 'outline')){
      if (it.kind === 'input'){ const r = Project.resolve(it.target); if (r) out.push(...collect(r, seen, depth + 1)); }
      else out.push({ ...it, rel });
    }
    return out;
  }
  async function build(){
    main = (typeof Compile !== 'undefined' && Compile.target()) || (Project.isTex(Editor.current() || '') ? Editor.current() : null);
    if (main) await Project.refresh();
    items = main ? collect(main) : [];
    render();
  }
  function render(){
    $('o-title').textContent = main ? `Struttura · ${baseName(main)}` : 'Struttura';
    box.replaceChildren();
    if (!items.length){
      const p = document.createElement('p'); p.className = 'soon';
      p.textContent = !Files.state() ? 'Apri una cartella per vedere la struttura del documento.'
        : !main ? 'Apri un file .tex: qui compariranno parti, capitoli, sezioni e frame.'
        : `Nessuna sezione in ${baseName(main)} né nei file che include.`;
      box.appendChild(p); return;
    }
    const min = Math.min(...items.map(i => i.level));
    items.forEach((it, k) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'oi ' + it.kind; b.dataset.k = String(k);
      b.style.paddingLeft = (10 + (it.level - min) * 14) + 'px';
      b.textContent = it.title || '(senza titolo)';
      b.title = `${it.title} — ${it.rel}, riga ${it.line}`;
      b.onclick = () => go(it);
      box.appendChild(b);
    });
    mark();
  }
  /* la voce del cursore: l'ultima prima della sua riga, nello stesso file */
  function mark(){
    const rel = Editor.current(), ed = Editor.editor(), pos = ed && ed.getPosition();
    let k = -1;
    if (rel && pos) items.forEach((it, i) => { if (it.rel === rel && it.line <= pos.lineNumber) k = i; });
    for (const b of box.querySelectorAll('.oi')) b.toggleAttribute('aria-current', +b.dataset.k === k);
  }
  async function go(it){
    const t = await Editor.open(it.rel); if (!t) return;
    const ed = Editor.editor(), line = Math.min(it.line, t.model.getLineCount());
    ed.setPosition({ lineNumber: line, column: 1 }); ed.revealLineNearTop(line); ed.focus();
  }
  const later = (ms = 400) => { clearTimeout(timer); timer = setTimeout(() => { if (visible()) build(); }, ms); };
  Bus.on('edit', () => later());
  Bus.on('active', () => later(50));
  Bus.on('folder', () => later(150));
  Bus.on('cursor', () => { if (visible()) mark(); });
  $('a-outline').addEventListener('click', () => later(0));
  later(0);
  return { build, items: () => items.slice(), go };
})();
