/* ============ L'INDICE DEL PROGETTO: etichette, voci dei .bib, struttura (PIANO-EDITORTEX.md, fase E5) ============
   Lettore puro, senza Monaco né guscio (gira anche in Node: desktop/tests/test_index.mjs).
   TexIndex.labels(tex)   → [{key, line}]                         le \label{…} fuori dai commenti e dai verbatim
   TexIndex.bib(bib)      → [{key, type, line, author, title, year}] le voci di un .bib (non @string, @comment, @preamble)
   TexIndex.outline(tex)  → [{kind, level, title, line, target?}]  parti, capitoli, sezioni, frame e \input/\include
                             nell'ordine del file; kind 'input' ha target (il nome scritto nel comando)
   TexIndex.plain(t)      → il titolo senza comandi (\textbf{x} → x, ~ → spazio)
   TexIndex.defs(tex,end) → {text, list, inputs}  colori e stili TikZ definiti prima di end (per le figure aperte in TikZ)
   Le righe partono da 1. I percorsi di \input si leggono, come fa LaTeX, dalla cartella del documento principale. */
const TexIndex = (() => {
  const VERB = /^(verbatim\*?|Verbatim\*?|lstlisting|minted|comment|filecontents\*?)$/;
  const LEVEL = { part: 0, chapter: 1, section: 2, subsection: 3, subsubsection: 4, frame: 5 };

  /* il testo con i commenti e i verbatim sostituiti da spazi: le posizioni (e le righe) restano le stesse */
  function blank(s){
    const out = s.split('');
    const wipe = (a, b) => { for (let k = a; k < b; k++) if (out[k] !== '\n') out[k] = ' '; };
    for (let i = 0; i < s.length; i++){
      const c = s[i];
      if (c === '\\'){
        if (s.startsWith('\\begin{', i)){
          const k = s.indexOf('}', i + 7), name = k > 0 ? s.slice(i + 7, k) : '';
          if (VERB.test(name)){ const tag = '\\end{' + name + '}', e = s.indexOf(tag, k); const end = e < 0 ? s.length : e; wipe(k + 1, end); i = end + tag.length - 1; continue; }
        }
        if (s.startsWith('\\verb', i) && !/[a-zA-Z]/.test(s[i + 5] || '')){
          const dl = s[i + 5], e = dl ? s.indexOf(dl, i + 6) : -1;
          if (e > 0 && !s.slice(i + 6, e).includes('\n')){ wipe(i, e + 1); i = e; continue; }
        }
        i++; continue;
      }
      if (c === '%'){ const e = s.indexOf('\n', i); const end = e < 0 ? s.length : e; wipe(i, end); i = end - 1; }
    }
    return out.join('');
  }
  function lineStarts(s){ const L = [0]; for (let i = 0; i < s.length; i++) if (s[i] === '\n') L.push(i + 1); return L; }
  function lineAt(starts, off){ let lo = 0, hi = starts.length - 1; while (lo < hi){ const m = (lo + hi + 1) >> 1; if (starts[m] <= off) lo = m; else hi = m - 1; } return lo + 1; }
  /* {…} che comincia in i (dopo eventuali spazi): [inizio del contenuto, fine] o null */
  function group(s, i, open = '{', close = '}'){
    while (s[i] === ' ' || s[i] === '\t' || s[i] === '\n') i++;
    if (s[i] !== open) return null;
    let d = 0;
    for (let j = i; j < s.length; j++){
      if (s[j] === '\\'){ j++; continue; }
      if (s[j] === open) d++;
      else if (s[j] === close && --d === 0) return [i + 1, j];
    }
    return null;
  }
  function plain(t){
    return String(t || '')
      .replace(/\\(?:textbf|textit|emph|textsc|texttt|textrm|textsf|underline|mbox|text)\s*\{([^{}]*)\}/g, '$1')
      .replace(/\\(?:protect|centering|noindent|newline|linebreak)\b/g, '')
      .replace(/\\\\(\[[^\]]*\])?/g, ' ').replace(/~/g, ' ')
      .replace(/\\([&%$#_{}])/g, '$1')
      .replace(/\s+/g, ' ').trim();
  }

  function labels(tex){
    const s = blank(String(tex || '')), L = lineStarts(s), out = [];
    for (const m of s.matchAll(/\\label\s*\{([^{}]+)\}/g)) out.push({ key: m[1].trim(), line: lineAt(L, m.index) });
    return out;
  }

  function bib(text){
    const s = String(text || ''), L = lineStarts(s), out = [];
    const re = /@([a-zA-Z]+)\s*([{(])/g;
    let m;
    while ((m = re.exec(s))){
      const type = m[1].toLowerCase();
      /* @string, @comment, @preamble: si salta tutto il gruppo (dentro un @comment ci può essere una voce finta) */
      if (type === 'string' || type === 'comment' || type === 'preamble'){ const g = group(s, m.index + m[0].length - 1, m[2], m[2] === '{' ? '}' : ')'); if (g) re.lastIndex = g[1]; continue; }
      const k = /^\s*([^,\s{}()]+)\s*,/.exec(s.slice(re.lastIndex, re.lastIndex + 300));
      if (!k) continue;
      m[3] = k[1];
      const g = group(s, m.index + m[0].length - 1, m[2], m[2] === '{' ? '}' : ')');
      const body = g ? s.slice(g[0], g[1]) : s.slice(m.index, m.index + 2000);
      const field = name => {
        const f = new RegExp('(?:^|[,\\s])' + name + '\\s*=\\s*', 'i').exec(body); if (!f) return '';
        let k = f.index + f[0].length;
        if (body[k] === '{'){ const gg = group(body, k); return gg ? plain(body.slice(gg[0], gg[1]).replace(/[{}]/g, '')) : ''; }
        if (body[k] === '"'){ const e = body.indexOf('"', k + 1); return e > 0 ? plain(body.slice(k + 1, e).replace(/[{}]/g, '')) : ''; }
        const w = /^[^,\s}]+/.exec(body.slice(k)); return w ? w[0] : '';
      };
      out.push({ key: m[3], type, line: lineAt(L, m.index), author: field('author') || field('editor'), title: field('title'), year: field('year') || (field('date').slice(0, 4)) });
      if (g) re.lastIndex = g[1];
    }
    return out;
  }

  function outline(tex){
    const s = blank(String(tex || '')), L = lineStarts(s), out = [];
    const re = /\\(part|chapter|section|subsection|subsubsection|frametitle|input|include|subfile|begin\s*\{frame\}|end\s*\{frame\})(?![a-zA-Z])\s*(\*)?/g;
    let m, frame = null;
    while ((m = re.exec(s))){
      const cmd = m[1].replace(/\s+/g, ''), at = re.lastIndex, line = lineAt(L, m.index);
      if (cmd === 'begin{frame}'){
        /* \begin{frame}<…>[…]{Titolo}: il titolo, se c'è; altrimenti il primo \frametitle */
        let p = at;
        for (;;){
          while (s[p] === ' ' || s[p] === '\t') p++;
          if (s[p] === '<'){ const e = s.indexOf('>', p); if (e < 0) break; p = e + 1; continue; }
          if (s[p] === '['){ const g = group(s, p, '[', ']'); if (!g) break; p = g[1] + 1; continue; }
          break;
        }
        const g = s[p] === '{' ? group(s, p) : null;
        frame = { kind: 'frame', level: LEVEL.frame, title: g ? plain(s.slice(g[0], g[1])) : '', line };
        out.push(frame);
        continue;
      }
      if (cmd === 'end{frame}'){ frame = null; continue; }
      if (cmd === 'frametitle'){ const g = group(s, at); if (frame && !frame.title && g) frame.title = plain(s.slice(g[0], g[1])); continue; }
      if (cmd === 'input' || cmd === 'include' || cmd === 'subfile'){
        const g = group(s, at); if (!g) continue;
        const target = s.slice(g[0], g[1]).trim();
        if (target) out.push({ kind: 'input', level: 99, title: target, line, target, cmd });
        continue;
      }
      /* \section[breve]{lungo}: si mostra il lungo */
      let p = at;
      while (s[p] === ' ' || s[p] === '\t') p++;
      if (s[p] === '['){ const o = group(s, p, '[', ']'); if (o) p = o[1] + 1; }
      const g = group(s, p);
      if (!g) continue;
      out.push({ kind: cmd, level: LEVEL[cmd], title: plain(s.slice(g[0], g[1])), line, star: !!m[2] });
    }
    for (const f of out) if (f.kind === 'frame' && !f.title) f.title = '(frame senza titolo)';
    return out;
  }
  /* le definizioni che servono a disegnare una figura TikZ fuori dal documento: colori (\definecolor, \colorlet,
     \providecolor) e stili (\tikzset, \tikzstyle, \pgfplotsset, …), fuori dai commenti e dalle figure, prima di end.
     Ritorna i comandi interi, uno per riga, e i \input/\include incontrati (per seguirli). */
  const DEF_RE = /\\(definecolor|providecolor|colorlet|tikzset|tikzstyle|tikzcdset|ctikzset|tikzumlset|pgfplotsset)(?![a-zA-Z])/g;
  const DEF_ARGS = { definecolor: 3, providecolor: 3, colorlet: 2, tikzstyle: 2 };
  function defs(tex, end){
    const raw = String(tex || ''), s = blank(raw), stop = end == null ? s.length : Math.min(end, s.length);
    const out = [], inputs = [];
    const pics = []; for (const m of s.matchAll(/\\begin\s*\{(tikzpicture|circuitikz|tikzcd)\}/g)){ const e = s.indexOf('\\end{' + m[1] + '}', m.index); pics.push([m.index, e < 0 ? s.length : e]); }
    for (const m of s.slice(0, stop).matchAll(/\\(input|include)\s*\{([^{}]+)\}/g)) inputs.push({ at: m.index, target: m[2].trim() });
    let m;
    DEF_RE.lastIndex = 0;
    while ((m = DEF_RE.exec(s)) && m.index < stop){
      if (pics.some(([a, b]) => m.index > a && m.index < b)) continue;
      /* gli argomenti: [..] e {..}, e per \tikzstyle{nome}=[..] anche «=» */
      const want = DEF_ARGS[m[1]] || 1;
      let p = m.index + m[0].length, n = 0;
      while (n < want){
        let q = p; while (q < s.length && /\s/.test(s[q])) q++;
        if (s[q] === '{'){ const g = group(s, q); if (!g) break; p = g[1] + 1; n++; }
        else if (s[q] === '[' && (n === 0 || m[1] === 'tikzstyle')){ const g = group(s, q, '[', ']'); if (!g) break; p = g[1] + 1; if (m[1] === 'tikzstyle' && n) n = want; }
        else if (s[q] === '=' && m[1] === 'tikzstyle' && n){ p = q + 1; }
        else break;
      }
      if (n) out.push({ at: m.index, text: s.slice(m.index, p).replace(/\s*\n\s*/g, ' ') });
    }
    return { text: out.map(d => d.text).join('\n'), list: out, inputs };
  }
  return { labels, bib, outline, plain, blank, defs, LEVEL };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = TexIndex;
