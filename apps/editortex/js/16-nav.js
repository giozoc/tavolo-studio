/* ============ PIEGATURA, COMMENTI, VAI ALLA DEFINIZIONE (PIANO-EDITORTEX.md, fase E5) ============
   - Piegatura: ogni \begin…\end (non document) e ogni sezione, fino alla sezione dello stesso livello che segue;
     le frecce sono nel margine, come in Visual Studio Code.
   - Commenta/scommenta le righe: Cmd/Ctrl+/ (la scorciatoia di Monaco) e Cmd/Ctrl+Maiusc+7, che è la stessa cosa
     sulla tastiera italiana, dove / sta sul 7. Il commento di LaTeX è % (latex-monarch.js).
   - Vai alla definizione (F12, Cmd/Ctrl+clic, o il menu contestuale): da \ref{x} (\eqref, \cref…) alla \label{x},
     anche in un altro file; da \cite{x} alla voce del .bib; da \input{x} e \include{x} al file. */
const Nav = (() => {
  const LEVEL = TexIndex.LEVEL;

  function folding(model){
    const s = TexIndex.blank(model.getValue()), out = [], st = [];
    const lineOf = off => model.getPositionAt(off).lineNumber;
    for (const m of s.matchAll(/\\(begin|end)\s*\{([^{}]+)\}/g)){
      if (m[2] === 'document') continue;
      if (m[1] === 'begin') st.push({ name: m[2], line: lineOf(m.index) });
      else { const k = st.map(x => x.name).lastIndexOf(m[2]); if (k >= 0){ const o = st[k]; st.length = k; const e = lineOf(m.index); if (e > o.line) out.push({ start: o.line, end: e }); } }
    }
    /* le sezioni: fino alla riga prima della prossima dello stesso livello o più alta, o di \end{document} */
    const heads = [];
    for (const m of s.matchAll(/\\(part|chapter|section|subsection|subsubsection)\*?(?![a-zA-Z])/g)) heads.push({ level: LEVEL[m[1]], line: lineOf(m.index) });
    const endDoc = /\\end\s*\{document\}/.exec(s), last = endDoc ? lineOf(endDoc.index) - 1 : model.getLineCount();
    heads.forEach((h, i) => {
      let e = last;
      for (let j = i + 1; j < heads.length; j++) if (heads[j].level <= h.level){ e = heads[j].line - 1; break; }
      while (e > h.line && !model.getLineContent(e).trim()) e--;
      if (e > h.line) out.push({ start: h.line, end: e });
    });
    return out;
  }

  /* che cosa c'è sotto la posizione: {cmd, key} dentro un \ref{…}, \cite{…}, \input{…}, o null */
  function argAt(line, col){
    const re = /\\([a-zA-Z]+)\*?(?:\[[^\]]*\]){0,2}\{([^{}]*)\}/g;
    let m;
    while ((m = re.exec(line))){
      const open = m.index + m[0].length - m[2].length - 1;   /* la posizione di { */
      if (col - 1 < m.index || col - 1 > m.index + m[0].length) continue;
      /* in una lista con le virgole, la voce sotto il cursore */
      let key = m[2], p = col - 1 - (open + 1);
      if (p >= 0 && p <= m[2].length){ const a = m[2].lastIndexOf(',', p - 1) + 1, b = m[2].indexOf(',', p); key = m[2].slice(a, b < 0 ? undefined : b); }
      else key = m[2].split(',')[0];
      return { cmd: m[1], key: key.trim() };
    }
    return null;
  }
  async function definition(){
    const ed = Editor.editor(), model = ed && ed.getModel(), pos = ed && ed.getPosition();
    if (!model || !pos || !Project.isTex(Editor.current() || '')) return false;
    const a = argAt(model.getLineContent(pos.lineNumber), pos.column);
    if (!a || !a.key){ toast('Vai alla definizione: metti il cursore su un \\ref{…}, un \\cite{…} o un \\input{…}'); return false; }
    await Project.refresh();
    let target = null;
    if (/^(ref|eqref|pageref|autoref|cref|Cref|nameref|vref|labelcref|cpageref)$/.test(a.cmd)){
      const l = Project.labels().find(x => x.key === a.key);
      if (l) target = { rel: l.rel, line: l.line, find: '\\label{' + a.key + '}' };
      else { toast(`Nessuna \\label{${a.key}} nella cartella`); return false; }
    } else if (/cite/.test(a.cmd)){
      const b = Project.bibs().find(x => x.key === a.key);
      if (b) target = { rel: b.rel, line: b.line, find: a.key };
      else { toast(`Nessuna voce «${a.key}» nei file .bib della cartella`); return false; }
    } else if (/^(input|include|subfile)$/.test(a.cmd)){
      const r = Project.resolve(a.key);
      if (r) target = { rel: r, line: 1 };
      else { toast(`Il file «${a.key}» non è nella cartella`); return false; }
    } else { toast('Vai alla definizione: metti il cursore su un \\ref{…}, un \\cite{…} o un \\input{…}'); return false; }
    const t = await Editor.open(target.rel); if (!t) return false;
    const line = Math.min(target.line, t.model.getLineCount()), text = t.model.getLineContent(line);
    const c = target.find ? text.indexOf(target.find) : -1;
    const e = Editor.editor();
    if (c >= 0) e.setSelection({ startLineNumber: line, startColumn: c + 1, endLineNumber: line, endColumn: c + 1 + target.find.length });
    else e.setPosition({ lineNumber: line, column: 1 });
    e.revealLineInCenterIfOutsideViewport(line); e.focus();
    return true;
  }

  Bus.on('monaco', (monaco, ed) => {
    monaco.languages.registerFoldingRangeProvider('latex', { provideFoldingRanges: model => folding(model) });
    const K = monaco.KeyMod, C = monaco.KeyCode;
    ed.addCommand(K.CtrlCmd | K.Shift | C.Digit7, () => ed.getAction('editor.action.commentLine').run());
    ed.addAction({ id: 'tavolo.definizione', label: 'Vai alla definizione', keybindings: [C.F12], contextMenuGroupId: 'navigation', contextMenuOrder: 1, run: () => definition() });
    /* Cmd/Ctrl+clic su \ref, \cite, \input */
    ed.onMouseUp(e => {
      const ev = e.event, mod = navigator.platform.startsWith('Mac') ? ev.metaKey : ev.ctrlKey;
      if (!mod || ev.altKey || !e.target || !e.target.position) return;
      const model = ed.getModel(); if (!model) return;
      if (argAt(model.getLineContent(e.target.position.lineNumber), e.target.position.column)){ ed.setPosition(e.target.position); definition(); }
    });
  });
  return { folding, argAt, definition };
})();
