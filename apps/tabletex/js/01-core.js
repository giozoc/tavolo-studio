/* ============ NUCLEO di Tavolo TableTeX ============
   Le utilità comuni agli editor ($, esc, store, toast, hint, copyText, download, modal, MJ…) sono in ../../js/nucleo.js,
   caricato prima. Qui c'è quello che è di TableTeX: le sue chiavi (tt-) e i comandi che sul telefono vanno nel menu «…». */

themeButton('tt-theme');
splitter('tt-split', 360);

/* il codice nascosto: i comandi tornano alla griglia (St è in js/05-editor.js, caricato dopo) */
const setCode = codePane('tt-code', v => { if (!v && typeof St !== 'undefined') St.lastPane = 'grid'; });

/* sul telefono anche la barra multifunzione va dopo il foglio e il codice, così l'ordine del tasto Tab segue quello
   che si vede */
{
  const ribHome=document.createComment('ribbon'); $('ribbon').before(ribHome);
  phoneMenu(['b-open','b-ex','b-export','b-help','b-theme'],
    phone => { if (phone) $('main').after($('ribbon')); else ribHome.after($('ribbon')); });
}
