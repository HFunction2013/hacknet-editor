/* Hacknet Editor - ui/view-tools.js
 * Global tools: search (current doc / all open docs / schema reference),
 * validation report, the schema reference modal and the DEC crypto tool.
 */
(function () {
  'use strict';
  var App = globalThis.App;
  var HN = globalThis.HNCore;
  var X = HN.xml, M = HN.model, S = HN.schema, SAN = HN.sanitize;

  /* ------------------------------------------------------- navigation -- */

  function containsNode(root, target) {
    var found = false;
    X.walk(root, function (n) { if (n === target) found = true; });
    return found;
  }

  function pathTo(root, target) {
    if (root === target) return '.';
    var kids = root.children.filter(function (c) { return c.type === 'element'; });
    for (var i = 0; i < kids.length; i++) {
      var sub = pathTo(kids[i], target);
      if (sub !== null) return sub === '.' ? String(i) : i + '.' + sub;
    }
    return null;
  }
  App.pathTo = pathTo;

  function jumpToNode(doc, node, kind) {
    if (!node) return false;
    if (doc.type === 'save') {
      var s;
      try { s = M.parseSave(doc.doc); } catch (e) { return false; }
      if (node === s.flagsEl || (s.flagsEl && containsNode(s.flagsEl, node))) { App.activate(doc.id); App.setView('overview'); return true; }
      if (s.allFactionsEl && (node === s.allFactionsEl || containsNode(s.allFactionsEl, node))) { App.activate(doc.id); App.setView('overview'); return true; }
      for (var i = 0; i < s.computers.length; i++) {
        var c = s.computers[i];
        if (node === c.el || containsNode(c.el, node)) {
          App.activate(doc.id);
          doc.ui.selectedNode = c.index;
          var f = null;
          if (node.name === 'file') f = c.files.filter(function (x) { return x.el === node; })[0] || null;
          if (f) {
            doc.ui.selectedFile = { computerIndex: c.index, folderPath: f.folderPath, name: SAN.defilter(f.name), rawName: f.name };
            doc.ui.fileRawMode = false;
          } else doc.ui.selectedFile = null;
          App.view = 'nodes';
          doc.ui.lastView = 'nodes';
          App.render();
          return true;
        }
      }
      if (s.missionEl && (node === s.missionEl || containsNode(s.missionEl, node))) { App.activate(doc.id); App.setView('overview'); return true; }
      if (s.otherEl && containsNode(s.otherEl, node)) { App.activate(doc.id); App.setView('overview'); return true; }
      return false;
    }
    if (doc.type === 'mission') {
      // Map node to a field block: email/goals/etc all live on the mission view.
      App.activate(doc.id);
      App.setView('mission');
      return true;
    }
    if (doc.type === 'computer' || doc.type === 'faction' || doc.type === 'actions' || doc.type === 'extension') {
      App.activate(doc.id);
      App.setView(doc.type);
      return true;
    }
    var p = pathTo(doc.doc.root, node);
    if (p !== null) {
      App.activate(doc.id);
      doc.ui.treeSel = p;
      App.view = 'tree';
      doc.ui.lastView = 'tree';
      App.render();
      return true;
    }
    return false;
  }
  App.jumpToNode = jumpToNode;

  function resultFromIssue(doc, issue) {
    if (issue.node) jumpToNode(doc, issue.node, 'issue');
    else App.toast(issue.msg);
  }

  /* ========================================================== SEARCH === */

  var KIND_COLORS = [
    [/^flag/, 'amber'], [/^user|account/, 'blue'], [/^file/, 'green'], [/^computer|node/, 'green'],
    [/^daemon/, 'purple'], [/^faction/, 'purple'], [/^goal/, 'amber'], [/^action|condition/, 'purple'],
    [/^email|mail/, 'blue'], [/xml/, 'dim']
  ];
  function kindColor(kind) {
    for (var i = 0; i < KIND_COLORS.length; i++) if (KIND_COLORS[i][0].test(kind)) return KIND_COLORS[i][1];
    return 'dim';
  }

  function runSearch(doc, st) {
    var q = (st.query || '').trim();
    st.results = null;
    if (!q) return;
    st.results = [];
    if (st.scope === 'schema') {
      var ref = S.searchReference(q).slice(0, 400);
      ref.forEach(function (r) { st.results.push({ kind: r.kind, title: r.title, sub: r.fields || '', where: r.where, desc: r.desc, schema: true }); });
      return;
    }
    var docs = st.scope === 'all' ? App.docs.slice() : [doc];
    var opts = { regex: st.regex, caseSensitive: st.caseSensitive, limit: 250, semanticOnly: st.semanticOnly };
    if (st.regex) {
      try { new RegExp(q); } catch (e) { App.toast('正则表达式无效：' + e.message, true); return; }
    }
    docs.forEach(function (d) {
      var res;
      try { res = HN.search.searchDoc(d.doc, d.type, q, opts); } catch (e) { console.error(e); res = []; }
      res.forEach(function (r) { r._docId = d.id; r._docName = d.name; st.results.push(r); });
    });
  }

  App.registerView('search', {
    label: '全局搜索',
    icon: '⌕',
    render: function (doc) {
      var st = doc.ui.search;
      var q = st.query || '';
      var resultsHtml = '';
      if (st.results === null) {
        resultsHtml = '<div class="empty">输入关键词回车搜索。<br><span class="small">会检索：节点名/ID/IP、账号与密码、文件名与内容、Flags、派系、任务邮件与目标、属性与文本，以及全部 XML 节点。</span></div>';
      } else if (!st.results.length) {
        resultsHtml = '<div class="empty">没有找到匹配 “' + App.esc(q) + '” 的内容</div>';
      } else {
        resultsHtml = st.results.map(function (r, i) {
          var sub = r.sub ? App.esc(r.sub) : '';
          if (r.desc) sub += (sub ? ' — ' : '') + App.esc(r.desc);
          var where = (st.scope === 'all' && !r.schema ? r._docName + ' · ' : '') + (r.where || '');
          return '<div class="result" data-res="' + i + '">' +
            '<span class="kind"><span class="pill ' + kindColor(r.kind) + '">' + App.esc(r.kind) + '</span></span>' +
            '<span class="body"><div class="t">' + App.esc(r.title) + '</div>' + (sub ? '<div class="s">' + sub + '</div>' : '') + '</span>' +
            '<span class="where">' + App.esc(where) + '</span></div>';
        }).join('');
      }
      var count = st.results ? st.results.length : 0;
      return '<div class="page-head"><h1>全局搜索</h1><div class="sub">语义检索 + 全树 XML 搜索' + (st.results ? ' · ' + count + ' 条结果' : '') + '</div></div>' +
        '<div class="card"><div class="form-inline" style="gap:10px">' +
        '<input type="search" id="srch-q" placeholder="搜索… 例如 admin / flag 名 / IP / 密码 / 文件名" value="' + App.esc(q) + '" style="flex:1;min-width:240px;height:34px;font-size:14px">' +
        '<select id="srch-scope" style="width:170px;height:34px">' +
        [['doc', '当前文档'], ['all', '所有打开文档 (' + App.docs.length + ')'], ['schema', 'Schema 参考手册']].map(function (o) {
          return '<option value="' + o[0] + '"' + (st.scope === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
        }).join('') + '</select>' +
        '<button class="btn primary" id="srch-go" style="height:34px">搜索</button>' +
        '</div><div class="form-inline" style="margin-top:9px">' +
        '<label class="chk"><input type="checkbox" id="srch-regex"' + (st.regex ? ' checked' : '') + '>正则表达式</label>' +
        '<label class="chk"><input type="checkbox" id="srch-case"' + (st.caseSensitive ? ' checked' : '') + '>区分大小写</label>' +
        '<label class="chk"><input type="checkbox" id="srch-sem"' + (st.semanticOnly ? ' checked' : '') + '>仅语义结果（不扫原始 XML 节点）</label>' +
        '<span class="faint small">关键词按字面或正则匹配；Flag、账号、文件内容、邮件等会以语义分类展示，其余命中出现在 xml 分类中。</span>' +
        '</div></div>' +
        '<div class="card flush" style="max-height:calc(100vh - 290px);overflow:auto">' + resultsHtml + '</div>';
    },
    mount: function (root, doc) {
      var st = doc.ui.search;
      var input = root.querySelector('#srch-q');
      function go() {
        st.query = input.value;
        st.regex = root.querySelector('#srch-regex').checked;
        st.caseSensitive = root.querySelector('#srch-case').checked;
        st.semanticOnly = root.querySelector('#srch-sem').checked;
        st.scope = root.querySelector('#srch-scope').value;
        runSearch(doc, st);
        App.render();
        var el = document.querySelector('#srch-q');
        if (el) {
          el.focus();
          var v = el.value; el.setSelectionRange(v.length, v.length);
        }
      }
      root.querySelector('#srch-go').onclick = go;
      input.addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); });
      root.querySelector('#srch-scope').addEventListener('change', function () { go(); });
      root.querySelector('#srch-regex').addEventListener('change', function () { if (input.value.trim()) go(); });
      root.querySelector('#srch-case').addEventListener('change', function () { if (input.value.trim()) go(); });
      root.querySelector('#srch-sem').addEventListener('change', function () { if (input.value.trim()) go(); });

      root.querySelectorAll('.result').forEach(function (el) {
        el.addEventListener('click', function () {
          var r = st.results[Number(el.dataset.res)];
          if (!r) return;
          if (r.schema) { App.toast(r.title + ' — ' + r.desc); return; }
          var targetDoc = r._docId ? App.docs.filter(function (d) { return d.id === r._docId; })[0] : doc;
          if (!targetDoc) return;
          if (targetDoc.id !== App.activeId) App.activate(targetDoc.id);
          if (!jumpToNode(targetDoc, r.node, r.kind)) {
            if (r.kind === 'flag') { App.setView('overview'); App.toast('Flag 在“概览”页的 Flags 面板中'); }
            else App.toast('无法定位到该结果（可尝试在源码模式搜索）', true);
          }
        });
      });
    }
  });

  /* ======================================================== VALIDATE === */

  App.registerView('validate', {
    label: '校验',
    icon: '✓',
    render: function (doc) {
      var filter = doc.ui.valFilter || 'all';
      var issues = HN.validate.validateDoc(doc.doc, doc.type);
      var all = issues.slice().sort(function (a, b) {
        var rank = { error: 0, warn: 1, info: 2 };
        return (rank[a.level] - rank[b.level]);
      });
      var counts = { error: 0, warn: 0, info: 0 };
      all.forEach(function (i) { counts[i.level] = (counts[i.level] || 0) + 1; });
      var shown = filter === 'all' ? all : all.filter(function (i) { return i.level === filter; });

      var graphHtml = '';
      if (doc.type === 'mission') {
        var mdocs = App.docs.filter(function (d) { return d.type === 'mission'; });
        if (mdocs.length > 1) {
          try {
            var items = mdocs.map(function (d) { return { key: d.id, path: d.path || d.name, mission: M.parseMission(d.doc.root) }; });
            var graph = M.buildMissionGraph(items);
            var gIssues = HN.validate.validateMissionGraph(graph);
            graphHtml = '<div class="card"><h2>跨文档任务图校验 <span class="hint">' + mdocs.length + ' 个已打开任务</span></h2>' +
              (gIssues.length ? gIssues.map(function (i) {
                return '<div class="issue ' + i.level + '"><span class="lvl">' + i.level.toUpperCase() + '</span><span class="msg">' + App.esc(i.msg) + '</span></div>';
              }).join('') : '<div class="faint small">未发现断链或循环问题。</div>') + '</div>';
          } catch (e) { graphHtml = '<div class="issue warn"><span class="lvl">WARN</span><span class="msg">任务图校验失败：' + App.esc(e.message) + '</span></div>'; }
        }
      }

      return '<div class="page-head"><h1>校验</h1><div class="sub">' + App.esc(HN.model.docTypeLabel(doc.type)) + ' · 共 ' + all.length + ' 条</div><div class="grow"></div>' +
        '<button class="btn sm" id="val-refresh">↻ 重新校验</button></div>' +
        '<div class="card"><div class="form-inline" style="gap:8px">' +
        '<button class="btn sm' + (filter === 'all' ? ' primary' : '') + '" data-val-filter="all">全部 ' + all.length + '</button>' +
        '<button class="btn sm' + (filter === 'error' ? ' primary' : '') + '" data-val-filter="error">错误 ' + (counts.error || 0) + '</button>' +
        '<button class="btn sm' + (filter === 'warn' ? ' primary' : '') + '" data-val-filter="warn">警告 ' + (counts.warn || 0) + '</button>' +
        '<button class="btn sm' + (filter === 'info' ? ' primary' : '') + '" data-val-filter="info">提示 ' + (counts.info || 0) + '</button>' +
        '<span class="grow"></span><span class="faint small">错误 = 很可能导致游戏无法读取；警告 = 可疑但不致命；提示 = 可改进项</span></div></div>' +
        '<div class="card">' +
        (shown.length ? shown.map(function (i) {
          var idx = all.indexOf(i);
          return '<div class="issue ' + i.level + '" data-iss="' + idx + '"><span class="lvl">' + i.level.toUpperCase() + '</span>' +
            '<span class="msg">' + App.esc(i.msg) + (i.node ? ' <button class="btn sm ghost" data-iss-go="' + idx + '" style="margin-left:6px">定位 →</button>' : '') + '</span>' +
            '<span class="where">' + App.esc(i.where || '') + '</span></div>';
        }).join('') : '<div class="empty">' + (all.length ? '该级别没有条目' : '没有发现任何问题 🎉') + '</div>') +
        '</div>' + graphHtml +
        '<div class="card"><h2>校验规则覆盖</h2><div class="faint small" style="line-height:1.9">' +
        '· 存档：根元素、节点 id 重复/缺失、IP 格式、type/spec 枚举、security level 0-5、端口是否已知、admin 类型、用户 type、自动管理员、links 下标越界、文件重名、Flags、派系数值、任务 next 目标、存档格式约束。<br>' +
        '· 任务：区块顺序（必须是 goals → missionStart → missionEnd → nextMission → branchMissions → posting → email）、goal type 与必填字段、missionStart/End 函数名、nextMission、posting、邮件与附件类型。<br>' +
        '· 计算机 / 派系 / 条件动作 / 扩展信息：按官方 schema 标签表检查未知标签与必填属性。</div></div>';
    },
    mount: function (root, doc) {
      root.querySelector('#val-refresh').onclick = function () { App.toast('已重新校验'); App.render(); };
      root.querySelectorAll('[data-val-filter]').forEach(function (b) {
        b.onclick = function () { doc.ui.valFilter = b.dataset.valFilter; App.render(); };
      });
      var all = HN.validate.validateDoc(doc.doc, doc.type).slice().sort(function (a, b) {
        var rank = { error: 0, warn: 1, info: 2 };
        return (rank[a.level] - rank[b.level]);
      });
      root.querySelectorAll('[data-iss-go]').forEach(function (b) {
        b.onclick = function (e) { e.stopPropagation(); resultFromIssue(doc, all[Number(b.dataset.issGo)]); };
      });
    }
  });

  /* ==================================================== SCHEMA MODAL === */

  function schemaListHtml(q) {
    var entries = S.searchReference(q);
    var total = entries.length;
    var shown = entries.slice(0, 400);
    var groups = {};
    var order = [];
    shown.forEach(function (e) {
      if (!groups[e.where]) { groups[e.where] = []; order.push(e.where); }
      groups[e.where].push(e);
    });
    var html = '<div class="faint small" style="margin-bottom:8px">共 ' + total + ' 条' + (total > shown.length ? '，显示前 ' + shown.length + ' 条，请细化关键词' : '') + '</div>';
    order.forEach(function (w) {
      html += '<div class="section-title">' + App.esc(w) + ' <span class="faint">(' + groups[w].length + ')</span></div>';
      groups[w].forEach(function (e) {
        html += '<div class="goal-card" style="margin-bottom:6px"><div class="gc-head">' +
          '<span class="pill ' + kindColor(e.kind) + '">' + App.esc(e.kind) + '</span>' +
          '<span class="t" style="cursor:pointer" data-copy="' + App.esc(e.title) + '" title="点击复制">' + App.esc(e.title) + '</span></div>' +
          '<div class="muted small">' + App.esc(e.desc || '') + '</div>' +
          (e.fields ? '<div class="mono small" style="color:var(--amber);margin-top:4px">' + App.esc(e.fields) + '</div>' : '') +
          '</div>';
      });
    });
    // wildcards & enums quick sheets
    if (!String(q || '').trim()) {
      html += '<div class="section-title">通配符 wildcards（可用于邮件/文本，Hacknet 会替换）</div><div class="chips">' +
        S.wildcards.map(function (w) { return '<span class="chip" title="' + App.esc(w.desc) + '">' + App.esc(w.key) + '</span>'; }).join('') + '</div>';
      html += '<div class="section-title">音乐曲目 music / DLC music</div><div class="chips">' +
        S.musicTracks.map(function (t) { return '<span class="chip" title="Music\\' + t.name + '">' + t.val + ' · ' + App.esc(t.name) + '</span>'; }).join('') +
        S.dlcMusicTracks.map(function (t) { return '<span class="chip" title="DLC\\Music\\' + t.name + '">DLC ' + t.val + ' · ' + App.esc(t.name) + '</span>'; }).join('') + '</div>';
    }
    return html;
  }

  App.openSchemaModal = function (initialQuery) {
    var m = App.modal('<div class="modal-head"><h2>Schema 参考手册</h2>' +
      '<input type="search" id="scm-q" placeholder="搜索标签 / 属性 / goal / action / 通配符…" value="' + App.esc(initialQuery || '') + '" style="margin-left:14px;flex:1;height:32px">' +
      '<button class="btn ghost" id="scm-close">✕</button></div>' +
      '<div class="modal-body" id="scm-body" style="max-height:72vh;overflow:auto">' + schemaListHtml(initialQuery || '') + '</div>', { wide: true });
    var body = m.querySelector('#scm-body');
    var input = m.querySelector('#scm-q');
    var timer = null;
    input.addEventListener('input', function () {
      clearTimeout(timer);
      timer = setTimeout(function () { body.innerHTML = schemaListHtml(input.value); }, 120);
    });
    m.querySelector('#scm-close').onclick = App.closeModal;
    body.addEventListener('click', function (e) {
      var c = e.target.closest('[data-copy]');
      if (c) { App.copyText(c.dataset.copy); App.toast('已复制：' + c.dataset.copy); }
    });
    setTimeout(function () { input.focus(); }, 30);
  };

  /* ======================================================== DEC TOOL === */

  function gatherCandidatePasswords() {
    var set = {};
    function add(p) { if (p !== null && p !== undefined && String(p).length) set[String(p)] = true; }
    ['password', 'hacknet', 'admin', '123456', 'root', 'test', 'letmein', 'qwerty', '1234', 'hunter2', ''].forEach(add);
    App.docs.forEach(function (d) {
      if (d.type !== 'save') return;
      try {
        M.parseSave(d.doc).computers.forEach(function (c) { c.users.forEach(function (u) { add(u.pass); }); });
      } catch (e) { /* ignore */ }
      try {
        M.parseSave(d.doc).computers.forEach(function (c) {
          c.files.forEach(function (f) { if (HN.dec.isDec(X.textOf(f.el))) { /* blob file: nothing to add */ } });
        });
      } catch (e) { /* ignore */ }
    });
    return Object.keys(set);
  }

  App.openDecTool = function (initialText) {
    var m = App.modal('<div class="modal-head"><h2>DEC 加解密工具</h2><div class="form-inline" style="margin-left:14px">' +
      '<button class="btn sm primary" data-dectab="dec">解密</button><button class="btn sm" data-dectab="enc">加密</button></div>' +
      '<button class="btn ghost right" id="dect-close">✕</button></div>' +
      '<div class="modal-body" id="dect-body" style="max-height:74vh;overflow:auto"></div>', { wide: true });
    var body = m.querySelector('#dect-body');
    var state = { tab: 'dec', text: initialText || '', pass: '', result: null };

    function renderDec() {
      body.innerHTML = '<div class="field"><span class="lbl">DEC 文本（从 #DEC_ENC:: 开始，末尾 <span class="mono">&lt;DEC_END&gt;</span> 可选）</span>' +
        '<textarea id="dec-in" style="min-height:110px;font-size:11.5px" placeholder="#DEC_ENC::……">' + App.esc(state.text) + '</textarea></div>' +
        '<div class="form-inline" style="margin-top:8px">' +
        '<button class="btn primary" id="dec-auto">自动解密（从 ENCODED 字段提取 passcode，无需口令）</button>' +
        '<input type="text" id="dec-pass" placeholder="可选：指定口令" value="' + App.esc(state.pass) + '" style="width:170px">' +
        '<button class="btn" id="dec-with-pass">用口令解密</button>' +
        '<button class="btn" id="dec-recover">从存档账号反查口令</button>' +
        '</div>' +
        '<div class="faint small" style="margin-top:6px">原理：Hacknet DEC 的每个字符为 <span class="mono">charCode*1822+32767+passcode</span>，passcode 是 .NET <span class="mono">String.GetHashCode()</span> 低 16 位；由于 “ENCODED” 标记也用同一 passcode 编码，可直接从密文头部反推出 passcode 解密，无需知道原口令。</div>' +
        (state.result ? renderDecResult(state.result) : '');
      body.querySelector('#dec-in').addEventListener('input', function (e) { state.text = e.target.value; });
      body.querySelector('#dec-pass').addEventListener('input', function (e) { state.pass = e.target.value; });
      body.querySelector('#dec-auto').onclick = function () {
        try { state.result = HN.dec.decryptAuto(state.text); state.result._passNote = null; renderDec(); }
        catch (e) { App.toast('解密失败：' + e.message, true); }
      };
      body.querySelector('#dec-with-pass').onclick = function () {
        try {
          var r = HN.dec.decrypt(state.text, state.pass);
          state.result = r;
          if (!r.ok) App.toast('口令不正确：' + r.reason, true); else { r._passNote = '口令：' + state.pass; }
          renderDec();
        } catch (e) { App.toast('解密失败：' + e.message, true); }
      };
      body.querySelector('#dec-recover').onclick = function () {
        var cands = gatherCandidatePasswords();
        var hits = HN.dec.recoverPassword(state.text, cands);
        if (hits.length) { state.pass = hits[0]; App.toast('候选口令命中：' + hits.join(' , ')); renderDec(); }
        else App.toast('在 ' + cands.length + ' 个候选口令（含已打开存档的账号密码）中没有命中；可手动尝试其他口令', true);
      };
      var copyBtn = body.querySelector('#dec-copy');
      if (copyBtn) copyBtn.onclick = function () { App.copyText(state.result.content); App.toast('已复制解密内容'); };
      var dlBtn = body.querySelector('#dec-download');
      if (dlBtn) dlBtn.onclick = function () { downloadText(state.result.content, /^\s*</.test(state.result.content) ? 'decrypted.xml' : 'decrypted.txt'); };
      var dlRaw = body.querySelector('#dec-dl-raw');
      if (dlRaw) dlRaw.onclick = function () { downloadText(state.text, 'file.dec'); };
    }

    function renderDecResult(r) {
      return '<div class="card" style="margin-top:12px"><h2>解密结果 ' + (r.ok ? '<span class="pill green">OK</span>' : '<span class="pill red">口令不匹配</span>') + '</h2>' +
        '<div class="kv" style="grid-template-columns:90px 1fr">' +
        '<span class="k">Header</span><span class="mono">' + App.esc(r.header) + '</span>' +
        '<span class="k">IP</span><span class="mono">' + App.esc(r.ip) + '</span>' +
        '<span class="k">Extension</span><span class="mono">' + App.esc(r.extension || '(无)') + '</span>' +
        '<span class="k">Marker</span><span class="mono">' + App.esc(r.marker) + '</span>' +
        '<span class="k">Passcode</span><span class="mono">' + r.passcode + ' (0x' + Number(r.passcode).toString(16) + ')</span>' +
        '<span class="k">可打印率</span><span class="mono">' + (HN.dec.printableRatio(r.content) * 100).toFixed(1) + '%</span>' +
        (r._passNote ? '<span class="k">口令</span><span class="mono">' + App.esc(r._passNote) + '</span>' : '') +
        '</div>' +
        '<div class="section-title">解密内容（' + r.content.length + ' 字符）</div>' +
        '<textarea id="dec-out" style="min-height:180px;font-size:11.5px" spellcheck="false">' + App.esc(r.content) + '</textarea>' +
        '<div class="form-inline" style="margin-top:8px"><button class="btn sm" id="dec-copy">复制内容</button>' +
        '<button class="btn sm" id="dec-download">下载明文</button><button class="btn sm" id="dec-dl-raw">下载 .dec 原文</button></div></div>';
    }

    function renderEnc() {
      body.innerHTML = '<div class="grid c2">' +
        '<div class="field"><span class="lbl">Header（解密后头部的标题文字）</span><input type="text" id="enc-header" value="EnTech(tm) Repository Backup"></div>' +
        '<div class="field"><span class="lbl">IP</span><input type="text" id="enc-ip" value="156.151.59.35"></div>' +
        '<div class="field"><span class="lbl">Extension（可选，文件扩展名/类型）</span><input type="text" id="enc-ext" value="txt"></div>' +
        '<div class="field"><span class="lbl">口令 pass（决定 passcode；加密结果需同一口令才可显示 ENCODED 标记）</span><input type="text" id="enc-pass" value="password"></div>' +
        '</div>' +
        '<div class="field" style="margin-top:8px"><span class="lbl">明文内容</span><textarea id="enc-content" style="min-height:130px" placeholder="要加密的文本…"></textarea></div>' +
        '<div class="form-inline" style="margin-top:8px"><button class="btn primary" id="enc-go">生成 DEC 文本</button>' +
        '<span class="faint small">输出与游戏内 FileEncrypter 相同格式，可直接放进存档文件内容或 .dec 文件（注意文件内容里的 &lt; &gt; &amp; 仍需按存档转义）。</span></div>' +
        '<div class="field" style="margin-top:10px"><span class="lbl">DEC 输出</span><textarea id="enc-out" style="min-height:110px;font-size:11.5px" spellcheck="false" readonly></textarea></div>' +
        '<div class="form-inline" style="margin-top:8px"><button class="btn sm" id="enc-copy">复制</button><button class="btn sm" id="enc-download">下载 .dec</button></div>';
      body.querySelector('#enc-go').onclick = function () {
        try {
          var out = HN.dec.encrypt(body.querySelector('#enc-content').value, {
            pass: body.querySelector('#enc-pass').value,
            header: body.querySelector('#enc-header').value,
            ip: body.querySelector('#enc-ip').value,
            extension: body.querySelector('#enc-ext').value
          });
          body.querySelector('#enc-out').value = out;
          App.toast('已生成 DEC 文本（' + out.length + ' 字符）');
        } catch (e) { App.toast('加密失败：' + e.message, true); }
      };
      body.querySelector('#enc-copy').onclick = function () { App.copyText(body.querySelector('#enc-out').value); App.toast('已复制 DEC 文本'); };
      body.querySelector('#enc-download').onclick = function () { downloadText(body.querySelector('#enc-out').value, 'encrypted.dec'); };
    }

    function downloadText(text, name) {
      var blob = new Blob([text], { type: 'application/octet-stream' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    }

    m.querySelector('#dect-close').onclick = App.closeModal;
    m.querySelectorAll('[data-dectab]').forEach(function (b) {
      b.onclick = function () {
        state.tab = b.dataset.dectab;
        m.querySelectorAll('[data-dectab]').forEach(function (x) { x.classList.toggle('primary', x.dataset.dectab === state.tab); });
        if (state.tab === 'dec') renderDec(); else renderEnc();
      };
    });
    renderDec();
  };

})();
