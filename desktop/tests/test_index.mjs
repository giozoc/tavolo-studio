/* Prove del lettore dell'indice del progetto di Tavolo EditorTeX (PIANO-EDITORTEX.md, fase E5): etichette, voci dei .bib,
   struttura del documento (apps/editortex/js/10-index.js). cd desktop && node tests/test_index.mjs */
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const T = require('../../apps/editortex/js/10-index.js');

const results = [];
function check(name, ok, detail = ''){
  results.push([name, !!ok]);
  console.log((ok ? 'OK   ' : 'FAIL ') + name + (ok ? '' : '  → ' + JSON.stringify(detail).slice(0, 700)));
}

const TEX = String.raw`\documentclass{article}
\begin{document}
\part{Meccanica}
\chapter{Cinematica}
\section[Breve]{Il moto \textbf{rettilineo}}\label{s:moto}
Testo % \label{nel:commento} \section{Nel commento}
\begin{equation}\label{eq:legge}
  s = v t
\end{equation}
\begin{verbatim}
\section{Nel verbatim} \label{nel:verbatim}
\end{verbatim}
\verb|\label{nel:verb}|
\subsection*{Senza numero}
\input{cap/uno}
\include{cap/due}
\subsubsection{Dettaglio~fine}
\begin{frame}[fragile]{Una slide}
\end{frame}
\begin{frame}
  \frametitle{Titolo dopo}
\end{frame}
\begin{frame}
\end{frame}
\end{document}
`;
const L = T.labels(TEX);
check('etichette: chiave e riga', JSON.stringify(L) === JSON.stringify([{ key: 's:moto', line: 5 }, { key: 'eq:legge', line: 7 }]), L);
const O = T.outline(TEX);
const brief = O.map(o => [o.kind, o.title, o.line, o.level]);
check('struttura: parti, capitoli, sezioni, sottosezioni, con le righe e i livelli', JSON.stringify(brief.slice(0, 4)) === JSON.stringify([['part', 'Meccanica', 3, 0], ['chapter', 'Cinematica', 4, 1], ['section', 'Il moto rettilineo', 5, 2], ['subsection', 'Senza numero', 14, 3]]), brief);
check('struttura: \\section[breve]{lungo} mostra il lungo, senza \\textbf', O[2].title === 'Il moto rettilineo');
check('struttura: niente sezioni nei commenti e nei verbatim', !O.some(o => /Nel /.test(o.title)), brief);
check('struttura: \\input e \\include nell\'ordine, con il nome del file', JSON.stringify(O.filter(o => o.kind === 'input').map(o => [o.target, o.line, o.cmd])) === JSON.stringify([['cap/uno', 15, 'input'], ['cap/due', 16, 'include']]));
check('struttura: ~ diventa uno spazio', O.find(o => o.kind === 'subsubsection').title === 'Dettaglio fine');
const F = O.filter(o => o.kind === 'frame').map(o => [o.title, o.line]);
check('struttura: i frame, col titolo in \\begin{frame}{…} o in \\frametitle', JSON.stringify(F) === JSON.stringify([['Una slide', 18], ['Titolo dopo', 20], ['(frame senza titolo)', 23]]), F);

const BIB = String.raw`@string{tb = "The TeXbook"}
% un commento
@book{knuth84,
  author = {Donald E. Knuth and Duane Bibby},
  title  = {The {\TeX}book},
  year   = 1984,
  publisher = {Addison-Wesley}
}
@Article{ einstein,
  title = "Zur Elektrodynamik bewegter Körper",
  author = "Albert Einstein", date = {1905-06-30}
}
@comment{ @book{finto, title={no}} }
`;
const B = T.bib(BIB);
check('bib: le voci, senza @string e @comment', JSON.stringify(B.map(b => b.key)) === JSON.stringify(['knuth84', 'einstein']), B);
check('bib: tipo, riga, autore, titolo, anno (anche da date)', B[0].type === 'book' && B[0].line === 3 && B[0].author === 'Donald E. Knuth and Duane Bibby' && B[0].title === 'The \\TeXbook' && B[0].year === '1984'
  && B[1].type === 'article' && B[1].line === 9 && B[1].author === 'Albert Einstein' && B[1].year === '1905', B);
check('blank: i commenti diventano spazi, le righe restano', T.blank('a % b\nc').length === 'a % b\nc'.length && T.blank('a % b\nc') === 'a    \nc');

const DEFS = String.raw`\documentclass{article}
\usepackage{tikz}
\definecolor{mio}{RGB}{10, 120, 200} % \definecolor{commento}{rgb}{0,0,0}
\definecolor[named]{altro}{HTML}{FF8800}
\colorlet{chiaro}{mio!30}
\tikzset{
  nodo/.style={draw=mio, fill=chiaro},
}
\tikzstyle{vecchio}=[fill=altro] testo dopo
\input{colori}
\begin{document}
\begin{tikzpicture}\definecolor{dentro}{rgb}{1,0,0}\end{tikzpicture}
\begin{tikzpicture}X\end{tikzpicture}
\definecolor{dopo}{rgb}{0,1,0}
\end{document}`;
const D = T.defs(DEFS, DEFS.lastIndexOf('\\begin{tikzpicture}'));
check('defs: colori e stili prima della figura, fuori dai commenti e dalle altre figure', D.text === [
  '\\definecolor{mio}{RGB}{10, 120, 200}', '\\definecolor[named]{altro}{HTML}{FF8800}', '\\colorlet{chiaro}{mio!30}',
  '\\tikzset{ nodo/.style={draw=mio, fill=chiaro}, }', '\\tikzstyle{vecchio}=[fill=altro]'].join('\n'), D.text);
check('defs: i file letti con \\input, da seguire', D.inputs.length === 1 && D.inputs[0].target === 'colori', D.inputs);

const bad = results.filter(r => !r[1]);
console.log(`\n${results.length - bad.length}/${results.length} OK`);
process.exit(bad.length ? 1 : 0);
