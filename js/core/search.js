/* Hacknet Editor - core/search.js
 * Full document search: semantic hits (nodes, accounts, files, flags...) plus
 * a generic element / attribute / text search over the whole XML tree.
 */
(function () {
  'use strict';
  var NS = (globalThis.HNCore = globalThis.HNCore || {});
  var X = NS.xml;
  var M = NS.model;
  var san = NS.sanitize;

  function escapeRe(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  function buildMatcher(query, opts) {
    opts = opts || {};
    var q = String(query || '');
    if (!q) return null;
    var flags = opts.caseSensitive ? '' : 'i';
    if (opts.regex) {
      try { return new RegExp(q, flags); } catch (e) { return null; }
    }
    return new RegExp(escapeRe(q), flags);
  }

  function firstMatch(text, re) {
    var s = String(text == null ? '' : text);
    var m = re.exec(s);
    return m ? { index: m.index, length: m[0].length } : null;
  }

  function snippet(text, index, len) {
    var s = String(text == null ? '' : text).replace(/\s+/g, ' ');
    var start = Math.max(0, index - 28);
    var end = Math.min(s.length, index + len + 42);
    return (start > 0 ? '…' : '') + s.slice(start, end) + (end < s.length ? '…' : '');
  }

  function segPath(ancestors, node) {
    var parts = ancestors.filter(function (a) { return a.type === 'element'; }).map(function (a) { return a.name; });
    if (node && node.type === 'element') parts.push(node.name);
    return parts.join('/');
  }

  function hit(kind, title, sub, where, node, extra) {
    var r = { kind: kind, title: title, sub: sub || '', where: where || '', node: node || null };
    if (extra) Object.keys(extra).forEach(function (k) { r[k] = extra[k]; });
    return r;
  }

  /* ------------------------------------------------ semantic: save -- */

  function searchSave(save, re, limit) {
    var res = [];
    function add(r) { if (res.length < limit) res.push(r); }

    save.flags.forEach(function (f, i) {
      if (re.test(f)) add(hit('flag', 'Flag: ' + f, '', 'Flags', save.flagsEl, { flagIndex: i }));
    });

    save.computers.forEach(function (c) {
      var label = '[' + c.index + '] ' + c.name;
      [['name', c.name], ['id', c.id], ['ip', c.ip], ['type', c.type], ['spec', c.spec], ['icon', c.icon]].forEach(function (pair) {
        if (pair[1] && re.test(pair[1])) add(hit('node', c.name + ' — ' + pair[0] + ': ' + pair[1], '节点 ' + label, 'computer ' + label, c.el, { computerIndex: c.index }));
      });
      if (re.test(c.adminIP)) add(hit('node', c.name + ' — adminIP: ' + c.adminIP, '节点 ' + label, 'computer ' + label, c.secEl, { computerIndex: c.index }));
      c.users.forEach(function (u) {
        if (re.test(u.name)) add(hit('user', u.name + ' / ' + u.pass, '用户 @ ' + label, 'computer ' + label, u.el, { computerIndex: c.index }));
        else if (re.test(u.pass)) add(hit('user', u.name + ' / ' + u.pass, '密码命中 @ ' + label, 'computer ' + label, u.el, { computerIndex: c.index }));
      });
      c.daemons.forEach(function (d) {
        if (re.test(d.tag) || re.test(d.label)) add(hit('daemon', d.label + ' <' + d.tag + '>', '守护进程 @ ' + label, 'computer ' + label, d.el, { computerIndex: c.index }));
      });
      c.files.forEach(function (f) {
        if (re.test(f.name)) add(hit('file', f.name, '文件名 @ ' + label + ':/' + f.folderPath, 'filesystem', f.el, { computerIndex: c.index }));
        var text = san.defilter(X.textOf(f.el));
        var m = firstMatch(text, re);
        if (m) add(hit('file-content', f.name, snippet(text, m.index, m.length), label + ':/' + f.folderPath + '/' + f.name, f.el, { computerIndex: c.index }));
      });
    });

    save.factions.forEach(function (f) {
      if (re.test(f.name) || re.test(f.id)) add(hit('faction', f.name + ' (' + f.id + ')', 'playerVal=' + f.playerVal + ' / neededVal=' + f.neededVal, 'AllFactions', f.el));
    });
    if (save.mission) {
      var em = save.mission.email;
      if (em) {
        if (re.test(em.sender)) add(hit('mission', '当前任务发件人: ' + em.sender, '', 'mission', save.mission.el));
        if (re.test(em.subject)) add(hit('mission', '当前任务邮件主题: ' + em.subject, '', 'mission', save.mission.el));
        var mm = firstMatch(em.body, re);
        if (mm) add(hit('mission', '当前任务邮件正文', snippet(em.body, mm.index, mm.length), 'mission', save.mission.el));
      }
      save.mission.goals.forEach(function (g) {
        var vals = g.attrs.map(function (a) { return a.name + '=' + a.value; }).join(' ');
        if (re.test(g.type) || re.test(vals)) add(hit('goal', 'goal ' + g.type + ' — ' + vals, '当前任务', 'mission', g.el));
      });
    }
    ['music', 'homeNode', 'homeAssetsNode'].forEach(function (k) {
      if (re.test(save.other[k])) add(hit('setting', 'other ' + k + '=' + save.other[k], '', 'other', save.otherEl));
    });
    return res;
  }

  /* ---------------------------------------- semantic: mission -- */

  function searchMission(m, re, limit) {
    var res = [];
    function add(r) { if (res.length < limit) res.push(r); }
    if (re.test(m.id)) add(hit('mission', 'mission id: ' + m.id, '', 'mission', m.el));
    m.goals.forEach(function (g) {
      var vals = g.attrs.map(function (a) { return a.name + '=' + a.value; }).join(' ');
      if (re.test(g.type) || re.test(vals)) add(hit('goal', 'goal ' + g.type, vals, 'goals', g.el));
    });
    if (m.email) {
      if (re.test(m.email.sender)) add(hit('email', 'sender: ' + m.email.sender, '', 'email', m.email.el));
      if (re.test(m.email.subject)) add(hit('email', 'subject: ' + m.email.subject, '', 'email', m.email.el));
      var mm = firstMatch(m.email.body, re);
      if (mm) add(hit('email', 'email body', snippet(m.email.body, mm.index, mm.length), 'email', m.email.el));
      m.email.attachments.forEach(function (a) {
        var vals = [a.title, a.comp, a.user, a.pass, a.text].join(' ');
        if (re.test(a.tag) || re.test(vals)) add(hit('attachment', '<' + a.tag + '> ' + (a.title || a.comp || ''), vals.slice(0, 120), 'attachments', a.el));
      });
    }
    if (m.next && re.test(m.next.target)) add(hit('nextMission', 'nextMission: ' + m.next.target, 'IsSilent=' + m.next.isSilent, 'nextMission', m.next.el));
    m.branches.forEach(function (b) { if (re.test(b.path)) add(hit('branch', 'branch: ' + b.path, '', 'branchMissions', b.el)); });
    if (m.posting && (re.test(m.posting.title) || re.test(m.posting.body) || re.test(m.posting.reqs))) {
      add(hit('posting', 'posting: ' + m.posting.title, 'reqs=' + m.posting.reqs + ' rank=' + m.posting.requiredRank, 'posting', m.posting.el));
    }
    [m.start, m.end].forEach(function (fn) {
      if (fn && (re.test(fn.name) || re.test(fn.val))) add(hit('function', (fn.name || '') + ' val=' + fn.val, '', 'mission function', fn.el));
    });
    return res;
  }

  /* ------------------------------------------------ generic tree -- */

  function searchTree(root, re, limit, kindPrefix) {
    var res = [];
    function push(r) { if (res.length < limit) res.push(r); }
    (function walk(node, ancestors) {
      if (res.length >= limit) return;
      if (node.type === 'element') {
        var label = node.name;
        if (re.test(node.name)) push(hit(kindPrefix + ':tag', '<' + node.name + '>', '', segPath(ancestors, node), node));
        node.attrs.forEach(function (a) {
          if (res.length >= limit) return;
          if (re.test(a.name)) push(hit(kindPrefix + ':attr', '@' + a.name + '="' + a.value + '"', '属性名命中 <' + node.name + '>', segPath(ancestors, node), node));
          else {
            var m = firstMatch(a.value, re);
            if (m) push(hit(kindPrefix + ':attr', '@' + a.name + ' = ' + (a.value.length > 60 ? snippet(a.value, m.index, m.length) : a.value), '<' + node.name + '>', segPath(ancestors, node), node));
          }
        });
        var txt = X.textOf(node);
        if (txt && txt.trim()) {
          var tm = firstMatch(txt, re);
          if (tm) push(hit(kindPrefix + ':text', '<' + node.name + '> 文本', snippet(txt, tm.index, tm.length), segPath(ancestors, node), node));
        }
        ancestors.push(node);
        for (var i = 0; i < node.children.length; i++) walk(node.children[i], ancestors);
        ancestors.pop();
      }
    })(root, []);
    return res;
  }

  function searchDoc(doc, type, query, opts) {
    opts = opts || {};
    var re = buildMatcher(query, opts);
    if (!re) return [];
    var limit = opts.limit || 300;
    var out = [];
    if (type === 'save') {
      try { out = searchSave(M.parseSave(doc), re, limit); } catch (e) { out = []; }
    } else if (type === 'mission') {
      try { out = searchMission(M.parseMission(doc.root), re, limit); } catch (e) { out = []; }
    }
    if (opts.semanticOnly) return out;
    var generic = searchTree(doc.root, re, Math.max(50, limit - out.length), 'xml');
    return out.concat(generic);
  }

  NS.search = { buildMatcher: buildMatcher, searchDoc: searchDoc, snippet: snippet, searchTree: searchTree };
})();
