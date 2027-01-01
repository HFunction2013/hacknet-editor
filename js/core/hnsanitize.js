/* Hacknet Editor - core/hnsanitize.js
 * Codec for the substitution tokens Hacknet uses to keep save files well-formed:
 * every "dangerous" character inside file names and file contents is stored as
 * "|##TOKEN##|". Mirrors Folder.Filter / Folder.deFilter in the game.
 */
(function () {
  'use strict';
  var NS = (globalThis.HNCore = globalThis.HNCore || {});

  var TOKENS = [
    { token: '|##AMP##|', char: '&', name: 'ampersand' },
    { token: '|##BS##|', char: '\\', name: 'backslash' },
    { token: '|##RSB##|', char: ']', name: 'right square bracket' },
    { token: '|##LSB##|', char: '[', name: 'left square bracket' },
    { token: '|##RAB##|', char: '>', name: 'right angle bracket' },
    { token: '|##LAB##|', char: '<', name: 'left angle bracket' },
    { token: '|##QOT##|', char: '"', name: 'double quote' },
    { token: '|##SIQ##|', char: "'", name: 'single quote' }
  ];

  /* Stored (save) form -> display form. Order matches Folder.deFilter. */
  function defilter(s) {
    if (!s) return '';
    var out = String(s);
    for (var i = 0; i < TOKENS.length; i++) out = out.split(TOKENS[i].token).join(TOKENS[i].char);
    return out;
  }

  /* Display form -> stored (save) form. Order matches Folder.Filter. */
  function filter(s) {
    if (!s) return '';
    var out = String(s);
    for (var i = 0; i < TOKENS.length; i++) out = out.split(TOKENS[i].char).join(TOKENS[i].token);
    return out;
  }

  /* True when the text already contains at least one Hacknet token. */
  function hasTokens(s) {
    return /##(?:AMP|BS|RSB|LSB|RAB|LAB|QOT|SIQ)##/.test(s || '');
  }

  NS.sanitize = { TOKENS: TOKENS, filter: filter, defilter: defilter, hasTokens: hasTokens };
})();
