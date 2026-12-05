/* ============ IL LETTORE DEGLI OGGETTI (PIANO-EDITORTEX.md, fase E4) ============
   Trova in un file .tex le formule, le tabelle e le figure che si modificano negli altri editor della famiglia:
   - formule (MathTeX): $…$, $$…$$, \(…\), \[…\], equation, align, gather, multline, flalign, alignat, eqnarray
     (con le versioni *), displaymath, math
   - tabelle (TableTeX): tabular, tabular*, tabularx, tabulary, longtable, NiceTabular, tblr…; con table intorno, se
     c'è, l'oggetto è tutto table (con la didascalia), come in Beamer
   - figure (TikZ): tikzpicture (anche con un axis di pgfplots dentro), tikzcd, circuitikz
   Le formule dentro una tabella o una figura sono oggetti a sé (si aprono in MathTeX direttamente; da TableTeX si
   aprono anche con la sua catena). Si saltano i commenti, \verb, gli ambienti verbatim e il preambolo (se il file ha
   \begin{document}: lì ci sono le definizioni, non il testo). Le utilità di lettura sono quelle di Beamer
   (apps/beamer/js/02-scan.js), che a sua volta le riprendeva da TableTeX; qui il lettore non sa nulla dei frame.
   TexObjects.scan(src) → [{kind:'formula'|'tabella'|'tikz', app:'mathtex'|'tabletex'|'tikz', name, s, e,
                           inner:{s,e}, display, mode, depth}] in ordine di posizione.
   TexObjects.at(list, offset) → gli oggetti che contengono offset, dal più interno.
   TexObjects.range(o) → il tratto che il ponte riscrive (come Ponte.range di Beamer). Gira anche in Node. */
const TexObjects = (() => {
  const isLetter = c => /[a-zA-Z@]/.test(c || '');
  const isWS = c => c === ' ' || c === '\t' || c === '\n' || c === '\r';
  const commentEnd = (s, i, to = s.length) => { const j = s.indexOf('\n', i); return (j < 0 || j >= to) ? to : j + 1; };
  function readCs(s, i){
    if (isLetter(s[i + 1])){ let j = i + 2; while (isLetter(s[j])) j++; return { name: s.slice(i + 1, j), e: j }; }
    const cc = s.charCodeAt(i + 1); const j = (cc >= 0xD800 && cc <= 0xDBFF) ? i + 3 : i + 2;
    return { name: s.slice(i + 1, Math.min(j, s.length)), e: Math.min(j, s.length) };
  }
  function matchClose(s, i, to = s.length){
    const o = s[i], c = { '{': '}', '[': ']', '(': ')' }[o]; if (!c) return -1;
    let d = 0;
    for (let j = i; j < to; j++){
      const ch = s[j];
      if (ch === '\\'){ j++; continue; }
      if (ch === '%'){ j = commentEnd(s, j, to) - 1; continue; }
      if (o !== '{' && ch === '{'){ const k = matchClose(s, j, to); if (k < 0) return -1; j = k; continue; }
      if (ch === o) d++;
      else if (ch === c){ d--; if (!d) return j; }
    }
    return -1;
  }
  function envName(s, i){
    let j = i; while (s[j] === ' ' || s[j] === '\t') j++;
    if (s[j] !== '{') return null;
    const k = s.indexOf('}', j); if (k < 0 || k - j > 60) return null;
    const name = s.slice(j + 1, k).trim();
    return /^[a-zA-Z@]+\*?$/.test(name) ? { name, e: k + 1 } : null;
  }
  function skipVerb(s, p, to){
    const dl = s[p]; if (!dl || isLetter(dl) || isWS(dl) || dl === '*') return p;
    const k = s.indexOf(dl, p + 1); if (k < 0 || k >= to || s.slice(p + 1, k).includes('\n')) return p;
    return k + 1;
  }
  /* \end{name} corrispondente; verb: il testo letterale */
  function findEnd(s, i, name, to = s.length, verb = false){
    const tag = '\\end{' + name + '}';
    if (verb){ const k = s.indexOf(tag, i); return (k < 0 || k + tag.length > to) ? null : { s: k, e: k + tag.length }; }
    let d = 1;
    for (let j = i; j < to; j++){
      const ch = s[j];
      if (ch === '%'){ j = commentEnd(s, j, to) - 1; continue; }
      if (ch !== '\\') continue;
      const cs = readCs(s, j);
      if (cs.name === 'begin' || cs.name === 'end'){
        const en = envName(s, cs.e);
        if (en && en.name === name){ if (cs.name === 'begin') d++; else if (--d === 0) return { s: j, e: en.e }; }
        if (en){ j = en.e - 1; continue; }
      }
      if (cs.name === 'verb'){ const k = skipVerb(s, cs.e, to); if (k > cs.e){ j = k - 1; continue; } }
      j = cs.e - 1;
    }
    return null;
  }
  /* \] o \) che chiude, saltando commenti e comandi */
  function findClose(s, p, tag, to){
    for (let j = p; j < to; j++){
      if (s[j] === '%'){ j = commentEnd(s, j, to) - 1; continue; }
      if (s.startsWith(tag, j)) return j;
      if (s[j] === '\\') j++;
    }
    return -1;
  }
  /* $…$ e $$…$$: una riga vuota chiude il paragrafo (e la formula in linea non c'è) */
  function readDollar(s, i, to){
    const dbl = s[i + 1] === '$', st = i + (dbl ? 2 : 1);
    for (let j = st; j < to; j++){
      const c = s[j];
      if (c === '\\'){ j++; continue; }
      if (c === '%'){ j = commentEnd(s, j, to) - 1; continue; }
      if (c === '$'){
        if (dbl) return s[j + 1] === '$' ? { name: '$$', s: i, e: j + 2, inner: { s: st, e: j }, display: true } : null;
        if (j === st) return null;
        return { name: '$', s: i, e: j + 1, inner: { s: st, e: j }, display: false };
      }
      if (c === '\n' && /^[ \t\r]*\n/.test(s.slice(j + 1, j + 40))) return null;
    }
    return null;
  }

  const TIKZ = new Set(['tikzpicture', 'tikzcd', 'circuitikz']);
  const TABLE = new Set(['tabular', 'tabular*', 'tabularx', 'tabulary', 'longtable', 'longtable*', 'NiceTabular', 'NiceTabular*', 'NiceTabularX', 'tblr', 'longtblr', 'talltblr']);
  const MATH = new Set(['equation', 'equation*', 'align', 'align*', 'gather', 'gather*', 'multline', 'multline*', 'flalign', 'flalign*', 'alignat', 'alignat*', 'eqnarray', 'eqnarray*', 'displaymath', 'math']);
  const VERB = new Set(['verbatim', 'verbatim*', 'Verbatim', 'Verbatim*', 'semiverbatim', 'lstlisting', 'minted', 'comment', 'filecontents', 'filecontents*', 'BVerbatim', 'LVerbatim']);
  const DEFS = new Set(['newcommand', 'renewcommand', 'providecommand', 'DeclareRobustCommand', 'newenvironment', 'renewenvironment', 'def', 'gdef', 'edef', 'xdef', 'DeclareMathOperator', 'NewDocumentCommand', 'RenewDocumentCommand', 'NewDocumentEnvironment']);
  /* gli ambienti che MathTeX riceve interi (con \begin…\end); equation e gli altri arrivano senza */
  const ENV_WHOLE = /^(align|gather|multline|flalign|alignat|eqnarray)\*?$/;
  const APP = { formula: 'mathtex', tabella: 'tabletex', tikz: 'tikz' };

  /* dopo \newcommand e simili: si saltano nome, argomenti e corpo (le formule lì sono definizioni) */
  function skipDef(s, p, to){
    let q = p, groups = 0;
    while (q < to && groups < 6){
      while (q < to && (s[q] === ' ' || s[q] === '\t' || s[q] === '\n' || s[q] === '*')) q++;
      if (s[q] === '{' || s[q] === '['){ const c = matchClose(s, q, to); if (c < 0) return q; q = c + 1; groups++; continue; }
      if (s[q] === '\\' && groups === 0){ q = readCs(s, q).e; groups++; continue; }
      if (s[q] === '#'){ while (q < to && s[q] !== '{') q++; continue; }
      break;
    }
    return q;
  }
  /* la tabella dentro table: la prima, se c'è */
  function innerTable(s, a, b){
    for (let j = a; j < b; j++){
      if (s[j] === '%'){ j = commentEnd(s, j, b) - 1; continue; }
      if (s[j] === '\\' && s.startsWith('\\begin', j)){ const en = envName(s, j + 6); if (en && TABLE.has(en.name)) return true; }
    }
    return false;
  }

  function scan(src){
    src = String(src || '');
    const out = [];
    let a = 0, b = src.length;
    /* il preambolo no: si comincia dopo \begin{document}, se c'è */
    for (let j = 0; j < src.length; j++){
      if (src[j] === '%'){ j = commentEnd(src, j) - 1; continue; }
      if (src[j] === '\\' && src.startsWith('\\begin', j)){ const en = envName(src, j + 6); if (en && en.name === 'document'){ a = en.e; const f = findEnd(src, a, 'document'); if (f) b = f.s; break; } }
    }
    const push = (kind, o, depth) => {
      const mode = kind !== 'formula' ? null : ENV_WHOLE.test(o.name) ? 'env' : o.display ? 'display' : 'inline';
      out.push({ kind, app: APP[kind], name: o.name, s: o.s, e: o.e, inner: o.inner || { s: o.s, e: o.e }, display: !!o.display, mode, depth });
    };
    function walk(p, to, depth, inTable){
      for (let i = p; i < to; i++){
        const ch = src[i];
        if (ch === '%'){ i = commentEnd(src, i, to) - 1; continue; }
        if (ch === '$'){
          const m = readDollar(src, i, to);
          if (m){ push('formula', m, depth); i = m.e - 1; }
          else if (src[i + 1] === '$') i++;
          continue;
        }
        if (ch !== '\\') continue;
        const cs = readCs(src, i), nm = cs.name;
        if (nm === '[' || nm === '('){
          const k = findClose(src, cs.e, nm === '[' ? '\\]' : '\\)', to);
          if (k >= 0){ push('formula', { name: '\\' + nm, s: i, e: k + 2, inner: { s: cs.e, e: k }, display: nm === '[' }, depth); i = k + 1; continue; }
          i = cs.e - 1; continue;
        }
        if (nm === 'verb' || nm === 'lstinline'){ i = Math.max(cs.e, skipVerb(src, cs.e + (src[cs.e] === '*' ? 1 : 0), to)) - 1; continue; }
        if (DEFS.has(nm)){ i = skipDef(src, cs.e, to) - 1; continue; }
        if (nm === 'begin'){
          const en = envName(src, cs.e); if (!en){ i = cs.e - 1; continue; }
          const name = en.name;
          if (VERB.has(name)){ const f = findEnd(src, en.e, name, to, true); i = (f ? f.e : to) - 1; continue; }
          const f = findEnd(src, en.e, name, to);
          if (!f){ i = en.e - 1; continue; }   /* senza \end: non è un oggetto, si legge quello che c'è dentro */
          if (MATH.has(name)){ push('formula', { name, s: i, e: f.e, inner: { s: en.e, e: f.s }, display: true }, depth); i = f.e - 1; continue; }
          if (TIKZ.has(name)){ push('tikz', { name, s: i, e: f.e }, depth); walk(en.e, f.s, depth + 1, inTable); i = f.e - 1; continue; }
          if (!inTable && TABLE.has(name)){ push('tabella', { name, s: i, e: f.e }, depth); walk(en.e, f.s, depth + 1, true); i = f.e - 1; continue; }
          if (!inTable && (name === 'table' || name === 'table*') && innerTable(src, en.e, f.s)){ push('tabella', { name, s: i, e: f.e }, depth); walk(en.e, f.s, depth + 1, true); i = f.e - 1; continue; }
          i = en.e - 1; continue;
        }
        i = cs.e - 1;
      }
    }
    walk(a, b, 0, false);
    return out.sort((x, y) => x.s - y.s || y.e - x.e);
  }
  /* gli oggetti sotto la posizione, dal più interno. Il cursore subito dopo la fine conta ancora (come in un editor) */
  function at(list, off){
    return (list || []).filter(o => off >= o.s && off <= o.e).sort((x, y) => (x.e - x.s) - (y.e - y.s));
  }
  /* il tratto che il ponte riscrive: la formula senza delimitatori (o l'ambiente intero, per align e simili),
     la figura, la tabella (con table intorno, se c'è) */
  function range(o){
    if (o.kind === 'formula' && o.mode !== 'env') return [o.inner.s, o.inner.e];
    return [o.s, o.e];
  }
  return { scan, at, range, ENV_WHOLE };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = TexObjects;
