/* ============ COMPLETAMENTO (PIANO-EDITORTEX.md, fase E5) ============
   Con i suggerimenti di Monaco, solo dove servono (nel testo normale non compare niente):
   - \…            i comandi LaTeX comuni, con i loro argomenti da riempire (Tab passa al successivo)
   - \begin{…      gli ambienti; scegliendone uno arriva anche il suo \end{…}; \end{… propone l'ambiente aperto
   - \ref{ \eqref{ \pageref{ \cref{ …   le \label del progetto, con il file e la riga
   - \cite{ \citep{ \parencite{ …       le voci dei .bib della cartella, con autore, anno e titolo
   - \includegraphics{                  le immagini della cartella; \input{ \include{ i .tex
   E Invio dopo un \begin{…} scritto a mano chiude l'ambiente, se non è già chiuso. */
const Complete = (() => {
  /* [nome, snippet (senza la barra), descrizione] */
  const CMDS = [
    ['section', 'section{$1}', 'Sezione'], ['section*', 'section*{$1}', 'Sezione senza numero'], ['subsection', 'subsection{$1}', 'Sottosezione'],
    ['subsection*', 'subsection*{$1}', 'Sottosezione senza numero'], ['subsubsection', 'subsubsection{$1}', 'Sotto-sottosezione'], ['chapter', 'chapter{$1}', 'Capitolo'],
    ['part', 'part{$1}', 'Parte'], ['paragraph', 'paragraph{$1}', 'Paragrafo'], ['label', 'label{$1}', 'Etichetta'], ['ref', 'ref{$1}', 'Riferimento'],
    ['eqref', 'eqref{$1}', 'Riferimento a un\'equazione'], ['pageref', 'pageref{$1}', 'Pagina di un riferimento'], ['cref', 'cref{$1}', 'Riferimento (cleveref)'],
    ['cite', 'cite{$1}', 'Citazione'], ['citep', 'citep{$1}', 'Citazione tra parentesi (natbib)'], ['citet', 'citet{$1}', 'Citazione nel testo (natbib)'],
    ['parencite', 'parencite{$1}', 'Citazione tra parentesi (biblatex)'], ['textcite', 'textcite{$1}', 'Citazione nel testo (biblatex)'], ['footcite', 'footcite{$1}', 'Citazione in nota (biblatex)'],
    ['footnote', 'footnote{$1}', 'Nota a piè di pagina'], ['emph', 'emph{$1}', 'Enfasi'], ['textbf', 'textbf{$1}', 'Grassetto'], ['textit', 'textit{$1}', 'Corsivo'],
    ['texttt', 'texttt{$1}', 'Spaziatura fissa'], ['textsc', 'textsc{$1}', 'Maiuscoletto'], ['underline', 'underline{$1}', 'Sottolineato'], ['url', 'url{$1}', 'Indirizzo web'],
    ['href', 'href{$1}{$2}', 'Collegamento'], ['includegraphics', 'includegraphics[width=${1:0.8}\\textwidth]{$2}', 'Immagine'], ['input', 'input{$1}', 'Inserisce un file .tex'],
    ['include', 'include{$1}', 'Inserisce un capitolo (con \\clearpage)'], ['caption', 'caption{$1}', 'Didascalia'], ['centering', 'centering', 'Centra'], ['item', 'item ', 'Voce di un elenco'],
    ['usepackage', 'usepackage{$1}', 'Pacchetto'], ['documentclass', 'documentclass{$1}', 'Classe del documento'], ['title', 'title{$1}', 'Titolo'], ['author', 'author{$1}', 'Autore'],
    ['date', 'date{$1}', 'Data'], ['maketitle', 'maketitle', 'Stampa il titolo'], ['tableofcontents', 'tableofcontents', 'Indice'], ['newpage', 'newpage', 'Pagina nuova'],
    ['clearpage', 'clearpage', 'Pagina nuova (con le figure in sospeso)'], ['newcommand', 'newcommand{\\\\$1}{$2}', 'Nuovo comando'], ['renewcommand', 'renewcommand{\\\\$1}{$2}', 'Ridefinisce un comando'],
    ['bibliography', 'bibliography{$1}', 'Bibliografia (BibTeX)'], ['bibliographystyle', 'bibliographystyle{${1:plain}}', 'Stile della bibliografia'], ['addbibresource', 'addbibresource{$1}', 'File .bib (biblatex)'],
    ['printbibliography', 'printbibliography', 'Bibliografia (biblatex)'], ['hspace', 'hspace{$1}', 'Spazio orizzontale'], ['vspace', 'vspace{$1}', 'Spazio verticale'], ['noindent', 'noindent', 'Senza rientro'],
    ['frac', 'frac{$1}{$2}', 'Frazione'], ['dfrac', 'dfrac{$1}{$2}', 'Frazione grande'], ['tfrac', 'tfrac{$1}{$2}', 'Frazione piccola'], ['sqrt', 'sqrt{$1}', 'Radice'],
    ['sum', 'sum_{$1}^{$2}', 'Sommatoria'], ['prod', 'prod_{$1}^{$2}', 'Produttoria'], ['int', 'int_{$1}^{$2}', 'Integrale'], ['lim', 'lim_{$1}', 'Limite'],
    ['left', 'left( $1 \\right)', 'Parentesi che si adattano'], ['mathbb', 'mathbb{$1}', 'Lettere a doppio tratto'], ['mathbf', 'mathbf{$1}', 'Grassetto matematico'], ['mathrm', 'mathrm{$1}', 'Tondo matematico'],
    ['mathcal', 'mathcal{$1}', 'Calligrafico'], ['text', 'text{$1}', 'Testo dentro una formula'], ['vec', 'vec{$1}', 'Vettore'], ['hat', 'hat{$1}', 'Cappello'], ['bar', 'bar{$1}', 'Barra'],
    ['dot', 'dot{$1}', 'Punto (derivata)'], ['overline', 'overline{$1}', 'Sopralineato'], ['cdot', 'cdot', '·'], ['times', 'times', '×'], ['infty', 'infty', '∞'], ['partial', 'partial', '∂'],
    ['nabla', 'nabla', '∇'], ['leq', 'leq', '≤'], ['geq', 'geq', '≥'], ['neq', 'neq', '≠'], ['approx', 'approx', '≈'], ['pm', 'pm', '±'], ['to', 'to', '→'], ['Rightarrow', 'Rightarrow', '⇒'],
    ['alpha', 'alpha', 'α'], ['beta', 'beta', 'β'], ['gamma', 'gamma', 'γ'], ['delta', 'delta', 'δ'], ['Delta', 'Delta', 'Δ'], ['epsilon', 'epsilon', 'ε'], ['varepsilon', 'varepsilon', 'ε'],
    ['theta', 'theta', 'θ'], ['lambda', 'lambda', 'λ'], ['mu', 'mu', 'μ'], ['pi', 'pi', 'π'], ['rho', 'rho', 'ρ'], ['sigma', 'sigma', 'σ'], ['Sigma', 'Sigma', 'Σ'], ['tau', 'tau', 'τ'],
    ['phi', 'phi', 'φ'], ['varphi', 'varphi', 'φ'], ['omega', 'omega', 'ω'], ['Omega', 'Omega', 'Ω'],
    ['frametitle', 'frametitle{$1}', 'Titolo del frame (beamer)'], ['pause', 'pause', 'Pausa (beamer)'], ['alert', 'alert{$1}', 'Evidenzia (beamer)'], ['only', 'only<$1>{$2}', 'Solo in alcune slide (beamer)'],
  ];
  /* [nome, corpo, descrizione]: il corpo va tra \begin e \end */
  const ENVS = [
    ['itemize', '\t\\item $0', 'Elenco puntato'], ['enumerate', '\t\\item $0', 'Elenco numerato'], ['description', '\t\\item[$1] $0', 'Elenco descrittivo'],
    ['equation', '\t$0', 'Equazione numerata'], ['equation*', '\t$0', 'Equazione senza numero'], ['align', '\t$0', 'Equazioni allineate'], ['align*', '\t$0', 'Equazioni allineate senza numero'],
    ['gather', '\t$0', 'Equazioni centrate'], ['gather*', '\t$0', 'Equazioni centrate senza numero'], ['multline', '\t$0', 'Equazione su più righe'], ['cases', '\t$0', 'Casi'],
    ['pmatrix', '\t$0', 'Matrice tra parentesi'], ['bmatrix', '\t$0', 'Matrice tra quadre'], ['matrix', '\t$0', 'Matrice'], ['aligned', '\t$0', 'Allineato dentro una formula'], ['split', '\t$0', 'Formula spezzata'],
    ['figure', '\t\\centering\n\t\\includegraphics[width=${1:0.8}\\textwidth]{$2}\n\t\\caption{$3}\n\t\\label{fig:$4}', 'Figura'],
    ['table', '\t\\centering\n\t\\begin{tabular}{${1:ll}}\n\t\t$0\n\t\\end{tabular}\n\t\\caption{$2}\n\t\\label{tab:$3}', 'Tabella con didascalia'],
    ['tabular', '\t$0', 'Tabella', '{${1:ll}}'], ['array', '\t$0', 'Matrice di valori', '{${1:cc}}'], ['center', '\t$0', 'Centrato'], ['flushleft', '\t$0', 'Allineato a sinistra'],
    ['flushright', '\t$0', 'Allineato a destra'], ['minipage', '\t$0', 'Riquadro', '{${1:0.45}\\textwidth}'], ['quote', '\t$0', 'Citazione'], ['verbatim', '\t$0', 'Testo così com\'è'],
    ['abstract', '\t$0', 'Riassunto'], ['theorem', '\t$0', 'Teorema'], ['lemma', '\t$0', 'Lemma'], ['proof', '\t$0', 'Dimostrazione'], ['definition', '\t$0', 'Definizione'],
    ['tikzpicture', '\t$0', 'Figura TikZ'], ['axis', '\t\\addplot {$0};', 'Grafico (pgfplots)'], ['frame', '\t$0', 'Slide (beamer)', '{$1}'], ['block', '\t$0', 'Blocco (beamer)', '{$1}'],
    ['columns', '\t\\begin{column}{0.5\\textwidth}\n\t\t$0\n\t\\end{column}', 'Colonne (beamer)'], ['column', '\t$0', 'Colonna (beamer)', '{${1:0.5}\\textwidth}'], ['document', '\t$0', 'Il documento'],
    ['thebibliography', '\t\\bibitem{$1} $0', 'Bibliografia a mano', '{99}'],
  ];
  const REF = /\\(?:ref|eqref|pageref|autoref|cref|Cref|nameref|vref|labelcref|cpageref)\*?\{([^{}]*)$/;
  const CITE = /\\(?:[a-zA-Z]*cite[a-zA-Z]*|nocite)\*?(?:\[[^\]]*\]){0,2}\{([^{}]*)$/;
  const GRAPHICS = /\\includegraphics\*?(?:\[[^\]]*\])?\{([^{}]*)$/;
  const INPUT = /\\(?:input|include|subfile)\{([^{}]*)$/;
  const BEGIN = /\\begin\{([a-zA-Z*]*)$/;
  const END = /\\end\{([a-zA-Z*]*)$/;
  const CMD = /\\([a-zA-Z@]*\*?)$/;

  /* l'ambiente ancora aperto prima della posizione (per \end{) */
  function openEnv(text){
    const s = TexIndex.blank(text), st = [];
    for (const m of s.matchAll(/\\(begin|end)\s*\{([^{}]+)\}/g)){
      if (m[1] === 'begin') st.push(m[2]);
      else { const k = st.lastIndexOf(m[2]); if (k >= 0) st.length = k; }
    }
    return st.length ? st[st.length - 1] : null;
  }
  const unique = (arr, key) => { const seen = new Set(); return arr.filter(x => { const k = key(x); if (seen.has(k)) return false; seen.add(k); return true; }); };

  async function provide(monaco, model, position){
    const K = monaco.languages.CompletionItemKind, R = monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet;
    const line = model.getLineContent(position.lineNumber), before = line.slice(0, position.column - 1), after = line.slice(position.column - 1);
    const rng = (typed, extra = 0) => ({ startLineNumber: position.lineNumber, endLineNumber: position.lineNumber, startColumn: position.column - typed.length, endColumn: position.column + extra });
    const lastArg = s => s.slice(s.lastIndexOf(',') + 1).replace(/^\s+/, '');
    let m;
    if ((m = REF.exec(before))){
      await Project.refresh();
      const typed = lastArg(m[1]), range = rng(typed);
      return { suggestions: unique(Project.labels(), l => l.key).map((l, i) => ({ label: l.key, kind: K.Reference, insertText: l.key, range, detail: `${l.rel}:${l.line}`, sortText: String(i).padStart(5, '0') })) };
    }
    if ((m = CITE.exec(before))){
      await Project.refresh();
      const typed = lastArg(m[1]), range = rng(typed);
      return { suggestions: unique(Project.bibs(), b => b.key).map(b => ({ label: { label: b.key, description: [b.author.split(/\s+and\s+/)[0], b.year].filter(Boolean).join(', ') }, kind: K.Value, insertText: b.key,
        filterText: b.key, range, detail: b.title || b.type, documentation: `${b.rel}:${b.line}` })) };
    }
    if ((m = GRAPHICS.exec(before))){
      const range = rng(m[1]);
      return { suggestions: Project.images().map(p => ({ label: p, kind: K.File, insertText: p, range })) };
    }
    if ((m = INPUT.exec(before))){
      const range = rng(m[1]);
      return { suggestions: Project.texFiles().map(p => p.replace(/\.tex$/i, '')).map(p => ({ label: p, kind: K.File, insertText: p, range })) };
    }
    if ((m = BEGIN.exec(before))){
      /* la } che Monaco ha già chiuso da sola si sostituisce */
      const range = rng(m[1], after.startsWith('}') ? 1 : 0);
      return { suggestions: ENVS.map(([name, body, desc, args]) => ({ label: name, kind: K.Module, detail: desc, range, insertTextRules: R,
        insertText: `${name}}${args || ''}\n${body}\n\\end{${name}}` })) };
    }
    if ((m = END.exec(before))){
      const env = openEnv(model.getValueInRange({ startLineNumber: 1, startColumn: 1, endLineNumber: position.lineNumber, endColumn: position.column - m[0].length }));
      if (!env) return { suggestions: [] };
      return { suggestions: [{ label: env, kind: K.Module, insertText: env + (after.startsWith('}') ? '' : '}'), range: rng(m[1]), detail: 'Chiude l\'ambiente aperto' }] };
    }
    if ((m = CMD.exec(before))){
      const range = rng('\\' + m[1]);
      const out = CMDS.map(([name, snip, desc]) => ({ label: '\\' + name, kind: K.Function, detail: desc, insertText: '\\' + snip, insertTextRules: R, range, filterText: '\\' + name }));
      out.push({ label: '\\begin{…}', kind: K.Snippet, detail: 'Ambiente', insertText: '\\begin{$1}\n\t$0\n\\end{$1}', insertTextRules: R, range, filterText: '\\begin', sortText: '\\begin' });
      return { suggestions: out };
    }
    return { suggestions: [] };
  }

  /* Invio dopo \begin{nome} (con le sue opzioni) a fine riga: si chiude, se nel file ci sono più \begin{nome} che \end{nome} */
  function enter(monaco, ed){
    const model = ed.getModel(), sel = ed.getSelection();
    const type = () => ed.trigger('keyboard', 'type', { text: '\n' });
    if (!model || !sel || !sel.isEmpty() || model.getLanguageId() !== 'latex') return type();
    const line = model.getLineContent(sel.startLineNumber);
    const before = line.slice(0, sel.startColumn - 1), after = line.slice(sel.startColumn - 1);
    const m = /^(\s*).*\\begin\{([a-zA-Z*]+)\}(?:\s*(?:\[[^\]]*\]|\{[^{}]*\}|<[^>]*>))*\s*$/.exec(before);
    if (!m || after.trim() || m[2] === 'document'){ return type(); }
    const s = TexIndex.blank(model.getValue()), name = m[2].replace(/[*]/g, '\\*');
    const opens = (s.match(new RegExp('\\\\begin\\s*\\{' + name + '\\}', 'g')) || []).length;
    const closes = (s.match(new RegExp('\\\\end\\s*\\{' + name + '\\}', 'g')) || []).length;
    if (opens <= closes) return type();
    const ind = m[1], unit = model.getOptions().insertSpaces ? ' '.repeat(model.getOptions().indentSize || 2) : '\t';
    ed.executeEdits('ambiente', [{ range: sel, text: `\n${ind}${unit}\n${ind}\\end{${m[2]}}`, forceMoveMarkers: true }]);
    ed.setPosition({ lineNumber: sel.startLineNumber + 1, column: ind.length + unit.length + 1 });
    ed.pushUndoStop();
  }

  Bus.on('monaco', (monaco, ed) => {
    monaco.languages.registerCompletionItemProvider('latex', { triggerCharacters: ['\\', '{', ','], provideCompletionItems: (model, position) => provide(monaco, model, position) });
    ed.addCommand(monaco.KeyCode.Enter, () => enter(monaco, ed), 'editorTextFocus && !suggestWidgetVisible && !editorReadonly && !inSnippetMode && !findInputFocussed');
  });
  return { CMDS, ENVS, openEnv };
})();
