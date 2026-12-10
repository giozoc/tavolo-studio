/* ============ NUCLEO di Tavolo MathTeX ============
   Le utilità comuni agli editor ($, esc, store, toast, hint, copyText, download, modal, MJ…) sono in ../../js/nucleo.js,
   caricato prima. Qui c'è quello che è di MathTeX: le sue chiavi (tl-) e i comandi che sul telefono vanno nel menu «…». */

themeButton('tl-theme');
splitter('tl-split', 320);

/* il codice nascosto: i simboli e le strutture vanno nella formula (St è in js/04-editor.js, caricato dopo) */
const setCode = codePane('tl-code', v => { if (!v && typeof St !== 'undefined') St.lastPane = 'mf'; });

/* sul telefono anche la barra multifunzione va dopo il foglio e il codice, così l'ordine del tasto Tab segue quello
   che si vede */
{
  const ribHome=document.createComment('ribbon'); $('ribbon').before(ribHome);
  phoneMenu(['b-clear','b-restore','b-open','b-mac','b-ex','b-export','b-help','b-theme'],
    phone => { if (phone) $('main').after($('ribbon')); else ribHome.after($('ribbon')); });
}
