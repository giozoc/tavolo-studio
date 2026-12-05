/* ============ EDITOR DEL SORGENTE: testo, evidenziazione, apertura dei file e zoom del banco ============
   Come negli altri editor: una textarea trasparente sopra un <pre> colorato, con i numeri di riga a sinistra.
   St.mark è il tratto dell'oggetto selezionato nella slide (bordo sinistro --sel), St.flash l'ultimo tratto riscritto. */
const ed=$('ed'), hl=$('hl'), gut=$('gut');

/* ---------- evidenziazione ---------- */
function hlText(t){
  return t.replace(/(%[^\n]*)|(\\(?:begin|end)\s*\{[^}\n]*\})|(\\[a-zA-Z@]+\*?|\\.)|(<[-+\d,| a-z]*>)|(\d+(?:[.,]\d+)?)|(\$)|([\[\]])|([{}])|([<>&"])/g,
    (m,com,env,cmd,ov,num,dol,sq,br,ent)=> com?`<span class="t-com">${esc(com)}</span>` : env?`<span class="t-env">${esc(env)}</span>` : cmd?`<span class="t-cmd">${esc(cmd)}</span>` : ov?`<span class="t-num">${esc(ov)}</span>` : num?`<span class="t-num">${num}</span>` : dol?`<span class="t-math">$</span>` : sq?`<span class="t-opt">${sq}</span>` : br?`<span class="t-br">${br}</span>` : esc(ent));
}
function hlRanges(src, ranges){
  const rs = ranges.filter(r=>r.e>r.s && r.s<src.length).map(r=>({...r, e:Math.min(r.e,src.length)})).sort((a,b)=>a.s-b.s);
  let out='', p=0;
  for (const r of rs){
    const s=Math.max(r.s,p); if (s>=r.e) continue;
    out += hlText(src.slice(p,s)) + `<span class="${r.cls}">` + hlText(src.slice(s,r.e)) + '</span>';
    p = r.e;
  }
  return out + hlText(src.slice(p));
}
function updateHL(){
  const ranges=[];
  if (St.mark && St.mark[1]>St.mark[0]) ranges.push({s:St.mark[0], e:St.mark[1], cls:'t-mark'});
  if (St.flash) ranges.push({s:St.flash[0], e:Math.max(St.flash[1], St.flash[0]+1), cls:'t-flash'});
  hl.innerHTML = hlRanges(St.src, ranges) + '\n\n';
  const n = St.src.split('\n').length;
  const pdfIssues = typeof PdfView!=='undefined' ? PdfView.issues() : [];
  const eL = new Set([...St.issues, ...pdfIssues].filter(w=>w.kind==='e').map(w=>lineOf(St.src,w.s)));
  let g=''; for (let k=1;k<=n;k++) g+=`<div${eL.has(k)?' class="e"':''}>${k}</div>`;
  gut.innerHTML=g; syncScroll();
}
function syncScroll(){ hl.scrollTop=ed.scrollTop; hl.scrollLeft=ed.scrollLeft; gut.scrollTop=ed.scrollTop; }
ed.addEventListener('scroll', syncScroll);
onSource(()=>{ updateHL(); updatePos(); });

/* ---------- tastiera e cursore ---------- */
ed.addEventListener('input', ()=>setSource(ed.value, {from:'code', coalesce:true}));
function updatePos(){ const t=St.src.slice(0,ed.selectionStart); const l=t.split('\n'); $('pos').textContent=`r ${l.length}, c ${l[l.length-1].length+1}`; }
ed.addEventListener('keyup', updatePos);
ed.addEventListener('click', updatePos);
function scrollEdTo(p, onlyIfHidden=false){
  const ln=lineOf(St.src,p); const lh=13*1.55; const y=(ln-1)*lh;
  if (onlyIfHidden && y>=ed.scrollTop && y<=ed.scrollTop+ed.clientHeight-2*lh) return;
  ed.scrollTop=Math.max(0,y-3*lh); syncScroll();
}
/* Esc e poi Tab esce dal codice: qui Tab inserisce due spazi, così da tastiera si può sempre lasciare il campo */
let edTabOut=false;
ed.addEventListener('keydown', e=>{
  if (['Shift','Control','Alt','Meta'].includes(e.key)) return;
  if (e.key==='Tab' && edTabOut){ edTabOut=false; e.stopImmediatePropagation(); return; }
  edTabOut = e.key==='Escape' && $('ac').hidden;
});
ed.addEventListener('blur', ()=>{ edTabOut=false; });
ed.addEventListener('keydown', e=>{
  if ((e.ctrlKey||e.metaKey) && !e.altKey && e.key.toLowerCase()==='z'){ e.preventDefault(); e.shiftKey?redo():undo(); return; }
  if ((e.ctrlKey||e.metaKey) && !e.altKey && e.key.toLowerCase()==='y'){ e.preventDefault(); redo(); return; }
  if (e.key==='Tab' && !e.ctrlKey && !e.altKey && !e.shiftKey){ e.preventDefault(); const a=ed.selectionStart; setSource(St.src.slice(0,a)+'  '+St.src.slice(ed.selectionEnd),{caret:a+2, coalesce:true, from:'code'}); return; }
  if (e.key==='Enter' && !e.ctrlKey && !e.altKey && !e.metaKey){ e.preventDefault(); const a=ed.selectionStart; const ls=St.src.lastIndexOf('\n',a-1)+1; const ind=/^[ \t]*/.exec(St.src.slice(ls,a))[0]; setSource(St.src.slice(0,a)+'\n'+ind+St.src.slice(ed.selectionEnd),{caret:a+1+ind.length, coalesce:true, from:'code'}); return; }
});
/* fuori dal codice Ctrl+Z e Ctrl+Y valgono per tutto l'editor */
document.addEventListener('keydown', e=>{
  if (e.target===ed || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable) return;
  if ((e.ctrlKey||e.metaKey) && !e.altKey && e.key.toLowerCase()==='z'){ e.preventDefault(); e.shiftKey?redo():undo(); }
  else if ((e.ctrlKey||e.metaKey) && !e.altKey && e.key.toLowerCase()==='y'){ e.preventDefault(); redo(); }
});

/* ---------- Apri, trascina, Esempi, Esporta ---------- */
function loadText(text, name=''){
  if (typeof Cartella!=='undefined') Cartella.detach();   /* il file della cartella resta com'è sul disco */
  St.cur=0; St.sel=null;
  setSource(text.replace(/\r\n?/g,'\n'), {caret:0});
  if (name) store.set('bm-name', name);
  Clean.mark();
  ed.scrollTop=0; syncScroll();
  toast(name ? 'Aperto '+name : 'Presentazione caricata');
}
function loadFile(f){
  if (!/\.(tex|ltx|txt)$/i.test(f.name)){ toast('Serve un file .tex'); return; }
  const r=new FileReader(); r.onload=()=>loadText(String(r.result), f.name); r.readAsText(f);
}
$('b-open').onclick=()=>$('file').click();
/* più file insieme: il .tex con le sue immagini e i suoi dati (Files, in 15-export.js) */
$('file').onchange=e=>{ const fs=[...e.target.files]; if (fs.length) Files.open(fs); e.target.value=''; };
let dragDepth=0;
window.addEventListener('dragenter', e=>{ if ([...(e.dataTransfer?.types||[])].includes('Files')){ dragDepth++; $('drop').hidden=false; } });
window.addEventListener('dragleave', ()=>{ if(--dragDepth<=0){ dragDepth=0; $('drop').hidden=true; } });
window.addEventListener('dragover', e=>e.preventDefault());
window.addEventListener('drop', e=>{ e.preventDefault(); dragDepth=0; $('drop').hidden=true; if (e.dataTransfer.files.length) Files.open(e.dataTransfer.files); });
/* «Esporta» è in 15-export.js */

/* ---------- zoom del banco: «Adatta» riempie lo spazio, i più e i meno vanno a passi fissi ---------- */
const Zoom = (()=>{
  const STEPS=[.5,.67,.75,.9,1,1.1,1.25,1.5,1.75,2,2.5,3];
  let z=null;   /* null = adatta */
  const slide=()=>$('slide'), stage=()=>$('stage');
  function fitScale(){
    const s=slide(), st=stage(); if (!s || !st.clientWidth) return 1;
    return Math.max(.2, Math.min((st.clientWidth-24)/s.offsetWidth, (st.clientHeight-24)/s.offsetHeight));
  }
  function apply(){
    const s=slide(); if (!s) return;
    const k = z ?? fitScale();
    s.style.transform=`scale(${k})`;
    /* lo spazio occupato segue la scala, così le barre di scorrimento compaiono solo se la slide esce dal banco */
    s.style.margin = `${(s.offsetHeight*(k-1))/2}px ${(s.offsetWidth*(k-1))/2}px`;
    $('zlab').textContent = z===null ? 'Adatta' : Math.round(k*100)+'%';
    store.set('bm-zoom', z===null ? '' : String(z));
    if (typeof PdfView!=='undefined') PdfView.sync();
  }
  function step(dir){
    const k = z ?? fitScale();
    const n = dir>0 ? STEPS.find(v=>v>k+.001) : [...STEPS].reverse().find(v=>v<k-.001);
    z = n ?? k; apply();
  }
  $('b-zin').onclick=()=>step(1); $('b-zout').onclick=()=>step(-1); $('b-fit').onclick=()=>{ z=null; apply(); };
  { const v=parseFloat(store.get('bm-zoom')); if (v>0) z=v; }
  onLayout(apply);
  return {apply, get:()=>z ?? fitScale()};
})();
