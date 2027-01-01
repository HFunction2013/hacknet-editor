'use strict';
/* Loads the plain-script core modules into globalThis.HNCore (same code the
 * browser runs) so the unit tests exercise the real implementation. */
const path = require('path');

const modules = ['xml.js', 'hnsanitize.js', 'dec.js', 'schema.js', 'model.js', 'search.js', 'validate.js', 'snippets.js', 'graph.js'];
for (const m of modules) require(path.join(__dirname, '..', 'js', 'core', m));

module.exports = globalThis.HNCore;
