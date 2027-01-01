/* Hacknet Editor - ui/view-code.js
 * Raw XML source view backed by CodeMirror 5 (syntax highlighting, folding,
 * bracket matching, Ctrl-F search/replace).
 */
(function () {
  'use strict';
  var App = globalThis.App;
  var HN = globalThis.HNCore;

  var cm = null;

  function destroyEditor() {
    if (cm) { cm.toTextArea && cm.getWrapperElement().remove(); cm = null; }
  }

  App.registerView('xml', {
    label: 'XML 源码',
    icon: '</>',
    render: function (doc) {
      var lines = (doc.pending !== null ? doc.pending : doc.text).split('\n').length;
      return '' +
        '<div class="page-head"><h1>XML 源码</h1>' +
        '<div class="sub mono">' + App.esc(doc.name) + '</div><div class="grow"></div>' +
        '<div class="code-status" id="code-status">' + lines + ' 行 · ' + App.fmtBytes(doc.text.length) + '</div></div>' +
        '<div class="code-toolbar">' +
        '<button class="btn primary" id="code-apply">应用修改 (Ctrl+Enter)</button>' +
        '<button class="btn" id="code-format">格式化</button>' +
        '<button class="btn" id="code-revert">还原为当前文档</button>' +
        '<button class="btn ghost" id="code-search" title="Ctrl-F">查找 / 替换</button>' +
        '<span class="faint small">可直接编辑原始 XML；点击“应用修改”后其它视图才会生效。</span>' +
        '</div>' +
        '<div class="code-host" id="code-host" style="height:calc(100vh - 205px)"><textarea id="code-area"></textarea></div>';
    },
    mount: function (root, doc) {
      destroyEditor();
      var host = root.querySelector('#code-host');
      var statusEl = root.querySelector('#code-status');
      var initial = doc.pending !== null ? doc.pending : doc.text;

      cm = CodeMirror.fromTextArea(root.querySelector('#code-area'), {
        mode: 'xml',
        lineNumbers: true,
        lineWrapping: false,
        matchBrackets: true,
        autoCloseTags: true,
        foldGutter: true,
        gutters: ['CodeMirror-linenumbers', 'CodeMirror-foldgutter'],
        extraKeys: {
          'Ctrl-Space': 'autocomplete',
          'Ctrl-Enter': function () { apply(); },
          'Ctrl-S': function () { apply(true); }
        }
      });
      cm.setValue(initial);
      cm.setSize('100%', '100%');
      setTimeout(function () { cm.refresh(); }, 0);

      function setStatus() {
        var val = cm.getValue();
        var pending = val !== doc.text;
        doc.pending = pending ? val : null;
        var info = '';
        if (pending) {
          info = '已修改，尚未应用';
          statusEl.className = 'code-status dirty';
        } else {
          info = val.split('\n').length + ' 行 · ' + App.fmtBytes(val.length);
          statusEl.className = 'code-status';
        }
        statusEl.textContent = info;
        updateTabDirty(doc, pending);
      }

      cm.on('change', setStatus);

      function updateTabDirty(d, pending) {
        var tab = document.querySelector('.doc-tab[data-tab="' + d.id + '"]');
        if (!tab) return;
        var has = tab.querySelector('.dirty');
        if (pending && !has) {
          var s = document.createElement('span'); s.className = 'dirty'; s.title = '未保存'; s.textContent = '●';
          tab.insertBefore(s, tab.querySelector('.close'));
        } else if (!pending && has && !d.dirty) {
          has.remove();
        }
      }

      function apply(save) {
        var val = cm.getValue();
        if (val === doc.text) { if (save) App.save(); else App.toast('没有改动'); return true; }
        try {
          HN.xml.parse(val);
        } catch (e) {
          statusEl.textContent = 'XML 错误：' + e.message;
          statusEl.className = 'code-status bad';
          App.toast('XML 解析失败：' + e.message, true);
          return false;
        }
        App.pushUndo(doc);
        if (!App.replaceDoc(doc, val)) return false;
        App.toast(save ? '已应用并准备保存' : '已应用修改');
        if (save) App.save().then(function () { App.render(); }); else App.render();
        return true;
      }

      root.querySelector('#code-apply').onclick = function () { apply(false); };
      root.querySelector('#code-format').onclick = function () {
        try {
          var p = HN.xml.pretty(HN.xml.parse(cm.getValue()));
          cm.setValue(p);
          statusEl.textContent = '已格式化，尚未应用';
          statusEl.className = 'code-status dirty';
        } catch (e) { App.toast('无法格式化：' + e.message, true); }
      };
      root.querySelector('#code-revert').onclick = function () {
        doc.pending = null;
        cm.setValue(doc.text);
        App.toast('已还原');
      };
      root.querySelector('#code-search').onclick = function () {
        cm.focus();
        cm.execCommand('find');
      };

      doc._onApplyPending = apply;
    }
  });
})();
