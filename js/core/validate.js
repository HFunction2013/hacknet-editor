/* Hacknet Editor - core/validate.js
 * Rule based validators. Every issue carries a severity, a human readable
 * message and (when possible) a reference to the DOM node to jump to.
 */
(function () {
  'use strict';
  var NS = (globalThis.HNCore = globalThis.HNCore || {});
  var X = NS.xml;
  var S = NS.schema;
  var M = NS.model;

  function issue(level, msg, node, where) {
    return { level: level, msg: msg, node: node || null, where: where || '' };
  }

  function toNum(v) { return v !== null && v !== '' && !isNaN(Number(v)); }

  function validateSave(save, doc) {
    var out = [];
    var seen = {};
    if (doc.root.name !== 'HacknetSave') out.push(issue('error', '根元素不是 HacknetSave', doc.root));

    save.computers.forEach(function (c) {
      var label = '[' + c.index + '] ' + (c.name || '(无名)') + (c.id ? ' (' + c.id + ')' : '');
      if (!c.id) out.push(issue('error', '节点缺少 id：' + label, c.el));
      else if (seen[c.id]) out.push(issue('error', '节点 id 重复：' + c.id, c.el));
      seen[c.id] = true;
      if (!c.name) out.push(issue('warn', '节点缺少 name：' + label, c.el));
      if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(c.ip)) out.push(issue('warn', 'IP 格式异常：' + label + ' → "' + c.ip + '"', c.el));
      if (['1', '2', '3', '4', '5'].indexOf(c.type) < 0) out.push(issue('warn', '未知节点 type=' + c.type + '：' + label, c.el));
      if (['none', 'player', 'mail'].indexOf(c.spec) < 0) out.push(issue('warn', '未知 spec=' + c.spec + '：' + label, c.el));
      if (c.level < 0 || c.level > 5) out.push(issue('warn', 'security level 超出 0-5：' + label + ' → ' + c.level, c.secEl));
      if (c.portsToCrack >= 100) out.push(issue('warn', 'portsToCrack ≥ 100 会显示 INVIOLABILITY：' + label, c.secEl));
      if (c.adminEl && ['none', 'basic', 'fast', 'progress'].indexOf(c.adminType) < 0) out.push(issue('warn', '未知 admin type=' + c.adminType + '：' + label, c.adminEl));
      c.users.forEach(function (u) {
        if (['0', '1', '2', '3'].indexOf(u.type) < 0) out.push(issue('warn', '用户 type 应为 0-3：' + label + ' 用户 ' + u.name, u.el));
        if (!u.name) out.push(issue('warn', '存在空用户名：' + label, u.el));
      });
      c.ports.forEach(function (p) {
        if (!S.portInfo(p)) out.push(issue('info', '未知端口 ' + p + '：' + label, c.portsEl));
      });
      c.links.forEach(function (l) {
        if (l < 0 || l >= save.computers.length) out.push(issue('error', 'links 指向不存在的节点索引 ' + l + '：' + label, c.linksEl));
      });
      c.daemons.forEach(function (d) {
        if (!d.known) out.push(issue('info', '未收录的守护进程 <' + d.tag + '>：' + label, d.el));
      });
      if (c.type !== '5' && c.type !== '4') {
        if (!c.fs.rootEl) out.push(issue('error', '缺少 filesystem 根目录：' + label, c.el));
        else {
          ['home', 'log', 'bin', 'sys'].forEach(function (f) {
            var found = X.children(c.fs.rootEl, 'folder').some(function (x) { return X.attr(x, 'name') === f; });
            if (!found) out.push(issue('warn', '文件系统缺少标准目录 ' + f + '/：' + label, c.fs.rootEl));
          });
        }
      }
    });

    var players = save.computers.filter(function (c) { return c.spec === 'player'; });
    if (players.length === 0) out.push(issue('warn', '存档中没有 spec="player" 的玩家电脑', null));
    if (players.length > 1) out.push(issue('warn', '存在多个 spec="player" 的节点', null));
    var mails = save.computers.filter(function (c) { return c.spec === 'mail'; });
    if (mails.length > 1) out.push(issue('warn', '存在多个 spec="mail" 的节点', null));

    save.visible.forEach(function (i) {
      if (i < 0 || i >= save.computers.length) out.push(issue('error', 'visible 含越界索引 ' + i, save.visibleEl));
    });
    var fid = save.factions.map(function (f) { return f.id; });
    if (save.currentFaction && fid.indexOf(save.currentFaction) < 0) out.push(issue('warn', 'AllFactions current="' + save.currentFaction + '" 不在派系列表中', save.allFactionsEl));
    if (save.other.homeNode && !save.byId[save.other.homeNode]) out.push(issue('warn', 'other homeNode="' + save.other.homeNode + '" 不存在于节点 id 中', save.otherEl));
    if (save.other.homeAssetsNode && !save.byId[save.other.homeAssetsNode]) out.push(issue('info', 'other homeAssetsNode="' + save.other.homeAssetsNode + '" 不存在于节点 id 中（可忽略）', save.otherEl));
    if (!save.flags.length) out.push(issue('info', 'Flags 为空', save.flagsEl));
    return out;
  }

  function validateMission(mission, doc) {
    var out = [];
    var m = mission;
    var saveAttr = m.format === 'saveAttr';
    if (saveAttr) {
      if (!m.goalsAttr) out.push(issue('warn', '存档任务缺少 goals 属性（目标文件路径）', m.el));
      if (!m.nextAttr) out.push(issue('warn', '存档任务缺少 next 属性（后续任务路径，结束可写 NONE）', m.el));
    } else {
      if (!m.ordered) out.push(issue('error', '子元素顺序不符合解析器要求（应为 goals → missionStart → missionEnd → nextMission → branchMissions → posting → email，当前顺序：' + m.order.join(', ') + '）', m.el));
      if (!m.goalsEl) out.push(issue('error', '缺少 <goals> 元素（必需）', m.el));
    }
    m.goals.forEach(function (g) {
      if (g.tag !== 'goal') { out.push(issue('warn', '<goals> 中出现未知元素 <' + g.tag + '>', g.el)); return; }
      var def = S.findGoalType(g.type);
      if (!def) { out.push(issue('warn', '未知 goal type="' + g.type + '"', g.el)); return; }
      def.fields.forEach(function (f) {
        if (f.required && (X.attr(g.el, f.name) === null || X.attr(g.el, f.name) === '')) {
          out.push(issue('error', 'goal "' + g.type + '" 缺少必填属性 ' + f.name, g.el));
        }
      });
    });
    ['start', 'end'].forEach(function (k) {
      var fn = m[k];
      if (!fn) return;
      if (!fn.name) {
        // Saved games store "no end function" as <endFunc val="-1" name="" />.
        if (!(fn.nameAttr && String(fn.val) === '-1')) out.push(issue('error', '<' + (k === 'start' ? 'missionStart' : 'missionEnd') + '> 缺少函数名', fn.el));
      } else if (!S.findMissionFunction(fn.name)) out.push(issue('warn', '未知任务函数 "' + fn.name + '"（可能是游戏内置专用函数）', fn.el));
      if (!toNum(fn.val)) out.push(issue('warn', '任务函数 val 不是整数：' + fn.val, fn.el));
    });
    if (!saveAttr) {
      if (!m.nextEl) out.push(issue('error', '缺少 <nextMission>（必需，可用 NONE）', m.el));
      else if (!m.next.target) out.push(issue('warn', '<nextMission> 为空，应写 NONE 或任务路径', m.nextEl));
    }
    if (m.posting && m.posting.requiredRank !== '' && !toNum(m.posting.requiredRank)) out.push(issue('warn', 'posting requiredRank 非数字：' + m.posting.requiredRank, m.postingEl));
    if (!m.emailEl) out.push(issue('error', '缺少 <email> 元素（必需）', m.el));
    else {
      if (!m.email.sender.trim()) out.push(issue('warn', 'email <sender> 为空：回复检查可能失效', m.email.el));
      if (!m.email.subject.trim()) out.push(issue('warn', 'email <subject> 为空', m.email.el));
      if (m.emailFormat !== 'save' && !X.child(m.email.el, 'attachments')) out.push(issue('warn', 'email 缺少 <attachments>（即使为空也建议保留）', m.email.el));
      m.email.attachments.forEach(function (a) {
        if (['note', 'link', 'account'].indexOf(a.tag) < 0) out.push(issue('warn', '未知附件元素 <' + a.tag + '>', a.el));
        if (a.tag === 'link' && !a.comp) out.push(issue('warn', '<link> 缺少 comp', a.el));
        if (a.tag === 'account' && (!a.comp || !a.user)) out.push(issue('warn', '<account> 缺少 comp/user', a.el));
      });
    }
    m.branches.forEach(function (b) { if (!b.path) out.push(issue('warn', '<branch> 为空', b.el)); });
    return out;
  }

  function validateComputerContent(doc) {
    var out = [];
    var root = doc.root;
    var known = {};
    S.computerContentTags.forEach(function (t) { known[t.tag] = t; });
    if (!X.attr(root, 'id')) out.push(issue('error', 'Computer 缺少 id 属性', root));
    if (!X.attr(root, 'name')) out.push(issue('warn', 'Computer 缺少 name 属性', root));
    var ip = X.attr(root, 'ip');
    if (ip && !/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) out.push(issue('warn', 'IP 格式异常：' + ip, root));
    var sec = X.attr(root, 'security');
    if (sec !== null && (isNaN(Number(sec)) || Number(sec) < 0 || Number(sec) > 5)) out.push(issue('warn', 'security 应为 0-5：' + sec, root));
    X.children(root).forEach(function (c) {
      if (!known[c.name]) { out.push(issue('info', '未在参考手册中收录的元素 <' + c.name + '>', c)); return; }
      if (c.name === 'file' && (!X.attr(c, 'path') || !X.attr(c, 'name'))) out.push(issue('warn', '<file> 需要 path 与 name 属性', c));
      if (c.name === 'account') {
        var t = X.attr(c, 'type');
        if (t && ['ADMIN', 'ALL', 'MAIL', 'MISSIONLIST', '0', '1', '2', '3'].indexOf(t) < 0) out.push(issue('warn', 'account type 非法：' + t, c));
      }
      if (c.name === 'firewall') {
        var sol = X.attr(c, 'solution') || '';
        var lvl = Number(X.attr(c, 'level') || 0);
        if (lvl > 0 && sol.length < lvl) out.push(issue('warn', 'firewall level (' + lvl + ') 大于 solution 长度 (' + sol.length + ')，无法破解', c));
      }
    });
    return out;
  }

  function validateFaction(doc) {
    var out = [];
    var root = doc.root;
    if (!X.attr(root, 'id')) out.push(issue('warn', 'CustomFaction 缺少 id（setFaction 需要）', root));
    var names = {};
    S.actionTags.forEach(function (a) { names[a.tag] = a; });
    X.children(root, 'Action').forEach(function (act) {
      if (X.attr(act, 'ValueRequired') === null && !X.attr(act, 'Flags')) out.push(issue('warn', 'Action 没有任何触发条件（ValueRequired / Flags）', act));
      if (X.attr(act, 'ValueRequired') !== null && !toNum(X.attr(act, 'ValueRequired'))) out.push(issue('warn', 'ValueRequired 非数字', act));
      X.children(act).forEach(function (a) {
        if (!names[a.name]) out.push(issue('warn', '未知动作 <' + a.name + '>', a));
      });
    });
    if (doc.root.children.filter(function (c) { return c.type === 'element' && c.name === 'Action'; }).length === 0) out.push(issue('info', '没有任何 <Action> 触发器', root));
    return out;
  }

  function validateActions(doc) {
    var out = [];
    var names = {};
    S.actionTags.forEach(function (a) { names[a.tag] = a; });
    var conds = {};
    S.conditionTags.forEach(function (c) { conds[c.tag] = c; });
    X.children(doc.root).forEach(function (c) {
      if (!conds[c.name]) out.push(issue('warn', '未知条件容器 <' + c.name + '>', c));
      X.children(c).forEach(function (a) {
        if (!names[a.name]) out.push(issue('warn', '未知动作 <' + a.name + '>', a));
      });
    });
    return out;
  }

  function validateExtension(doc) {
    var out = [];
    var known = {};
    S.extensionInfoTags.forEach(function (t) { known[t.tag] = true; });
    X.children(doc.root).forEach(function (c) {
      if (!known[c.name]) out.push(issue('info', '扩展字段未在手册中收录：<' + c.name + '>', c));
    });
    if (!X.child(doc.root, 'Name')) out.push(issue('warn', '缺少 <Name>', doc.root));
    if (!X.child(doc.root, 'StartingMission') && !X.child(doc.root, 'StartingActions')) out.push(issue('warn', '既没有 StartingMission 也没有 StartingActions', doc.root));
    return out;
  }

  /* Generic fallback for unknown XML documents. */
  function validateGeneric(doc) {
    var out = [];
    if (!doc.root) out.push(issue('error', '文档没有根元素', null));
    return out;
  }

  function validateDoc(doc, type) {
    try {
      if (type === 'save') return validateSave(M.parseSave(doc), doc);
      if (type === 'mission') return validateMission(M.parseMission(doc.root), doc);
      if (type === 'computer') return validateComputerContent(doc);
      if (type === 'faction') return validateFaction(doc);
      if (type === 'actions') return validateActions(doc);
      if (type === 'extension') return validateExtension(doc);
      return validateGeneric(doc);
    } catch (e) {
      return [issue('error', '校验时出错：' + e.message, null)];
    }
  }

  /* Validate a batch of mission docs that are open together and check their
   * nextMission / branch references against each other. */
  function validateMissionGraph(graph) {
    var out = [];
    var missing = {};
    graph.edges.forEach(function (e) {
      if (e.missing) missed(e);
    });
    function missed(e) {
      var key = e.to;
      if (!missing[key]) {
        missing[key] = { from: [], target: e.raw };
        out.push(issue('warn', '引用了未打开/不存在的任务文件：' + e.raw + '（来自 ' + e.from + '）', null, e.from));
      }
      missing[key].from.push(e.from);
    }
    graph.nodes.forEach(function (n) {
      if (n.origin === 'ref') return;
      if (n.incoming === 0 && graph.nodes.length > 1) out.push(issue('info', '任务没有入边（可能是入口任务）：' + n.path, null, n.path));
    });
    if (graph.nodes.length === 0) out.push(issue('info', '当前没有可分析的 mission 文档', null));
    return out;
  }

  NS.validate = {
    validateDoc: validateDoc,
    validateSave: validateSave,
    validateMission: validateMission,
    validateMissionGraph: validateMissionGraph,
    validateComputerContent: validateComputerContent,
    validateFaction: validateFaction,
    validateActions: validateActions,
    validateExtension: validateExtension
  };
})();
