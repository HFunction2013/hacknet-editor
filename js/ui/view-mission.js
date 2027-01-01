/* Hacknet Editor - ui/view-mission.js
 * Mission (story) XML views:
 *   mission - visual form editor (goals, start/end functions, nextMission,
 *             branches, hub posting, e-mail and attachments)
 *   story   - flow graph across all open mission documents
 */
(function () {
  'use strict';
  var App = globalThis.App;
  var HN = globalThis.HNCore;
  var X = HN.xml, M = HN.model, S = HN.schema, SN = HN.snippets;

  function opts(list, value) {
    return list.map(function (o) {
      var v = typeof o === 'string' ? o : o.value, l = typeof o === 'string' ? o : o.label;
      return '<option value="' + App.esc(v) + '"' + (String(v) === String(value) ? ' selected' : '') + '>' + App.esc(l) + '</option>';
    }).join('');
  }
  function fld(label, control, hint) {
    return '<div class="field"><span class="lbl">' + label + '</span>' + control + (hint ? '<span class="faint small">' + hint + '</span>' : '') + '</div>';
  }

  /* ========================================================= MISSION === */

  App.registerView('mission', {
    label: '任务编辑',
    icon: '⌘',
    render: function (doc) {
      var m = M.parseMission(doc.doc.root);
      var issues = HN.validate.validateMission(m, doc.doc);
      var errs = issues.filter(function (i) { return i.level === 'error'; }).length;
      var otherMissions = App.docs.filter(function (d) { return d.type === 'mission' && d.id !== doc.id; });

      var html = '<div class="page-head"><h1>任务编辑</h1><div class="sub mono">' + App.esc(doc.path || doc.name) + '</div><div class="grow"></div>' +
        (errs ? '<span class="pill red">' + errs + ' 个错误</span> ' : '<span class="pill green">无明显错误</span> ') +
        '<button class="btn sm" data-m-act="goto-story">◎ 剧情图</button>' +
        '<button class="btn sm" data-m-act="reorder">规范区块顺序</button></div>' +

        '<div class="card"><h2>任务属性</h2><div class="form-row">' +
        fld('id', '<input type="text" data-m="id" value="' + App.esc(m.id) + '">') +
        fld('activeCheck', '<input type="text" data-m="activeCheck" value="' + App.esc(m.activeCheck) + '" placeholder="true / false / 留空">') +
        fld('shouldIgnoreSenderVerification', '<select data-m="shouldIgnoreSenderVerification">' + opts([{ value: '', label: '(默认 false)' }, 'false', 'true'], m.ignoreSender) + '</select>') +
        '</div>' +
        (m.ordered ? '' : '<div class="issue warn" style="margin-top:8px"><span class="lvl">顺序</span><span class="msg">区块顺序不是规范的 goals → missionStart → missionEnd → nextMission → branchMissions → posting → email，点右上角“规范区块顺序”修复。</span></div>') +
        '</div>' +

        renderGoals(m) +
        renderStartEnd(m) +
        renderNext(m, otherMissions) +
        renderBranches(m) +
        renderPosting(m) +
        renderEmail(m);
      return html;
    },
    mount: function (root, doc) {
      var m = M.parseMission(doc.doc.root);

      root.querySelectorAll('[data-m-act]').forEach(function (b) {
        b.onclick = function () {
          var act = b.dataset.mAct;
          if (act === 'goto-story') { App.setView('story'); return; }
          if (act === 'reorder') {
            App.mutate(function (d) {
              var el = d.doc.root;
              var kids = el.children.filter(function (c) { return c.type === 'element'; });
              var rank = function (c) { var i = M.MISSION_ORDER.indexOf(c.name); return i < 0 ? 999 : i; };
              var sorted = kids.map(function (c, i) { return { c: c, i: i }; })
                .sort(function (a, b) { return (rank(a.c) - rank(b.c)) || (a.i - b.i); })
                .map(function (x) { return x.c; });
              el.children = sorted;
            }, { toast: '已按官方顺序重排区块' });
            return;
          }
        };
      });

      root.querySelectorAll('[data-m]').forEach(function (el) {
        el.addEventListener('change', function () {
          App.mutate(function (d) {
            if (el.value === '' && el.dataset.m === 'shouldIgnoreSenderVerification') X.removeAttr(d.doc.root, el.dataset.m);
            else X.setAttr(d.doc.root, el.dataset.m, el.value);
          }, { rerender: false, toast: '已修改' });
        });
      });

      mountGoals(root, doc, m);
      mountStartEnd(root, doc, m);
      mountNext(root, doc, m);
      mountBranches(root, doc, m);
      mountPosting(root, doc, m);
      mountEmail(root, doc, m);
    }
  });

  /* ---------------------------------------------------------- goals -- */

  function renderGoals(m) {
    if (m.format === 'saveAttr') {
      return '<div class="card"><h2>目标 goals <span class="hint">存档格式：任务只记录目标文件路径</span></h2>' +
        '<div class="form-row">' + fld('goals（目标文件路径）', '<input type="text" data-goalpath value="' + App.esc(m.goalsAttr || '') + '" placeholder="Content/Locales/zh-cn/Missions/xxx.xml" style="min-width:340px">') + '</div>' +
        '<div class="faint small" style="margin-top:8px">存档中的 &lt;mission&gt; 不内嵌目标，只保存 <span class="mono">goals="任务文件"</span> 路径（目标列表在该任务 XML 的 &lt;goals&gt; 中）。可在此直接改路径，或用“另存为”把当前任务导出后编辑。</div></div>';
    }
    var html = '<div class="card"><h2>目标 goals <span class="hint">' + m.goals.length + ' 个 · 全部完成后触发 missionEnd 函数</span>' +
      '<span class="right"><button class="btn sm primary" id="goal-add">＋ 添加目标</button></span></h2>';
    if (!m.goalsEl) html += '<div class="faint small">该任务没有 &lt;goals&gt; 区块</div>';
    else if (!m.goals.length) html += '<div class="faint small">还没有目标，点击右上角“添加目标”。</div>';
    m.goals.forEach(function (g, i) {
      if (g.tag !== 'goal') {
        html += '<div class="goal-card"><div class="gc-head"><span class="t">&lt;' + App.esc(g.tag) + '&gt;</span>' +
          '<span class="right"></span><button class="btn sm danger" data-goal-del="' + i + '">删除</button></div>' +
          '<div class="faint small">非 goal 元素：' + App.esc(X.serializeNode(g.el).slice(0, 200)) + '</div></div>';
        return;
      }
      var def = S.findGoalType(g.type);
      var fieldsHtml = '';
      if (def) {
        fieldsHtml = def.fields.map(function (f) {
          var val = X.attr(g.el, f.name);
          if (val === null) val = '';
          return '<div class="field"><span class="lbl">' + App.esc(f.name) + (f.required ? ' <span style="color:var(--red)">*</span>' : '') + '</span>' +
            '<input type="text" data-goal="' + i + ':' + App.esc(f.name) + '" value="' + App.esc(val) + '" placeholder="' + App.esc(f.hint || f.def || '') + '">' +
            (f.hint ? '<span class="faint small">' + App.esc(f.hint) + '</span>' : '') + '</div>';
        }).join('');
      } else {
        fieldsHtml = '<div class="issue warn"><span class="lvl">未知</span><span class="msg">未知的 goal type “' + App.esc(g.type) + '”，请在“源码”模式检查。</span></div>';
      }
      html += '<div class="goal-card"><div class="gc-head">' +
        '<span class="t">&lt;goal&gt;</span>' +
        '<select data-goal-type="' + i + '" style="width:190px">' + (def ? '' : '<option value="' + App.esc(g.type) + '" selected>' + App.esc(g.type) + ' (未知)</option>') +
        S.goalTypes.map(function (t) { return '<option value="' + t.type + '"' + (t.type === g.type ? ' selected' : '') + '>' + t.type + '</option>'; }).join('') + '</select>' +
        (def ? '<span class="faint small" style="flex:1;min-width:120px">' + App.esc(def.desc) + '</span>' : '<span style="flex:1"></span>') +
        '<button class="btn sm ghost" data-goal-up="' + i + '" title="上移"' + (i === 0 ? ' disabled' : '') + '>↑</button>' +
        '<button class="btn sm ghost" data-goal-down="' + i + '" title="下移"' + (i === m.goals.length - 1 ? ' disabled' : '') + '>↓</button>' +
        '<button class="btn sm" data-goal-dup="' + i + '">复制</button>' +
        '<button class="btn sm danger" data-goal-del="' + i + '">删除</button></div>' +
        '<div class="form-row">' + fieldsHtml + '</div></div>';
    });
    html += '</div>';
    return html;
  }

  function mountGoals(root, doc, m) {
    var gp = root.querySelector('[data-goalpath]');
    if (gp) gp.addEventListener('change', function () {
      App.mutate(function (d) {
        if (gp.value.trim()) X.setAttr(d.doc.root, 'goals', gp.value.trim()); else X.removeAttr(d.doc.root, 'goals');
      }, { rerender: false, toast: '已修改 goals 路径' });
    });
    if (m.format === 'saveAttr') return;
    var add = root.querySelector('#goal-add');
    if (add) add.onclick = function () {
      var items = S.goalTypes.map(function (t) {
        return { label: t.type, hint: t.desc.slice(0, 40), onClick: function () {
          App.mutate(function (d) {
            var mm = M.parseMission(d.doc.root);
            if (!mm.goalsEl) {
              mm.goalsEl = X.element('goals');
              var before = X.child(d.doc.root, 'missionStart') || X.child(d.doc.root, 'email');
              if (before) d.doc.root.children.splice(d.doc.root.children.indexOf(before), 0, mm.goalsEl);
              else d.doc.root.children.push(mm.goalsEl);
            }
            mm.goalsEl.children.push(SN.goalElement(t.type));
          }, { toast: '已添加目标 ' + t.type });
        } };
      });
      App.menu(add, items);
    };
    root.querySelectorAll('[data-goal-type]').forEach(function (sel) {
      sel.addEventListener('change', function () {
        var i = Number(sel.dataset.goalType);
        App.mutate(function (d) {
          var mm = M.parseMission(d.doc.root);
          var g = mm.goals[i];
          if (!g) return;
          var pos = mm.goalsEl.children.indexOf(g.el);
          if (pos >= 0) mm.goalsEl.children[pos] = SN.goalElement(sel.value);
        }, { toast: '已切换目标类型' });
      });
    });
    root.querySelectorAll('[data-goal]').forEach(function (el) {
      el.addEventListener('change', function () {
        var p = el.dataset.goal.split(':');
        App.mutate(function (d) {
          var mm = M.parseMission(d.doc.root);
          var g = mm.goals[Number(p[0])];
          if (!g) return;
          if (el.value === '') X.removeAttr(g.el, p[1]); else X.setAttr(g.el, p[1], el.value);
        }, { rerender: false, toast: '已修改' });
      });
    });
    root.querySelectorAll('[data-goal-del]').forEach(function (b) {
      b.onclick = function () {
        var i = Number(b.dataset.goalDel);
        App.mutate(function (d) {
          var mm = M.parseMission(d.doc.root);
          var g = mm.goals[i];
          if (g) M.removeNode(g.el, d.doc.root);
        }, { toast: '已删除目标' });
      };
    });
    root.querySelectorAll('[data-goal-dup]').forEach(function (b) {
      b.onclick = function () {
        var i = Number(b.dataset.goalDup);
        App.mutate(function (d) {
          var mm = M.parseMission(d.doc.root);
          var g = mm.goals[i];
          if (!g) return;
          var attrs = {};
          g.el.attrs.forEach(function (a) { attrs[a.name] = a.value; });
          var copy = X.element(g.el.name, attrs);
          var pos = mm.goalsEl.children.indexOf(g.el);
          mm.goalsEl.children.splice(pos + 1, 0, copy);
        }, { toast: '已复制目标' });
      };
    });
    function move(i, dir) {
      App.mutate(function (d) {
        var mm = M.parseMission(d.doc.root);
        var g = mm.goals[i];
        if (!g) return;
        var arr = mm.goalsEl.children;
        var pos = arr.indexOf(g.el);
        var to = pos + dir;
        if (to < 0 || to >= arr.length) return;
        arr[pos] = arr[to]; arr[to] = g.el;
      }, { rerender: true });
    }
    root.querySelectorAll('[data-goal-up]').forEach(function (b) { b.onclick = function () { move(Number(b.dataset.goalUp), -1); }; });
    root.querySelectorAll('[data-goal-down]').forEach(function (b) { b.onclick = function () { move(Number(b.dataset.goalDown), 1); }; });
  }

  /* ------------------------------------------------ start / end func -- */

  function renderStartEnd(m) {
    var s = m.start, e = m.end;
    var html = '<div class="card"><h2>起始 / 结束函数 <span class="hint">任务激活时执行 missionStart；所有目标达成时执行 missionEnd</span></h2><div class="grid c2">';
    if (s) {
      html += '<div class="goal-card"><div class="gc-head"><span class="t">&lt;missionStart&gt;</span></div><div class="form-row">' +
        fld('val（延迟秒数）', '<input type="text" data-ms="val" value="' + App.esc(s.val) + '">') +
        fld('函数名', '<input type="text" data-ms="name" value="' + App.esc(s.name) + '" placeholder="例如 showAlert / startMission">') +
        fld('suppress', '<select data-ms="suppress">' + opts([{ value: '', label: '(无)' }, 'true', 'false'], s.suppress) + '</select>') +
        '</div>' + (s.name && !S.findMissionFunction(s.name) ? '<div class="faint small" style="margin-top:6px">⚠ 未在 schema 函数表中找到 “' + App.esc(s.name) + '”（可能是自定义函数或拼写问题）</div>' : '') + '</div>';
    } else {
      html += '<div class="goal-card"><div class="gc-head"><span class="t">&lt;missionStart&gt;</span><span class="faint small">' + (m.format === 'saveAttr' ? '存档不保存 missionStart（任务开始时由 goals 文件决定）' : '未设置') + '</span>' + (m.format === 'saveAttr' ? '' : '<span class="right"></span><button class="btn sm" data-ms-create="start">＋ 创建</button>') + '</div></div>';
    }
    if (e) {
      html += '<div class="goal-card"><div class="gc-head"><span class="t">&lt;' + (e.format === 'save' ? 'endFunc' : 'missionEnd') + '&gt;</span>' +
        '<span class="faint small">' + (e.format === 'save' ? '存档格式（函数名在 name 属性）' : '任务文件格式（函数名是元素文本）') + '</span></div><div class="form-row">' +
        fld('val（延迟秒数）', '<input type="text" data-me="val" value="' + App.esc(e.val) + '">') +
        fld('函数名', '<input type="text" data-me="name" value="' + App.esc(e.name) + '" placeholder="例如 endMission / setFaction">') +
        '</div>' + (e.name && e.name !== 'NONE' && !S.findMissionFunction(e.name) && !/\.xml$/i.test(e.name) ? '<div class="faint small" style="margin-top:6px">提示：“' + App.esc(e.name) + '” 不是内置 mission function 名；它也可以是下一个任务文件路径或自定义函数。</div>' : '') + '</div>';
    } else {
      html += '<div class="goal-card"><div class="gc-head"><span class="t">&lt;missionEnd&gt;</span><span class="faint small">未设置（任务结束后默认回到桌面）</span>' + (m.format === 'saveAttr' ? '' : '<span class="right"></span><button class="btn sm" data-ms-create="end">＋ 创建</button>') + '</div></div>';
    }
    html += '</div></div>';
    return html;
  }

  function mountStartEnd(root, doc, m) {
    root.querySelectorAll('[data-ms]').forEach(function (el) {
      el.addEventListener('change', function () {
        App.mutate(function (d) {
          var mm = M.parseMission(d.doc.root);
          if (!mm.start) return;
          var k = el.dataset.ms;
          if (k === 'name') X.setText(mm.start.el, el.value); else X.setAttr(mm.start.el, k, el.value);
        }, { rerender: true, toast: '已修改 missionStart' });
      });
    });
    root.querySelectorAll('[data-me]').forEach(function (el) {
      el.addEventListener('change', function () {
        App.mutate(function (d) {
          var mm = M.parseMission(d.doc.root);
          if (!mm.end) return;
          var k = el.dataset.me;
          if (k === 'name') {
            if (mm.end.format === 'save') X.setAttr(mm.end.el, 'name', el.value); else X.setText(mm.end.el, el.value);
          } else X.setAttr(mm.end.el, 'val', el.value);
        }, { rerender: true, toast: '已修改 missionEnd' });
      });
    });
    root.querySelectorAll('[data-ms-create]').forEach(function (b) {
      b.onclick = function () {
        var which = b.dataset.msCreate;
        App.mutate(function (d) {
          var el = d.doc.root;
          if (which === 'start') {
            if (X.child(el, 'missionStart')) return;
            var ms = X.element('missionStart', { val: '0' }, '');
            insertAfter(el, ms, ['goals']);
          } else {
            if (X.child(el, 'missionEnd') || X.child(el, 'endFunc')) return;
            var me = X.element('missionEnd', { val: '0' }, '');
            insertAfter(el, me, ['missionStart', 'goals']);
          }
        }, { toast: '已创建' });
      };
    });
  }

  function insertAfter(parent, el, afterNames) {
    var idx = -1;
    afterNames.forEach(function (n) {
      parent.children.forEach(function (c, i) { if (c && c.name === n && i > idx) idx = i; });
    });
    if (idx >= 0) { parent.children.splice(idx + 1, 0, el); return; }
    // Fallback: place before the first canonical block that follows these anchors.
    var order = M.MISSION_ORDER;
    var minRank = Math.min.apply(null, afterNames.map(function (n) { return order.indexOf(n); }));
    var before = -1;
    parent.children.forEach(function (c, i) {
      if (before < 0 && c && c.type === 'element' && order.indexOf(c.name) > minRank) before = i;
    });
    if (before >= 0) parent.children.splice(before, 0, el); else parent.children.push(el);
  }

  /* ------------------------------------------------------ nextMission -- */

  function renderNext(m, others) {
    var n = m.next;
    var options = others.map(function (d) { return d.path || d.name; });
    var dl = options.length ? '<datalist id="mission-paths">' + options.map(function (p) { return '<option value="' + App.esc(p) + '">'; }).join('') + '</datalist>' : '';
    var html = '<div class="card"><h2>后续任务 nextMission <span class="hint">当前任务结束时要加载的任务文件路径；NONE 表示结束</span></h2>';
    if (m.format === 'saveAttr') {
      return html + '<div class="form-row">' +
        fld('next（下一个任务文件路径）', '<input type="text" data-nextattr value="' + App.esc(m.nextAttr || '') + '" placeholder="SSHCrackMission.xml 或 NONE" style="min-width:340px">') +
        '</div><div class="faint small" style="margin-top:8px">存档格式把后续任务写在 &lt;mission next="…" goals="…"&gt; 属性里；相对路径相对于游戏的 Missions 目录。</div></div>';
    }
    if (n) {
      html += '<div class="form-row">' +
        fld('目标任务路径', '<input type="text" data-next="target" list="mission-paths" value="' + App.esc(n.target) + '" placeholder="Missions/NextMission.xml 或 NONE" style="min-width:320px">' + dl) +
        fld('IsSilent', '<select data-next="isSilent">' + opts([{ value: 'false', label: 'false（显示邮件）' }, { value: 'true', label: 'true（静默切换）' }], (/^true$/i.test(n.isSilent) ? 'true' : 'false')) + '</select>') +
        '</div>' + (isNone(n.target) ? '' : '<div class="faint small" style="margin-top:6px">目标以 <span class="mono">.xml</span> 结尾时可直接写路径；若为函数名（如 sendEmail）则是内置函数调用。</div>');
    } else {
      html += '<div class="form-inline"><span class="faint small">未设置 nextMission</span><button class="btn sm" data-next-create="1">＋ 创建</button></div>';
    }
    html += '</div>';
    return html;
  }

  function isNone(t) { return !t || /^(NONE|NULL_MISSION)$/i.test(String(t).trim()); }

  function mountNext(root, doc, m) {
    var na = root.querySelector('[data-nextattr]');
    if (na) na.addEventListener('change', function () {
      App.mutate(function (d) {
        if (na.value.trim()) X.setAttr(d.doc.root, 'next', na.value.trim()); else X.removeAttr(d.doc.root, 'next');
      }, { rerender: false, toast: '已修改 next 路径' });
    });
    root.querySelectorAll('[data-next]').forEach(function (el) {
      el.addEventListener('change', function () {
        App.mutate(function (d) {
          var mm = M.parseMission(d.doc.root);
          if (!mm.next) return;
          if (el.dataset.next === 'isSilent') X.setAttr(mm.next.el, 'IsSilent', el.value);
          else X.setText(mm.next.el, el.value.trim());
        }, { rerender: true, toast: '已修改 nextMission' });
      });
    });
    var c = root.querySelector('[data-next-create]');
    if (c) c.onclick = function () {
      App.mutate(function (d) {
        var el = d.doc.root;
        if (X.child(el, 'nextMission')) return;
        var nm = X.element('nextMission', { IsSilent: 'false' }, 'NONE');
        insertAfter(el, nm, ['missionEnd', 'missionStart', 'goals']);
      }, { toast: '已创建 nextMission' });
    };
  }

  /* ------------------------------------------------- branchMissions -- */

  function renderBranches(m) {
    var html = '<div class="card"><h2>分支任务 branchMissions <span class="hint">并行加载的分支任务（任务文件格式）</span>' +
      '<span class="right"><button class="btn sm" id="branch-add">＋ 添加分支</button></span></h2>';
    if (!m.branches.length) html += '<div class="faint small">无分支任务</div>';
    m.branches.forEach(function (b, i) {
      html += '<div class="form-inline" style="margin-bottom:6px"><input type="text" data-branch="' + i + '" value="' + App.esc(b.path) + '" placeholder="Missions/Branch.xml" style="flex:1;max-width:420px">' +
        '<button class="btn sm danger" data-branch-del="' + i + '">删除</button></div>';
    });
    html += '</div>';
    return html;
  }

  function mountBranches(root, doc, m) {
    var add = root.querySelector('#branch-add');
    if (add) add.onclick = function () {
      App.mutate(function (d) {
        var el = d.doc.root;
        var bm = X.child(el, 'branchMissions');
        if (!bm) { bm = X.element('branchMissions'); insertAfter(el, bm, ['nextMission', 'missionEnd']); }
        bm.children.push(X.element('branch', null, 'Missions/Branch.xml'));
      }, { toast: '已添加分支（请填路径）' });
    };
    root.querySelectorAll('[data-branch]').forEach(function (el) {
      el.addEventListener('change', function () {
        var i = Number(el.dataset.branch);
        App.mutate(function (d) {
          var mm = M.parseMission(d.doc.root);
          if (mm.branches[i]) X.setText(mm.branches[i].el, el.value.trim());
        }, { rerender: false, toast: '已修改分支路径' });
      });
    });
    root.querySelectorAll('[data-branch-del]').forEach(function (b) {
      b.onclick = function () {
        var i = Number(b.dataset.branchDel);
        App.mutate(function (d) {
          var mm = M.parseMission(d.doc.root);
          if (mm.branches[i]) M.removeNode(mm.branches[i].el, d.doc.root);
        }, { toast: '已删除分支' });
      };
    });
  }

  /* ---------------------------------------------------------- posting -- */

  function renderPosting(m) {
    var p = m.posting;
    var html = '<div class="card"><h2>任务板发布 posting <span class="hint">Mission Hub 上展示的悬赏信息</span>' +
      (p ? '' : '<span class="right"><button class="btn sm" id="posting-create">＋ 创建</button></span>') + '</h2>';
    if (!p) html += '<div class="faint small">未设置 posting（任务不会出现在 Mission Hub 列表）</div>';
    else {
      html += '<div class="form-row">' +
        fld('title', '<input type="text" data-post="title" value="' + App.esc(p.title) + '">') +
        fld('reqs', '<input type="text" data-post="reqs" value="' + App.esc(p.reqs) + '" placeholder="要求的 rank 名">') +
        fld('requiredRank', '<input type="text" data-post="requiredRank" value="' + App.esc(p.requiredRank) + '">') +
        fld('difficulty', '<input type="text" data-post="difficulty" value="' + App.esc(p.difficulty) + '">') +
        fld('client', '<input type="text" data-post="client" value="' + App.esc(p.client) + '">') +
        fld('target', '<input type="text" data-post="target" value="' + App.esc(p.target) + '">') +
        '</div><div class="field" style="margin-top:8px"><span class="lbl">描述文本</span><textarea data-post="body" style="min-height:80px">' + App.esc(p.body) + '</textarea></div>';
    }
    html += '</div>';
    return html;
  }

  function mountPosting(root, doc, m) {
    var c = root.querySelector('#posting-create');
    if (c) c.onclick = function () {
      App.mutate(function (d) {
        var el = d.doc.root;
        if (X.child(el, 'posting')) return;
        insertAfter(el, X.element('posting', { title: 'New Mission', reqs: '', requiredRank: '0', difficulty: '1' }, 'Mission description'), ['nextMission', 'branchMissions', 'missionEnd']);
      }, { toast: '已创建 posting' });
    };
    root.querySelectorAll('[data-post]').forEach(function (el) {
      el.addEventListener('change', function () {
        App.mutate(function (d) {
          var mm = M.parseMission(d.doc.root);
          if (!mm.posting) return;
          if (el.dataset.post === 'body') X.setText(mm.posting.el, el.value);
          else X.setAttr(mm.posting.el, el.dataset.post, el.value);
        }, { rerender: false, toast: '已修改 posting' });
      });
    });
  }

  /* ------------------------------------------------------------ email -- */

  function renderEmail(m) {
    var em = m.email;
    var html = '<div class="card"><h2>邮件 email <span class="hint">任务激活时玩家收到的邮件' +
      (em ? ' · ' + (em.format === 'save' ? '存档格式（sender/subject 为属性）' : m.emailFormat === 'save' ? '存档格式' : '任务文件格式') : '') + '</span>' +
      (em ? '' : '<span class="right"><button class="btn sm" id="email-create">＋ 创建邮件</button></span>') + '</h2>';
    if (!em) { html += '<div class="faint small">未设置 email</div></div>'; return html; }
    var isSave = m.emailFormat === 'save';
    html += '<div class="form-row">' +
      fld('发件人 sender', '<input type="text" data-mail="sender" value="' + App.esc(em.sender) + '">') +
      fld('主题 subject', '<input type="text" data-mail="subject" value="' + App.esc(em.subject) + '">') +
      '</div>' +
      '<div class="field" style="margin-top:8px"><span class="lbl">正文 body（纯文本，支持 <span class="mono">#PLAYERNAME#</span> 等通配符与 #…## 转义，详见 Schema 参考）</span>' +
      '<textarea data-mail="body" style="min-height:150px">' + App.esc(em.body) + '</textarea></div>' +
      '<div style="margin-top:10px"><span class="lbl" style="margin-right:8px">附件 attachments (' + em.attachments.length + ')</span>' +
      (isSave ? '<span class="faint small">存档中的任务邮件不支持附件</span>' : '<button class="btn sm" id="att-add">＋ 添加附件</button>') + '</div>';
    if (!isSave) {
      if (!em.attachments.length) html += '<div class="faint small" style="margin-top:6px">无附件</div>';
      em.attachments.forEach(function (a, i) {
        var def = S.attachmentTypes.filter(function (t) { return t.tag === a.tag; })[0];
        var body = '';
        (def && def.attrs || []).forEach(function (an) {
          var v = X.attr(a.el, an) || '';
          body += fld(an, '<input type="text" data-att="' + i + ':' + App.esc(an) + '" value="' + App.esc(v) + '">');
        });
        if (def && def.text) body += '<div class="field" style="grid-column:1/-1"><span class="lbl">文本内容</span><textarea data-att-text="' + i + '" style="min-height:60px">' + App.esc(a.text) + '</textarea></div>';
        html += '<div class="attachment"><div class="gc-head" style="display:flex;gap:8px;align-items:center;margin-bottom:7px">' +
          '<span class="pill amber">&lt;' + App.esc(a.tag) + '&gt;</span>' +
          '<span class="faint small" style="flex:1">' + App.esc(def ? def.desc : '未知附件类型') + '</span>' +
          '<button class="btn sm danger" data-att-del="' + i + '">删除</button></div>' +
          '<div class="form-row">' + body + '</div></div>';
      });
    }
    html += '</div>';
    return html;
  }

  function ensureEmailChild(em, tag, isSave) {
    if (isSave) return null;
    var el = X.child(em.el, tag);
    if (!el) {
      el = X.element(tag, null, '');
      if (tag === 'sender') {
        em.el.children.unshift(el);
      } else if (tag === 'subject') {
        var sEl = X.child(em.el, 'sender');
        if (sEl) em.el.children.splice(em.el.children.indexOf(sEl) + 1, 0, el); else em.el.children.unshift(el);
      } else if (tag === 'body') {
        var anchor = X.child(em.el, 'subject') || X.child(em.el, 'sender');
        if (anchor) em.el.children.splice(em.el.children.indexOf(anchor) + 1, 0, el); else em.el.children.unshift(el);
      } else if (tag === 'attachments') {
        em.el.children.push(el);
      } else em.el.children.push(el);
    }
    return el;
  }

  function mountEmail(root, doc, m) {
    var create = root.querySelector('#email-create');
    if (create) create.onclick = function () {
      App.mutate(function (d) {
        var el = d.doc.root;
        if (X.child(el, 'email')) return;
        var email = X.element('email', null, [
          X.element('sender', null, 'Sender'),
          X.element('subject', null, 'Subject'),
          X.element('body', null, 'Mail body')
        ]);
        insertAfter(el, email, ['posting', 'branchMissions', 'nextMission', 'missionEnd', 'missionStart', 'goals']);
      }, { toast: '已创建邮件' });
    };
    root.querySelectorAll('[data-mail]').forEach(function (el) {
      el.addEventListener('change', function () {
        App.mutate(function (d) {
          var mm = M.parseMission(d.doc.root);
          if (!mm.email) return;
          var k = el.dataset.mail;
          if (mm.emailFormat === 'save') {
            if (k === 'body') X.setText(mm.email.el, el.value); else X.setAttr(mm.email.el, k, el.value);
          } else {
            var child = ensureEmailChild(mm.email, k, false);
            X.setText(child, el.value);
          }
        }, { rerender: false, toast: '已修改邮件' });
      });
    });

    var attAdd = root.querySelector('#att-add');
    if (attAdd) attAdd.onclick = function () {
      var items = S.attachmentTypes.map(function (t) {
        return { label: t.tag, hint: t.desc.slice(0, 36), onClick: function () {
          App.mutate(function (d) {
            var mm = M.parseMission(d.doc.root);
            if (!mm.email || mm.emailFormat === 'save') return;
            var em = mm.email;
            var att = X.child(em.el, 'attachments');
            if (!att) att = ensureEmailChild(em, 'attachments', false);
            var el = X.element(t.tag, {});
            (t.attrs || []).forEach(function (an) {
              if (an === 'title') el.attrs.title = 'Attachment';
              else if (an === 'comp' || an === 'targetComp') el.attrs[an] = 'targetComp';
              else if (an === 'path') el.attrs[an] = 'home';
              else el.attrs[an] = '';
            });
            if (t.text) X.setText(el, 'Attachment text');
            att.children.push(el);
          }, { toast: '已添加附件 <' + t.tag + '>' });
        } };
      });
      App.menu(attAdd, items);
    };
    root.querySelectorAll('[data-att]').forEach(function (el) {
      el.addEventListener('change', function () {
        var p = el.dataset.att.split(':');
        App.mutate(function (d) {
          var mm = M.parseMission(d.doc.root);
          if (!mm.email || !mm.email.attachments[Number(p[0])]) return;
          X.setAttr(mm.email.attachments[Number(p[0])].el, p[1], el.value);
        }, { rerender: false, toast: '已修改附件' });
      });
    });
    root.querySelectorAll('[data-att-text]').forEach(function (el) {
      el.addEventListener('change', function () {
        App.mutate(function (d) {
          var mm = M.parseMission(d.doc.root);
          var a = mm.email && mm.email.attachments[Number(el.dataset.attText)];
          if (a) X.setText(a.el, el.value);
        }, { rerender: false, toast: '已修改附件内容' });
      });
    });
    root.querySelectorAll('[data-att-del]').forEach(function (b) {
      b.onclick = function () {
        var i = Number(b.dataset.attDel);
        App.mutate(function (d) {
          var mm = M.parseMission(d.doc.root);
          if (mm.email && mm.email.attachments[i]) M.removeNode(mm.email.attachments[i].el, d.doc.root);
        }, { toast: '已删除附件' });
      };
    });
  }

  /* =========================================================== STORY === */

  App.registerView('story', {
    label: '剧情图',
    icon: '❖',
    render: function (doc) {
      var ui = doc.ui;
      var zoom = ui.storyZoom || 1;
      var missionDocs = App.docs.filter(function (d) { return d.type === 'mission'; });
      var items = missionDocs.map(function (d) {
        var mission = null;
        try { mission = M.parseMission(d.doc.root); } catch (e) { mission = null; }
        return { key: d.id, path: d.path || d.name, mission: mission };
      });
      if (!missionDocs.length) {
        return '<div class="page-head"><h1>剧情图</h1></div><div class="empty">还没有打开任何任务文档。<br>用“打开”或“文件夹”一次打开 Missions 目录下的多个 <span class="mono">*.xml</span>，这里会画出 nextMission 与 branchMissions 的连线。</div>';
      }
      var graph = M.buildMissionGraph(items);
      var lay = HN.graph.missionLayout(graph);
      var cycles = HN.graph.findCycles(graph);
      var missing = graph.edges.filter(function (e) { return e.missing; });
      var docById = {};
      App.docs.forEach(function (d) { docById[d.id] = d; });
      var currentKey = null;
      if (doc.type === 'mission') currentKey = M.normalizeMissionPath(doc.path || doc.name).toLowerCase();

      var NW = 200, NH = 46;
      var edgesSvg = graph.edges.map(function (e) {
        var a = lay.positions[e.from], b = lay.positions[e.to];
        if (!a || !b) return '';
        var x1 = a.x + NW, y1 = a.y + NH / 2;
        var x2 = b.x, y2 = b.y + NH / 2;
        var forward = x2 >= x1;
        var dx = forward ? Math.max(40, (x2 - x1) * 0.45) : Math.max(60, Math.abs(x1 - x2) * 0.3 + 40);
        var path = forward
          ? 'M' + x1 + ',' + y1 + ' C' + (x1 + dx) + ',' + y1 + ' ' + (x2 - dx) + ',' + y2 + ' ' + x2 + ',' + y2
          : 'M' + x1 + ',' + y1 + ' C' + (x1 + dx) + ',' + (y1 + 70) + ' ' + (x2 - dx) + ',' + (y2 + 70) + ' ' + x2 + ',' + y2;
        return '<path class="sg-edge' + (e.kind === 'branch' ? ' branch' : '') + (e.missing ? ' missing' : '') + '" d="' + path + '" marker-end="url(#arrow' + (e.missing ? 'Red' : e.kind === 'branch' ? 'Purple' : '') + ')"/>';
      }).join('');

      var nodesSvg = graph.nodes.map(function (n) {
        var p = lay.positions[n.key];
        if (!p) return '';
        var cls = 'sg-node' + (n.origin === 'ref' ? ' ref' : '') + (n.origin === 'ref' ? ' missing' : '') + (n.key === currentKey ? ' current' : '');
        var label = n.path.length > 28 ? '…' + n.path.slice(-27) : n.path;
        var sub = n.origin === 'ref' ? '未打开 / 断链' :
          (n.mission ? (n.mission.goals.length + ' 目标' + (n.mission.email && n.mission.email.subject ? ' · ' + n.mission.email.subject.slice(0, 16) : '')) : '');
        return '<g class="' + cls + '" data-sg="' + App.esc(n.docKey || '') + '" data-sg-key="' + App.esc(n.key) + '" transform="translate(' + p.x + ',' + p.y + ')">' +
          '<rect width="' + NW + '" height="' + NH + '" rx="6"></rect>' +
          '<text x="10" y="18">' + App.esc(n.label) + '</text>' +
          '<text class="sub" x="10" y="34">' + App.esc(sub) + '</text>' +
          '<title>' + App.esc(n.path + (n.origin === 'ref' ? '\n(没有打开该任务文档)' : '')) + '</title></g>';
      }).join('');

      var toolbar = '<div class="card" style="padding:10px 13px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:10px">' +
        '<span class="pill dim">' + graph.nodes.length + ' 任务</span>' +
        '<span class="pill dim">' + graph.edges.length + ' 连接</span>' +
        (missing.length ? '<span class="pill red">' + missing.length + ' 断链</span>' : '<span class="pill green">无断链</span>') +
        (cycles.length ? '<span class="pill amber">' + cycles.length + ' 循环</span>' : '') +
        '<span class="grow"></span>' +
        '<button class="btn sm" data-story="open-more">＋ 打开更多任务</button>' +
        '<button class="btn sm" data-story="validate">校验全部任务</button>' +
        '<button class="btn sm" data-story="zoom-out">－</button><span class="mono small" style="width:44px;text-align:center">' + Math.round(zoom * 100) + '%</span><button class="btn sm" data-story="zoom-in">＋</button>' +
        '</div>';

      var problems = '';
      if (missing.length) {
        problems += '<div class="card"><h2>断链 <span class="hint">目标路径没有对应的已打开文档</span></h2>' +
          missing.map(function (e) {
            var from = graph.byKey[e.from];
            return '<div class="issue warn"><span class="lvl">' + e.kind + '</span><span class="msg">' + App.esc(from ? from.path : e.from) + ' → <span class="mono">' + App.esc(e.raw) + '</span></span></div>';
          }).join('') + '<div class="faint small">把缺失的 Missions 文件一并打开即可补全；路径按完整路径或唯一文件名匹配。</div></div>';
      }
      if (cycles.length) {
        problems += '<div class="card"><h2>循环引用</h2>' + cycles.map(function (c) {
          return '<div class="issue warn"><span class="lvl">循环</span><span class="msg mono">' + App.esc(c.path.map(function (k) { var n = graph.byKey[k]; return n ? n.label : k; }).join(' → ')) + '</span></div>';
        }).join('') + '</div>';
      }

      return '<div class="page-head"><h1>剧情图</h1><div class="sub">已打开 ' + missionDocs.length + ' 个任务文档 · 点击节点切换编辑</div></div>' +
        toolbar +
        '<div class="story-wrap"><svg width="' + Math.round(lay.width * zoom) + '" height="' + Math.round(lay.height * zoom) + '" viewBox="0 0 ' + lay.width + ' ' + lay.height + '">' +
        '<defs>' +
        '<marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#2c6a5a"/></marker>' +
        '<marker id="arrowPurple" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#c58bff"/></marker>' +
        '<marker id="arrowRed" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#ff5c7a"/></marker>' +
        '</defs>' + edgesSvg + nodesSvg + '</svg></div>' +
        problems +
        '<div class="card"><h2>图例</h2><div class="chips"><span class="chip">实线 = nextMission</span><span class="chip">紫色虚线 = branchMissions 分支</span><span class="chip">红色 = 断链/未打开</span><span class="chip">绿色边框 = 当前文档</span><span class="chip">虚线框 = 未打开的引用</span></div></div>';
    },
    mount: function (root, doc) {
      var ui = doc.ui;
      root.querySelectorAll('[data-story]').forEach(function (b) {
        b.onclick = function () {
          var act = b.dataset.story;
          if (act === 'zoom-in') { ui.storyZoom = Math.min(3, (ui.storyZoom || 1) * 1.2); App.render(); }
          else if (act === 'zoom-out') { ui.storyZoom = Math.max(0.35, (ui.storyZoom || 1) / 1.2); App.render(); }
          else if (act === 'open-more') App.pickFiles();
          else if (act === 'validate') App.setView('validate');
        };
      });
      root.querySelectorAll('.sg-node').forEach(function (g) {
        g.style.cursor = 'pointer';
        g.addEventListener('click', function () {
          var id = g.dataset.sg;
          if (id) { App.activate(id); App.setView('mission'); }
          else App.toast('该任务文档尚未打开：' + (g.querySelector('title') ? g.querySelector('title').textContent : ''), true);
        });
      });
    }
  });
})();
