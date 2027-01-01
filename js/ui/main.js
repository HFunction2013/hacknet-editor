/* Hacknet Editor - ui/main.js
 * Application bootstrap: view order per document type, global click routing,
 * new-document templates, drag & drop (files and folders), keyboard shortcuts.
 */
(function () {
  'use strict';
  var App = globalThis.App;
  var HN = globalThis.HNCore;
  var X = HN.xml, SN = HN.snippets;

  /* ------------------------------------------------ views per type -- */

  App.viewOrder = {
    save: ['overview', 'netmap', 'nodes', 'search', 'validate', 'tree', 'xml'],
    mission: ['mission', 'story', 'search', 'validate', 'tree', 'xml'],
    computer: ['computer', 'search', 'validate', 'tree', 'xml'],
    faction: ['faction', 'search', 'validate', 'tree', 'xml'],
    actions: ['actions', 'search', 'validate', 'tree', 'xml'],
    extension: ['extension', 'search', 'validate', 'tree', 'xml'],
    unknown: ['tree', 'search', 'validate', 'xml']
  };

  /* ----------------------------------------------- document templates -- */

  function minimalSaveXml() {
    var root = X.element('HacknetSave', { Username: 'player', Language: 'zh-cn', generatedMissionCount: '0' }, [
      X.element('Flags', null, ''),
      X.element('NetworkMap', null, [
        X.element('visible', null, '0'),
        X.element('network', null, [
          X.element('computer', { name: "Player's PC", id: 'playerComp', ip: '192.168.1.1', type: '2', spec: 'player', icon: 'laptop' }, [
            X.element('location', { x: '0.5', y: '0.5' }),
            X.element('security', { level: '0', traceTime: '-1', proxyTime: '-1', portsToCrack: '0', adminIP: '0.0.0.0' }),
            X.element('admin', { type: 'none', resetPass: 'false', isSuper: 'false' }),
            X.element('links', null, ''),
            X.element('portsOpen', null, '22'),
            X.element('users', null, [X.element('user', { name: 'admin', pass: 'password', type: '0', known: 'True' })]),
            X.element('daemons', null, [X.element('MailServer', { name: 'Mail Server', color: '50,237,212', generateJunk: 'true' })]),
            X.element('filesystem', null, [
              X.element('folder', { name: '/' }, [
                X.element('folder', { name: 'home' }, [
                  X.element('file', { name: 'readme.txt' }, 'Hello from Hacknet Editor.')
                ]),
                X.element('folder', { name: 'log' }),
                X.element('folder', { name: 'bin' }),
                X.element('folder', { name: 'sys' })
              ])
            ])
          ])
        ])
      ]),
      X.element('mission'),
      X.element('AllFactions', { current: '' }),
      X.element('other', { music: 'Music\\1', homeNode: 'playerComp', homeAssetsNode: 'playerComp' })
    ]);
    return X.serialize({ decl: '<?xml version="1.0" encoding="UTF-8"?>', children: [root] });
  }

  var NEW_ITEMS = [
    { group: '存档' },
    { key: 'save', label: '最小存档 HacknetSave', hint: '含 1 个玩家节点', icon: '◈' },
    { group: '扩展 / 情节' },
    { key: 'mission', label: '任务 Mission', hint: '.xml', icon: '⌘' },
    { key: 'computer', label: '计算机 Computer', hint: '节点内容模板', icon: '⌂' },
    { key: 'faction', label: '派系 Faction', hint: 'CustomFaction', icon: '⚑' },
    { key: 'actions', label: '条件动作 ConditionalActions', hint: '.xml', icon: '⚡' },
    { key: 'extension', label: '扩展信息 ExtensionInfo', hint: 'HacknetExtension', icon: '✉' },
    { key: 'application', label: '应用清单 application', hint: '.xml', icon: '▤' }
  ];

  function createNew(kind) {
    var name, text;
    if (kind === 'save') { name = 'HacknetSave.xml'; text = minimalSaveXml(); }
    else if (kind === 'mission') { name = 'NewMission.xml'; text = SN.newMission('newMission'); }
    else if (kind === 'computer') { name = 'Computer.xml'; text = SN.newComputer('newComputer'); }
    else if (kind === 'faction') { name = 'Faction.xml'; text = SN.newFaction('newfaction'); }
    else if (kind === 'actions') { name = 'Actions.xml'; text = SN.newConditionalActions(); }
    else if (kind === 'extension') { name = 'ExtensionInfo.xml'; text = SN.newExtension('New Extension'); }
    else if (kind === 'application') { name = 'application.xml'; text = SN.newApplication(); }
    else return;
    var doc = App.openText(text, name, { path: name });
    if (doc) App.toast('已创建 ' + name + '（记得另存到你的扩展/存档目录）');
  }

  /* -------------------------------------------------- global clicks -- */

  document.addEventListener('click', function (e) {
    var closeBtn = e.target.closest('[data-close]');
    if (closeBtn) {
      e.stopPropagation();
      var id = closeBtn.dataset.close;
      var d = App.docs.filter(function (x) { return x.id === id; })[0];
      if (!d) return;
      if (d.dirty) {
        App.confirm('关闭文档', '<span class="mono">' + App.esc(d.name) + '</span> 有未保存的修改，确定关闭并放弃修改？', '关闭', true).then(function (ok) {
          if (ok) App.closeDoc(id);
        });
      } else App.closeDoc(id);
      return;
    }
    var tab = e.target.closest('[data-tab]');
    if (tab) { App.activate(tab.dataset.tab); return; }

    var viewBtn = e.target.closest('[data-view]');
    if (viewBtn) { App.setView(viewBtn.dataset.view); return; }

    var actBtn = e.target.closest('[data-act]');
    if (actBtn) {
      var act = actBtn.dataset.act;
      if (act === 'open') App.pickFiles();
      else if (act === 'open-folder') App.pickFolder();
      else if (act === 'new-menu') {
        App.menu(actBtn, NEW_ITEMS.map(function (it) {
          if (it.group) return { label: it.group, header: true };
          return { label: it.label, hint: it.hint, icon: it.icon, onClick: function () { createNew(it.key); } };
        }));
      }
      else if (act === 'undo') App.undo();
      else if (act === 'redo') App.redo();
      else if (act === 'save') App.save(false);
      else if (act === 'save-as') App.save(true);
      else if (act === 'tool-dec') App.openDecTool();
      else if (act === 'tool-schema') App.openSchemaModal();
      return;
    }
  });

  /* ------------------------------------------------------- file input -- */

  var fileInput = document.getElementById('file-input');
  fileInput.addEventListener('change', function () {
    if (fileInput.files && fileInput.files.length) App.openFiles(fileInput.files);
    fileInput.value = '';
  });
  var folderInput = document.getElementById('folder-input');
  folderInput.addEventListener('change', function () {
    if (folderInput.files && folderInput.files.length) {
      App.openFiles(folderInput.files).then(function (n) { if (n > 1) App.toast('已从文件夹打开 ' + n + ' 个 XML 文件'); });
    }
    folderInput.value = '';
  });

  /* ------------------------------------------------------ drag & drop -- */

  var dz = null;
  function showDz(on) {
    if (on && !dz) {
      dz = document.createElement('div');
      dz.className = 'dropzone';
      dz.innerHTML = '<div class="dz">松开以打开文件 / 文件夹</div>';
      document.body.appendChild(dz);
    } else if (!on && dz) { dz.remove(); dz = null; }
  }
  window.addEventListener('dragover', function (e) { e.preventDefault(); showDz(true); });
  window.addEventListener('dragleave', function (e) {
    if (e.relatedTarget === null || !document.documentElement.contains(e.relatedTarget)) showDz(false);
  });
  window.addEventListener('drop', function (e) {
    e.preventDefault();
    showDz(false);
    var dt = e.dataTransfer;
    if (!dt) return;
    if (dt.items && dt.items.length && dt.items[0].webkitGetAsEntry) {
      var entries = [];
      for (var i = 0; i < dt.items.length; i++) {
        var it = dt.items[i];
        if (it.kind !== 'file') continue;
        var ent = it.webkitGetAsEntry();
        if (ent) entries.push(ent);
      }
      if (entries.length) {
        collectEntries(entries).then(function (files) {
          if (files.length) App.openFiles(files);
        });
        return;
      }
    }
    if (dt.files && dt.files.length) App.openFiles(dt.files);
  });

  function collectEntries(entries) {
    var out = [];
    function readDir(reader) {
      return new Promise(function (resolve) {
        var all = [];
        function next() {
          reader.readEntries(function (batch) {
            if (!batch.length) { resolve(all); return; }
            all = all.concat(Array.prototype.slice.call(batch));
            next();
          }, function () { resolve(all); });
        }
        next();
      });
    }
    function walk(entry, path) {
      if (entry.isFile) {
        return new Promise(function (resolve) {
          entry.file(function (file) {
            try { Object.defineProperty(file, 'relPath', { value: path + file.name, configurable: true }); } catch (e) { /* ignore */ }
            out.push(file);
            resolve();
          }, function () { resolve(); });
        });
      }
      if (entry.isDirectory) {
        return readDir(entry.createReader()).then(function (kids) {
          return kids.reduce(function (p, k) { return p.then(function () { return walk(k, path + entry.name + '/'); }); }, Promise.resolve());
        });
      }
      return Promise.resolve();
    }
    // keep only XML / text-like files to avoid opening binary assets inside extension folders
    return entries.reduce(function (p, ent) { return p.then(function () { return walk(ent, ''); }); }, Promise.resolve()).then(function () {
      return out.filter(function (f) { return /\.(xml|txt|mission|dec|sav)$/i.test(f.name); });
    });
  }

  /* ------------------------------------------------- keyboard shortcuts -- */

  document.addEventListener('keydown', function (e) {
    var mod = e.ctrlKey || e.metaKey;
    if (e.key === 'Escape') {
      if (document.getElementById('modal-root').innerHTML) { App.closeModal(); return; }
      App.closeMenu();
      return;
    }
    if (!mod) return;
    var k = e.key.toLowerCase();
    var inEditor = e.target && e.target.closest && e.target.closest('.CodeMirror, input, textarea, select, [contenteditable]');
    if (k === 's') {
      e.preventDefault();
      App.save(e.shiftKey);
      return;
    }
    if (inEditor) return;
    if (k === 'z' && !e.shiftKey) { e.preventDefault(); App.undo(); }
    else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); App.redo(); }
  });

  /* --------------------------------------------------------- warnings -- */

  window.addEventListener('beforeunload', function (e) {
    if (App.docs.some(function (d) { return d.dirty; })) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  /* ------------------------------------------------------------ start -- */

  App.render();

  // Small helpers used by other views
  App.openFilesFromInput = function () { fileInput.click(); };
})();
