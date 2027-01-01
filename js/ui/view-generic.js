/* Hacknet Editor - ui/view-generic.js
 * Schema-driven form editors for Hacknet extension XML (Computer content,
 * Factions, ConditionalActions, ExtensionInfo) and the generic XML tree view.
 */
(function () {
  'use strict';
  var App = globalThis.App;
  var HN = globalThis.HNCore;
  var X = HN.xml, M = HN.model, S = HN.schema, SN = HN.snippets;

  /* ---------------------------------------------------------- helpers -- */

  function elKids(el) { return el.children.filter(function (c) { return c.type === 'element'; }); }

  function resolve(root, path) {
    if (path === '.') return root;
    var parts = String(path).split('.');
    var cur = root;
    for (var i = 0; i < parts.length; i++) {
      var kids = elKids(cur);
      cur = kids[Number(parts[i])];
      if (!cur) return null;
    }
    return cur;
  }
  function pathOf(root, child) {
    var idx = elKids(root).indexOf(child);
    return idx < 0 ? null : String(idx);
  }
  function keyPath(elPath, els) {
    var p = elPath === '.' ? [] : elPath.split('.');
    return p.concat([String(els.indexOf(el))]).join('.');
  }

  function attrFields(el, path) {
    var names = el.attrs.map(function (a) { return a.name; });
    if (!names.length) return '<span class="faint small">（无属性 · 点击“＋属性”添加）</span>';
    return el.attrs.map(function (a) {
      return '<div class="field"><span class="lbl mono">' + App.esc(a.name) + '</span>' +
        '<input type="text" data-attr-path="' + App.esc(path) + '" data-attr-name="' + App.esc(a.name) + '" value="' + App.esc(a.value) + '"></div>';
    }).join('');
  }

  function hasElementKids(el) { return el.children.some(function (c) { return c.type === 'element'; }); }

  function renderCard(el, path, depth, ctx) {
    var def = ctx.defFor(el, path);
    var desc = def && def.desc ? '<span class="desc">' + App.esc(def.desc) + '</span>' : '';
    var isAction = ctx.kind === 'faction' || ctx.kind === 'actions';
    var cls = isAction ? 'action-card' : 'goal-card';
    var textOnly = !hasElementKids(el);
    var html = '<div class="' + cls + '" style="margin-left:' + (depth ? 14 : 0) + 'px">' +
      '<div class="ac-head"><span class="t">&lt;' + App.esc(el.name) + '&gt;</span>' + desc + '<span style="flex:1"></span>' +
      '<button class="btn sm ghost" data-el-act="up" data-el-path="' + App.esc(path) + '" title="上移">↑</button>' +
      '<button class="btn sm ghost" data-el-act="down" data-el-path="' + App.esc(path) + '" title="下移">↓</button>' +
      '<button class="btn sm" data-el-act="addattr" data-el-path="' + App.esc(path) + '">＋属性</button>' +
      (depth < 3 && ctx.addListFor ? '<button class="btn sm primary" data-el-act="add" data-el-path="' + App.esc(path) + '">＋子元素</button>' : '') +
      '<button class="btn sm danger" data-el-act="del" data-el-path="' + App.esc(path) + '">删除</button></div>' +
      '<div class="form-row">' + attrFields(el, path) + '</div>';
    if (textOnly) {
      var defText = def && (def.text || def.textContent);
      var curText = X.textOf(el);
      if (defText || curText.trim() || !def) {
        html += '<div class="field" style="margin-top:8px"><span class="lbl">文本内容' + (defText ? ' <span class="desc">（支持，可为空）</span>' : '') + '</span>' +
          '<textarea data-el-text="' + App.esc(path) + '" style="min-height:58px">' + App.esc(curText) + '</textarea></div>';
      }
    } else if (X.textOf(el).trim()) {
      html += '<div class="faint small" style="margin-top:6px">混合文本：' + App.esc(X.textOf(el).trim().slice(0, 120)) + '</div>';
    }
    var kids = elKids(el);
    if (kids.length) {
      html += '<div style="margin-top:8px">' + kids.map(function (k, i) {
        if (depth >= 3) return '<div class="faint small mono">… &lt;' + App.esc(k.name) + '&gt;（层级过深，请在源码/树视图编辑）</div>';
        return renderCard(k, path + '.' + i, depth + 1, ctx);
      }).join('') + '</div>';
    }
    html += '</div>';
    return html;
  }

  function mountGeneric(root, doc, ctx) {
    root.querySelectorAll('[data-attr-path]').forEach(function (inp) {
      inp.addEventListener('change', function () {
        App.mutate(function (d) {
          var el = resolve(d.doc.root, inp.dataset.attrPath);
          if (el) X.setAttr(el, inp.dataset.attrName, inp.value);
        }, { rerender: false, toast: '已修改属性' });
      });
    });
    root.querySelectorAll('[data-el-text]').forEach(function (ta) {
      ta.addEventListener('change', function () {
        App.mutate(function (d) {
          var el = resolve(d.doc.root, ta.dataset.elText);
          if (el) X.setText(el, ta.value);
        }, { rerender: false, toast: '已修改文本' });
      });
    });
    root.querySelectorAll('[data-el-act]').forEach(function (b) {
      b.addEventListener('click', function () {
        var path = b.dataset.elPath, act = b.dataset.elAct;
        if (act === 'del') {
          var el0 = resolve(doc.doc.root, path);
          if (!el0) return;
          App.confirm('删除元素', '删除 <span class="mono">&lt;' + App.esc(el0.name) + '&gt;</span>' + (hasElementKids(el0) ? '（含其全部子元素）' : '') + '？', '删除', true).then(function (ok) {
            if (!ok) return;
            App.mutate(function (d) { var el = resolve(d.doc.root, path); if (el) M.removeNode(el, d.doc.root); }, { toast: '已删除' });
          });
        } else if (act === 'up' || act === 'down') {
          App.mutate(function (d) {
            var el = resolve(d.doc.root, path);
            if (!el) return;
            var pm = M.parentMap(d.doc.root);
            var parent = pm.get(el);
            if (!parent) return;
            var i = parent.children.indexOf(el);
            var j = i + (act === 'up' ? -1 : 1);
            // Skip non-element siblings when moving.
            while (j >= 0 && j < parent.children.length && parent.children[j].type !== 'element') j += act === 'up' ? -1 : 1;
            if (j < 0 || j >= parent.children.length) return;
            parent.children[i] = parent.children[j]; parent.children[j] = el;
          }, { rerender: true });
        } else if (act === 'addattr') {
          openAddAttr(path);
        } else if (act === 'add') {
          var el1 = resolve(doc.doc.root, path);
          if (!el1) return;
          var list = ctx.addListFor(el1, path === '.');
          if (!list || !list.length) return;
          App.menu(b, list.map(function (it) {
            if (it.header) return { label: it.label, header: true };
            return { label: it.tag, hint: (it.desc || '').slice(0, 40), onClick: function () {
              App.mutate(function (d) {
                var parent = resolve(d.doc.root, path);
                if (!parent) return;
                var kid = it.make ? it.make() : X.element(it.tag, {}, it.text ? 'Text' : '');
                parent.children.push(kid);
              }, { toast: '已添加 <' + it.tag + '>' });
            } };
          }));
        }
      });
    });

    function openAddAttr(path) {
      var m = App.modal('<div class="modal-head"><h2>添加属性</h2></div><div class="modal-body"><div class="form-row">' +
        '<div class="field"><span class="lbl">属性名</span><input type="text" id="aa-name" placeholder="例如 target"></div>' +
        '<div class="field"><span class="lbl">属性值</span><input type="text" id="aa-val" placeholder="值"></div></div></div>' +
        '<div class="modal-foot"><button class="btn" id="aa-cancel">取消</button><button class="btn primary" id="aa-ok">添加</button></div>');
      m.querySelector('#aa-cancel').onclick = App.closeModal;
      m.querySelector('#aa-ok').onclick = function () {
        var name = m.querySelector('#aa-name').value.trim();
        var val = m.querySelector('#aa-val').value;
        if (!name) { App.toast('属性名不能为空', true); return; }
        App.closeModal();
        App.mutate(function (d) { var el = resolve(d.doc.root, path); if (el) X.setAttr(el, name, val); }, { toast: '已添加属性' });
      };
    }
  }

  function addListFromTags(tags, maker, text) {
    var out = [];
    tags.forEach(function (t) { out.push({ tag: t.tag, desc: t.desc, make: function () { return maker(t); }, text: !!(t.text || text) }); });
    return out;
  }
  function grouped(list) {
    var out = [];
    var groups = [];
    list.forEach(function (it) { if (groups.indexOf(it.group || '') < 0) groups.push(it.group || ''); });
    groups.forEach(function (g) {
      if (g) out.push({ header: true, label: g });
      list.forEach(function (it) { if ((it.group || '') === g) out.push(it); });
    });
    return out;
  }

  var issuesSummary = function (issues) {
    var errs = issues.filter(function (i) { return i.level === 'error'; }).length;
    var warns = issues.filter(function (i) { return i.level === 'warn'; }).length;
    return (errs ? '<span class="pill red">' + errs + ' 错误</span> ' : '') + (warns ? '<span class="pill amber">' + warns + ' 警告</span>' : '') +
      (!errs && !warns ? '<span class="pill green">校验通过</span>' : '');
  };

  /* ======================================================== COMPUTER === */

  App.registerView('computer', {
    label: '计算机内容',
    icon: '⌂',
    render: function (doc) {
      var rootEl = doc.doc.root;
      var kids = elKids(rootEl);
      var issues = HN.validate.validateComputerContent(doc.doc);
      var ctx = {
        kind: 'computer',
        defFor: function (el) { return S.findContentTag(el.name); },
        addListFor: function (el, isRoot) {
          if (!isRoot) return null;
          return grouped(S.computerContentTags.map(function (t) {
            return { group: t.group, tag: t.tag, desc: t.desc, make: function () { return SN.contentTagElement(t.tag); } };
          }));
        }
      };
      var html = '<div class="page-head"><h1>计算机内容</h1><div class="sub mono">' + App.esc(doc.path || doc.name) + '</div><div class="grow"></div>' + issuesSummary(issues) + '</div>' +
        '<div class="card"><h2>根元素 &lt;' + App.esc(rootEl.name) + '&gt; <span class="hint">' + kids.length + ' 个子元素</span>' +
        '<span class="right"><button class="btn sm primary" id="add-root-el">＋ 添加内容元素</button></span></h2>' +
        '<div class="form-row">' + attrFields(rootEl, '.') + '</div></div>' +
        '<div class="card"><h2>内容元素 <span class="hint">按官方 Computer.xml 标签表生成，属性/文本均可编辑</span></h2>' +
        (kids.length ? kids.map(function (k, i) { return renderCard(k, String(i), 0, ctx); }).join('') : '<div class="empty">这个计算机文件还没有任何内容元素。点击右上角“添加内容元素”开始。</div>') +
        '</div>' +
        '<div class="card"><h2>元素速查</h2><div class="chips">' + S.computerContentTags.slice(0, 40).map(function (t) {
          return '<span class="chip" title="' + App.esc(t.desc) + '">' + App.esc(t.tag) + '</span>';
        }).join('') + '</div><div class="faint small" style="margin-top:8px">完整说明见左侧“Schema 参考”。</div></div>';
      void ctx;
      return html;
    },
    mount: function (root, doc) {
      var ctx = {
        kind: 'computer',
        defFor: function (el) { return S.findContentTag(el.name); },
        addListFor: function (el, isRoot) {
          if (!isRoot) return null;
          return grouped(S.computerContentTags.map(function (t) {
            return { group: t.group, tag: t.tag, desc: t.desc, make: function () { return SN.contentTagElement(t.tag); } };
          }));
        }
      };
      mountGeneric(root, doc, ctx);
      root.querySelector('#add-root-el').onclick = function (e) {
        var btn = e.currentTarget;
        App.menu(btn, ctx.addListFor(doc.doc.root, true).map(function (it) {
          if (it.header) return { label: it.label, header: true };
          return { label: it.tag, hint: (it.desc || '').slice(0, 44), onClick: function () {
            App.mutate(function (d) { d.doc.root.children.push(it.make()); }, { toast: '已添加 <' + it.tag + '>' });
          } };
        }));
      };
    }
  });

  /* ====================================================== FACTION/ACTIONS */

  function actionOrConditionList() {
    var conds = S.conditionTags.map(function (t) {
      return { group: '条件 / 触发器', tag: t.tag, desc: t.desc, make: function () { return SN.conditionElement(t.tag); } };
    });
    var acts = S.actionTags.map(function (t) {
      return { group: '动作 Actions', tag: t.tag, desc: t.desc, make: function () { return SN.actionElement(t.tag); } };
    });
    return grouped(conds.concat(acts));
  }

  App.registerView('faction', {
    label: '派系编辑',
    icon: '⚑',
    render: function (doc) {
      var rootEl = doc.doc.root;
      var kids = elKids(rootEl);
      var issues = HN.validate.validateFaction(doc.doc);
      var ctx = {
        kind: 'faction',
        defFor: function (el) { return S.findConditionTag(el.name) || S.findActionTag(el.name); },
        addListFor: function () { return actionOrConditionList(); }
      };
      var isCustom = rootEl.name === 'CustomFaction' || rootEl.name === 'Faction';
      return '<div class="page-head"><h1>派系编辑</h1><div class="sub mono">' + App.esc(doc.path || doc.name) + '</div><div class="grow"></div>' + issuesSummary(issues) + '</div>' +
        '<div class="card"><h2>根元素 &lt;' + App.esc(rootEl.name) + '&gt; <span class="hint">' + kids.length + ' 个触发块' + (isCustom ? '' : ' · 注意：根元素不是 Faction/CustomFaction') + '</span>' +
        '<span class="right"><button class="btn sm primary" id="add-block">＋ 添加触发块</button></span></h2>' +
        '<div class="form-row">' + attrFields(rootEl, '.') + '</div>' +
        '<div class="faint small" style="margin-top:8px">Action 块的 <span class="mono">ValueRequired</span> 是触发所需派系点数，<span class="mono">Flags</span> 是触发所需 Flags；块内是到达条件时执行的动作列表。</div></div>' +
        '<div class="card"><h2>触发块与动作</h2>' +
        (kids.length ? kids.map(function (k, i) { return renderCard(k, String(i), 0, ctx); }).join('') : '<div class="empty">没有触发块。点击“添加触发块”创建第一个 Action。</div>') +
        '</div>';
    },
    mount: function (root, doc) {
      var ctx = {
        kind: 'faction',
        defFor: function (el) { return S.findConditionTag(el.name) || S.findActionTag(el.name); },
        addListFor: function () { return actionOrConditionList(); }
      };
      mountGeneric(root, doc, ctx);
      root.querySelector('#add-block').onclick = function (e) {
        var btn = e.currentTarget;
        App.menu(btn, S.conditionTags.map(function (t) {
          return { label: t.tag, hint: (t.desc || '').slice(0, 44), onClick: function () {
            App.mutate(function (d) {
              var el = SN.conditionElement(t.tag);
              if (t.tag === 'Action') { el.attrs = { ValueRequired: '1' }; }
              d.doc.root.children.push(el);
            }, { toast: '已添加触发块 <' + t.tag + '>' });
          } };
        }));
      };
    }
  });

  App.registerView('actions', {
    label: '条件动作',
    icon: '⚡',
    render: function (doc) {
      var rootEl = doc.doc.root;
      var kids = elKids(rootEl);
      var issues = HN.validate.validateActions(doc.doc);
      var ctx = {
        kind: 'actions',
        defFor: function (el) { return S.findConditionTag(el.name) || S.findActionTag(el.name); },
        addListFor: function () { return actionOrConditionList(); }
      };
      return '<div class="page-head"><h1>条件动作编辑</h1><div class="sub mono">' + App.esc(doc.path || doc.name) + '</div><div class="grow"></div>' + issuesSummary(issues) + '</div>' +
        '<div class="card"><h2>根元素 &lt;' + App.esc(rootEl.name) + '&gt; <span class="hint">' + kids.length + ' 个条件块' + (rootEl.name === 'ConditionalActions' ? '' : ' · 注意：根元素不是 ConditionalActions') + '</span>' +
        '<span class="right"><button class="btn sm primary" id="add-cond">＋ 添加条件块</button></span></h2>' +
        '<div class="form-row">' + attrFields(rootEl, '.') + '</div>' +
        '<div class="faint small" style="margin-top:8px">条件：Instantly（立即）、OnConnect（连接某节点时，target）、OnDisconnect、OnAdminGained、HasFlags / DoesNotHaveFlags（requiredFlags）、Action（派系）。</div></div>' +
        '<div class="card"><h2>条件与动作</h2>' +
        (kids.length ? kids.map(function (k, i) { return renderCard(k, String(i), 0, ctx); }).join('') : '<div class="empty">没有条件块。</div>') +
        '</div>';
    },
    mount: function (root, doc) {
      var ctx = {
        kind: 'actions',
        defFor: function (el) { return S.findConditionTag(el.name) || S.findActionTag(el.name); },
        addListFor: function () { return actionOrConditionList(); }
      };
      mountGeneric(root, doc, ctx);
      root.querySelector('#add-cond').onclick = function (e) {
        var btn = e.currentTarget;
        App.menu(btn, S.conditionTags.map(function (t) {
          return { label: t.tag, hint: (t.desc || '').slice(0, 44), onClick: function () {
            App.mutate(function (d) { d.doc.root.children.push(SN.conditionElement(t.tag)); }, { toast: '已添加条件块 <' + t.tag + '>' });
          } };
        }));
      };
    }
  });

  /* ======================================================= EXTENSION === */

  App.registerView('extension', {
    label: '扩展信息',
    icon: '✉',
    render: function (doc) {
      var rootEl = doc.doc.root;
      var issues = HN.validate.validateExtension(doc.doc);
      var known = S.extensionInfoTags;
      var present = {};
      elKids(rootEl).forEach(function (c) { present[c.name] = c; });
      var missing = known.filter(function (t) { return !present[t.tag]; });

      var html = '<div class="page-head"><h1>扩展信息</h1><div class="sub mono">' + App.esc(doc.path || doc.name) + '</div><div class="grow"></div>' + issuesSummary(issues) + '</div>' +
        '<div class="card"><h2>ExtensionInfo <span class="hint">&lt;' + App.esc(rootEl.name) + '&gt; · 已知标签 ' + (known.length - missing.length) + '/' + known.length + '</span>' +
        '<span class="right"><button class="btn sm" id="ext-add">＋ 添加标签</button></span></h2>';
      if (rootEl.attrs.length) html += '<div class="form-row" style="margin-bottom:10px">' + attrFields(rootEl, '.') + '</div>';

      known.forEach(function (t) {
        var c = present[t.tag];
        if (!c) return;
        var long = /Description/.test(t.tag);
        html += '<div class="goal-card"><div class="gc-head"><span class="t">&lt;' + App.esc(t.tag) + '&gt;</span>' +
          '<span class="desc" style="flex:1">' + App.esc(t.desc) + '</span>' +
          '<button class="btn sm ghost" data-el-act="up" data-el-path="' + pathOf(rootEl, c) + '">↑</button>' +
          '<button class="btn sm ghost" data-el-act="down" data-el-path="' + pathOf(rootEl, c) + '">↓</button>' +
          '<button class="btn sm danger" data-el-act="del" data-el-path="' + pathOf(rootEl, c) + '">删除</button></div>' +
          (long ? '<textarea data-el-text="' + pathOf(rootEl, c) + '" style="min-height:70px">' + App.esc(X.textOf(c)) + '</textarea>'
            : '<input type="text" data-el-text="' + pathOf(rootEl, c) + '" value="' + App.esc(X.textOf(c)) + '"></div>') +
          '</div>';
      });
      var unknown = elKids(rootEl).filter(function (c) { return !known.some(function (t) { return t.tag === c.name; }); });
      if (unknown.length) {
        html += '<div class="section-title">其他子元素</div>';
        var ctx = { kind: 'ext', defFor: function () { return null; }, addListFor: null };
        unknown.forEach(function (c) { html += renderCard(c, pathOf(rootEl, c), 0, ctx); });
      }
      if (missing.length) {
        html += '<div class="section-title">未设置的标签</div><div class="chips"' + '>' + missing.map(function (t) {
          return '<span class="chip" title="' + App.esc(t.desc) + '">' + App.esc(t.tag) + '<span class="x" data-ext-add="' + App.esc(t.tag) + '" title="添加">＋</span></span>';
        }).join('') + '</div>';
      }
      html += '</div>';
      return html;
    },
    mount: function (root, doc) {
      var ctx = { kind: 'ext', defFor: function () { return null; }, addListFor: null };
      mountGeneric(root, doc, ctx);
      // Single-line inputs use change (not textarea); the generic text handler covers both [data-el-text].
      var rootEl = doc.doc.root;
      var btn = root.querySelector('#ext-add');
      function menuFor(anchor) {
        var present = {};
        elKids(rootEl).forEach(function (c) { present[c.name] = true; });
        var items = S.extensionInfoTags.filter(function (t) { return !present[t.tag]; }).map(function (t) {
          return { label: t.tag, hint: t.desc.slice(0, 40), onClick: function () {
            App.mutate(function (d) { d.doc.root.children.push(X.element(t.tag, null, 'value')); }, { toast: '已添加 <' + t.tag + '>' });
          } };
        });
        if (!items.length) { App.toast('所有已知标签都已存在'); return; }
        App.menu(anchor, items);
      }
      btn.onclick = function () { menuFor(btn); };
      root.querySelectorAll('[data-ext-add]').forEach(function (x) {
        x.onclick = function () {
          var tag = x.dataset.extAdd;
          App.mutate(function (d) { d.doc.root.children.push(X.element(tag, null, 'value')); }, { toast: '已添加 <' + tag + '>' });
        };
      });
    }
  });

  /* ============================================================ TREE === */

  function countTree(node) {
    var els = 0, attrs = 0, text = 0;
    X.walk(node, function (n) {
      if (n.type === 'element') { els++; attrs += n.attrs.length; }
      if (n.type === 'text' && n.value && n.value.trim()) text++;
    });
    return { els: els, attrs: attrs, text: text };
  }

  function treeNodeHtml(el, path, depth, selected) {
    var kids = elKids(el);
    var attrs = el.attrs.map(function (a) {
      var v = a.value.length > 40 ? a.value.slice(0, 40) + '…' : a.value;
      return ' <span class="an">' + App.esc(a.name) + '</span>=<span class="av">"' + App.esc(v) + '"</span>';
    }).join('');
    var ownText = el.children.filter(function (c) { return c.type === 'text'; }).map(function (c) { return c.value; }).join('').trim();
    var preview = '';
    if (!kids.length && ownText) {
      preview = ' <span class="tv">' + App.esc(ownText.length > 60 ? ownText.slice(0, 60).replace(/\s+/g, ' ') + '…' : ownText.replace(/\s+/g, ' ')) + '</span>';
    }
    var summary = '<span class="tg">&lt;' + App.esc(el.name) + '&gt;</span>' + attrs + preview +
      (kids.length ? ' <span class="faint">(' + kids.length + ')</span>' : '');
    if (!kids.length) {
      return '<details class="tnode leaf' + (selected ? ' selected' : '') + '" data-tpath="' + path + '"><summary>' + summary + '</summary></details>';
    }
    var inner = kids.map(function (k, i) { return treeNodeHtml(k, path === '.' ? String(i) : path + '.' + i, depth + 1, false); }).join('');
    return '<details class="tnode' + (depth < 2 ? ' open' : '') + (selected ? ' selected' : '') + '" open data-tpath="' + path + '"><summary>' + summary + '</summary>' + inner + '</details>';
  }

  function nodeSideHtml(el, path) {
    if (!el) return '<div class="faint small">点击左侧元素查看详情。</div>';
    var xml = X.serializeNode(el);
    var attrs = el.attrs;
    var ownText = el.children.filter(function (c) { return c.type === 'text'; }).map(function (c) { return c.value; }).join('').trim();
    return '<h3 style="margin:0 0 8px;font:600 13px var(--mono);color:var(--green)">&lt;' + App.esc(el.name) + '&gt;</h3>' +
      '<div class="kv" style="grid-template-columns:70px 1fr;font-size:12px;margin-bottom:10px">' +
      '<span class="k">路径</span><span class="mono">' + App.esc(path === '.' ? '/' : path) + '</span>' +
      '<span class="k">子元素</span><span>' + elKids(el).length + '</span>' +
      '<span class="k">属性</span><span>' + (attrs.length ? attrs.map(function (a) { return '<span class="chip" style="margin:1px">' + App.esc(a.name) + '=' + App.esc(a.value) + '</span>'; }).join(' ') : '无') + '</span>' +
      '<span class="k">文本</span><span class="mono small">' + App.esc(ownText.length > 200 ? ownText.slice(0, 200) + '…' : (ownText || '—')) + '</span>' +
      '</div>' +
      '<div class="section-title" style="margin-top:4px">XML 片段</div>' +
      '<pre class="mono small" style="white-space:pre-wrap;word-break:break-all;background:#081210;border:1px solid var(--line);border-radius:6px;padding:8px;max-height:300px;overflow:auto">' + App.esc(xml.length > 4000 ? xml.slice(0, 4000) + '\n…' : xml) + '</pre>' +
      '<div class="form-inline" style="margin-top:8px"><button class="btn sm" id="tree-copy">复制 XML</button>' +
      '<button class="btn sm" id="tree-edit-xml">在源码中编辑</button></div>';
  }

  App.registerView('tree', {
    label: 'XML 树',
    icon: '🌲',
    render: function (doc) {
      var root = doc.doc.root;
      var cnt = countTree(doc.doc);
      var selPath = doc.ui.treeSel || '.';
      var selEl = resolve(root, selPath) || root;
      var expandAll = !!doc.ui.treeAll;

      var treeHtml;
      if (expandAll) {
        // Force every <details> open by building then rewriting class open.
        var tmp = document.createElement('div');
        tmp.innerHTML = treeNodeHtml(root, '.', 0, true);
        tmp.querySelectorAll('details').forEach(function (d) { d.setAttribute('open', ''); });
        treeHtml = tmp.innerHTML;
      } else {
        treeHtml = treeNodeHtml(root, '.', 0, true);
      }

      return '<div class="page-head"><h1>XML 树</h1><div class="sub">' + App.esc(doc.name) + '</div>' +
        '<span class="pill dim">' + cnt.els + ' 元素</span><span class="pill dim">' + cnt.attrs + ' 属性</span><span class="pill dim">' + cnt.text + ' 文本节点</span><div class="grow"></div>' +
        '<button class="btn sm" id="tree-expand">' + (expandAll ? '默认展开' : '全部展开') + '</button>' +
        '<button class="btn sm" id="tree-collapse">全部折叠</button></div>' +
        '<div class="tree-layout"><div class="tree-scroll"><div class="tag-tree" id="tag-tree">' + treeHtml + '</div></div>' +
        '<div class="tree-side card" id="tree-side" style="max-height:calc(100vh - 190px);overflow:auto">' + nodeSideHtml(selEl, selPath) + '</div></div>';
    },
    mount: function (root, doc) {
      var tree = root.querySelector('#tag-tree');
      var side = root.querySelector('#tree-side');

      function select(path) {
        var el = resolve(doc.doc.root, path);
        if (!el) return;
        doc.ui.treeSel = path;
        tree.querySelectorAll('details.tnode.selected').forEach(function (d) { d.classList.remove('selected'); });
        var cur = tree.querySelector('details[data-tpath="' + path + '"]');
        if (cur) cur.classList.add('selected');
        side.innerHTML = nodeSideHtml(el, path);
        bindSide(el, path);
      }
      function bindSide(el, path) {
        var copy = side.querySelector('#tree-copy');
        if (copy) copy.onclick = function () { App.copyText(X.serializeNode(el)); App.toast('已复制 XML 片段'); };
        var edit = side.querySelector('#tree-edit-xml');
        if (edit) edit.onclick = function () { App.setView('xml'); };
        void path;
      }
      bindSide(resolve(doc.doc.root, doc.ui.treeSel || '.'), doc.ui.treeSel || '.');

      tree.querySelectorAll('details.tnode > summary').forEach(function (sm) {
        sm.addEventListener('click', function () {
          var d = sm.parentElement;
          select(d.dataset.tpath);
        });
      });

      root.querySelector('#tree-expand').onclick = function () {
        doc.ui.treeAll = !doc.ui.treeAll;
        App.render();
      };
      root.querySelector('#tree-collapse').onclick = function () {
        doc.ui.treeAll = false;
        tree.querySelectorAll('details').forEach(function (d) { d.removeAttribute('open'); });
      };
    }
  });
})();
