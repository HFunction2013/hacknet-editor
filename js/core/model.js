/* Hacknet Editor - core/model.js
 * Typed views over the XML DOM for the two document families the editor knows:
 * saved games (HacknetSave) and extension/content files (mission, computer,
 * faction / conditional actions, ExtensionInfo).
 */
(function () {
  'use strict';
  var NS = (globalThis.HNCore = globalThis.HNCore || {});
  var X = NS.xml;
  var S = NS.schema;

  /* --------------------------------------------------------- detection -- */

  function detectDocType(doc) {
    var root = doc && doc.root;
    if (!root) return 'unknown';
    switch (root.name) {
      case 'HacknetSave': return 'save';
      case 'mission':
      case 'Mission': return 'mission';
      case 'Computer': return 'computer';
      case 'CustomFaction': return 'faction';
      case 'ConditionalActions': return 'actions';
      case 'HacknetExtension': return 'extension';
      case 'Theme': case 'CustomTheme': return 'theme';
      default: return 'unknown';
    }
  }

  function docTypeLabel(type) {
    return ({ save: '存档 (HacknetSave)', mission: '任务 (mission)', computer: '计算机 (Computer)',
      faction: '派系 (CustomFaction)', actions: '条件动作 (ConditionalActions)',
      extension: '扩展信息 (ExtensionInfo)', theme: '主题 (Theme)', unknown: '通用 XML' })[type] || '通用 XML';
  }

  /* --------------------------------------------------------------- save -- */

  function num(v, def) { var n = parseFloat(v); return isNaN(n) ? (def === undefined ? 0 : def) : n; }

  function walkFolders(folderEl, prefix, out) {
    var name = X.attr(folderEl, 'name') || '';
    var path = folderEl === out.rootEl ? '' : (prefix ? prefix + '/' + name : name);
    folderEl.children.forEach(function (c) {
      if (c.type !== 'element') return;
      if (c.name === 'folder') walkFolders(c, path, out);
      else if (c.name === 'file') {
        out.files.push({
          el: c, name: X.attr(c, 'name') || '', folderPath: path || '.', path: path || '.',
          size: (X.textOf(c) || '').length
        });
      }
    });
    return out;
  }

  function parseSave(doc) {
    var root = doc.root;
    var save = { doc: doc, root: root, computers: [], byId: {}, files: [] };
    save.username = X.attr(root, 'Username') || '';
    save.language = X.attr(root, 'Language') || '';
    save.generatedMissionCount = X.attr(root, 'generatedMissionCount') || '';

    var flagsEl = X.child(root, 'Flags');
    save.flagsEl = flagsEl;
    save.flags = flagsEl ? String(X.textOf(flagsEl) || '').trim().split(/\s+/).filter(Boolean) : [];

    var mapEl = X.child(root, 'NetworkMap');
    save.mapEl = mapEl;
    var visEl = mapEl ? X.child(mapEl, 'visible') : null;
    save.visibleEl = visEl;
    save.visible = visEl ? String(X.textOf(visEl) || '').trim().split(/\s+/).filter(Boolean).map(Number).filter(function (n) { return !isNaN(n); }) : [];
    var netEl = mapEl ? X.child(mapEl, 'network') : null;
    save.networkEl = netEl;
    var compEls = netEl ? X.children(netEl, 'computer') : [];

    var sharedFs = { rootEl: null, files: [] };
    compEls.forEach(function (el, idx) {
      var n = parseComputerNode(el, idx);
      n.fs.rootEl = X.find(el, 'folder');
      n.files = [];
      if (n.fs.rootEl) { sharedFs.rootEl = n.fs.rootEl; sharedFs.files = n.files; walkFolders(n.fs.rootEl, '', sharedFs); }
      n.fileCount = n.files.length;
      n.byteCount = n.files.reduce(function (a, f) { return a + f.size; }, 0);
      save.computers.push(n);
      if (n.id) save.byId[n.id] = n;
    });
    save.fileCount = save.computers.reduce(function (a, c) { return a + c.fileCount; }, 0);

    save.missionEl = X.child(root, 'mission');
    save.branchMissionsEl = X.child(root, 'branchMissions');
    save.allFactionsEl = X.child(root, 'AllFactions');
    save.factions = [];
    if (save.allFactionsEl) {
      save.allFactionsEl.children.forEach(function (c) {
        if (c.type !== 'element') return;
        if (!/Faction$/.test(c.name)) return;
        save.factions.push({
          el: c, tag: c.name, name: X.attr(c, 'name') || '', id: X.attr(c, 'id') || '',
          neededVal: X.attr(c, 'neededVal') || '', playerVal: X.attr(c, 'playerVal') || '',
          playerHasPassed: X.attr(c, 'playerHasPassed') || ''
        });
      });
    }
    save.currentFaction = save.allFactionsEl ? X.attr(save.allFactionsEl, 'current') || '' : '';
    save.otherEl = X.child(root, 'other');
    save.other = save.otherEl ? {
      music: X.attr(save.otherEl, 'music') || '', homeNode: X.attr(save.otherEl, 'homeNode') || '',
      homeAssetsNode: X.attr(save.otherEl, 'homeAssetsNode') || ''
    } : { music: '', homeNode: '', homeAssetsNode: '' };

    save.mission = save.missionEl ? parseMission(save.missionEl) : null;
    save.branchMissions = save.branchMissionsEl ? X.children(save.branchMissionsEl, 'mission').map(parseMission) : [];
    return save;
  }

  function parseComputerNode(el, index) {
    var sec = X.child(el, 'security');
    var adm = X.child(el, 'admin');
    var fw = X.child(el, 'firewall');
    var loc = X.child(el, 'location');
    var linksEl = X.child(el, 'links');
    var portsEl = X.child(el, 'portsOpen');
    var usersEl = X.child(el, 'users');
    var daemonsEl = X.child(el, 'daemons');
    var fsEl = X.child(el, 'filesystem');
    var daemons = daemonsEl ? X.children(daemonsEl).map(function (d) {
      var info = S.saveDaemonTags[d.name];
      return { el: d, tag: d.name, label: info ? info.label : d.name, desc: info ? info.desc : 'Unknown daemon', known: !!info };
    }) : [];
    var users = usersEl ? X.children(usersEl, 'user').map(function (u) {
      return {
        el: u, name: X.attr(u, 'name') || '', pass: X.attr(u, 'pass') || '',
        type: X.attr(u, 'type') || '1', known: /^true$/i.test(X.attr(u, 'known') || 'false'),
        isAdmin: (X.attr(u, 'name') || '').toLowerCase() === 'admin'
      };
    }) : [];
    var n = {
      el: el, index: index,
      name: X.attr(el, 'name') || '', ip: X.attr(el, 'ip') || '', type: X.attr(el, 'type') || '4',
      spec: X.attr(el, 'spec') || 'none', id: X.attr(el, 'id') || '', icon: X.attr(el, 'icon') || '',
      devices: X.attr(el, 'devices') || '',
      locEl: loc, x: loc ? num(X.attr(loc, 'x')) : 0, y: loc ? num(X.attr(loc, 'y')) : 0,
      secEl: sec, level: sec ? num(X.attr(sec, 'level')) : 0,
      traceTime: sec ? num(X.attr(sec, 'traceTime'), -1) : -1,
      proxyTime: sec ? num(X.attr(sec, 'proxyTime'), -1) : -1,
      portsToCrack: sec ? num(X.attr(sec, 'portsToCrack'), -1) : -1,
      adminIP: sec ? X.attr(sec, 'adminIP') || '' : '',
      adminEl: adm, adminType: adm ? X.attr(adm, 'type') || 'none' : 'none',
      resetPass: adm ? /^true$/i.test(X.attr(adm, 'resetPass') || 'false') : false,
      isSuper: adm ? /^true$/i.test(X.attr(adm, 'isSuper') || 'false') : false,
      linksEl: linksEl,
      links: linksEl ? String(X.textOf(linksEl) || '').trim().split(/\s+/).filter(Boolean).map(Number).filter(function (v) { return !isNaN(v); }) : [],
      fwEl: fw, complexity: fw ? num(X.attr(fw, 'complexity')) : 0, solution: fw ? X.attr(fw, 'solution') || '' : '',
      additionalDelay: fw ? num(X.attr(fw, 'additionalDelay')) : 0,
      portsEl: portsEl,
      ports: portsEl ? String(X.textOf(portsEl) || '').trim().split(/\s+/).filter(Boolean).map(Number).filter(function (v) { return !isNaN(v); }) : [],
      usersEl: usersEl, users: users,
      daemonsEl: daemonsEl, daemons: daemons,
      fsEl: fsEl, fs: { el: fsEl, rootEl: null }, files: []
    };
    return n;
  }

  function nodeTypeLabel(n) {
    if (n.spec === 'player') return '玩家电脑';
    if (n.spec === 'mail') return '邮件服务器';
    if (n.type === '5') return 'eOS 设备';
    return ({ '1': '企业', '2': '家用', '3': '服务器', '4': '空' })[n.type] || ('type ' + n.type);
  }

  /* ------------------------------------------------------------ mission -- */

  var MISSION_ORDER = ['goals', 'missionStart', 'missionEnd', 'nextMission', 'branchMissions', 'posting', 'email'];

  function parseMission(el) {
    var goalsEl = X.child(el, 'goals');
    var m = { el: el, id: X.attr(el, 'id') || '', activeCheck: X.attr(el, 'activeCheck') || '',
      ignoreSender: X.attr(el, 'shouldIgnoreSenderVerification') || '', goals: [], order: [],
      goalsAttr: X.attr(el, 'goals'), nextAttr: X.attr(el, 'next') };
    m.goalsEl = goalsEl;
    // Saved games store the active mission as <mission next="..." goals="path.xml">,
    // while mission files use <goals>/<nextMission> child elements.
    m.format = (goalsEl || X.child(el, 'nextMission')) ? 'file' : ((m.goalsAttr !== null || m.nextAttr !== null) ? 'saveAttr' : 'file');
    if (goalsEl) {
      m.goals = X.children(goalsEl).map(function (g) {
        return { el: g, tag: g.name, type: g.name === 'goal' ? X.attr(g, 'type') || '' : '', attrs: g.attrs };
      });
    }
    var ms = X.child(el, 'missionStart'); m.startEl = ms;
    m.start = ms ? { el: ms, val: X.attr(ms, 'val') || '0', suppress: X.attr(ms, 'suppress') || 'true',
      name: (X.textOf(ms) || '').trim() } : null;
    var me = X.child(el, 'missionEnd'); m.endEl = me;
    var ef = !me ? X.child(el, 'endFunc') : null;
    if (ef) {
      // Save format stores the end function as <endFunc val=".." name=".." />.
      m.end = { el: ef, val: X.attr(ef, 'val') || '0', suppress: '', name: X.attr(ef, 'name') || '',
        nameAttr: true, format: 'save' };
    } else {
      m.end = me ? { el: me, val: X.attr(me, 'val') || '0', name: (X.textOf(me) || '').trim(), format: 'file' } : null;
    }
    var nm = X.child(el, 'nextMission'); m.nextEl = nm;
    if (nm) m.next = { el: nm, isSilent: X.attr(nm, 'IsSilent') || 'false', target: (X.textOf(nm) || '').trim(), format: 'file' };
    else if (m.nextAttr !== null) m.next = { el: null, isSilent: X.attr(el, 'IsSilent') || 'false', target: m.nextAttr, format: 'attr' };
    else m.next = null;
    var bm = X.child(el, 'branchMissions'); m.branchesEl = bm;
    m.branches = bm ? X.children(bm, 'branch').map(function (b) { return { el: b, path: (X.textOf(b) || '').trim() }; }) : [];
    var post = X.child(el, 'posting'); m.postingEl = post;
    m.posting = post ? { el: post, title: X.attr(post, 'title') || '', reqs: X.attr(post, 'reqs') || '',
      requiredRank: X.attr(post, 'requiredRank') || '', difficulty: X.attr(post, 'difficulty') || '',
      client: X.attr(post, 'client') || '', target: X.attr(post, 'target') || '', body: (X.textOf(post) || '').trim() } : null;
    var em = X.child(el, 'email'); m.emailEl = em;
    if (em) {
      // Mission files use child elements (<sender>/<subject>/<body>); saved games
      // store sender and subject as attributes and the body as element text.
      var senderEl = X.child(em, 'sender'), subjectEl = X.child(em, 'subject'), bodyEl = X.child(em, 'body');
      var att = X.child(em, 'attachments');
      var sender = senderEl ? X.textOf(senderEl) : (X.attr(em, 'sender') || '');
      var subject = subjectEl ? X.textOf(subjectEl) : (X.attr(em, 'subject') || '');
      var body = bodyEl ? X.textOf(bodyEl) : X.textOf(em);
      m.emailFormat = senderEl || subjectEl || bodyEl ? 'file' : 'save';
      m.email = {
        el: em, sender: sender, subject: subject, body: body, attachmentsEl: att,
        senderEl: senderEl, subjectEl: subjectEl, bodyEl: bodyEl,
        attachments: att ? X.children(att).map(function (a) {
          return { el: a, tag: a.name, title: X.attr(a, 'title') || '', comp: X.attr(a, 'comp') || '',
            user: X.attr(a, 'user') || '', pass: X.attr(a, 'pass') || '', text: X.textOf(a) };
        }) : []
      };
    } else {
      m.email = null;
    }
    // Document order of the canonical tags present.
    X.children(el).forEach(function (c) { if (MISSION_ORDER.indexOf(c.name) >= 0) m.order.push(c.name); });
    m.ordered = m.format === 'saveAttr' ? true : isCanonicalOrder(m.order);
    return m;
  }

  function isCanonicalOrder(order) {
    var last = -1;
    for (var i = 0; i < order.length; i++) {
      var idx = MISSION_ORDER.indexOf(order[i]);
      if (idx < 0) continue;
      if (idx < last) return false;
      last = idx;
    }
    return true;
  }

  /* Build a story graph from a list of mission documents.
   * items: [{ key, path, mission }] where key is a unique doc id. */
  function normalizeMissionPath(p) {
    var s = String(p || '').trim().replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '');
    return s;
  }
  function baseName(p) { return normalizeMissionPath(p).split('/').pop().toLowerCase(); }

  function buildMissionGraph(items) {
    var nodes = {}, edges = [], order = [];
    function ensure(path, item) {
      var key = normalizeMissionPath(path).toLowerCase();
      if (!nodes[key]) {
        nodes[key] = { key: key, path: normalizeMissionPath(path), label: baseName(path), origin: item ? 'file' : 'ref',
          docKey: item ? item.key : null, mission: item ? item.mission : null, incoming: 0 };
        order.push(key);
      } else if (item && nodes[key].origin === 'ref') {
        nodes[key].origin = 'file'; nodes[key].docKey = item.key; nodes[key].mission = item.mission;
      }
      return nodes[key];
    }
    // Index files by lowercase full path and by basename for fallback matching.
    var byPath = {}, byBase = {};
    (items || []).forEach(function (it) {
      var p = normalizeMissionPath(it.path);
      if (!p) return;
      ensure(p, it);
      byPath[p.toLowerCase()] = nodes[p.toLowerCase()];
      var b = baseName(p);
      (byBase[b] = byBase[b] || []).push(nodes[p.toLowerCase()]);
    });

    function resolve(target) {
      var p = normalizeMissionPath(target);
      if (!p) return null;
      var hit = byPath[p.toLowerCase()];
      if (hit) return hit;
      // Try suffix match (mission paths are relative to Content/Missions or Content root).
      var keys = Object.keys(byPath);
      for (var i = 0; i < keys.length; i++) {
        if (keys[i].endsWith('/' + p.toLowerCase()) || p.toLowerCase().endsWith('/' + keys[i])) return byPath[keys[i]];
      }
      var cands = byBase[baseName(p)];
      if (cands && cands.length === 1) return cands[0];
      if (cands && cands.length > 1) return cands[0];
      return null;
    }

    (items || []).forEach(function (it) {
      var fromKey = normalizeMissionPath(it.path).toLowerCase();
      var m = it.mission;
      if (!m) return;
      if (m.next && m.next.target && m.next.target !== 'NONE' && m.next.target !== 'NULL_MISSION') {
        var to = resolve(m.next.target);
        var toNode = to || ensure(m.next.target, null);
        edges.push({ from: fromKey, to: toNode.key, kind: 'next', silent: /^true$/i.test(m.next.isSilent), missing: !to, raw: m.next.target });
      }
      m.branches.forEach(function (b) {
        if (!b.path) return;
        var to = resolve(b.path);
        var toNode = to || ensure(b.path, null);
        edges.push({ from: fromKey, to: toNode.key, kind: 'branch', missing: !to, raw: b.path });
      });
    });

    edges.forEach(function (e) { if (nodes[e.to]) nodes[e.to].incoming++; });
    var list = order.map(function (k) { return nodes[k]; });
    return { nodes: list, edges: edges, byKey: nodes };
  }

  /* ------------------------------------------------------------ cheats -- */

  var cheats = {
    revealAll: function (save) {
      if (!save.visibleEl) return;
      X.setText(save.visibleEl, save.computers.map(function (c) { return c.index; }).join(' '));
    },
    knowAllAccounts: function (save) {
      save.computers.forEach(function (c) {
        c.users.forEach(function (u) { X.setAttr(u.el, 'known', 'True'); });
      });
    },
    disableTraces: function (save) {
      save.computers.forEach(function (c) { if (c.secEl) X.setAttr(c.secEl, 'traceTime', '-1'); });
    },
    openAllPorts: function (save) {
      save.computers.forEach(function (c) {
        if (c.portsEl) X.setText(c.portsEl, '21 22 25 80 1433 104 6881 443 192 554');
      });
    },
    removeFirewalls: function (save) {
      save.computers.forEach(function (c) {
        if (c.fwEl) removeNode(c.fwEl, save.root);
      });
    },
    noPortsNeeded: function (save) {
      save.computers.forEach(function (c) { if (c.secEl) X.setAttr(c.secEl, 'portsToCrack', '0'); });
    },
    noAutoAdmin: function (save) {
      save.computers.forEach(function (c) {
        if (c.adminEl) { X.setAttr(c.adminEl, 'type', 'none'); X.setAttr(c.adminEl, 'resetPass', 'false'); X.setAttr(c.adminEl, 'isSuper', 'false'); }
      });
    },
    setAdminPassword: function (save, pass) {
      save.computers.forEach(function (c) {
        var admin = null;
        c.users.forEach(function (u) { if (u.isAdmin) admin = u; });
        if (!admin && c.usersEl) {
          var u = X.element('user', { name: 'admin', pass: pass, type: '0', known: 'False' });
          c.usersEl.children.push(u);
          admin = { el: u };
        }
        if (admin) X.setAttr(admin.el, 'pass', pass);
      });
    }
  };

  /* Parent map helper: builds a WeakMap(node -> parent) for a subtree. */
  function parentMap(root) {
    var map = new WeakMap();
    X.walk(root, function (n) {
      if (n.children) n.children.forEach(function (c) { map.set(c, n); });
    });
    return map;
  }

  function removeNode(node, root) {
    var pm = parentMap(root);
    var p = pm.get(node);
    if (!p) return false;
    p.children = p.children.filter(function (c) { return c !== node; });
    return true;
  }

  NS.model = {
    detectDocType: detectDocType,
    docTypeLabel: docTypeLabel,
    parseSave: parseSave,
    parseComputerNode: parseComputerNode,
    nodeTypeLabel: nodeTypeLabel,
    parseMission: parseMission,
    MISSION_ORDER: MISSION_ORDER,
    isCanonicalOrder: isCanonicalOrder,
    normalizeMissionPath: normalizeMissionPath,
    buildMissionGraph: buildMissionGraph,
    cheats: cheats,
    parentMap: parentMap,
    removeNode: removeNode
  };
})();
