/* ============ OVERLAY: i passi di un frame ============
   Beamer mostra un frame in più passi (slide). I passi vengono da \pause, dalle specifiche <n>, <n->, <-n>, <n-m>, <1,3->
   e da quelle incrementali <+->, <.->, <+(1)-> (anche come [<+->] di un elenco), su \only, \uncover, \visible,
   \invisible, \onslide, \alert, \item, sui blocchi, sui teoremi e sui comandi di stile.
   Le regole sono quelle di beamer, verificate con pdflatex:
     - beamerpauses parte da 1; ogni specifica con + usa il valore corrente e poi lo aumenta di 1; «.» è il valore usato
       dall'ultimo +; \pause aumenta beamerpauses e il materiale che segue si vede da quel passo in poi
     - quello che sta dopo un \pause vale insieme al proprio overlay (si vede solo se tutti e due lo permettono)
     - un blocco <2-> tiene il suo spazio (uncover); un teorema <2-> no (only); \only toglie anche lo spazio
   La resa (06-render.js) risolve le specifiche mentre disegna, nell'ordine del sorgente, e scrive su ogni elemento
   data-ov = [{m: modo, r: intervalli}]; Overlay.apply(slide, passo) mostra, nasconde o attenua. */
const Overlay = (()=>{
  /* ---------- specifiche ---------- */
  /* st = {bp, max}: beamerpauses e il passo più alto citato; restituisce [{action, ranges:[[a,b]]}] */
  function resolve(text, st){
    const v=st.bp; let used=false;
    const sub = t => t.replace(/([+.])(?:\((-?\d+)\))?/g, (m,c,o)=>{ if (c==='+') used=true; return String((c==='+' ? v : v-1) + (o ? +o : 0)); });
    const out=[];
    for (let part of String(text).split('|')){
      part=part.trim(); let action='default';
      const m=/^([a-z]+)@(.*)$/.exec(part); if (m){ action=m[1]; part=m[2]; }
      if (/^(beamer|presentation|handout|article|trans|second)$/.test(part)) continue;   /* modi, non passi */
      part=sub(part);
      const ranges=[];
      for (let r of part.split(',')){
        r=r.trim(); if (!r) continue;
        let a, b; const mm=/^(\d*)\s*-\s*(\d*)$/.exec(r);
        if (mm){ a=mm[1]?+mm[1]:1; b=mm[2]?+mm[2]:Infinity; if (mm[1]) st.max=Math.max(st.max, a); }
        else if (/^\d+$/.test(r)){ a=b=+r; st.max=Math.max(st.max, a); }
        else continue;
        if (isFinite(b)) st.max=Math.max(st.max, b);
        ranges.push([Math.max(1,a), b]);
      }
      if (ranges.length) out.push({action, ranges});
    }
    if (used) st.bp=v+1;
    return out;
  }
  const rangesStr = rs => rs.map(([a,b])=>a===b ? String(a) : `${a}-${isFinite(b)?b:''}`).join(',');
  const parseRanges = s => String(s).split(',').filter(Boolean).map(x=>{ const m=/^(\d+)(?:-(\d*))?$/.exec(x); if (!m) return null; const a=+m[1]; return [a, m[2]===undefined ? a : m[2]==='' ? Infinity : +m[2]]; }).filter(Boolean);
  const inRanges = (rs, s) => rs.some(([a,b])=>s>=a && s<=b);
  /* attributo data-ov per un elemento: il modo predefinito dipende dall'elemento (uncover, only, fmt…) */
  function attr(text, st, def){
    if (!text) return '';
    const acts=resolve(text, st); if (!acts.length) return '';
    const list=acts.map(a=>({m: a.action==='default' ? def : a.action, r: rangesStr(a.ranges)}));
    return ` data-ov='${JSON.stringify(list)}'`;
  }
  /* dopo un \pause (o un \onslide senza graffe) il materiale che segue ha questi intervalli */
  const curAttr = st => st.cur ? ` data-ov='${JSON.stringify([{m:'uncover', r:rangesStr(st.cur)}])}'` : '';
  /* aggiunge l'attributo al primo elemento dell'HTML, o lo avvolge in uno span */
  function mark(html, a){
    if (!a || !html.trim()) return html;
    const m=/^(\s*)<(div|ul|ol|table|pre|blockquote|li|p|span|b|i|u|sup)\b([^>]*)>/.exec(html);
    if (m && balanced(html, m[2])){
      /* l'elemento ha già un suo overlay: le due condizioni valgono insieme */
      const old=/ data-ov='([^']*)'/.exec(m[3]);
      if (old){ const merged=JSON.stringify([...JSON.parse(a.slice(10,-1)), ...JSON.parse(old[1])]); return html.replace(old[0], ` data-ov='${merged}'`); }
      return html.replace(/^(\s*)<(\w+)/, `$1<$2${a}`);
    }
    return `<span class="ovp"${a}>${html}</span>`;
  }
  /* l'HTML è un solo elemento (che si chiude alla fine)? */
  function balanced(html, tag){
    const t=html.trim(); if (!t.endsWith(`</${tag}>`)) return false;
    let d=0; const re=new RegExp(`<(/?)${tag}\\b[^>]*>`, 'g'); let mm, last=-1;
    while ((mm=re.exec(t))){ d += mm[1] ? -1 : 1; if (d===0){ last=mm.index+mm[0].length; break; } }
    return last===t.length;
  }

  /* ---------- applicazione: un passo, o tutti (le parti che non si vedono sempre restano attenuate) ---------- */
  function apply(el, step, steps){
    const all = step==='all';
    el.classList.toggle('ov-all', all);
    el.querySelectorAll('[data-ov]').forEach(x=>{
      let list; try { list=JSON.parse(x.dataset.ov); } catch(e){ return; }
      let hid=false, gone=false, alert=null, fmtOff=false, dim=false;
      for (const {m, r} of list){
        const rs=parseRanges(r);
        const on = s => inRanges(rs, s);
        if (all){
          const always = steps.every(on), never = !steps.some(on);
          if (m==='alert'){ alert = !never; continue; }
          if (m==='fmt') continue;
          if (m==='invisible' ? !never : !always) dim=true;
          continue;
        }
        const v=on(step);
        if (m==='only') gone = gone || !v;
        else if (m==='onlynot') gone = gone || v;
        else if (m==='invisible') hid = hid || v;
        else if (m==='alert') alert = v;
        else if (m==='fmt') fmtOff = fmtOff || !v;
        else hid = hid || !v;   /* uncover, visible, default */
      }
      x.classList.toggle('ov-hid', hid); x.classList.toggle('ov-gone', gone); x.classList.toggle('ov-dim', dim);
      x.classList.toggle('ov-fmtoff', fmtOff);
      if (alert!==null) x.classList.toggle('alert', alert);
    });
  }
  /* i passi del frame: 1…N, ristretti dall'overlay del frame (\begin{frame}<1-2>) */
  function stepsOf(max, frameSpec){
    const n=Math.max(1, max); let s=[]; for (let k=1;k<=n;k++) s.push(k);
    if (frameSpec){ const st={bp:1, max:0}; const acts=resolve(frameSpec, st); if (acts[0]){ const f=s.filter(k=>inRanges(acts[0].ranges, k)); if (f.length) s=f; } }
    return s;
  }

  /* ---------- modifiche: «\pause qui» e «Mostra da questo passo» ---------- */
  /* il nodo dell'elemento scelto: oggetto selezionato, elemento della slide (voce, blocco) o cursore nel codice */
  function target(doc, {sel=St.sel, esel=St.esel, cur=St.cur, caret=null}={}){
    const f=doc.frames[cur]; if (!f) return null;
    if (sel && sel.frame===cur){ const o=f.objects[sel.k]; if (o) return {kind:'obj', node:o.node, f}; }
    let pick=null;
    if (esel && esel.frame===cur) Scan.walk(f.node, n=>{ if (n.s===esel.s && (n.type==='item'||n.type==='env')) pick=n; });
    if (!pick && caret!==null && caret>=f.node.cs && caret<=f.node.ce) Scan.walk(f.node, n=>{ if (caret<n.s || caret>n.e) return false; if (n.type==='item'||(n.type==='env' && n.role!=='columns' && n.role!=='list')||n.type==='obj') pick=n; });
    if (!pick) return null;
    return {kind: pick.type==='obj' ? 'obj' : pick.type, node:pick, f};
  }
  /* aggiunge (o cambia) <n-> sull'elemento: \item<n->, \begin{block}<n->, altrimenti \uncover<n->{…} intorno */
  function showFrom(doc, t, n){
    if (!t) return null;
    const src=doc.src, node=t.node, spec=`${n}-`;
    const rep = (a, b, text) => ({src:src.slice(0,a)+text+src.slice(b), flash:[a, a+text.length]});
    if (t.kind==='item'){
      if (node.ov) return rep(node.ov.cs, node.ov.ce, spec);
      const p=node.s+'\\item'.length; return rep(p, p, `<${spec}>`);
    }
    if (t.kind==='env' && node.spec && node.spec[0]==='v'){
      if (node.ov) return rep(node.ov.cs, node.ov.ce, spec);
      const p=node.s+('\\begin{'+node.name+'}').length; return rep(p, p, `<${spec}>`);
    }
    /* già dentro un \uncover<…>{…} che contiene solo lui: si cambia quello */
    let par=null; Scan.walk(t.f.node, (x, parent)=>{ if (x===node) par=parent; });
    if (par && par.type==='group' && par.arg!==undefined){ let cmd=null; Scan.walk(t.f.node, (x)=>{ if (x.type==='cmd' && x.children.includes(par)) cmd=x; });
      if (cmd && /^(uncover|only|visible|onslide)$/.test(cmd.name) && cmd.ov && !src.slice(par.cs, par.ce).replace(src.slice(node.s,node.e),'').trim()) return rep(cmd.ov.cs, cmd.ov.ce, spec); }
    const a=node.s, b=node.e;
    const out=src.slice(0,a)+`\\uncover<${spec}>{`+src.slice(a,b)+'}'+src.slice(b);
    return {src:out, flash:[a, b+`\\uncover<${spec}>{`.length+1]};
  }
  /* \pause prima dell'elemento (su una riga sua, con il rientro dell'elemento) */
  function pauseBefore(doc, t){
    if (!t) return null;
    const src=doc.src, s=t.node.s; const ls=Model.lineStart(src, s);
    if (!src.slice(ls, s).trim()){ const ind=Model.indentAt(src, s); const text=ind+'\\pause\n'; return {src:src.slice(0,ls)+text+src.slice(ls), flash:[ls, ls+text.length-1]}; }
    return {src:src.slice(0,s)+'\\pause '+src.slice(s), flash:[s, s+6]};
  }

  /* ---------- barra dei passi (vetro) sopra la slide ---------- */
  let info={steps:[1], frame:-1};
  function bar(steps){
    info={steps, frame:St.cur};
    const box=$('steps');
    if (St.step!=='all' && !steps.includes(St.step)) St.step='all';
    if (steps.length<2){ box.hidden=true; updateStatus(); return; }
    box.hidden=false;
    box.innerHTML='<span class="st-l">Passo</span>'+steps.map(k=>`<button type="button" class="stp" data-step="${k}" aria-pressed="${St.step===k}" title="Passo ${k} di ${steps.length}">${k}</button>`).join('')+
      `<button type="button" class="stp all" data-step="all" aria-pressed="${St.step==='all'}" title="Tutti i passi insieme: le parti che non si vedono sempre sono attenuate">Tutti</button>`;
    updateStatus();
  }
  function updateStatus(){
    const n=St.doc ? St.doc.frames.length : 0;
    let t=`frame ${n?St.cur+1:0} / ${n}`;
    if (info.steps.length>1) t += St.step==='all' ? ` · ${info.steps.length} passi` : ` · passo ${info.steps.indexOf(St.step)+1} / ${info.steps.length}`;
    $('st-frame').textContent=t;
  }
  function go(step){
    St.step=step;
    apply($('slide'), step, info.steps);
    $('steps').querySelectorAll('.stp').forEach(b=>b.setAttribute('aria-pressed', String(String(St.step)===b.dataset.step)));
    updateStatus(); Select.place();
    if (typeof PdfView!=='undefined') PdfView.sync();
  }
  $('steps').addEventListener('click', e=>{ const b=e.target.closest('.stp'); if (!b) return; go(b.dataset.step==='all' ? 'all' : +b.dataset.step); });
  /* frecce sinistra e destra tra i passi, quando il fuoco è sulla barra */
  $('steps').addEventListener('keydown', e=>{
    if (e.key!=='ArrowLeft' && e.key!=='ArrowRight') return;
    const list=[...info.steps, 'all']; const k=list.indexOf(St.step); const nk=clamp(k+(e.key==='ArrowRight'?1:-1), 0, list.length-1);
    go(list[nk]); $('steps').querySelector(`[data-step="${list[nk]}"]`)?.focus(); e.preventDefault();
  });

  /* ---------- elemento scelto nella slide (voce di elenco, blocco) per i comandi di overlay ---------- */
  $('slide').addEventListener('click', e=>{
    if (e.target.closest('.bobj')){ St.esel=null; markEsel(); return; }
    const el=e.target.closest('li[data-s], .di[data-s], .blk[data-s], .tcb[data-s]');
    St.esel = el ? {frame:St.cur, s:+el.dataset.s} : null;
    markEsel();
  });
  function markEsel(){
    const sl=$('slide'); sl.querySelectorAll('.esel').forEach(x=>x.classList.remove('esel'));
    if (St.esel && St.esel.frame===St.cur){ const x=sl.querySelector(`[data-s="${St.esel.s}"]`); if (x && x.matches('li, .di, .blk, .tcb')) x.classList.add('esel'); }
  }
  /* ---------- pulsanti della barra degli strumenti ---------- */
  $('r-pause').onclick=()=>{
    const fromCode=St.lastPane==='src';
    const t = fromCode ? null : target(St.doc);
    const r = t ? pauseBefore(St.doc, t) : Ins.insert(St.doc, 'pause', {fromCode});
    if (applyOp(r, {keepSel:true})) toast('\\pause inserito'); else toast('Scegli un elemento nella slide o metti il cursore nel codice');
  };
  $('r-from').onclick=()=>{
    const t=target(St.doc, {caret: St.lastPane==='src' ? ed.selectionStart : null});
    if (!t){ toast('Scegli un elemento nella slide (una voce, un blocco, un oggetto) o metti il cursore nel codice'); return; }
    const n = St.step==='all' ? info.steps[info.steps.length-1]+1 : St.step;
    if (applyOp(showFrom(St.doc, t, n), {keepSel:true})){ toast(`Si vede dal passo ${n}`); if (St.step!=='all') requestAnimationFrame(()=>go(n)); }
  };
  return {resolve, attr, curAttr, mark, apply, stepsOf, bar, go, target, showFrom, pauseBefore, markEsel, inRanges, parseRanges, info:()=>info};
})();
