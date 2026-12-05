/* ============ LA LINGUA LATEX PER MONACO (Monaco non ce l'ha) ============
   Un lettore Monarch: comandi, ambienti (\begin{…} \end{…}), formule ($…$, $$…$$, \(…\), \[…\] e gli ambienti
   matematici di amsmath), commenti, parentesi, numeri con le unità, verbatim. Più un lettore piccolo per i .bib.
   I colori sono quelli della famiglia Tavolo (gli stessi di --c-cmd, --c-env… degli altri editor): temi tavolo-chiaro e
   tavolo-scuro. TavoloLatex.register(monaco) li registra; TavoloLatex.langOf(rel) dice la lingua di un file. */
const TavoloLatex = (()=>{
  const MATHENV = 'equation|align|gather|multline|flalign|alignat|eqnarray|displaymath|math|split|aligned|gathered|cases|dmath|dgroup';
  const VERBENV = 'verbatim|Verbatim|lstlisting|minted|comment|filecontents';

  /* gli stati che valgono dentro e fuori dalle formule */
  const common = [
    [/%.*$/, 'comment'],
    [/\\verb\*?([|!+#"'/=])(?:(?!\1).)*\1/, 'string.verbatim'],
    [/\\[a-zA-Z@]+\*?/, { cases: { '@sections': 'keyword.section', '@default': 'keyword' } }],
    [/\\[^a-zA-Z\s]/, 'keyword.escape'],
    [/[{}]/, 'delimiter.curly'],
    [/[[\]]/, 'delimiter.square'],
    [/[()]/, 'delimiter.parenthesis'],
    [/&/, 'operator'],
    [/~/, 'operator'],
    [/-?\d+(?:\.\d+)?(?:pt|cm|mm|em|ex|in|bp|sp|pc|dd|cc|mu|\\[a-z]+width|\\[a-z]+height)?\b/, 'number'],
  ];

  const latex = {
    defaultToken: '',
    tokenPostfix: '.latex',
    sections: ['\\part', '\\chapter', '\\section', '\\subsection', '\\subsubsection', '\\paragraph', '\\subparagraph',
      '\\part*', '\\chapter*', '\\section*', '\\subsection*', '\\subsubsection*', '\\frametitle', '\\title'],
    tokenizer: {
      root: [
        [/%.*$/, 'comment'],
        /* ambienti verbatim: dentro niente colori */
        [new RegExp(`(\\\\begin)(\\s*\\{)(${VERBENV})(\\*?)(\\})`), ['keyword', 'delimiter.curly', 'type', 'type', { token: 'delimiter.curly', next: '@verbatim.$3$4' }]],
        /* ambienti matematici: dentro come in una formula */
        [new RegExp(`(\\\\begin)(\\s*\\{)((?:${MATHENV})\\*?)(\\})`), ['keyword', 'delimiter.curly', 'type', { token: 'delimiter.curly', next: '@mathenv.$3' }]],
        [/(\\(?:begin|end))(\s*\{)([^}\s]*)(\})/, ['keyword', 'delimiter.curly', 'type', 'delimiter.curly']],
        [/\$\$/, { token: 'string.math.delim', next: '@mathdd' }],
        [/\$/, { token: 'string.math.delim', next: '@mathd' }],
        [/\\\[/, { token: 'string.math.delim', next: '@mathbr' }],
        [/\\\(/, { token: 'string.math.delim', next: '@mathpar' }],
        ...common,
      ],
      mathd: [
        [/\$/, { token: 'string.math.delim', next: '@pop' }],
        { include: '@mathbody' },
      ],
      mathdd: [
        [/\$\$/, { token: 'string.math.delim', next: '@pop' }],
        { include: '@mathbody' },
      ],
      mathbr: [
        [/\\\]/, { token: 'string.math.delim', next: '@pop' }],
        { include: '@mathbody' },
      ],
      mathpar: [
        [/\\\)/, { token: 'string.math.delim', next: '@pop' }],
        { include: '@mathbody' },
      ],
      mathenv: [
        [/(\\end)(\s*\{)([a-zA-Z]+\*?)(\})/, ['keyword', 'delimiter.curly', 'type',
          { cases: { '$3==$S2': { token: 'delimiter.curly', next: '@pop' }, '@default': 'delimiter.curly' } }]],
        [/(\\begin)(\s*\{)([a-zA-Z]+\*?)(\})/, ['keyword', 'delimiter.curly', 'type', 'delimiter.curly']],
        { include: '@mathbody' },
      ],
      mathbody: [
        [/%.*$/, 'comment'],
        [/\\(?:text|textrm|textit|textbf|mbox|intertext)\b/, 'keyword.math'],
        [/\\[a-zA-Z@]+\*?/, 'keyword.math'],
        [/\\[^a-zA-Z\s]/, 'keyword.math'],
        [/[{}]/, 'delimiter.curly.math'],
        [/[[\]()]/, 'string.math'],
        [/&/, 'operator'],
        [/[^\\$%{}[\]()&]+/, 'string.math'],
      ],
      verbatim: [
        [/(\\end)(\s*\{)([a-zA-Z]+\*?)(\})/, { cases: { '$3==$S2': { token: 'type', next: '@pop' }, '@default': 'string.verbatim' } }],
        [/[^\\]+/, 'string.verbatim'],
        [/\\/, 'string.verbatim'],
      ],
    },
  };

  const bibtex = {
    defaultToken: '',
    tokenPostfix: '.bib',
    ignoreCase: true,
    tokenizer: {
      root: [
        [/%.*$/, 'comment'],
        [/[@]comment\b.*$/, 'comment'],
        [/(@[a-zA-Z]+)(\s*[{(])([^,\s]*)/, ['keyword', 'delimiter.curly', 'type']],
        [/[a-zA-Z_-]+(?=\s*=)/, 'attribute.name'],
        [/"/, { token: 'string', next: '@quoted' }],
        [/\{/, { token: 'delimiter.curly', next: '@braced' }],
        [/[})]/, 'delimiter.curly'],
        [/\d+/, 'number'],
        [/[=#,]/, 'operator'],
      ],
      quoted: [
        [/[^"\\{}]+/, 'string'],
        [/\\./, 'keyword'],
        [/[{}]/, 'string'],
        [/"/, { token: 'string', next: '@pop' }],
      ],
      braced: [
        [/[^{}\\]+/, 'string'],
        [/\\[a-zA-Z]+|\\./, 'keyword'],
        [/\{/, { token: 'string', next: '@push' }],
        [/\}/, { token: 'delimiter.curly', next: '@pop' }],
      ],
    },
  };

  const conf = {
    comments: { lineComment: '%' },
    brackets: [['{', '}'], ['[', ']'], ['(', ')']],
    autoClosingPairs: [
      { open: '{', close: '}' }, { open: '[', close: ']' }, { open: '(', close: ')' },
      { open: '`', close: '\'', notIn: ['comment'] },
    ],
    surroundingPairs: [
      { open: '{', close: '}' }, { open: '[', close: ']' }, { open: '(', close: ')' }, { open: '$', close: '$' }, { open: '`', close: '\'' },
    ],
    /* una parola è anche un comando con la sua barra: doppio clic su \section seleziona tutto */
    wordPattern: /\\?[a-zA-Z@\u00C0-\u024F]+\*?|-?\d+(?:\.\d+)?/,
    indentationRules: {
      increaseIndentPattern: /\\begin\{(?!document\})[^}]*\}(?!.*\\end\{)/,
      decreaseIndentPattern: /^\s*\\end\{(?!document\})/,
    },
  };
  const bibconf = { comments: { lineComment: '%' }, brackets: [['{', '}'], ['(', ')']],
    autoClosingPairs: [{ open: '{', close: '}' }, { open: '(', close: ')' }, { open: '"', close: '"' }] };

  /* i colori di Tavolo (vedi --c-cmd, --c-com, --c-num, --c-opt, --c-env, --c-brace negli altri editor) */
  const C = {
    light: { cmd: '2453c4', com: '8b93a5', num: 'b0480a', opt: '7a3fb0', env: '0f7f6e', brace: '9aa3b5', ink: '1a2130', muted: '657086', accent: '2453c4', sel: 'e2600b' },
    dark:  { cmd: '8fb0ff', com: '6b7385', num: 'ffab70', opt: 'c89bf0', env: '5fd3bd', brace: '5d6577', ink: 'e2e6ee', muted: '8a93a6', accent: '7ea4ff', sel: 'ff8a3d' },
  };
  const theme = (base, c, dark) => ({
    base, inherit: true,
    rules: [
      { token: '', foreground: c.ink },
      { token: 'comment', foreground: c.com, fontStyle: 'italic' },
      { token: 'keyword', foreground: c.cmd },
      { token: 'keyword.section', foreground: c.cmd, fontStyle: 'bold' },
      { token: 'keyword.escape', foreground: c.num },
      { token: 'keyword.math', foreground: c.opt, fontStyle: 'bold' },
      { token: 'type', foreground: c.env, fontStyle: 'bold' },
      { token: 'number', foreground: c.num },
      { token: 'operator', foreground: c.num },
      { token: 'string.math', foreground: c.opt },
      { token: 'string.math.delim', foreground: c.opt, fontStyle: 'bold' },
      { token: 'delimiter', foreground: c.brace },
      { token: 'delimiter.curly.math', foreground: c.opt },
      { token: 'string.verbatim', foreground: c.muted },
      { token: 'string', foreground: c.opt },
      { token: 'attribute.name', foreground: c.env },
    ],
    colors: {
      /* fondo trasparente: sotto c'è il vetro quasi pieno del pannello del codice */
      'editor.background': '#00000000',
      'editorGutter.background': '#00000000',
      'editor.foreground': '#' + c.ink,
      'editorLineNumber.foreground': '#' + c.brace,
      'editorLineNumber.activeForeground': '#' + c.ink,
      'editorCursor.foreground': '#' + c.accent,
      'editor.selectionBackground': '#' + c.accent + (dark ? '44' : '33'),
      'editor.inactiveSelectionBackground': '#' + c.accent + '22',
      'editor.lineHighlightBackground': dark ? '#ffffff08' : '#1a21300a',
      'editor.lineHighlightBorder': '#00000000',
      'editorIndentGuide.background1': dark ? '#ffffff10' : '#1a213012',
      'editorBracketMatch.background': '#' + c.accent + '22',
      'editorBracketMatch.border': '#' + c.accent + '88',
      'editor.findMatchBackground': '#' + c.sel + '55',
      'editor.findMatchHighlightBackground': '#' + c.sel + '28',
      'editorWidget.background': dark ? '#1f242e' : '#f8f9fb',
      'editorWidget.border': dark ? '#2c323e' : '#d3d8e1',
      'focusBorder': '#' + c.accent + '99',
      'scrollbarSlider.background': dark ? '#ffffff18' : '#1a21301c',
      'scrollbarSlider.hoverBackground': dark ? '#ffffff28' : '#1a21302c',
      'editorOverviewRuler.border': '#00000000',
      /* le parentesi tutte dello stesso grigio, come negli altri editor (niente colori per coppia) */
      ...Object.fromEntries([1, 2, 3, 4, 5, 6].map(k => ['editorBracketHighlight.foreground' + k, '#' + c.brace])),
      'editorBracketHighlight.unexpectedBracket.foreground': '#' + c.brace,
    },
  });

  function register(monaco){
    monaco.languages.register({ id: 'latex', extensions: ['.tex', '.ltx', '.sty', '.cls', '.dtx', '.tikz'], aliases: ['LaTeX'] });
    monaco.languages.setMonarchTokensProvider('latex', latex);
    monaco.languages.setLanguageConfiguration('latex', conf);
    monaco.languages.register({ id: 'bibtex', extensions: ['.bib'], aliases: ['BibTeX'] });
    monaco.languages.setMonarchTokensProvider('bibtex', bibtex);
    monaco.languages.setLanguageConfiguration('bibtex', bibconf);
    monaco.editor.defineTheme('tavolo-chiaro', theme('vs', C.light, false));
    monaco.editor.defineTheme('tavolo-scuro', theme('vs-dark', C.dark, true));
  }
  const langOf = rel => /\.(tex|ltx|sty|cls|dtx|ins|def|cfg|clo|tikz|pgf|bbx|cbx|lbx)$/i.test(rel) ? 'latex'
    : /\.bib$/i.test(rel) ? 'bibtex' : 'plaintext';

  return { register, langOf, latex, bibtex };
})();
