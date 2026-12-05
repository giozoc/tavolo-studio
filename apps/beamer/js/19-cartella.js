/* ============ LA CARTELLA DI LAVORO NELL'APP PER PC (PIANO-COMPILAZIONE.md, fase A2+) ============
   Con una cartella aperta nell'app e un suo .tex scelto (dalla barra laterale dello Studio, o riaperto all'avvio):
   - il codice è quello del file sul disco, e si salva da solo sul disco poco dopo che si smette di scrivere
     (non più nel lavoro del browser, bm-src, che resta com'era e torna quando si chiude il file o la cartella);
   - la compilazione avviene nella cartella (.tavolo accanto al .tex), e «PDF compilato» lo salva accanto al .tex;
   - se il file cambia fuori da Tavolo (un altro editor, Git) si ricarica; se intanto lo si stava modificando qui,
     resta la versione di Tavolo, e lo si dice;
   - Apri, Nuova ed Esempi lasciano il file com'è sul disco e tornano al lavoro del browser.
   Sul sito (niente app) questo modulo non fa nulla. */
const Cartella = (()=>{
  function desk(){
    let d=window.tavoloDesktop || null;
    try { if (!d && window.parent!==window && window.parent.location.origin===location.origin) d=window.parent.tavoloDesktop || null; } catch(e){}
    return d && d.folder ? d.folder : null;
  }
  const F=desk();
  let rel=null, saved=null, timer=null, folderName='', state='';
  const chip=$('filechip');
  const base = r => String(r||'').split('/').pop();
  function show(){
    if (!chip) return;
    chip.hidden=!rel;
    if (!rel) return;
    const dirty = St.src!==saved;
    chip.querySelector('.fn').textContent=base(rel);
    chip.querySelector('.st').textContent = state==='err' ? 'non salvato' : dirty ? 'modificato' : 'salvato';
    chip.dataset.st = state==='err' ? 'err' : dirty ? 'dirty' : 'ok';
    chip.title = `${folderName}/${rel} · si salva da solo sul disco`;
  }
  function resetHistory(){ hist.length=0; fut=[]; updateUndoBtns(); }
  async function flush(){
    clearTimeout(timer); timer=null;
    if (!rel || St.src===saved) return;
    const r=rel, t=St.src;
    try { await F.write(r, t); if (r===rel){ saved=t; state=''; Clean.mark(t); } }
    catch(e){ state='err'; toast('Non riesco a salvare '+base(r)+': '+String(e && e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), 4000); }
    show();
  }
  function schedule(){ if (!rel) return; clearTimeout(timer); timer=setTimeout(flush, 700); show(); }
  /* il file della cartella in Beamer (o niente: si torna al lavoro del browser) */
  async function use(st){
    folderName = st ? st.name : '';
    const next = st && st.file ? st.file : null;
    if (next===rel){ show(); return; }
    if (rel) await flush();
    if (next){
      rel=next; saved=st.text; state='';
      St.file={rel}; St.cur=0; St.sel=null; St.esel=null;
      setSource(st.text, {record:false, caret:0});
      resetHistory(); Clean.mark(st.text);
      $('ed').scrollTop=0; syncScroll();
      toast('Aperto '+base(rel)+' dalla cartella '+folderName);
    } else {
      rel=null; saved=null; St.file=null;
      setSource(store.get('bm-src')||'', {record:false, caret:0});
      resetHistory();
    }
    show();
  }
  function changed(ev){
    if (!rel || ev.rel!==rel || ev.text===St.src) { if (rel && ev.rel===rel) { saved=ev.text; show(); } return; }
    if (St.src===saved){
      saved=ev.text;
      setSource(ev.text, {caret:Math.min($('ed').selectionStart, ev.text.length)});
      toast(base(rel)+' è cambiato fuori da Tavolo: ricaricato', 2600);
    } else {
      /* modifiche qui e là: vince Tavolo, che salva sopra (Ctrl+Z non serve: l'altra versione è quella del disco) */
      saved=ev.text; toast(base(rel)+' è cambiato fuori da Tavolo mentre lo modificavi qui: resta la versione di Tavolo', 4500);
      schedule();
    }
  }
  /* Apri, Nuova, Esempi: il file resta com'è sul disco (con le ultime modifiche salvate), si torna al lavoro del browser */
  function detach(){
    if (!rel) return false;
    const r=rel; flush();
    rel=null; saved=null; St.file=null; show();
    F.closeFile().catch(()=>{});
    toast(base(r)+' resta salvato nella cartella', 2600);
    return true;
  }
  if (F){
    onSource(()=>{ if (rel) schedule(); });
    const off=F.on(ev=>{ if (ev.type==='state') use(ev.state); else if (ev.type==='changed') changed(ev); });
    /* l'editor si chiude o si ricarica: l'ultimo salvataggio parte subito (il processo dell'app lo finisce) */
    addEventListener('pagehide', ()=>{ if (rel && St.src!==saved) F.write(rel, St.src).catch(()=>{}); try { off(); } catch(e){} });
    F.state().then(use).catch(()=>{});
  }
  return { rel:()=>rel, name:()=>rel ? base(rel) : null, detach, flush, active:()=>!!rel, saved:()=>rel && St.src===saved };
})();
