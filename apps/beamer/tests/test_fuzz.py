"""Modifiche casuali dalla vista (le stesse funzioni dei pulsanti: FrameOps, Ins, Opts e la riscrittura del testo nella
slide) su tutti gli esempi e i file veri del corpus. Dopo ogni modifica:
  - l'albero copre ancora il sorgente e la riscrittura è identica (andata e ritorno)
  - il testo cambia solo nel tratto toccato (il resto è identico, carattere per carattere)
  - il sorgente resta valido: nessun errore del lettore in più (ambienti chiusi, graffe a posto)
  - i commenti non si perdono (tranne quelli dentro un frame eliminato)
  - il numero e l'ordine dei frame sono quelli attesi
Con un seme fisso, così un errore si riproduce. FUZZ_N cambia il numero di modifiche per file."""
import asyncio, sys, os, pathlib, json
from playwright.async_api import async_playwright
from harness import open_app

HERE = pathlib.Path(__file__).parent
N = int(os.environ.get('FUZZ_N', '120'))

def read(f):
    b = f.read_bytes()
    try: return b.decode('utf-8')
    except UnicodeDecodeError: return b.decode('latin-1')

FUZZ = r'''([src0, n, seed])=>{
  let s=seed>>>0; const rnd=()=>{ s=(s*1664525+1013904223)>>>0; return s/4294967296; }; const pick=a=>a[Math.floor(rnd()*a.length)];
  /* commenti con del testo (i % di fine riga nelle definizioni, come «{%», non sono commenti da conservare) */
  const comments = t => (t.match(/(^|[^\\])%[ \t]*[^\s%][^\n]*/g)||[]).length;
  const errs = d => d.issues.filter(x=>x.kind==='e').length;
  const diff = (a,b) => { let p=0; while (p<a.length && p<b.length && a[p]===b[p]) p++; let q=0; while (q<a.length-p && q<b.length-p && a[a.length-1-q]===b[b.length-1-q]) q++; return {p, ao:a.length-q, bo:b.length-q}; };
  const WORDS=['Velocità','Moto','a & b','50%','x_1','Nuovo titolo','{graffe}','r^2','#1','~tilde'];
  const stats={ops:0, applied:0, kinds:{}, bad:[]};
  let src=src0;
  for (let k=0;k<n;k++){
    const doc=Model.build(src); const N=doc.frames.length; const fi=N?Math.floor(rnd()*N):-1;
    const e0=errs(doc), c0=comments(src);
    let kind, res=null, expect=null;
    const r=rnd();
    if (r<.10){ kind='add'; res=FrameOps.add(doc, fi); expect={frames:N+1}; }
    else if (r<.18 && N){ kind='dup'; res=FrameOps.duplicate(doc, fi); expect={frames:N+1}; }
    else if (r<.25 && N>1){ kind='del'; const b=FrameOps.block(doc, fi); res=FrameOps.remove(doc, fi); expect={frames:N-1, lost:comments(b.text)}; }
    else if (r<.35 && N>1){ kind='move'; const j=Math.floor(rnd()*(N+1)); res=FrameOps.move(doc, fi, j); if (res){ const t=doc.frames.map(f=>f.title); const [x]=t.splice(fi,1); t.splice(j>fi?j-1:j,0,x); expect={frames:N, titles:t}; } }
    else if (r<.52 && N){ kind='ins'; const what=pick(Object.keys(Ins.T)); const code=rnd()<.4; res=Ins.insert(doc, what, code ? {fromCode:true, caret:Math.floor(rnd()*src.length), sel:null, cur:fi} : {fromCode:false, sel:null, cur:fi}); expect={frames:N}; }
    else if (r<.57 && N){ kind='title'; res=Ins.title(doc, fi, pick(['Titolo','Nuovo'])); expect={frames:N}; }
    else if (r<.67 && N){ kind='opt'; const key=pick(['fragile','plain','allowframebreaks','t','b','shrink']); res=Opts.toggle(doc, fi, key, rnd()<.6); expect={frames:N}; }
    else if (r<.72 && N){ kind='valign'; res=Opts.valign(doc, fi, pick(['t','c','b'])); expect={frames:N}; }
    else if (r<.80 && N){ kind='cols'; const f=doc.frames[fi]; const C=Opts.columns(f); if (C.length){ const ci=Math.floor(rnd()*C.length); res = rnd()<.5 ? Opts.placement(doc, fi, ci, pick(['T','t','c','b'])) : Opts.width(doc, fi, ci, Math.floor(rnd()*C[ci].cols.length), +(0.1+rnd()*0.8).toFixed(2)); } expect={frames:N}; }
    else if (r<.88 && N){
      /* blocchi colorati (16-blocks.js) */
      kind='blk'; const q=rnd(); const d=Blocks.defined(doc);
      const sw=pick(Blocks.SWATCHES)[1], hex='#'+Math.floor(rnd()*0xffffff).toString(16).padStart(6,'0');
      if (q<.35){ const key=pick([...Blocks.MENU.map(m=>m[0]), 'oss','eser','prop','legge']); res=Blocks.insert(doc, key, {fromCode:false, sel:null, cur:fi, colored:rnd()<.5, color:rnd()<.5?sw:null}); kind='blk-ins'; }
      else if (q<.55 && d.length){ res=Blocks.setColor(doc, pick(d).env, rnd()<.7?sw:hex); kind='blk-color'; }
      else if (q<.70 && d.length){ const envs=[]; for (const f of doc.frames) Scan.walk(f.node, n=>{ if (n.type==='env' && d.some(x=>x.env===n.name)) envs.push(n); });
        if (envs.length){ const n=pick(envs); const g=Blocks.localGroup(doc, n); const off=g && rnd()<.4; res=Blocks.localColor(doc, n, off?null:sw); kind='blk-local'; if (off && res) expect={frames:N, lost:1}; } }
      else if (q<.78){ res=Blocks.setStyle(doc, rnd()<.5); kind='blk-style'; }
      else if (q<.88){ res=Blocks.setMode(doc, pick(['beamer','tcb'])); if (res && res.error) res=null; kind='blk-mode'; }
      else { res=Blocks.addCollection(doc, pick(Object.keys(Blocks.COLLECTIONS))); kind='blk-coll'; }
      if (!expect) expect={frames:N};
    }
    else if (r<.89 && N){
      /* «Inserisci nel frame»: un oggetto di un altro frame, al cursore o in fondo al frame */
      kind='insert'; St.cur=fi; const it=Insert.items(doc); const all=[...it.tikz, ...it.formula, ...it.tabella];
      if (all.length){ const x=pick(all); const code=rnd()<.4; res=Insert.insert(doc, x, code ? {fromCode:true, caret:Math.floor(rnd()*src.length), sel:null, cur:fi} : {fromCode:false, sel:null, cur:fi}); }
      expect={frames:N};
    }
    else if (r<.93 && N){
      /* overlay: «Mostra da questo passo» e «\pause qui» su una voce, un blocco o un oggetto */
      kind='ov'; const f=doc.frames[fi]; const c=[];
      Scan.walk(f.node, n=>{ if (n.type==='item'||(n.type==='env'&&n.role!=='columns'&&n.role!=='list')||n.type==='obj'){ c.push(n); if (n.type==='obj') return false; } if (n.type==='verb'||n.type==='raw') return false; });
      if (c.length){ const n=pick(c); const t={kind:n.type==='obj'?'obj':n.type, node:n, f}; res = rnd()<.6 ? Overlay.showFrom(doc, t, 1+Math.floor(rnd()*4)) : Overlay.pauseBefore(doc, t); }
      expect={frames:N};
    }
    else if (N){
      /* il testo nella slide: titolo del frame, voce di elenco, titolo o corpo di un blocco (come TextEdit) */
      kind='text'; const f=doc.frames[fi]; const cands=[];
      if (f.titleRange) cands.push([f.titleRange.cs, f.titleRange.ce, false]);
      Scan.walk(f.node, n=>{ if (n.type==='obj') return false;
        if (n.type==='item'){ const stop=n.children.find(c=>c.type==='env'||c.type==='verb'||c.type==='raw'||(c.type==='obj'&&(c.kind!=='formula'||c.display))); cands.push([n.cs, stop?stop.s:n.ce, false]); }
        if (n.type==='env' && (n.role==='block')){ if (n.title) cands.push([n.title.cs, n.title.ce, false]); cands.push([n.cs, n.ce, true]); } });
      if (cands.length){
        let [a,b,ml]=pick(cands); let com; [a,b,com]=Model.textRange(src, a, b); ml=ml||com;
        if (b>a || (ml && b>=a)){ let t=TextEdit.escPlain(pick(WORDS)); if (ml && rnd()<.5) t+='\n'+Model.indentAt(src,a)+TextEdit.escPlain(pick(WORDS));
          res={src:Model.replace(src,a,b,t), flash:[a,a+t.length]}; expect={frames:N, lost:comments(src.slice(a,b))}; }
      }
      if (!expect) expect={frames:N};
    }
    if (!kind) continue;
    stats.ops++; stats.kinds[kind]=(stats.kinds[kind]||0)+1;
    if (!res) continue;
    stats.applied++;
    const out=res.src; const d2=Model.build(out);
    const bad = m => { if (stats.bad.length<12) stats.bad.push({k, kind, m, around: out.slice(Math.max(0,(res.flash||[0])[0]-60), (res.flash||[0])[0]+120)}); };
    if (Scan.write(out, d2.root)!==out || Scan.check(d2.root).length) bad('albero');
    if (errs(d2)>e0) bad('errori del lettore: '+d2.issues.map(x=>x.msg).join('; '));
    if (expect && expect.frames!==undefined && d2.frames.length!==expect.frames) bad(`frame ${d2.frames.length} invece di ${expect.frames}`);
    if (expect && expect.titles && JSON.stringify(d2.frames.map(f=>f.title))!==JSON.stringify(expect.titles)) bad('ordine dei frame');
    const c2=comments(out); if (c2 < c0-(expect&&expect.lost||0)) bad(`commenti ${c2} invece di ${c0}`);
    /* solo il tratto toccato cambia */
    const dd=diff(src, out);
    if (kind==='move'){ const L=x=>x.split('\n').filter(l=>l.trim()).sort().join('\n'); if (L(src)!==L(out)) bad('lo spostamento ha cambiato delle righe'); }
    else if (kind==='del'){ if (dd.bo!==dd.p) bad('eliminare ha aggiunto testo'); }
    else if (res.flash && !res.multi && kind!=='blk-local'){
      /* prima e dopo il tratto dichiarato (con due caratteri di margine per gli a capo aggiunti) il testo è identico */
      const F0=Math.max(0,res.flash[0]-2), F1=Math.min(out.length,res.flash[1]+2), tail=out.length-F1;
      if (out.slice(0,F0)!==src.slice(0,F0) || out.slice(F1)!==src.slice(src.length-tail) || src.length-tail<F0) bad(`cambiato fuori dal tratto ${res.flash[0]}-${res.flash[1]}`);
    }
    if (kind==='blk-color' && src.split('\n').length!==out.split('\n').length) bad('il colore ha cambiato più di una riga');
    if (kind==='blk-color'){ const a=src.split('\n'), b=out.split('\n'); if (a.filter((l,i)=>l!==b[i]).length!==1) bad('il colore ha cambiato più di una riga'); }
    stats.touched=(stats.touched||0)+(Math.max(dd.ao, dd.bo)-dd.p);
    stats.len=(stats.len||0)+src.length;
    src=out;
  }
  stats.final=src.length;
  return stats;
}'''

async def main():
    async with async_playwright() as p:
        b, pg, errors = await open_app(p)
        files = sorted((HERE.parent/'esempi').glob('*.tex')) + sorted((HERE/'corpus').glob('*.tex'))
        tot = {'ops':0, 'applied':0, 'kinds':{}, 'bad':[]}; touched=0; length=0
        for i, f in enumerate(files):
            st = await pg.evaluate(FUZZ, [read(f), N, 1234+i])
            tot['ops']+=st['ops']; tot['applied']+=st['applied']; touched+=st.get('touched',0); length+=st.get('len',1)
            for k,v in st['kinds'].items(): tot['kinds'][k]=tot['kinds'].get(k,0)+v
            for x in st['bad']: x['file']=f.name; tot['bad'].append(x)
            print(f'{f.name}: {st["applied"]}/{st["ops"]} modifiche applicate, problemi {len(st["bad"])}')
        print('\nmodifiche:', tot['ops'], '· applicate:', tot['applied'], '·', json.dumps(tot['kinds']))
        print(f'testo toccato in media: {100*touched/max(1,length):.2f}% del sorgente per modifica')
        for x in tot['bad'][:10]: print('  PROBLEMA', json.dumps(x, ensure_ascii=False)[:500])
        print('ERRORI JS', errors)
        await b.close()
        sys.exit(0 if not tot['bad'] and not errors else 1)
asyncio.run(main())
