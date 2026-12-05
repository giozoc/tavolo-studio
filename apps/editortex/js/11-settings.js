/* ============ IMPOSTAZIONI (l'icona ⚙ in basso nella barra delle attività, o Preferenze… nel menu dell'app) ============
   Per ora il motore (decisione 3: pdfLaTeX, oppure XeLaTeX o LuaLaTeX) e la compilazione automatica (decisione 2,
   spenta all'inizio). Si salvano nelle impostazioni dell'app (impostazioni.json nella cartella dei dati) e valgono per
   tutte le cartelle e tutte le finestre. */
const Prefs = (() => {
  const P = D && D.prefs;
  let cur = { engine: 'pdflatex', autoCompile: false };
  const dlg = $('settings');
  function show(p){
    cur = p || cur;
    $('set-engine').value = cur.engine;
    $('set-auto').checked = !!cur.autoCompile;
  }
  async function open(){
    if (P) show(await P.get());
    if (!dlg.open) dlg.showModal();
    $('set-engine').focus();
  }
  $('set-engine').onchange = async () => { if (P) show(await P.set({ engine: $('set-engine').value })); };
  $('set-auto').onchange = async () => { if (P) show(await P.set({ autoCompile: $('set-auto').checked })); };
  $('a-settings').onclick = open;
  EditorTeX.cmds.preferences = open;
  if (P){ P.on(show); P.get().then(show); }
  return { open, get: () => ({ ...cur }) };
})();
