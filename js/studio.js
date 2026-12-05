/* ============ TAVOLO STUDIO: schede, tema comune e ponte tra gli editor ============
   Ogni editor resta un'applicazione a sé in apps/<nome>/ e gira nel suo iframe, della stessa origine dello Studio:
   così i nomi globali dei quattro non si scontrano e ciascuno conserva il proprio salvataggio (tz-, tl-, tt-, bm- in localStorage).
   Lo Studio aggiunge la barra delle schede, un solo tema per tutti e l'inoltro dei messaggi del ponte tra gli editor
   (TableTeX → MathTeX, Beamer → TikZ, MathTeX e TableTeX), che fuori dallo Studio passa da una finestra all'altra.
   Tavolo EditorTeX (PIANO-EDITORTEX.md) gira solo nell'app per PC: sul sito la sua scheda mostra la pagina «Scarica la
   versione desktop» (#etx in index.html) e apps/editortex/ non si carica. Tavolo Beamer non ha più la scheda: l'indirizzo
   #beamer porta all'EditorTeX; resta raggiungibile da TavoloStudio.show('beamer') finché la fase E6 non lo toglie. */
(()=>{
  const $ = id => document.getElementById(id);
  const store = { get(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }, set(k,v){ try{ localStorage.setItem(k,v); }catch(e){} } };
  /* versione dei file: cambia a ogni rilascio, così il browser non usa script vecchi dalla cache (vedi README) */
  const V = '2026-12-01';
  const APPS = {
    tikz:     {name:'TikZ',     src:'apps/tikz/index.html?v='+V,     theme:'tz-theme'},
    mathtex:  {name:'MathTeX',  src:'apps/mathtex/index.html?v='+V,  theme:'tl-theme'},
    tabletex: {name:'TableTeX', src:'apps/tabletex/index.html?v='+V, theme:'tt-theme'},
    editortex:{name:'EditorTeX',src:'apps/editortex/index.html?v='+V,theme:'et-theme', desktop:true},
    beamer:   {name:'Beamer',   src:'apps/beamer/index.html?v='+V,   theme:'bm-theme'},   /* senza scheda, fino alla fase E6 */
  };
  /* nell'app per PC il preload espone window.tavoloDesktop; sul sito non c'è */
  const DESKTOP = !!window.tavoloDesktop;
  /* gli indirizzi di Tavolo Beamer portano all'EditorTeX, che lo sostituisce */
  const route = a => a==='beamer' ? 'editortex' : a;
  const frames = {};   /* gli iframe nascosti restano disposti (visibility): gli editor misurano lo spazio all'avvio */
  let cur = null;

  /* ---------- tema: uno per tutti; lo scrive anche nelle chiavi dei singoli editor ---------- */
  const theme = () => store.get('ts-theme');
  function applyTheme(doc){
    const t=theme(); const r=doc.documentElement;
    if (t) r.setAttribute('data-theme', t); else r.removeAttribute('data-theme');
    if (doc===document){
      /* la barra del telefono segue il tema scelto a mano; senza scelta decidono le media query dei meta */
      for (const m of doc.querySelectorAll('meta[name="theme-color"]')){
        const light = m.getAttribute('media').includes('light');
        if (t) m.setAttribute('content', t==='dark' ? '#101319' : '#e9ecf1');
        else m.setAttribute('content', light ? '#e9ecf1' : '#101319');
      }
    }
  }
  $('s-theme').onclick=()=>{
    const t=theme();
    const dark = t ? t==='dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    const next = dark ? 'light' : 'dark';
    store.set('ts-theme', next);
    for (const a of Object.values(APPS)) store.set(a.theme, next);
    applyTheme(document);
    for (const f of Object.values(frames)) { try { applyTheme(f.contentDocument); } catch(e){} }
  };
  applyTheme(document);

  /* ---------- editor nei loro iframe ---------- */
  function makeFrame(app, hash=''){
    const old=frames[app]; if (old) old.remove();
    const f=document.createElement('iframe');
    f.title='Tavolo '+APPS[app].name; f.dataset.app=app;
    f.allow='clipboard-read; clipboard-write; fullscreen';   /* fullscreen: «Presenta» di Tavolo Beamer */
    f.addEventListener('load', ()=>{
      try {
        const d=f.contentDocument;
        /* il nome e il tema sono già nella barra dello Studio */
        const st=d.createElement('style'); st.id='studio-css';
        st.textContent='.brand,#b-theme{display:none!important}';
        d.head.appendChild(st);
        applyTheme(d);
      } catch(e){}
    });
    f.src=APPS[app].src+hash;
    f.classList.toggle('off', app!==cur);
    $('frames').appendChild(f);
    frames[app]=f;
    return f;
  }
  function show(app, {push=true}={}){
    if (!APPS[app]) app=null;
    cur=app;
    /* sul sito l'EditorTeX è una pagina dello Studio, senza iframe */
    const page = app && APPS[app].desktop && !DESKTOP;
    $('home').hidden = !!app;
    $('etx').hidden = !page;
    /* la barra della cartella dello Studio (js/cartella.js, per Beamer) non serve sull'EditorTeX, che ha la sua */
    document.body.dataset.app = app || '';
    if (app && !page && !frames[app]) makeFrame(app);
    for (const [k,f] of Object.entries(frames)) f.classList.toggle('off', k!==app);
    document.querySelectorAll('.tab').forEach(t=>t.setAttribute('aria-selected', String(t.dataset.app===app)));
    document.title = app ? 'Tavolo '+APPS[app].name+' · Tavolo Studio' : 'Tavolo Studio';
    if (app) store.set('ts-app', app);
    if (push) history.replaceState(null, '', location.pathname+location.search+(app ? '#'+app : ''));
    if (app && !page) setTimeout(()=>{ try { frames[app].contentWindow.focus(); } catch(e){} }, 0);
  }
  document.querySelectorAll('[data-app]').forEach(b=>{ if (b.tagName==='BUTTON') b.onclick=()=>show(b.dataset.app); });
  $('s-home').onclick=()=>show(null);
  /* frecce sinistra/destra tra le schede */
  document.querySelector('.tabs').addEventListener('keydown', e=>{
    if (e.key!=='ArrowLeft' && e.key!=='ArrowRight') return;
    const tabs=[...document.querySelectorAll('.tab:not([hidden])')]; const k=tabs.indexOf(document.activeElement); if (k<0) return;
    const n=tabs[(k+(e.key==='ArrowRight'?1:tabs.length-1))%tabs.length]; n.focus(); show(n.dataset.app); e.preventDefault();
  });
  window.addEventListener('hashchange', ()=>{
    const a=location.hash.slice(1), r=route(a);
    show(r, {push:r!==a});
  });

  /* ---------- ponte tra gli editor ----------
     Un editor chiede di aprire un oggetto in un altro (studio:open, con l'oggetto nel frammento #<da>=<base64 di
     {id, tex, …}>): lo Studio ricarica la scheda di destinazione con quel frammento e ricorda il ponte (id → chi l'ha
     aperto). Le modifiche che tornano (tavolo:snippet; tavolo:formula di MathTeX per TableTeX) vanno solo all'editor
     che ha aperto quel ponte; «Fatto» (studio:done) riporta alla sua scheda, gli manda tavolo:done e riapre l'altro
     editor com'era, con il lavoro salvato prima. Possono esserci due ponti aperti alla volta (Beamer → TableTeX →
     MathTeX, o EditorTeX → TableTeX → MathTeX). Si accettano solo messaggi della propria origine che vengono dai propri iframe. */
  const ROUTES = {tabletex:['mathtex'], tikz:['mathtex'], beamer:['tikz','mathtex','tabletex'], editortex:['tikz','mathtex','tabletex']};
  const bridges = new Map();   /* id → {from, to} */
  const fromFrame = src => Object.keys(frames).find(k=>frames[k].contentWindow===src);
  const tab = app => document.querySelector(`.tab[data-app="${app}"]`);
  function idOf(hash, from){
    const m=new RegExp('^#'+from+'=([^&]+)').exec(hash||''); if (!m) return null;
    try { const d=JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(m[1]))))); return d && d.id!=null ? String(d.id) : null; } catch(e){ return null; }
  }
  function mark(app){
    const t=tab(app); if (!t) return;
    const by=[...bridges.values()].filter(b=>b.to===app).map(b=>APPS[b.from].name);
    t.classList.toggle('ponte', by.length>0);
    const dot=t.querySelector('.dot'); if (dot) dot.title = by.length ? 'Sta lavorando per Tavolo '+by.join(' e ') : '';
  }
  function post(app, msg){ const f=frames[app]; if (f) f.contentWindow.postMessage(msg, location.origin); }
  window.addEventListener('message', e=>{
    if (e.origin!==location.origin) return;
    const d=e.data, from=fromFrame(e.source); if (!d || !from || typeof d.type!=='string') return;
    if (d.type==='studio:open'){
      const to=d.app; if (!(ROUTES[from]||[]).includes(to)) return;
      const id=idOf(d.hash, from); if (id===null) return;
      /* un ponte che era aperto verso la stessa scheda si chiude: la scheda si ricarica con l'oggetto nuovo */
      for (const [k,b] of bridges) if (b.to===to) bridges.delete(k);
      bridges.set(id, {from, to});
      makeFrame(to, d.hash);
      mark(to); show(to);
    }
    else if (d.type==='tavolo:snippet' || d.type==='tavolo:formula'){
      const b=bridges.get(String(d.id)); if (!b || b.to!==from) return;
      post(b.from, d);
    }
    else if (d.type==='studio:done'){
      const b=bridges.get(String(d.id)); if (!b || b.to!==from) return;
      bridges.delete(String(d.id));
      show(b.from);
      post(b.from, {type:'tavolo:done', id:d.id});
      makeFrame(b.to);
      /* i ponti aperti da quella scheda ricaricata non hanno più chi li ascolta */
      for (const [k,x] of bridges) if (x.from===b.to){ bridges.delete(k); mark(x.to); }
      mark(b.to);
    }
  });

  window.TavoloStudio = {show, frames, apps:APPS, bridges, desktop:DESKTOP};
  const start = location.hash.slice(1);
  /* l'ultima scheda: sul sito chi aveva lasciato Beamer ritrova l'EditorTeX; nell'app Beamer serve ancora alla
     cartella di lavoro (js/cartella.js) finché la fase E1 non la porta nell'EditorTeX */
  const last = store.get('ts-app');
  if (APPS[start]) show(route(start));
  else show(DESKTOP ? last : route(last), {push:false});
})();
