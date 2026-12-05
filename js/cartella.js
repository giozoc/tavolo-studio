/* ============ LA CARTELLA DI LAVORO NELLA CORNICE DELLO STUDIO (app per PC, PIANO-COMPILAZIONE.md fase A2+) ============
   Come in Visual Studio Code: «Apri cartella» (il pulsante con la cartella, o il menu File), a sinistra i file della
   cartella; un clic su una presentazione beamer la apre in Tavolo Beamer, che la legge e la salva sul disco
   (apps/beamer/js/19-cartella.js). Gli altri .tex per ora si vedono ma non si aprono da qui (solo Beamer, come per la
   vista PDF). Immagini e dati si vedono: LaTeX li prende dalla cartella quando compila.
   Sul sito (niente app) il pulsante non compare e questo script non fa nulla. */
(()=>{
  const $ = id => document.getElementById(id);
  const F = window.tavoloDesktop && window.tavoloDesktop.folder;
  if (!F) return;
  const btn=$('s-folder'), side=$('side'), list=$('side-list');
  btn.hidden=false;
  let st=null, open=true;
  const esc = s => String(s).replace(/[&<>"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
  function render(){
    side.hidden = !st || !open;
    btn.setAttribute('aria-pressed', String(!!st && open));
    btn.title = st ? `Cartella ${st.name}: mostra o nascondi i file` : 'Apri una cartella e lavora sui suoi file .tex';
    if (!st) return;
    $('side-name').textContent=st.name; $('side-name').title=st.dir;
    let html='', dir=null;
    for (const f of st.files){
      const k=f.rel.lastIndexOf('/'), d=k<0 ? '' : f.rel.slice(0, k), n=f.rel.slice(k+1);
      if (d!==dir){ dir=d; if (d) html+=`<div class="sd-dir" title="${esc(d)}">${esc(d)}/</div>`; }
      const go = f.kind==='tex' && f.beamer;
      const title = go ? 'Apri in Tavolo Beamer' : f.kind==='tex' ? 'Per ora dalla cartella si aprono le presentazioni beamer' : f.kind==='img' ? 'Immagine: LaTeX la prende da qui' : f.kind==='data' ? 'Dati: LaTeX li prende da qui' : '';
      html+=`<button type="button" role="treeitem" class="sd-f ${esc(f.kind)}${go?' go':''}" data-rel="${esc(f.rel)}" style="padding-left:${8+(d?d.split('/').length*10:0)}px" title="${esc(title)}"${f.rel===st.file?' aria-current="true"':''}${go?'':' aria-disabled="true"'}><i></i><span>${esc(n)}</span></button>`;
    }
    list.innerHTML=html;
    const pres=st.files.filter(f=>f.kind==='tex' && f.beamer).length;
    $('side-note').textContent = !st.files.length ? 'La cartella è vuota.'
      : !pres ? 'Nessuna presentazione beamer qui: in Beamer crea la presentazione e salvala in questa cartella con Esporta → .tex.'
      : st.truncated ? 'La cartella ha molti file: se ne vede solo una parte.' : '';
  }
  list.addEventListener('click', async e=>{
    const b=e.target.closest('.sd-f.go'); if (!b) return;
    try { await F.open(b.dataset.rel); } catch(err){ return; }
    if (window.TavoloStudio) TavoloStudio.show('beamer');
  });
  btn.onclick = async ()=>{ if (!st){ await F.choose(); return; } open=!open; render(); };
  $('side-close').onclick = ()=>F.close();
  F.on(ev=>{ if (ev.type==='state'){ const was=!!st; st=ev.state; if (st && !was) open=true; render(); } });
  F.state().then(s=>{ st=s; render(); });
  window.TavoloCartella = { state:()=>st };
})();
