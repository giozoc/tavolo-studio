"""Gli esempi e i documenti scritti dall'editor compilano con pdflatex (serve LaTeX installato, con beamer e tcolorbox).
Blocchi colorati: ogni tipo (nativo di beamer, colorato, personalizzato), nei due modi (solo beamer e tcolorbox), con un
colore libero, un colore solo per un blocco e lo stile dei blocchi, costruiti con le stesse funzioni dei pulsanti.
I file compilati restano in tests/out/ (ignorata da Git)."""
import asyncio, sys, pathlib, subprocess, shutil, re
from playwright.async_api import async_playwright
from harness import open_app

HERE = pathlib.Path(__file__).parent
OUT = HERE/'out'
results = []
def check(name, ok, detail=''):
    results.append((name, ok)); print(('OK   ' if ok else 'FAIL ')+name+('' if ok else '  → '+str(detail)[:900]))

def compile_tex(name, src):
    OUT.mkdir(exist_ok=True)
    f = OUT/(name+'.tex'); f.write_text(src)
    try:
        r = subprocess.run(['pdflatex', '-interaction=nonstopmode', '-halt-on-error', f.name], cwd=OUT, capture_output=True, text=True, timeout=600)
    except subprocess.TimeoutExpired:
        return False, 'tempo scaduto'
    log = (OUT/(name+'.log')).read_text(errors='replace') if (OUT/(name+'.log')).exists() else r.stdout
    errs = [l for l in log.splitlines() if l.startswith('!')]
    return r.returncode==0 and not errs and (OUT/(name+'.pdf')).exists(), '\n'.join(errs[:5]) or log[-800:]

BASE = r"""\documentclass[aspectratio=169,italian]{beamer}
\usetheme{Madrid}
\usepackage[T1]{fontenc}
\usepackage{babel}
\usepackage{amsmath}

\title{Tutti i blocchi}
\author{Tavolo Beamer}

\begin{document}

\begin{frame}{Nativi}
\end{frame}

\begin{frame}{Colorati}
\end{frame}

\end{document}
"""
BUILD = r'''([src, mode])=>{
  let s=src; const ap = r => { if (!r || r.error) throw new Error(r ? r.error : 'operazione non applicata'); s=r.src; };
  const doc = () => Model.build(s);
  /* un frame per blocco, così nel PDF si vedono tutti (un frame troppo pieno taglia quello che non ci sta) */
  const frame = () => { const d=doc(); ap(FrameOps.add(d, d.frames.length-1, 'Blocco')); return doc().frames.length-1; };
  const at = fi => ({fromCode:false, sel:null, cur:fi});
  /* i blocchi di beamer senza colori propri, e i tipi che passano da \newtheorem */
  for (const k of ['block','alertblock','exampleblock','def','thm','lem','cor','proof','oss','eser','prop']){ const fi=frame(); ap(Blocks.insert(doc(), k, {...at(fi), title: k==='proof' ? undefined : 'Titolo'})); }
  /* tutti i tipi colorati, nel modo dato */
  for (const k of Object.keys(Blocks.TYPES)){ const fi=frame(); ap(Blocks.insert(doc(), k, {...at(fi), colored:true, mode, title:'Prova'})); }
  { const fi=frame(); ap(Blocks.custom(doc(), 'Congettura', 'violet', {...at(fi), mode})); }
  ap(Blocks.setColor(doc(), 'defblock', '#1F6FEB'));
  let node=null; for (const f of doc().frames) Scan.walk(f.node, n=>{ if (!node && n.type==='env' && n.name==='thmblock') node=n; }); ap(Blocks.localColor(doc(), node, 'orange'));
  ap(Blocks.setStyle(doc(), false));
  if (mode==='beamer'){ const p=s.indexOf('\\begin{exblock}'); s=s.slice(0,p)+'\\begin{exblock}<2->'+s.slice(p+'\\begin{exblock}'.length); }
  return s;
}'''

async def main():
    if not shutil.which('pdflatex'):
        print('pdflatex non trovato: prove saltate'); sys.exit(0)
    async with async_playwright() as p:
        b, pg, errors = await open_app(p)
        for f in sorted((HERE.parent/'esempi').glob('*.tex')):
            ok, det = compile_tex('esempio-'+f.stem, f.read_text())
            check(f'l\'esempio {f.name} compila', ok, det)
        for mode in ['beamer', 'tcb']:
            src = await pg.evaluate(BUILD, [BASE, mode])
            d = await pg.evaluate('s=>{ const d=Model.build(s); return {frames:d.frames.length, issues:d.issues.length, same:Scan.write(s,d.root)===s}; }', src)
            check(f'blocchi ({mode}): il documento scritto dall\'editor si rilegge identico, senza errori', d['frames']>20 and d['issues']==0 and d['same'], d)
            ok, det = compile_tex('blocchi-'+mode, src)
            check(f'blocchi ({mode}): ogni tipo di blocco compila con pdflatex', ok, det)
            if ok and shutil.which('pdftotext'):
                txt = subprocess.run(['pdftotext', OUT/('blocchi-'+mode+'.pdf'), '-'], capture_output=True, text=True, timeout=60).stdout.replace('\ufb01','fi')
                want = ['Teorema', 'Corollario', 'Osservazione', 'Congettura'] if mode=='beamer' else ['Teorema 1: Prova', 'Corollario 1: Prova', 'Congettura 1']
                miss = [w for w in want if w not in txt] + [w for w in ['Theorem','Corollary','Definition'] if w in txt]
                check(f'blocchi ({mode}): nel PDF i nomi sono in italiano', not miss, miss)
        # overlay: per ogni frame e ogni passo, le parole visibili nell'editor sono quelle della pagina del PDF di beamer
        casi = (HERE/'casi-overlay.tex').read_text()
        ok, det = compile_tex('casi-overlay', casi)
        check('i casi di overlay compilano', ok, det)
        if ok and shutil.which('pdftotext') and shutil.which('pdfinfo'):
            info = subprocess.run(['pdfinfo', OUT/'casi-overlay.pdf'], capture_output=True, text=True).stdout
            n = int(re.search(r'Pages:\s+(\d+)', info).group(1))
            words = lambda t: ' '.join(re.findall(r'\b(F\w+|[A-Z]{3})\b', t))
            pdf = [words(subprocess.run(['pdftotext', '-f', str(i), '-l', str(i), OUT/'casi-overlay.pdf', '-'], capture_output=True, text=True).stdout) for i in range(1, n+1)]
            await pg.evaluate('t=>loadText(t,"casi-overlay.tex")', casi); await pg.wait_for_timeout(200)
            VIS = r'''()=>{ const el=document.getElementById('slide'); const out=[]; const w=document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
              while (w.nextNode()){ const t=w.currentNode; if (t.parentElement.closest('.ov-hid,.ov-gone')) continue; out.push(t.textContent); }
              return out.join(' '); }'''
            ed_pages = []
            for i in range(await pg.evaluate('St.doc.frames.length')):
                await pg.evaluate(f'Frames.go({i})'); await pg.wait_for_timeout(60)
                for st in await pg.evaluate('Overlay.info().steps'):
                    await pg.evaluate(f'Overlay.go({st})'); ed_pages.append(words(await pg.evaluate(VIS)))
            check(f'overlay: stesso numero di passi del PDF ({len(pdf)} pagine)', len(ed_pages)==len(pdf), [len(ed_pages), len(pdf)])
            diff = [(k+1, a, b) for k,(a,b) in enumerate(zip(ed_pages, pdf)) if a!=b]
            check('overlay: a ogni passo si vede quello che si vede nel PDF', not diff, diff[:5])
        # «Inserisci nel frame»: una presentazione senza pacchetti, con figure, formule e tabelle inserite dal pannello;
        # i pacchetti che l'editor aggiunge devono bastare a compilare
        import json as _json
        seed = {'tz-src':"\\usetikzlibrary{arrows.meta}\n\\begin{tikzpicture}\n  \\draw[-{Stealth}] (0,0) -- (2,1) node[right]{$\\vec v$};\n\\end{tikzpicture}\n\\begin{tikzpicture}\n  \\begin{axis}[width=5cm,height=3cm]\n    \\addplot{x^2};\n  \\end{axis}\n\\end{tikzpicture}\n\\begin{tikzcd}\n  A \\arrow[r] & B\n\\end{tikzcd}\n",
          'tl-doc':_json.dumps({'name':'f.tex','gaps':['',''],'fs':['\\begin{align*}\n  a &= b \\\\\n  c &= \\tfrac{1}{2}\n\\end{align*}']}),
          'tt-src':'\\begin{tabular}{lS}\n  \\toprule\n  Prova & {Valore} \\\\\n  \\midrule\n  A & 1.5 \\\\\n  \\bottomrule\n\\end{tabular}\n'}
        await pg.evaluate('s=>{ for (const [k,v] of Object.entries(s)) localStorage.setItem(k,v); }', seed)
        src = await pg.evaluate('''t=>{ let s=t; const doc=()=>Model.build(s);
          St.cur=1; const it=Insert.items(doc());
          for (const kind of ['tikz','formula','tabella']) for (const x of it[kind]){ const d=doc(); const fi=FrameOps.add(d, d.frames.length-1, 'Inserito'); s=fi.src; const r=Insert.insert(doc(), x, {fromCode:false, sel:null, cur:doc().frames.length-1}); s=r.src; }
          return s; }''', (HERE.parent/'esempi'/'vuota-metropolis.tex').read_text())
        ok, det = compile_tex('inserisci', src)
        check('«Inserisci»: con i pacchetti aggiunti dall\'editor la presentazione compila', ok, det)
        check('«Inserisci»: il preambolo ha tikz, pgfplots, tikz-cd, amsmath, booktabs, siunitx e la libreria', all(x in src for x in ['\\usepackage{tikz}','\\usepackage{pgfplots}','\\pgfplotsset{compat=1.18}','\\usepackage{tikz-cd}','\\usepackage{amsmath}','\\usepackage{booktabs}','\\usepackage{siunitx}','\\usetikzlibrary{arrows.meta}']), src[:600])
        # «Nuova presentazione»: quello che la finestra scrive compila, in configurazioni diverse
        CONF = {
          'nuova-madrid': {'title':'Cinematica', 'author':'Maria Rossi', 'theme':'Madrid', 'aspect':'169', 'pkgs':{'amsmath':True,'tikz':True,'pgfplots':True,'booktabs':True,'siunitx':True}, 'blocks':'matematica', 'blockmode':'beamer'},
          'nuova-metropolis': {'title':'Esperimenti', 'subtitle':'Laboratorio', 'theme':'metropolis', 'aspect':'43', 'blocks':'fisica', 'blockmode':'tcb'},
          'nuova-warsaw': {'title':'A talk', 'theme':'Warsaw', 'italian':False, 'pkgs':{'amsmath':False,'booktabs':False}, 'sections':['Intro','Results']},
          'nuova-cambridge': {'title':'Prezzi al 10% & sconti #1', 'theme':'CambridgeUS', 'color':'beaver', 'toc':False, 'date':'1 dicembre 2026', 'sections':[]},
        }
        for name, o in CONF.items():
            tex = await pg.evaluate('o=>NewDoc.generate(o)', o)
            d = await pg.evaluate('s=>{ const d=Model.build(s); return {issues:d.issues.length, same:Scan.write(s,d.root)===s, frames:d.frames.length}; }', tex)
            ok, det = compile_tex(name, tex)
            check(f'«Nuova presentazione» ({name}): si rilegge senza errori e compila', ok and d['issues']==0 and d['same'] and d['frames']>=1, [d, det])
        # Esporta .zip: estratto in una cartella, compila così com'è (il .tex, il CSV del grafico, l'immagine)
        import base64 as _b64, zipfile as _zf, io as _io
        png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
        tex = (HERE.parent/'esempi'/'cinematica.tex').read_text().replace('\\begin{frame}{Conclusioni}', '\\begin{frame}{Dati}\n  \\includegraphics[width=3cm]{logo}\n  \\begin{tikzpicture}\n    \\begin{axis}[width=5cm,height=3cm]\n      \\addplot table[col sep=comma] {misure.csv};\n    \\end{axis}\n  \\end{tikzpicture}\n\\end{frame}\n\n\\begin{frame}{Conclusioni}')
        await pg.evaluate('([p,c])=>{ localStorage.setItem("bm-files", JSON.stringify({"logo.png":p})); localStorage.setItem("bm-data", JSON.stringify({"misure.csv":c})); }', [png, 'x,y\n0,1\n1,3\n2,2\n'])
        await pg.reload(); await pg.wait_for_function('window.__mjReady===true')
        await pg.evaluate('t=>{ loadText(t,"lezione.tex"); }', tex); await pg.wait_for_timeout(200)
        b64 = await pg.evaluate('async()=>{ const z=Export.zip(); const a=new Uint8Array(await z.blob.arrayBuffer()); let s=""; for (const x of a) s+=String.fromCharCode(x); return btoa(s); }')
        d = OUT/'zip'; shutil.rmtree(d, ignore_errors=True); d.mkdir(parents=True)
        _zf.ZipFile(_io.BytesIO(_b64.b64decode(b64))).extractall(d)
        r = subprocess.run(['pdflatex', '-interaction=nonstopmode', '-halt-on-error', 'lezione.tex'], cwd=d, capture_output=True, text=True, timeout=600)
        check('Esporta .zip: estratto, compila con il CSV e l\'immagine', r.returncode==0 and (d/'lezione.pdf').exists() and sorted(x.name for x in d.iterdir() if x.suffix in ('.tex','.csv','.png'))==['lezione.tex','logo.png','misure.csv'], r.stdout[-600:])
        # dopo 50 modifiche casuali dalla vista (le stesse funzioni dei pulsanti) il file compila ancora
        RANDOM50 = r'''([src, seed])=>{
          let s=seed>>>0; const rnd=()=>{ s=(s*1664525+1013904223)>>>0; return s/4294967296; }; const pick=a=>a[Math.floor(rnd()*a.length)];
          let t=src; const log=[];
          for (let k=0; k<50; k++){
            const d=Model.build(t); const N=d.frames.length; const fi=Math.floor(rnd()*N); const f=d.frames[fi]; let r=null; const q=rnd(); let what='';
            if (q<.08){ what='nuovo frame'; r=FrameOps.add(d, fi); }
            else if (q<.14){ what='duplica'; r=FrameOps.duplicate(d, fi); }
            else if (q<.19 && N>2){ what='elimina'; r=FrameOps.remove(d, fi); }
            else if (q<.27){ what='sposta'; r=FrameOps.move(d, fi, Math.floor(rnd()*(N+1))); }
            else if (q<.42 && f.node.kind!=='maketitle'){ what='inserisci'; r=Ins.insert(d, pick(['list','enum','cols','block','alertblock','exampleblock','pause']), {fromCode:false, sel:null, cur:fi}); }
            else if (q<.50){ what='opzione'; r=Opts.toggle(d, fi, pick(['plain','allowframebreaks','t','b']), rnd()<.6); }
            else if (q<.57){ const C=Opts.columns(f); if (C.length){ what='colonne'; r=rnd()<.5 ? Opts.placement(d, fi, 0, pick(['T','t','c','b'])) : Opts.width(d, fi, 0, 0, +(0.2+rnd()*0.5).toFixed(2)); } }
            else if (q<.67){ what='blocco colorato'; r=Blocks.insert(d, pick(['def','thm','ex','proof','oss']), {fromCode:false, sel:null, cur:fi, colored:rnd()<.6}); }
            else if (q<.74){ what='colore'; const D=Blocks.defined(d); if (D.length) r=Blocks.setColor(d, pick(D).env, pick(Blocks.SWATCHES)[1]); }
            else if (q<.80){ what='stile blocchi'; r=Blocks.setStyle(d, rnd()<.5); }
            else if (q<.88){ what='overlay'; const c=[]; Scan.walk(f.node, n=>{ if (n.type==='item'||(n.type==='env'&&n.role==='block')){ c.push(n); } if (n.type==='obj') return false; });
              if (c.length){ const n=pick(c); r=Overlay.showFrom(d, {kind:n.type, node:n, f}, 1+Math.floor(rnd()*3)); } }
            else if (q<.94){ what='titolo'; if (f.titleRange){ const a=f.titleRange; const tx=TextEdit.escPlain(pick(['Nuovo titolo','Moto & forze','Al 100%'])); r={src:t.slice(0,a.cs)+tx+t.slice(a.ce)}; } }
            else { what='inserisci oggetto'; St.cur=fi; const it=Insert.items(d); const all=[...it.tikz.filter(x=>!/&/.test(x.tex)), ...it.formula, ...it.tabella]; if (all.length) r=Insert.insert(d, pick(all), {fromCode:false, sel:null, cur:fi}); }
            if (r && r.src && !r.error){ t=r.src; log.push(what); }
          }
          return {t, log, issues:Model.build(t).issues.length};
        }'''
        for i, (ex, seed) in enumerate([('cinematica.tex', 11), ('blocchi-colorati.tex', 23)]):
            r = await pg.evaluate(RANDOM50, [(HERE.parent/'esempi'/ex).read_text(), seed])
            ok, det = compile_tex(f'casuale-{i}', r['t'])
            check(f'dopo 50 modifiche casuali dalla vista ({ex}, {len(r["log"])} applicate) il file compila', ok and r['issues']==0, [det, r['log'][-8:]])
        check('nessun errore JavaScript', not errors, errors)
        await b.close()
    ok=sum(1 for _,o in results if o); print(f'\n{ok}/{len(results)} scenari superati'); sys.exit(0 if ok==len(results) else 1)
asyncio.run(main())
