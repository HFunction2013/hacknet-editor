/* Hacknet Editor - ui/app.js
 * Application state: open documents, undo/redo, tabs, view routing, toasts,
 * modals, menus and file input/output. Views register themselves on App.views.
 */
(function () {
  'use strict';
  var HN = globalThis.HNCore;
  var X = HN.xml;

  var App = {
    docs: [],
    activeId: null,
    view: 'home',
    seq: 0,
    views: {},          // viewKey -> { label, icon, render(doc, app) -> {html, mount(root)} }
    viewOrder: {}       // docType -> [viewKey...]
  };

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  App.$ = $; App.$$ = $$;

  App.esc = function (s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  };

  App.fmtBytes = function (n) {
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1024 / 1024).toFixed(2) + ' MB';
  };

  App.fmtNum = function (n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); };

  /* ------------------------------------------------------------- toast -- */

  var toastTimer = null;
  App.toast = function (msg, isErr) {
    var el = document.getElementById('toast');
    el.textContent = msg;
    el.className = 'toast' + (isErr ? ' err' : '');
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, isErr ? 4200 : 2400);
  };

  /* ------------------------------------------------------------- modal -- */

  App.modal = function (html, opts) {
    opts = opts || {};
    var root = document.getElementById('modal-root');
    root.innerHTML = '<div class="modal-backdrop"><div class="modal' + (opts.wide ? ' wide' : '') + '" role="dialog">' + html + '</div></div>';
    var backdrop = root.firstElementChild;
    backdrop.addEventListener('mousedown', function (e) { if (e.target === backdrop && !opts.sticky) App.closeModal(); });
    return $('.modal', root);
  };
  App.closeModal = function () { document.getElementById('modal-root').innerHTML = ''; };
  App.confirm = function (title, message, okLabel, danger) {
    return new Promise(function (resolve) {
      var m = App.modal(
        '<div class="modal-head"><h2>' + App.esc(title) + '</h2></div>' +
        '<div class="modal-body">' + message + '</div>' +
        '<div class="modal-foot"><button class="btn" data-x="cancel">取消</button>' +
        '<button class="btn ' + (danger ? 'danger' : 'primary') + '" data-x="ok">' + App.esc(okLabel || '确定') + '</button></div>');
      $('[data-x="cancel"]', m).onclick = function () { App.closeModal(); resolve(false); };
      $('[data-x="ok"]', m).onclick = function () { App.closeModal(); resolve(true); };
    });
  };

  /* -------------------------------------------------------------- menu -- */

  App.menu = function (anchor, items) {
    App.closeMenu();
    var el = document.createElement('div');
    el.className = 'menu';
    el.id = 'app-menu';
    items.forEach(function (it) {
      if (it === '-') { var sep = document.createElement('div'); sep.className = 'menu-sep'; el.appendChild(sep); return; }
      if (it.label && it.header) { var lab = document.createElement('div'); lab.className = 'menu-label'; lab.textContent = it.label; el.appendChild(lab); return; }
      var b = document.createElement('button');
      b.type = 'button';
      b.innerHTML = (it.icon ? '<span>' + it.icon + '</span>' : '') + '<span>' + App.esc(it.label) + '</span>' +
        (it.hint ? '<span class="right faint small">' + App.esc(it.hint) + '</span>' : '');
      b.onclick = function (e) { e.stopPropagation(); App.closeMenu(); if (it.onClick) it.onClick(); };
      el.appendChild(b);
    });
    document.body.appendChild(el);
    var r = anchor.getBoundingClientRect();
    var w = el.offsetWidth, h = el.offsetHeight;
    var left = Math.min(r.left, window.innerWidth - w - 8);
    var top = r.bottom + 4;
    if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 4);
    el.style.left = Math.max(6, left) + 'px';
    el.style.top = top + 'px';
    setTimeout(function () { document.addEventListener('mousedown', App._menuCloser, true); }, 0);
  };
  App._menuCloser = function (e) { if (!e.target.closest('#app-menu')) App.closeMenu(); };
  App.closeMenu = function () {
    var old = document.getElementById('app-menu');
    if (old) old.remove();
    document.removeEventListener('mousedown', App._menuCloser, true);
  };

  /* ------------------------------------------------------- doc helpers -- */

  App.active = function () {
    for (var i = 0; i < App.docs.length; i++) if (App.docs[i].id === App.activeId) return App.docs[i];
    return null;
  };

  App.refresh = function (doc) {
    doc.text = X.serialize(doc.doc);
    doc.dirty = doc.text !== doc.savedText;
  };

  App.openText = function (text, name, opts) {
    opts = opts || {};
    var parsed;
    try {
      parsed = X.parse(text);
    } catch (e) {
      App.toast('解析失败：' + name + ' — ' + e.message, true);
      return null;
    }
    var type = HN.model.detectDocType(parsed);
    var doc = {
      id: 'd' + (++App.seq),
      name: name || 'untitled.xml',
      path: opts.path || name || 'untitled.xml',
      type: type,
      doc: parsed,
      text: text,
      savedText: text,
      dirty: false,
      undo: [],
      redo: [],
      handle: opts.handle || null,
      pending: null,
      ui: {
        selectedNode: null, selectedFile: null, nodeFilter: '',
        map: { zoom: 1, panX: 0, panY: 0, query: '', filter: 'all', labels: true, sel: null },
        search: { query: '', regex: false, caseSensitive: false, scope: 'doc', results: null },
        treeSel: null, treeOpen: {}
      }
    };
    App.docs.push(doc);
    App.activeId = doc.id;
    App.view = type === 'save' ? 'overview' : (App.viewOrder[type] ? App.viewOrder[type][0] : 'tree');
    App.render();
    return doc;
  };

  App.openFiles = async function (fileList) {
    var files = Array.prototype.slice.call(fileList || []);
    var opened = 0;
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      if (f.size > 60 * 1024 * 1024) { App.toast('文件过大，已跳过：' + f.name, true); continue; }
      try {
        var text = await f.text();
        var handle = null;
        if (typeof f.getFileSystemHandle === 'function') { try { handle = await f.getFileSystemHandle(); } catch (e) { handle = null; } }
        var d = App.openText(text, f.name, { path: f.webkitRelativePath || f.name, handle: handle });
        if (d) opened++;
      } catch (e) {
        App.toast('读取失败：' + f.name + ' — ' + e.message, true);
      }
    }
    if (opened > 1) App.toast('已打开 ' + opened + ' 个文件');
    return opened;
  };

  App.pickFiles = async function () {
    if (window.showOpenFilePicker) {
      try {
        var handles = await window.showOpenFilePicker({ multiple: true });
        var any = 0;
        for (var i = 0; i < handles.length; i++) {
          var file = await handles[i].getFile();
          var text = await file.text();
          var d = App.openText(text, file.name, { path: file.name, handle: handles[i] });
          if (d) any++;
        }
        if (any > 1) App.toast('已打开 ' + any + ' 个文件');
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return;
      }
    }
    document.getElementById('file-input').click();
  };

  App.pickFolder = function () { document.getElementById('folder-input').click(); };

  App.closeDoc = function (id) {
    var idx = -1;
    App.docs.forEach(function (d, i) { if (d.id === id) idx = i; });
    if (idx < 0) return;
    App.docs.splice(idx, 1);
    if (App.activeId === id) {
      var next = App.docs[Math.min(idx, App.docs.length - 1)];
      App.activeId = next ? next.id : null;
      App.view = next ? (next.ui.lastView && App.views[next.ui.lastView] ? next.ui.lastView : (App.viewOrder[next.type] ? App.viewOrder[next.type][0] : 'tree')) : 'home';
    }
    App.render();
  };

  App.activate = function (id) {
    if (App.activeId === id) return;
    App.activeId = id;
    var doc = App.active();
    if (doc) {
      var allowed = App.viewOrder[doc.type] || ['tree', 'xml'];
      App.view = (doc.ui.lastView && allowed.indexOf(doc.ui.lastView) >= 0) ? doc.ui.lastView : allowed[0];
    }
    App.render();
  };

  App.setView = function (view) {
    var doc = App.active();
    if (doc && App.views[view]) doc.ui.lastView = view;
    App.view = view;
    App.render();
  };

  /* --------------------------------------------------------- mutations -- */

  App.mutate = function (fn, opts) {
    opts = opts || {};
    var doc = App.active();
    if (!doc) return;
    App.pushUndo(doc);
    fn(doc);
    App.refresh(doc);
    if (opts.toast) App.toast(opts.toast);
    if (opts.rerender !== false) App.render();
  };

  App.pushUndo = function (doc) {
    doc.undo.push(doc.text);
    if (doc.undo.length > 40) doc.undo.shift();
    doc.redo.length = 0;
  };

  App.replaceDoc = function (doc, newText) {
    try {
      doc.doc = X.parse(newText);
    } catch (e) {
      App.toast('XML 解析失败：' + e.message, true);
      return false;
    }
    doc.type = HN.model.detectDocType(doc.doc);
    doc.pending = null;
    App.refresh(doc);
    return true;
  };

  App.undo = function () {
    var doc = App.active();
    if (!doc || !doc.undo.length) return;
    doc.redo.push(doc.text);
    var text = doc.undo.pop();
    doc.doc = X.parse(text);
    doc.type = HN.model.detectDocType(doc.doc);
    doc.pending = null;
    App.refresh(doc);
    App.render();
  };

  App.redo = function () {
    var doc = App.active();
    if (!doc || !doc.redo.length) return;
    doc.undo.push(doc.text);
    var text = doc.redo.pop();
    doc.doc = X.parse(text);
    doc.type = HN.model.detectDocType(doc.doc);
    doc.pending = null;
    App.refresh(doc);
    App.render();
  };

  /* -------------------------------------------------------------- save -- */

  App.save = async function (asNew) {
    var doc = App.active();
    if (!doc) return;
    if (doc.pending !== null) {
      if (!App.replaceDoc(doc, doc.pending)) return;
    }
    var text = doc.text;
    if (!asNew && doc.handle) {
      try {
        var w = await doc.handle.createWritable();
        await w.write(text);
        await w.close();
        doc.savedText = text;
        doc.dirty = false;
        App.toast('已写回：' + doc.name);
        App.render();
        return;
      } catch (e) {
        App.toast('写回失败，改为下载：' + e.message, true);
      }
    }
    if (asNew && window.showSaveFilePicker && location.protocol !== 'file:') {
      try {
        var h = await window.showSaveFilePicker({ suggestedName: doc.name });
        var w2 = await h.createWritable();
        await w2.write(text);
        await w2.close();
        doc.handle = h;
        doc.name = h.name;
        doc.savedText = text;
        doc.dirty = false;
        App.toast('已另存为：' + h.name);
        App.render();
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return;
      }
    }
    var blob = new Blob([text], { type: 'application/xml' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = doc.name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    doc.savedText = text;
    doc.dirty = false;
    App.toast('已导出下载：' + doc.name + (doc.handle ? '' : '（浏览器无法直接回写时请用此文件覆盖原存档，记得先备份）'));
    App.render();
  };

  /* ------------------------------------------------------------ render -- */

  App.registerView = function (key, def) { App.views[key] = def; };

  App.viewsFor = function (type) {
    return (App.viewOrder[type] || ['tree', 'search', 'validate', 'xml']).map(function (k) { return { key: k, def: App.views[k] }; }).filter(function (v) { return v.def; });
  };

  function renderHome() {
    var recent = '';
    var html =
      '<div class="home-hero">' +
      '<h1>HACKNET EDITOR</h1>' +
      '<div class="muted">存档与扩展情节 XML 编辑器 · 纯本地离线运行，文件不会离开你的浏览器</div>' +
      '<div class="form-inline" style="margin-top:18px">' +
      '<button class="btn primary" data-act="open">打开文件…</button>' +
      '<button class="btn" data-act="open-folder">打开扩展文件夹…</button>' +
      '<button class="btn" data-act="new-menu">新建 ▾</button>' +
      '<button class="btn ghost" data-act="tool-dec">DEC 解密工具</button>' +
      '<button class="btn ghost" data-act="tool-schema">Schema 参考手册</button>' +
      '</div>' +
      '<div class="feature-grid">' +
      '<div class="feature"><h3>◈ 存档编辑</h3><p>打开 save_*.xml：节点、IP、密码、端口、防火墙、文件系统、Flags、派系与当前任务，全部可视化编辑，危险操作前可撤销。</p></div>' +
      '<div class="feature"><h3>◎ 网络地图</h3><p>按存档坐标绘制 Hacknet 网络拓扑：缩放、拖动、搜索高亮、筛选节点，拖拽节点直接改写 location。</p></div>' +
      '<div class="feature"><h3>⌕ 全局搜索</h3><p>跨节点/账号/文件内容/Flags/任务邮件检索，支持正则与全文；点击结果直达对应节点或文件。</p></div>' +
      '<div class="feature"><h3>⌘ 情节与任务</h3><p>任务/计算机/派系/条件动作/扩展信息表单编辑，goal 与 action 按 schema 生成，剧情图显示 nextMission 与 branch 连接与断链。</p></div>' +
      '<div class="feature"><h3>⛨ DEC 工具</h3><p>Hacknet .dec 文件加解密：无需密码直接提取 16 位 passcode 解密，并用候选密码表反查口令；可重新加密。</p></div>' +
      '<div class="feature"><h3>&lt;/&gt; 源码模式</h3><p>CodeMirror 原始 XML 编辑（折叠、搜索替换、括号匹配），随时格式化 / 校验 / 应用。</p></div>' +
      '</div>' +
      '<div class="card" style="margin-top:18px">' +
      '<h2>使用提示 <span class="hint">支持拖拽文件或整个文件夹到窗口</span></h2>' +
      '<div class="muted small" style="line-height:1.9">' +
      '· 存档位置：Windows <span class="mono">%AppData%/Hacknet/Accounts/save_*.xml</span>，macOS <span class="mono">~/Library/Application Support/Hacknet/Accounts/</span>，Linux 同理在对应 Accounts 目录。<br>' +
      '· 扩展/Mod 路径：<span class="mono">&lt;Hacknet&gt;/Extensions/&lt;你的扩展&gt;/</span>，可直接打开整个文件夹来构建剧情图。<br>' +
      '· 修改前请先备份原文件；本工具会尽量无损保留未改动的 XML 内容。' +
      '</div></div>' +
      '<div class="footer-note">Hacknet Editor · 开源 MIT · 与 Hacknet 官方无关</div>' +
      '</div>';
    return html;
  }

  App.render = function () {
    var app = document.getElementById('app');
    var doc = App.active();
    var tabsHtml = App.docs.map(function (d) {
      return '<div class="doc-tab' + (d.id === App.activeId ? ' active' : '') + '" data-type="' + d.type + '" data-tab="' + d.id + '" title="' + App.esc(d.path || d.name) + '">' +
        '<span class="dot"></span><span class="nm">' + App.esc(d.name) + '</span>' +
        (d.dirty ? '<span class="dirty" title="未保存">●</span>' : '') +
        '<span class="close" data-close="' + d.id + '" title="关闭">×</span></div>';
    }).join('');

    var sideHtml = '';
    if (doc) {
      var items = App.viewsFor(doc.type);
      var counts = viewCounts(doc);
      sideHtml += '<div class="side-title">' + App.esc(HN.model.docTypeLabel(doc.type)) + '</div>';
      items.forEach(function (it) {
        sideHtml += '<button class="nav-item' + (App.view === it.key ? ' active' : '') + '" data-view="' + it.key + '">' +
          '<span class="ico">' + it.def.icon + '</span><span class="txt">' + App.esc(it.def.label) + '</span>' +
          (counts[it.key] ? '<span class="cnt">' + counts[it.key] + '</span>' : '') + '</button>';
      });
      sideHtml += '<div class="spacer"></div>';
      sideHtml += '<div class="side-title">工具</div>' +
        '<button class="nav-item" data-act="tool-schema"><span class="ico">▤</span><span class="txt">Schema 参考</span></button>' +
        '<button class="nav-item" data-act="tool-dec"><span class="ico">⛨</span><span class="txt">DEC 工具</span></button>' +
        '<div class="side-note">Ctrl+S 保存 · Ctrl+Z/Y 撤销重做 · Ctrl+F 搜索（源码模式）</div>';
    }

    var mainHtml = '';
    if (!doc) {
      App.view = 'home';
      mainHtml = renderHome();
    } else {
      if (!App.views[App.view]) App.view = (App.viewOrder[doc.type] || ['tree'])[0];
      var v = App.views[App.view];
      try {
        mainHtml = v.render(doc, App);
      } catch (e) {
        console.error(e);
        mainHtml = '<div class="empty"><b>视图渲染出错</b>' + App.esc(e.message) + '</div>';
      }
    }

    app.innerHTML =
      '<header class="topbar">' +
      '<div class="brand"><svg viewBox="0 0 32 32"><path d="M8 9l8 7-8 7M17 23h8" stroke="#00ff9d" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
      '<span>HACKNET</span><small>存档·情节编辑器</small></div>' +
      '<div class="doc-tabs" id="doc-tabs">' + tabsHtml + '</div>' +
      '<div class="top-actions">' +
      '<button class="btn" data-act="open" title="打开 XML 文件">打开</button>' +
      '<button class="btn ghost" data-act="open-folder" title="打开整个扩展文件夹">文件夹</button>' +
      '<button class="btn ghost" data-act="new-menu">新建 ▾</button>' +
      '<button class="btn ghost" data-act="undo" ' + (doc && doc.undo.length ? '' : 'disabled') + ' title="撤销 (Ctrl+Z)">↶</button>' +
      '<button class="btn ghost" data-act="redo" ' + (doc && doc.redo.length ? '' : 'disabled') + ' title="重做 (Ctrl+Y)">↷</button>' +
      '<button class="btn primary" data-act="save" ' + (doc ? '' : 'disabled') + ' title="保存 (Ctrl+S)">保存</button>' +
      '<button class="btn" data-act="save-as" ' + (doc ? '' : 'disabled') + '>另存为</button>' +
      '</div></header>' +
      '<div class="workspace">' +
      (doc ? '<aside class="sidebar" id="sidebar">' + sideHtml + '</aside>' : '') +
      '<main class="main" id="main">' + mainHtml + '</main>' +
      '</div>';

    if (doc && App.views[App.view] && App.views[App.view].mount) {
      try { App.views[App.view].mount($('#main'), doc, App); }
      catch (e) { console.error(e); App.toast('视图挂载出错：' + e.message, true); }
    }
    if (App.afterRender) App.afterRender(doc);
  };

  function viewCounts(doc) {
    var c = {};
    if (doc.type === 'save') {
      try {
        var save = HN.model.parseSave(doc.doc);
        c.overview = save.computers.length;
        c.nodes = save.computers.length;
        c.validate = HN.validate.validateDoc(doc.doc, 'save').filter(function (i) { return i.level !== 'info'; }).length;
      } catch (e) { /* ignore */ }
    } else {
      c.validate = HN.validate.validateDoc(doc.doc, doc.type).filter(function (i) { return i.level !== 'info'; }).length;
    }
    return c;
  }

  globalThis.App = App;
  globalThis.HN = HN;
})();
