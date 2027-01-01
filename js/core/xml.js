/* Hacknet Editor - core/xml.js
 * A small, tolerant and lossless XML DOM: parser, serializer and helpers.
 * It is intentionally dependency free so the same code runs in the browser
 * (attached to globalThis.HNCore.xml) and under Node for the unit tests.
 */
(function () {
  'use strict';
  var NS = (globalThis.HNCore = globalThis.HNCore || {});

  function XmlError(message, line, col) {
    var err = new Error(message + (line ? ' (line ' + line + ', col ' + col + ')' : ''));
    err.name = 'XmlError';
    err.line = line || 0;
    err.col = col || 0;
    return err;
  }

  var NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

  function decodeEntities(s) {
    if (!s || s.indexOf('&') < 0) return s;
    return s.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, function (m, body) {
      if (body[0] === '#') {
        var code = body[1] === 'x' || body[1] === 'X'
          ? parseInt(body.slice(2), 16)
          : parseInt(body.slice(1), 10);
        if (!isNaN(code) && code >= 0 && code <= 0x10ffff) return String.fromCodePoint(code);
        return m;
      }
      var named = NAMED[body];
      return named !== undefined ? named : m;
    });
  }

  function escapeText(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function escapeAttr(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /* ---------------------------------------------------------------- DOM -- */

  function element(name, attrs, children) {
    var el = { type: 'element', name: name, attrs: [], children: [] };
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (attrs[k] !== undefined && attrs[k] !== null) el.attrs.push({ name: k, value: String(attrs[k]) });
      });
    }
    if (children) {
      [].concat(children).forEach(function (c) {
        if (c !== null && c !== undefined) el.children.push(typeof c === 'string' ? textNode(c) : c);
      });
    }
    return el;
  }

  function textNode(value) { return { type: 'text', value: String(value) }; }
  function commentNode(value) { return { type: 'comment', value: String(value) }; }

  function isElement(n) { return !!n && n.type === 'element'; }

  function attr(el, name) {
    if (!el || !el.attrs) return null;
    for (var i = 0; i < el.attrs.length; i++) if (el.attrs[i].name === name) return el.attrs[i].value;
    return null;
  }

  function setAttr(el, name, value) {
    for (var i = 0; i < el.attrs.length; i++) {
      if (el.attrs[i].name === name) { el.attrs[i].value = String(value); return; }
    }
    el.attrs.push({ name: name, value: String(value) });
  }

  function removeAttr(el, name) {
    el.attrs = el.attrs.filter(function (a) { return a.name !== name; });
  }

  function child(el, name) {
    if (!el || !el.children) return null;
    for (var i = 0; i < el.children.length; i++) {
      var c = el.children[i];
      if (c.type === 'element' && c.name === name) return c;
    }
    return null;
  }

  function children(el, name) {
    if (!el || !el.children) return [];
    return el.children.filter(function (c) { return c.type === 'element' && (!name || c.name === name); });
  }

  function textOf(el) {
    if (!el || !el.children) return '';
    var out = '';
    el.children.forEach(function (c) { if (c.type === 'text') out += c.value; });
    return out;
  }

  function setText(el, value) {
    el.children = value === '' || value === null || value === undefined ? [] : [textNode(value)];
  }

  function find(el, name) {
    var hit = null;
    walk(el, function (n) { if (!hit && n.type === 'element' && n.name === name) hit = n; });
    return hit;
  }

  function findAll(el, name) {
    var out = [];
    walk(el, function (n) { if (n.type === 'element' && n.name === name) out.push(n); });
    return out;
  }

  function walk(node, cb, ancestors) {
    var stack = ancestors || [];
    cb(node, stack);
    if (node.children) {
      stack.push(node);
      for (var i = 0; i < node.children.length; i++) walk(node.children[i], cb, stack);
      stack.pop();
    }
  }

  function clone(node) {
    if (!node) return node;
    if (node.type === 'element') {
      return {
        type: 'element', name: node.name,
        attrs: node.attrs.map(function (a) { return { name: a.name, value: a.value }; }),
        children: node.children.map(clone)
      };
    }
    return { type: node.type, value: node.value };
  }

  /* ------------------------------------------------------------- Parser -- */

  function Parser(src) {
    this.src = String(src == null ? '' : src);
    if (this.src.charCodeAt(0) === 0xFEFF) this.src = this.src.slice(1);
    this.i = 0;
    this.line = 1;
    this.col = 1;
  }

  Parser.prototype.advance = function (n) {
    for (var k = 0; k < n && this.i < this.src.length; k++) {
      if (this.src.charCodeAt(this.i) === 10) { this.line++; this.col = 1; } else this.col++;
      this.i++;
    }
  };

  Parser.prototype.startsWith = function (s) { return this.src.startsWith(s, this.i); };

  Parser.prototype.skipWs = function () {
    while (this.i < this.src.length && /\s/.test(this.src[this.i])) this.advance(1);
  };

  Parser.prototype.readName = function () {
    var start = this.i;
    while (this.i < this.src.length && !/[\s/>=]/.test(this.src[this.i])) this.advance(1);
    return this.src.slice(start, this.i);
  };

  Parser.prototype.parse = function () {
    var doc = { type: 'document', decl: null, prelude: [], children: [], root: null };
    this.doc = doc;
    while (this.i < this.src.length) {
      this.skipWs();
      if (this.i >= this.src.length) break;
      if (this.startsWith('<?')) {
        var start = this.i;
        var end = this.src.indexOf('?>', this.i + 2);
        if (end < 0) throw XmlError('Unterminated processing instruction', this.line, this.col);
        var raw = this.src.slice(start, end + 2);
        this.advance(end + 2 - start);
        if (/^<\?xml[\s?]/.test(raw) && !doc.decl) doc.decl = raw;
        else doc.prelude.push(raw);
      } else if (this.startsWith('<!--')) {
        doc.children.push(this.parseComment());
      } else if (this.startsWith('<!DOCTYPE') || this.startsWith('<!doctype')) {
        doc.prelude.push(this.parseDoctype());
      } else if (this.startsWith('<')) {
        if (doc.root) throw XmlError('Multiple root elements', this.line, this.col);
        doc.root = this.parseElement();
        doc.children.push(doc.root);
      } else {
        // Stray text before the root: keep it as a node so nothing is lost.
        var s = this.i;
        while (this.i < this.src.length && this.src[this.i] !== '<') this.advance(1);
        var t = this.src.slice(s, this.i);
        if (t.trim()) throw XmlError('Unexpected text outside of the root element', this.line, this.col);
        doc.children.push(textNode(t));
      }
    }
    if (!doc.root) throw XmlError('No root element found', this.line, this.col);
    return doc;
  };

  Parser.prototype.parseComment = function () {
    var line = this.line;
    var end = this.src.indexOf('-->', this.i + 4);
    if (end < 0) throw XmlError('Unterminated comment', this.line, this.col);
    var value = this.src.slice(this.i + 4, end);
    this.advance(end + 3 - this.i);
    var node = commentNode(value);
    node.line = line;
    return node;
  };

  Parser.prototype.parseDoctype = function () {
    var start = this.i;
    var depth = 0;
    while (this.i < this.src.length) {
      var ch = this.src[this.i];
      if (ch === '[') depth++;
      else if (ch === ']') depth--;
      else if (ch === '>' && depth <= 0) { this.advance(1); break; }
      this.advance(1);
    }
    return this.src.slice(start, this.i);
  };

  Parser.prototype.parseElement = function () {
    var line = this.line, col = this.col;
    if (this.src[this.i] !== '<') throw XmlError('Expected <', line, col);
    this.advance(1);
    var name = this.readName();
    if (!name) throw XmlError('Invalid element name', line, col);
    var el = { type: 'element', name: name, attrs: [], children: [], line: line };

    for (;;) {
      this.skipWs();
      if (this.startsWith('/>')) { this.advance(2); return el; }
      if (this.startsWith('>')) { this.advance(1); break; }
      if (this.i >= this.src.length) throw XmlError('Unterminated start tag <' + name + '>', line, col);
      var an = this.readName();
      if (!an) throw XmlError('Invalid attribute in <' + name + '>', this.line, this.col);
      this.skipWs();
      var value = '';
      if (this.src[this.i] === '=') {
        this.advance(1);
        this.skipWs();
        var q = this.src[this.i];
        if (q !== '"' && q !== "'") throw XmlError('Missing quote for attribute "' + an + '" in <' + name + '>', this.line, this.col);
        this.advance(1);
        var vs = this.i;
        while (this.i < this.src.length && this.src[this.i] !== q) this.advance(1);
        if (this.i >= this.src.length) throw XmlError('Unterminated attribute value for "' + an + '"', this.line, this.col);
        value = decodeEntities(this.src.slice(vs, this.i));
        this.advance(1);
      }
      el.attrs.push({ name: an, value: value });
    }

    // Children
    while (this.i < this.src.length) {
      if (this.startsWith('</')) {
        var closeLine = this.line, closeCol = this.col;
        this.advance(2);
        var cn = this.readName();
        this.skipWs();
        if (this.src[this.i] !== '>') throw XmlError('Malformed closing tag for <' + name + '>', closeLine, closeCol);
        this.advance(1);
        if (cn !== name) throw XmlError('Mismatched closing tag: expected </' + name + '> but found </' + cn + '>', closeLine, closeCol);
        return el;
      }
      if (this.startsWith('<!--')) { el.children.push(this.parseComment()); continue; }
      if (this.startsWith('<![CDATA[')) {
        var ce = this.src.indexOf(']]>', this.i + 9);
        if (ce < 0) throw XmlError('Unterminated CDATA section', this.line, this.col);
        el.children.push(textNode(this.src.slice(this.i + 9, ce)));
        this.advance(ce + 3 - this.i);
        continue;
      }
      if (this.startsWith('<?')) {
        var pe = this.src.indexOf('?>', this.i + 2);
        if (pe < 0) throw XmlError('Unterminated processing instruction', this.line, this.col);
        this.advance(pe + 2 - this.i);
        continue;
      }
      if (this.src[this.i] === '<') { el.children.push(this.parseElement()); continue; }
      var ts = this.i;
      while (this.i < this.src.length && this.src[this.i] !== '<') this.advance(1);
      el.children.push(textNode(decodeEntities(this.src.slice(ts, this.i))));
    }
    throw XmlError('Unclosed element <' + name + '>', line, col);
  };

  function parse(src) { return new Parser(src).parse(); }

  /* --------------------------------------------------------- Serializer -- */

  function serializeNode(node) {
    if (node.type === 'text') return escapeText(node.value);
    if (node.type === 'comment') return '<!--' + node.value + '-->';
    if (node.type === 'element') {
      var s = '<' + node.name;
      for (var i = 0; i < node.attrs.length; i++) {
        s += ' ' + node.attrs[i].name + '="' + escapeAttr(node.attrs[i].value) + '"';
      }
      if (!node.children.length) return s + '/>';
      s += '>';
      for (var j = 0; j < node.children.length; j++) s += serializeNode(node.children[j]);
      return s + '</' + node.name + '>';
    }
    return '';
  }

  function serialize(doc) {
    var out = [];
    if (doc.decl) out.push(doc.decl);
    (doc.prelude || []).forEach(function (p) { out.push(p); });
    var kids = doc.children || (doc.root ? [doc.root] : []);
    kids.forEach(function (c) { out.push(serializeNode(c)); });
    return out.join('\n') + '\n';
  }

  /* Pretty printer: re-indent block elements, keep text-only elements inline. */
  function isInlineElement(el) {
    if (!el.children.length) return true;
    var hasElementChild = el.children.some(function (c) { return c.type === 'element'; });
    if (!hasElementChild) return true;
    // Mixed content (non-whitespace text + elements): keep verbatim
    var hasText = el.children.some(function (c) { return c.type === 'text' && c.value.trim() !== ''; });
    return hasText;
  }

  function prettyNode(node, depth, pad) {
    var ind = pad.repeat(depth);
    if (node.type === 'text') return ind + escapeText(node.value.trim());
    if (node.type === 'comment') return ind + '<!--' + node.value + '-->';
    var s = '<' + node.name;
    for (var i = 0; i < node.attrs.length; i++) s += ' ' + node.attrs[i].name + '="' + escapeAttr(node.attrs[i].value) + '"';
    if (!node.children.length) return ind + s + '/>';
    if (isInlineElement(node)) {
      return ind + s + '>' + node.children.map(function (c) {
        return c.type === 'text' ? escapeText(c.value) : serializeNode(c);
      }).join('') + '</' + node.name + '>';
    }
    var parts = [ind + s + '>'];
    node.children.forEach(function (c) {
      if (c.type === 'text') {
        if (c.value.trim() === '') return;
        // Mixed fragment inside a block element: keep the raw text block intact.
        parts.push(escapeText(c.value));
      } else {
        parts.push(prettyNode(c, depth + 1, pad));
      }
    });
    parts.push(ind + '</' + node.name + '>');
    return parts.join('\n');
  }

  function pretty(doc, pad) {
    pad = pad || '  ';
    var out = [];
    if (doc.decl) out.push(doc.decl);
    (doc.prelude || []).forEach(function (p) { out.push(p); });
    (doc.children || []).forEach(function (c) {
      if (c.type === 'text' && c.value.trim() === '') return;
      out.push(prettyNode(c, 0, pad));
    });
    return out.join('\n') + '\n';
  }

  /* ------------------------------------------------------------ helpers -- */

  function pathOf(node, parents) {
    var parts = [];
    var cur = node;
    while (cur && cur.type !== 'document') {
      if (cur.type === 'element') parts.unshift(cur.name);
      cur = parents ? parents.get(cur) : cur.parent;
    }
    return parts.join('/');
  }

  NS.xml = {
    XmlError: XmlError,
    parse: parse,
    serialize: serialize,
    serializeNode: serializeNode,
    pretty: pretty,
    element: element,
    textNode: textNode,
    commentNode: commentNode,
    isElement: isElement,
    attr: attr,
    setAttr: setAttr,
    removeAttr: removeAttr,
    child: child,
    children: children,
    textOf: textOf,
    setText: setText,
    find: find,
    findAll: findAll,
    walk: walk,
    clone: clone,
    escapeText: escapeText,
    escapeAttr: escapeAttr,
    decodeEntities: decodeEntities
  };
})();
