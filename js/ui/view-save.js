/* Hacknet Editor - ui/view-save.js
 * Save file views: overview dashboard (settings, flags, factions, cheats) and
 * the node browser (computer inspector, accounts, daemons, filesystem editor).
 */
(function () {
  'use strict';
  var App = globalThis.App;
  var HN = globalThis.HNCore;
  var X = HN.xml, M = HN.model, S = HN.schema, SAN = HN.sanitize;

  function save(doc) { return M.parseSave(doc.doc); }

  function options(list, value) {
    return list.map(function (o) {
      var v = typeof o === 'string' ? o : o.value, l = typeof o === 'string' ? o : o.label;
      return '<option value="' + App.esc(v) + '"' + (String(v) === String(value) ? ' selected' : '') + '>' + App.esc(l) + '</option>';
    }).join('');
  }

  /* ======================================================== OVERVIEW === */

  App.registerView('overview', {
    label: '概览',
    icon: '◈',
    render: function (doc) {
      var s = save(doc);
      var userCount = s.computers.reduce(function (a, c) { return a + c.users.length; }, 0);
      var daemonCount = s.computers.reduce(function (a, c) { return a + c.daemons.length; }, 0);
      var issues = HN.validate.validateDoc(doc.doc, 'save');
      var errs = issues.filter(function (i) { return i.level === 'error'; }).length;
      var warns = issues.filter(function (i) { return i.level === 'warn'; }).length;

      var nodeIds = s.computers.map(function (c) { return { value: c.id, label: '[' + c.index + '] ' + c.name + ' (' + c.id + ')' }; });
      var factionIds = s.factions.map(function (f) { return { value: f.id, label: f.name + ' (' + f.id + ')' }; });

      var html = '' +
        '<div class="page-head"><h1>存档概览</h1><div class="sub mono">' + App.esc(doc.name) + '</div>' +
        '<div class="grow"></div>' +
        (errs ? '<span class="pill red">' + errs + ' 个错误</span> ' : '') +
        (warns ? '<span class="pill amber">' + warns + ' 个警告</span>' : '') +
        (errs || warns ? '' : '<span class="pill green">校验通过</span>') +
        '</div>' +

        '<div class="grid c4">' +
        '<div class="stat"><div class="k">玩家</div><div class="v small">' + App.esc(s.username || '(未设置)') + '</div></div>' +
        '<div class="stat"><div class="k">节点 / 可见</div><div class="v">' + s.computers.length + '<span class="faint" style="font-size:13px"> / ' + s.visible.length + '</span></div></div>' +
        '<div class="stat blue"><div class="k">文件 / 总大小</div><div class="v">' + App.fmtNum(s.fileCount) + '<span class="faint" style="font-size:12px"> · ' + App.fmtBytes(s.computers.reduce(function (a, c) { return a + c.byteCount; }, 0)) + '</span></div></div>' +
        '<div class="stat purple"><div class="k">账号 / 守护进程</div><div class="v">' + userCount + '<span class="faint" style="font-size:13px"> / ' + daemonCount + '</span></div></div>' +
        '<div class="stat amber"><div class="k">Flags</div><div class="v">' + s.flags.length + '</div></div>' +
        '<div class="stat"><div class="k">派系</div><div class="v">' + s.factions.length + '</div></div>' +
        '<div class="stat amber"><div class="k">当前任务</div><div class="v small">' + App.esc(s.mission && s.mission.email ? (s.mission.email.subject || '(无主题)') : '(无)') + '</div></div>' +
        '<div class="stat blue"><div class="k">分支任务</div><div class="v">' + s.branchMissions.length + '</div></div>' +
        '</div>' +

        '<div class="grid c2">' +
        '<div class="card"><h2>基本设置</h2>' +
        '<div class="form-row">' +
        '<div class="field"><span class="lbl">玩家名 Username</span><input type="text" data-ov="Username" value="' + App.esc(s.username) + '"></div>' +
        '<div class="field"><span class="lbl">语言 Language</span><input type="text" data-ov="Language" value="' + App.esc(s.language) + '" placeholder="zh-cn / en"></div>' +
        '<div class="field"><span class="lbl">generatedMissionCount</span><input type="text" data-ov="generatedMissionCount" value="' + App.esc(s.generatedMissionCount) + '"></div>' +
        '</div><hr>' +
        '<div class="form-row">' +
        '<div class="field"><span class="lbl">音乐 music</span><select data-other="music">' + options([{ value: '', label: '(无)' }].concat(S.musicTracks.map(function (t) { return { value: 'Music\\' + t.name, label: t.val + '. ' + t.name }; })).concat(S.dlcMusicTracks.map(function (t) { return { value: 'DLC\\Music\\' + t.name, label: 'DLC ' + t.val + '. ' + t.name }; })), s.other.music) + '</select>' +
        (S.musicTracks.some(function (t) { return 'Music\\' + t.name === s.other.music; }) || !s.other.music ? '' : '<span class="ro">当前：' + App.esc(s.other.music) + '</span>') + '</div>' +
        '<div class="field"><span class="lbl">homeNode</span><select data-other="homeNode">' + options([{ value: '', label: '(无)' }].concat(nodeIds), s.other.homeNode) + '</select></div>' +
        '<div class="field"><span class="lbl">homeAssetsNode</span><select data-other="homeAssetsNode">' + options([{ value: '', label: '(无)' }].concat(nodeIds), s.other.homeAssetsNode) + '</select>' +
        (s.other.homeAssetsNode && !s.byId[s.other.homeAssetsNode] ? '<span class="ro">当前：' + App.esc(s.other.homeAssetsNode) + '（不存在）</span>' : '') + '</div>' +
        '<div class="field"><span class="lbl">当前派系 current</span><select data-ov="currentFaction">' + options(factionIds, s.currentFaction) + '</select></div>' +
        '</div></div>' +

        '<div class="card"><h2>Flags <span class="hint">' + s.flags.length + ' 个 · 点击 × 删除</span></h2>' +
        '<div class="chips" style="margin-bottom:10px">' +
        (s.flags.length ? s.flags.map(function (f, i) {
          return '<span class="chip">' + App.esc(f) + '<span class="x" data-flag-del="' + i + '" title="删除">×</span></span>';
        }).join('') : '<span class="faint small">（空）</span>') +
        '</div>' +
        '<div class="form-inline"><input type="text" id="flag-input" placeholder="输入新 flag，多个用空格分隔" style="flex:1;min-width:160px">' +
        '<button class="btn primary" id="flag-add">添加 Flag</button></div>' +
        '<div class="faint small" style="margin-top:8px">Flags 决定任务解锁、对话与游戏事件，例如 decypher、CSEC_Member、startVer:v5.069。</div>' +
        '</div></div>' +

        '<div class="card"><h2>派系 AllFactions <span class="hint">playerVal 增加会触发派系 Action；= neededVal 即通过</span></h2>' +
        '<table class="data"><thead><tr><th>名称</th><th>id</th><th>neededVal</th><th>playerVal</th><th>已通过</th><th></th></tr></thead><tbody>' +
        s.factions.map(function (f, i) {
          return '<tr' + (f.id === s.currentFaction ? ' class="sel"' : '') + '>' +
            '<td>' + App.esc(f.name) + ' <span class="faint small mono">' + f.tag + '</span></td>' +
            '<td class="mono">' + App.esc(f.id) + '</td>' +
            '<td><input type="text" data-fac="' + i + ':neededVal" value="' + App.esc(f.neededVal) + '" style="width:74px"></td>' +
            '<td><input type="text" data-fac="' + i + ':playerVal" value="' + App.esc(f.playerVal) + '" style="width:74px"></td>' +
            '<td><input type="checkbox" data-fac="' + i + ':playerHasPassed" ' + (/^true$/i.test(f.playerHasPassed) ? 'checked' : '') + '></td>' +
            '<td class="nowrap">' +
            (f.id === s.currentFaction ? '<span class="pill green">当前</span>' : '<button class="btn sm" data-fac-cur="' + i + '">设为当前</button>') +
            ' <button class="btn sm" data-fac-max="' + i + '" title="playerVal = neededVal - 1">差 1 级</button>' +
            ' <button class="btn sm" data-fac-pass="' + i + '">通关</button></td></tr>';
        }).join('') +
        '</tbody></table></div>' +

        '<div class="card"><h2>当前任务快照 <span class="hint">HacknetSave 只保存运行中的任务状态；完整任务请编辑 Missions/*.xml</span></h2>' +
        renderMissionSnapshot(s.mission) +
        (s.branchMissions.length ? '<div class="section-title">分支任务 branchMissions（' + s.branchMissions.length + '）</div>' +
          s.branchMissions.map(function (m) { return renderMissionSnapshot(m); }).join('') : '') +
        '</div>' +

        '<div class="card"><h2>快捷修改 <span class="hint">均会进入撤销历史，可用 Ctrl+Z 撤回</span></h2>' +
        '<div class="grid c3">' +
        cheatBtn('reveal-all', '揭示全部节点', 'visible = 所有节点索引', 'green') +
        cheatBtn('know-all', '知晓全部账号', '所有 user known="True"', 'green') +
        cheatBtn('no-trace', '关闭全部追踪', '所有节点 traceTime = -1', 'green') +
        cheatBtn('open-ports', '开放全部端口', 'portsOpen = 全部 10 个端口', 'blue') +
        cheatBtn('no-ports', 'PortHack 免端口', 'portsToCrack = 0', 'blue') +
        cheatBtn('no-firewall', '移除全部防火墙', '删除所有 <firewall>', 'blue') +
        cheatBtn('no-admin', '关闭自动管理员', 'admin type = none', 'amber') +
        cheatBtn('set-admin-pass', '统一管理员密码…', '把所有 admin 账号密码改为指定值', 'amber') +
        '</div></div>';

      return html;
    },
    mount: function (root, doc) {
      var s = save(doc);

      root.querySelectorAll('[data-ov]').forEach(function (el) {
        el.addEventListener('change', function () {
          App.mutate(function (d) {
            var sv = save(d);
            var key = el.dataset.ov;
            if (key === 'currentFaction') { if (sv.allFactionsEl) X.setAttr(sv.allFactionsEl, 'current', el.value); }
            else X.setAttr(sv.root, key, el.value);
          }, { toast: '已修改' });
        });
      });

      root.querySelectorAll('[data-other]').forEach(function (el) {
        el.addEventListener('change', function () {
          App.mutate(function (d) {
            var sv = save(d);
            if (!sv.otherEl) return;
            if (el.value) X.setAttr(sv.otherEl, el.dataset.other, el.value);
            else X.removeAttr(sv.otherEl, el.dataset.other);
          }, { toast: '已修改' });
        });
      });

      root.querySelectorAll('[data-flag-del]').forEach(function (el) {
        el.addEventListener('click', function () {
          var idx = Number(el.dataset.flagDel);
          App.mutate(function (d) {
            var sv = save(d);
            sv.flags.splice(idx, 1);
            X.setText(sv.flagsEl, sv.flags.join(' '));
          }, { toast: '已删除 flag' });
        });
      });

      var flagInput = root.querySelector('#flag-input');
      function addFlag() {
        var val = flagInput.value.trim();
        if (!val) return;
        App.mutate(function (d) {
          var sv = save(d);
          val.split(/\s+/).forEach(function (f) { if (sv.flags.indexOf(f) < 0) sv.flags.push(f); });
          X.setText(sv.flagsEl, sv.flags.join(' '));
        }, { toast: '已添加 flag' });
      }
      root.querySelector('#flag-add').onclick = addFlag;
      flagInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') addFlag(); });

      root.querySelectorAll('[data-fac]').forEach(function (el) {
        el.addEventListener('change', function () {
          var parts = el.dataset.fac.split(':');
          App.mutate(function (d) {
            var sv = save(d);
            var f = sv.factions[Number(parts[0])];
            if (!f) return;
            X.setAttr(f.el, parts[1], el.type === 'checkbox' ? (el.checked ? 'True' : 'False') : el.value);
          }, { rerender: false, toast: '已修改' });
        });
      });

      root.querySelectorAll('[data-fac-cur]').forEach(function (b) {
        b.onclick = function () {
          var i = Number(b.dataset.facCur);
          App.mutate(function (d) { var sv = save(d); X.setAttr(sv.allFactionsEl, 'current', sv.factions[i].id); }, { toast: '已切换当前派系' });
        };
      });
      root.querySelectorAll('[data-fac-max]').forEach(function (b) {
        b.onclick = function () {
          var i = Number(b.dataset.facMax);
          App.mutate(function (d) {
            var sv = save(d); var f = sv.factions[i];
            var need = Number(X.attr(f.el, 'neededVal')) || 0;
            X.setAttr(f.el, 'playerVal', String(Math.max(0, need - 1)));
          }, { toast: '已设为 neededVal - 1（再升 1 级即可触发通关事件）' });
        };
      });
      root.querySelectorAll('[data-fac-pass]').forEach(function (b) {
        b.onclick = function () {
          var i = Number(b.dataset.facPass);
          App.mutate(function (d) {
            var sv = save(d); var f = sv.factions[i];
            var need = Number(X.attr(f.el, 'neededVal')) || 0;
            X.setAttr(f.el, 'playerVal', String(need));
            X.setAttr(f.el, 'playerHasPassed', 'True');
          }, { toast: '已标记派系通关' });
        };
      });

      root.querySelectorAll('[data-cheat]').forEach(function (b) {
        b.onclick = function () {
          var act = b.dataset.cheat;
          if (act === 'set-admin-pass') {
            openAdminPassModal();
            return;
          }
          App.mutate(function (d) {
            var sv = save(d);
            ({ 'reveal-all': M.cheats.revealAll, 'know-all': M.cheats.knowAllAccounts, 'no-trace': M.cheats.disableTraces,
              'open-ports': M.cheats.openAllPorts, 'no-ports': M.cheats.noPortsNeeded, 'no-firewall': M.cheats.removeFirewalls,
              'no-admin': M.cheats.noAutoAdmin })[act](sv);
          }, { toast: '已执行：' + b.dataset.label });
        };
      });

      function openAdminPassModal() {
        var m = App.modal('<div class="modal-head"><h2>统一管理员密码</h2></div>' +
          '<div class="modal-body"><div class="field"><span class="lbl">新密码（应用于所有节点的 admin 账号）</span>' +
          '<input type="text" id="ap-pass" value="hunter2"></div></div>' +
          '<div class="modal-foot"><button class="btn" id="ap-cancel">取消</button><button class="btn primary" id="ap-ok">应用</button></div>');
        m.querySelector('#ap-cancel').onclick = App.closeModal;
        m.querySelector('#ap-ok').onclick = function () {
          var v = m.querySelector('#ap-pass').value;
          App.closeModal();
          App.mutate(function (d) { M.cheats.setAdminPassword(save(d), v); }, { toast: '已统一管理员密码' });
        };
      }
    }
  });

  function cheatBtn(act, label, desc, color) {
    return '<div class="stat ' + (color === 'green' ? '' : color) + '"><div class="k">' + App.esc(desc) + '</div>' +
      '<div style="margin-top:8px"><button class="btn sm" data-cheat="' + act + '" data-label="' + App.esc(label) + '">' + App.esc(label) + '</button></div></div>';
  }

  function renderMissionSnapshot(m) {
    if (!m) return '<div class="faint small">没有进行中的任务</div>';
    var em = m.email;
    return '<div class="goal-card">' +
      '<div class="gc-head"><span class="t">' + App.esc(em ? (em.subject || '(无主题)') : '(无邮件)') + '</span>' +
      (em ? '<span class="faint small">发件人：' + App.esc(em.sender) + '</span>' : '') +
      '<span class="right pill dim">目标 ' + m.goals.length + '</span>' +
      '<span class="pill dim">next: ' + App.esc(m.next ? m.next.target : '?') + '</span></div>' +
      (m.goals.length ? '<div class="chips">' + m.goals.map(function (g) {
        return '<span class="chip">' + App.esc(g.type) + (X.attr(g.el, 'target') ? ' → ' + App.esc(X.attr(g.el, 'target')) : '') + '</span>';
      }).join('') + '</div>' : (m.goalsAttr ? '<div class="chips"><span class="chip" title="目标文件">goals: ' + App.esc(m.goalsAttr) + '</span></div>' : '<div class="faint small">没有目标</div>')) +
      (em && em.body ? '<div class="muted small" style="margin-top:7px;white-space:pre-wrap;max-height:88px;overflow:hidden">' + App.esc(em.body.slice(0, 400)) + '</div>' : '') +
      '</div>';
  }

  /* ========================================================== NODES === */

  App.registerView('nodes', {
    label: '节点浏览',
    icon: '▤',
    render: function (doc) {
      var s = save(doc);
      var ui = doc.ui;
      if (ui.selectedNode === null || !s.computers[ui.selectedNode]) ui.selectedNode = 0;
      var n = s.computers[ui.selectedNode];
      var filter = (ui.nodeFilter || '').toLowerCase();

      var listHtml = s.computers.map(function (c) {
        if (filter && (c.name + ' ' + c.id + ' ' + c.ip + ' ' + c.spec + ' type' + c.type).toLowerCase().indexOf(filter) < 0) return '';
        var pill = c.spec === 'player' ? 'green' : c.spec === 'mail' ? 'amber' : c.type === '5' ? 'purple' : 'dim';
        return '<div class="list-item' + (c.index === ui.selectedNode ? ' sel' : '') + '" data-node="' + c.index + '">' +
          '<span class="idx">' + c.index + '</span><span class="name">' + App.esc(c.name) + '<br><span class="faint small mono">' + App.esc(c.id || '—') + ' · ' + App.esc(c.ip) + '</span></span>' +
          '<span class="meta"><span class="pill ' + pill + '">' + App.esc(M.nodeTypeLabel(c)) + '</span><br><span style="float:right">' + c.fileCount + ' 文件</span></span></div>';
      }).join('');

      return '<div class="page-head"><h1>节点浏览</h1><div class="sub">' + s.computers.length + ' 个节点</div></div>' +
        '<div class="split"><div class="left"><div class="list-box">' +
        '<div class="list-search"><input type="search" id="node-filter" placeholder="筛选：名称 / id / IP / 类型" value="' + App.esc(ui.nodeFilter || '') + '"></div>' +
        '<div id="node-list" style="max-height:calc(100vh - 270px);overflow:auto">' + (listHtml || '<div class="empty">没有匹配的节点</div>') + '</div>' +
        '</div></div><div class="right" id="node-detail">' + renderNodeDetail(doc, s, n) + '</div></div>';
    },
    mount: function (root, doc) {
      var s = save(doc);
      var ui = doc.ui;
      var filterEl = root.querySelector('#node-filter');
      filterEl.addEventListener('input', function () {
        ui.nodeFilter = filterEl.value;
        var pos = filterEl.selectionStart;
        App.render();
        var f2 = document.querySelector('#node-filter');
        if (f2) { f2.focus(); f2.setSelectionRange(pos, pos); }
      });
      root.querySelectorAll('[data-node]').forEach(function (el) {
        el.addEventListener('click', function () {
          ui.selectedNode = Number(el.dataset.node);
          ui.selectedFile = null;
          App.render();
        });
      });
      mountNodeDetail(root, doc, s, ui.selectedNode);
    }
  });

  function renderNodeDetail(doc, s, c) {
    var ui = doc.ui;
    var secOpts = S.enums.ports.map(function (p) { return p.port; });
    var portsHtml = S.enums.ports.map(function (p) {
      var on = c.ports.indexOf(p.port) >= 0;
      return '<label class="chk" title="' + App.esc(p.programs + ' — ' + p.wildcard) + '"><input type="checkbox" data-port="' + p.port + '"' + (on ? ' checked' : '') + '>' + p.port + ' ' + p.key + '</label>';
    }).join('');
    var unknownPorts = c.ports.filter(function (p) { return secOpts.indexOf(p) < 0; });

    var html = '<div class="card"><h2>节点 [' + c.index + '] ' + App.esc(c.name) +
      ' <span class="hint"><span class="pill ' + (c.spec === 'player' ? 'green' : c.spec === 'mail' ? 'amber' : 'dim') + '">' + App.esc(M.nodeTypeLabel(c)) + '</span></span></h2>' +
      '<div class="form-row">' +
      field('名称 name', '<input type="text" data-nf="name" value="' + App.esc(c.name) + '">') +
      field('id', '<input type="text" data-nf="id" value="' + App.esc(c.id) + '">') +
      field('IP', '<input type="text" data-nf="ip" value="' + App.esc(c.ip) + '">') +
      field('type', '<select data-nf="type">' + options(S.enums.computerTypes, c.type) + '</select>') +
      field('spec', '<select data-nf="spec">' + options(S.enums.specs, c.spec) + '</select>') +
      field('icon', '<select data-nf="icon">' + options([{ value: '', label: '(默认)' }].concat(S.enums.icons), c.icon) + '</select>') +
      '</div><div class="form-row" style="margin-top:10px">' +
      field('坐标 x', '<input type="text" data-nf="x" value="' + c.x + '">') +
      field('坐标 y', '<input type="text" data-nf="y" value="' + c.y + '">') +
      field('devices', '<input type="text" value="' + App.esc(c.devices) + '" readonly title="eOS 设备 ID 列表">') +
      '</div></div>' +

      '<div class="card"><h2>安全设置</h2><div class="form-row">' +
      field('level (0-5)', '<input type="text" data-sec="level" value="' + c.level + '">') +
      field('traceTime (秒, -1 关闭)', '<input type="text" data-sec="traceTime" value="' + c.traceTime + '">') +
      field('proxyTime', '<input type="text" data-sec="proxyTime" value="' + c.proxyTime + '">') +
      field('portsToCrack', '<input type="text" data-sec="portsToCrack" value="' + c.portsToCrack + '">') +
      field('adminIP', '<input type="text" data-sec="adminIP" value="' + App.esc(c.adminIP) + '">') +
      '</div><hr><div class="form-row">' +
      field('自动管理员 type', '<select data-adm="type">' + options(S.enums.adminTypes, c.adminType) + '</select>') +
      field('resetPass', '<label class="chk"><input type="checkbox" data-adm="resetPass"' + (c.resetPass ? ' checked' : '') + '> 断开后重置密码</label>') +
      field('isSuper', '<label class="chk"><input type="checkbox" data-adm="isSuper"' + (c.isSuper ? ' checked' : '') + '> 超级管理员</label>') +
      '</div><hr>' +
      (c.fwEl ? '<div class="form-row">' +
        field('防火墙 complexity', '<input type="text" data-fw="complexity" value="' + c.complexity + '">') +
        field('防火墙 solution', '<input type="text" data-fw="solution" value="' + App.esc(c.solution) + '">') +
        field('additionalDelay', '<input type="text" data-fw="additionalDelay" value="' + c.additionalDelay + '">') +
        '<button class="btn danger sm" id="fw-del" style="height:30px">移除防火墙</button></div>'
        : '<div class="faint small">该节点没有 <span class="mono">&lt;firewall&gt;</span> 元素（无防火墙）</div>') +
      '</div>' +

      '<div class="card"><h2>开放端口 portsOpen <span class="hint">文本值：' + App.esc(c.ports.join(' ')) + '</span></h2>' +
      '<div class="form-inline" style="gap:14px">' + portsHtml + '</div>' +
      (unknownPorts.length ? '<div class="chips" style="margin-top:8px"><span class="faint small">其他端口：</span>' + unknownPorts.map(function (p) {
        return '<span class="chip">' + p + '<span class="x" data-port-del="' + p + '">×</span></span>';
      }).join('') + '</div>' : '') +
      '<div class="form-inline" style="margin-top:10px"><input type="text" data-nf="ports" value="' + App.esc(c.ports.join(' ')) + '" style="width:220px" placeholder="自定义：空格分隔端口号">' +
      '<span class="faint small">端口用途：' + S.enums.ports.map(function (p) { return p.port + '=' + p.key; }).join('，') + '</span></div>' +
      '</div>' +

      '<div class="card"><h2>链接 links <span class="hint">指向 network 中的节点索引，空格分隔</span></h2>' +
      '<input type="text" data-nf="links" value="' + c.links.join(' ') + '" style="max-width:340px">' +
      '<div class="chips" style="margin-top:8px">' + (c.links.length ? c.links.map(function (l) {
        var t = s.computers[l];
        return '<span class="chip">' + l + ' → ' + App.esc(t ? t.name : '不存在') + '</span>';
      }).join('') : '<span class="faint small">无链接</span>') + '</div></div>' +

      '<div class="card"><h2>用户账号 users <span class="hint">' + c.users.length + ' 个</span></h2>' +
      '<table class="data"><thead><tr><th style="width:150px">用户名</th><th style="width:170px">密码</th><th style="width:170px">type</th><th style="width:70px">known</th><th></th></tr></thead><tbody>' +
      c.users.map(function (u, i) {
        return '<tr><td><input type="text" data-user="' + i + ':name" value="' + App.esc(u.name) + '"></td>' +
          '<td><input type="text" data-user="' + i + ':pass" value="' + App.esc(u.pass) + '"></td>' +
          '<td><select data-user="' + i + ':type">' + options(S.enums.userTypes, u.type) + '</select></td>' +
          '<td><input type="checkbox" data-user="' + i + ':known"' + (u.known ? ' checked' : '') + '></td>' +
          '<td class="nowrap"><button class="btn sm" data-user-pass="' + i + '" title="在终端里可直接用此账号">复制</button> ' +
          '<button class="btn sm danger" data-user-del="' + i + '">删</button></td></tr>';
      }).join('') +
      '</tbody></table>' +
      '<div class="form-inline" style="margin-top:10px"><button class="btn sm" id="user-add">＋ 添加用户</button>' +
      '<button class="btn sm" id="user-know-all">全部设为 known</button>' +
      '<span class="faint small">type：0 ADMIN，1 ALL（可删文件），2 MAIL，3 MISSIONLIST；known=玩家自动补全里可见</span></div></div>' +

      '<div class="card"><h2>守护进程 daemons <span class="hint">' + c.daemons.length + ' 个</span></h2>' +
      (c.daemons.length ? c.daemons.map(function (d, i) {
        return '<div class="daemon-card"><div class="dc-head"><span class="t">&lt;' + App.esc(d.tag) + '&gt;</span>' +
          '<span>' + App.esc(d.label) + '</span>' + (d.known ? '' : '<span class="pill amber">未收录</span>') +
          '<span class="right"></span><button class="btn sm" data-daemon-toggle="' + i + '">查看 XML</button>' +
          '<button class="btn sm danger" data-daemon-del="' + i + '">删除</button></div>' +
          '<div class="dc-desc">' + App.esc(d.desc) + '</div>' +
          (doc.ui.openDaemon === i ? '<pre class="mono small" style="margin:8px 0 0;white-space:pre-wrap;word-break:break-all;background:#081210;padding:8px;border-radius:6px;max-height:220px;overflow:auto">' + App.esc(X.serializeNode(d.el)) + '</pre>' : '') +
          '</div>';
      }).join('') : '<div class="faint small">该节点没有守护进程</div>') +
      '<div class="form-inline" style="margin-top:8px"><button class="btn sm" id="daemon-add">＋ 添加守护进程</button>' +
      '<span class="faint small">复杂守护进程（DatabaseDaemon / IRCDaemon 等）建议在“XML 源码”中编辑</span></div></div>' +

      '<div class="card" style="padding:0;overflow:hidden"><h2 style="padding:13px 15px 0">文件系统 filesystem <span class="hint">' + c.fileCount + ' 个文件 · ' + App.fmtBytes(c.byteCount) + '</span></h2>' +
      renderFilesystem(doc, s, c) + '</div>';

    return html;
  }

  function field(label, control) {
    return '<div class="field"><span class="lbl">' + label + '</span>' + control + '</div>';
  }

  function mountNodeDetail(root, doc, s, idx) {
    var c = s.computers[idx];
    if (!c) return;
    var detail = root.querySelector('#node-detail');

    function mut(fn, opts) {
      App.mutate(function (d) { fn(save(d), d); }, opts || { rerender: true });
    }

    detail.querySelectorAll('[data-nf]').forEach(function (el) {
      el.addEventListener('change', function () {
        var key = el.dataset.nf;
        mut(function (sv, d) {
          var cc = sv.computers[idx];
          if (key === 'x' || key === 'y') {
            var v = Number(el.value); if (isNaN(v)) { App.toast('坐标必须是数字', true); return; }
            if (cc.locEl) X.setAttr(cc.locEl, key, String(Math.round(v * 1e6) / 1e6));
          } else if (key === 'ports') {
            X.setText(cc.portsEl, el.value.trim());
          } else if (key === 'links') {
            X.setText(cc.linksEl, el.value.trim()); cc.linksEl = X.child(cc.el, 'links');
          } else if (key === 'icon') {
            if (el.value) X.setAttr(cc.el, 'icon', el.value); else X.removeAttr(cc.el, 'icon');
          } else {
            X.setAttr(cc.el, key, el.value);
          }
        }, { toast: '已修改，重新解析节点' });
      });
    });

    detail.querySelectorAll('[data-sec]').forEach(function (el) {
      el.addEventListener('change', function () {
        mut(function (sv) {
          var cc = sv.computers[idx];
          if (cc.secEl) X.setAttr(cc.secEl, el.dataset.sec, el.value.trim());
        }, { rerender: false, toast: '已修改' });
      });
    });

    detail.querySelectorAll('[data-adm]').forEach(function (el) {
      el.addEventListener('change', function () {
        mut(function (sv) {
          var cc = sv.computers[idx];
          if (!cc.adminEl) return;
          X.setAttr(cc.adminEl, el.dataset.adm, el.type === 'checkbox' ? (el.checked ? 'true' : 'false') : el.value);
        }, { rerender: false, toast: '已修改' });
      });
    });

    detail.querySelectorAll('[data-fw]').forEach(function (el) {
      el.addEventListener('change', function () {
        mut(function (sv) {
          var cc = sv.computers[idx];
          if (cc.fwEl) X.setAttr(cc.fwEl, el.dataset.fw, el.value.trim());
        }, { rerender: false, toast: '已修改' });
      });
    });

    var fwDel = detail.querySelector('#fw-del');
    if (fwDel) fwDel.onclick = function () {
      App.confirm('移除防火墙', '删除该节点的 <span class="mono">&lt;firewall&gt;</span> 元素？', '移除', true).then(function (ok) {
        if (ok) mut(function (sv) { var cc = sv.computers[idx]; if (cc.fwEl) M.removeNode(cc.fwEl, sv.root); }, { toast: '已移除防火墙' });
      });
    };

    detail.querySelectorAll('[data-port]').forEach(function (cb) {
      cb.addEventListener('change', function () {
        mut(function (sv) {
          var cc = sv.computers[idx];
          var p = Number(cb.dataset.port);
          var list = cc.ports.slice();
          var at = list.indexOf(p);
          if (cb.checked && at < 0) list.push(p);
          if (!cb.checked && at >= 0) list.splice(at, 1);
          list.sort(function (a, b) { return a - b; });
          X.setText(cc.portsEl, list.join(' '));
        }, { rerender: false, toast: '已修改端口' });
      });
    });
    detail.querySelectorAll('[data-port-del]').forEach(function (x) {
      x.onclick = function () {
        mut(function (sv) {
          var cc = sv.computers[idx];
          X.setText(cc.portsEl, cc.ports.filter(function (p) { return p !== Number(x.dataset.portDel); }).join(' '));
        }, { toast: '已删除端口' });
      };
    });

    detail.querySelectorAll('[data-user]').forEach(function (el) {
      el.addEventListener('change', function () {
        var parts = el.dataset.user.split(':');
        mut(function (sv) {
          var u = sv.computers[idx].users[Number(parts[0])];
          if (!u) return;
          var k = parts[1];
          if (k === 'type') X.setAttr(u.el, 'type', el.value);
          else if (k === 'known') X.setAttr(u.el, 'known', el.checked ? 'True' : 'False');
          else X.setAttr(u.el, k, el.value);
        }, { rerender: false, toast: '已修改用户' });
      });
    });
    detail.querySelectorAll('[data-user-del]').forEach(function (b) {
      b.onclick = function () {
        mut(function (sv) {
          var cc = sv.computers[idx];
          var u = cc.users[Number(b.dataset.userDel)];
          if (u && u.el) M.removeNode(u.el, sv.root);
        }, { toast: '已删除用户' });
      };
    });
    detail.querySelectorAll('[data-user-pass]').forEach(function (b) {
      b.onclick = function () {
        var u = c.users[Number(b.dataset.userPass)];
        var txt = 'login ' + u.name + ' ' + u.pass;
        copyText(txt);
        App.toast('已复制：' + txt);
      };
    });
    var addUser = detail.querySelector('#user-add');
    if (addUser) addUser.onclick = function () {
      mut(function (sv) {
        var cc = sv.computers[idx];
        cc.usersEl.children.push(X.element('user', { name: 'newuser', pass: 'password', type: '1', known: 'False' }));
      }, { toast: '已添加用户' });
    };
    var knowAll = detail.querySelector('#user-know-all');
    if (knowAll) knowAll.onclick = function () {
      mut(function (sv) { sv.computers[idx].users.forEach(function (u) { X.setAttr(u.el, 'known', 'True'); }); }, { toast: '已全部设为 known' });
    };

    detail.querySelectorAll('[data-daemon-toggle]').forEach(function (b) {
      b.onclick = function () {
        var i = Number(b.dataset.daemonToggle);
        doc.ui.openDaemon = doc.ui.openDaemon === i ? null : i;
        App.render();
      };
    });
    detail.querySelectorAll('[data-daemon-del]').forEach(function (b) {
      b.onclick = function () {
        var i = Number(b.dataset.daemonDel);
        var d = c.daemons[i];
        App.confirm('删除守护进程', '删除 <span class="mono">&lt;' + App.esc(d.tag) + '&gt;</span>？相关功能（如邮箱、任务面板）将失效。', '删除', true).then(function (ok) {
          if (ok) mut(function (sv) { var dd = sv.computers[idx].daemons[i]; if (dd) M.removeNode(dd.el, sv.root); }, { rerender: true, toast: '已删除守护进程' });
        });
      };
    });
    var addDaemon = detail.querySelector('#daemon-add');
    if (addDaemon) addDaemon.onclick = function () {
      var items = Object.keys(S.saveDaemonTags).map(function (t) {
        return { label: t + ' — ' + S.saveDaemonTags[t].label, onClick: function () {
          mut(function (sv) {
            var cc = sv.computers[idx];
            if (!cc.daemonsEl) return;
            var el = X.element(t, t === 'MailServer' ? { name: 'Mail Server', color: '50,237,212', generateJunk: 'false' } : {});
            cc.daemonsEl.children.push(el);
          }, { toast: '已添加 <' + t + '>' });
        } };
      });
      var rect = addDaemon.getBoundingClientRect();
      App.menu(addDaemon, items);
      void rect;
    };

    mountFilesystem(detail, doc, s, idx);
  }

  /* ------------------------------------------- filesystem rendering -- */

  function folderTreeHtml(folderEl, path, selectedFile) {
    var html = '';
    X.children(folderEl, 'folder').forEach(function (f) {
      var name = SAN.defilter(X.attr(f, 'name') || '');
      var p = path ? path + '/' + name : name;
      html += '<details open><summary>' + App.esc(name) + '</summary>' + folderTreeHtml(f, p, selectedFile) + '</details>';
    });
    X.children(folderEl, 'file').forEach(function (f) {
      var name = SAN.defilter(X.attr(f, 'name') || '');
      var sel = selectedFile && selectedFile.folderPath === (path || '.') && selectedFile.rawName === X.attr(f, 'name');
      html += '<div class="fitem' + (sel ? ' sel' : '') + '" data-file-open="' + App.esc((path || '.') + '|' + name) + '">📄 ' + App.esc(name) +
        '<span class="sz">' + (X.textOf(f) || '').length + '</span></div>';
    });
    return html || '';
  }

  function renderFilesystem(doc, s, c) {
    var ui = doc.ui;
    var sf = ui.selectedFile;
    if (sf && sf.computerIndex !== c.index) sf = ui.selectedFile = null;
    var rootFolder = c.fs.rootEl;
    var tree = rootFolder ? '<details open><summary>/</summary>' + folderTreeHtml(rootFolder, '', sf) + '</details>' : '<div class="faint small">无文件系统</div>';
    var editor = '';
    if (sf) {
      var f = c.files.find(function (x) { return x.folderPath === sf.folderPath && x.name === sf.rawName; }) ||
              c.files.find(function (x) { return x.folderPath === sf.folderPath && SAN.defilter(x.name) === sf.name; });
      if (f) {
        var raw = X.textOf(f.el) || '';
        var isDec = raw.trim().indexOf('#DEC_ENC::') === 0;
        var rawMode = !!ui.fileRawMode;
        var text = rawMode ? raw : SAN.defilter(raw);
        editor = '<div class="file-editor">' +
          '<div class="fe-head"><span class="path">/' + App.esc(c.id) + ':' + App.esc(sf.folderPath === '.' ? '' : sf.folderPath + '/') + '</span>' +
          '<input type="text" id="fe-name" value="' + App.esc(SAN.defilter(f.name)) + '" style="width:200px">' +
          '<span class="faint small">' + App.fmtBytes(raw.length) + '</span>' +
          '<label class="chk"><input type="checkbox" id="fe-raw"' + (rawMode ? ' checked' : '') + '>原始存储文本</label>' +
          '</div>' +
          '<textarea id="fe-content" spellcheck="false">' + App.esc(text) + '</textarea>' +
          '<div class="form-inline">' +
          '<button class="btn primary" id="fe-save">保存文件</button>' +
          '<button class="btn" id="fe-revert">还原</button>' +
          (isDec ? '<button class="btn" id="fe-dec">⛨ 解密此 DEC 文件</button>' : '') +
          '<button class="btn" id="fe-copy">复制内容</button>' +
          '<span class="grow"></span>' +
          '<button class="btn sm" id="fe-newfile">＋ 新文件</button>' +
          '<button class="btn sm" id="fe-newfolder">＋ 新文件夹</button>' +
          '<button class="btn sm danger" id="fe-delete">删除文件</button>' +
          '</div>' +
          (SAN.hasTokens(raw) && !rawMode ? '<div class="faint small">该文件含 Hacknet 转义标记（如 <span class="mono">|##LAB##|</span> = &lt;）；此处显示的是还原后的文本，保存时会自动重新编码。</div>' : '') +
          '</div>';
      }
    } else {
      editor = '<div class="file-editor"><div class="empty"><b>选择一个文件查看/编辑</b>左侧为节点文件系统树；也可以新建文件或文件夹。<br><span class="small">内容中的 |##LAB##| 等标记会自动在显示时还原为 &lt; &gt; &amp; &quot; &#39; 等字符。</span></div>' +
        '<div class="form-inline"><button class="btn sm" id="fe-newfile">＋ 新文件</button><button class="btn sm" id="fe-newfolder">＋ 新文件夹</button></div></div>';
    }
    return '<div class="file-layout" style="padding:12px 15px 15px">' +
      '<div class="file-tree">' + tree + '</div>' + editor + '</div>';
  }

  function findFolderByPath(rootFolder, path) {
    if (!path || path === '.' || path === '/') return rootFolder;
    var parts = path.split('/').filter(Boolean);
    var cur = rootFolder;
    for (var i = 0; i < parts.length; i++) {
      var next = null;
      X.children(cur, 'folder').forEach(function (f) { if (!next && X.attr(f, 'name') === parts[i]) next = f; });
      if (!next) return null;
      cur = next;
    }
    return cur;
  }

  function mountFilesystem(detail, doc, s, idx) {
    var c = s.computers[idx];
    var ui = doc.ui;

    detail.querySelectorAll('[data-file-open]').forEach(function (el) {
      el.onclick = function () {
        var parts = el.dataset.fileOpen.split('|');
        var folderPath = parts[0];
        var name = parts.slice(1).join('|');
        var f = c.files.find(function (x) { return x.folderPath === folderPath && SAN.defilter(x.name) === name; });
        ui.selectedFile = { computerIndex: idx, folderPath: folderPath, name: name, rawName: f ? f.name : name };
        ui.fileRawMode = false;
        App.render();
      };
    });

    function selectedFileModel() {
      var sf = ui.selectedFile;
      if (!sf) return null;
      return c.files.find(function (x) { return x.folderPath === sf.folderPath && x.name === sf.rawName; }) || null;
    }

    var feContent = detail.querySelector('#fe-content');
    var feName = detail.querySelector('#fe-name');
    var feRaw = detail.querySelector('#fe-raw');
    var f = selectedFileModel();

    if (feRaw) feRaw.addEventListener('change', function () {
      // Convert the current edits between display text and stored (tokenised) text.
      var cur = feContent.value;
      feContent.value = feRaw.checked ? SAN.filter(cur) : SAN.defilter(cur);
      ui.fileRawMode = feRaw.checked;
    });

    var saveBtn = detail.querySelector('#fe-save');
    if (saveBtn) saveBtn.onclick = function () {
      var fm = selectedFileModel(); if (!fm) return;
      App.mutate(function (d) {
        var sv = M.parseSave(d.doc);
        var target = sv.computers[idx].files.find(function (x) { return x.folderPath === fm.folderPath && x.name === fm.name; });
        if (!target) return;
        var rawText = ui.fileRawMode ? feContent.value : SAN.filter(feContent.value);
        var newName = feName.value.trim() || SAN.defilter(fm.name);
        X.setAttr(target.el, 'name', SAN.filter(newName));
        X.setText(target.el, rawText);
        ui.selectedFile.name = newName; ui.selectedFile.rawName = SAN.filter(newName);
      }, { toast: '文件已保存（记得保存存档）' });
      App.render();
    };
    var revertBtn = detail.querySelector('#fe-revert');
    if (revertBtn) revertBtn.onclick = function () { App.render(); };
    var copyBtn = detail.querySelector('#fe-copy');
    if (copyBtn) copyBtn.onclick = function () { copyText(feContent.value); App.toast('已复制文件内容'); };
    var delBtn = detail.querySelector('#fe-delete');
    if (delBtn) delBtn.onclick = function () {
      var fm = selectedFileModel(); if (!fm) return;
      App.confirm('删除文件', '删除 <span class="mono">' + App.esc(fm.folderPath + '/' + SAN.defilter(fm.name)) + '</span>？', '删除', true).then(function (ok) {
        if (!ok) return;
        App.mutate(function (d) {
          var sv = M.parseSave(d.doc);
          var target = sv.computers[idx].files.find(function (x) { return x.folderPath === fm.folderPath && x.name === fm.name; });
          if (target) M.removeNode(target.el, sv.root);
          ui.selectedFile = null;
        }, { toast: '已删除文件' });
      });
    };
    var decBtn = detail.querySelector('#fe-dec');
    if (decBtn) decBtn.onclick = function () {
      var fm = selectedFileModel(); if (!fm) return;
      var raw = X.textOf(fm.el);
      try {
        var res = HN.dec.decryptAuto(raw);
        App.toast('已解密（passcode ' + res.passcode + '），可另存为 .txt 或改写到其他文件');
        openDecResultModal(res, raw);
      } catch (e) { App.toast('解密失败：' + e.message, true); }
    };

    function promptNew(isFolder) {
      var base = ui.selectedFile ? ui.selectedFile.folderPath : 'home';
      var m = App.modal('<div class="modal-head"><h2>' + (isFolder ? '新建文件夹' : '新建文件') + '</h2></div>' +
        '<div class="modal-body"><div class="form-row">' +
        '<div class="field"><span class="lbl">所在目录（相对根目录 /）</span><input type="text" id="nf-dir" value="' + App.esc(base) + '" placeholder="home 或 home/Archive"></div>' +
        (isFolder ? '' : '<div class="field"><span class="lbl">文件名</span><input type="text" id="nf-name" value="newfile.txt"></div>') +
        '</div>' + (isFolder ? '<div class="field" style="margin-top:8px"><span class="lbl">新文件夹名（支持多级 a/b）</span><input type="text" id="nf-folder" value="NewFolder"></div>'
          : '<div class="field" style="margin-top:8px"><span class="lbl">内容（显示文本，保存时自动转义）</span><textarea id="nf-content"></textarea></div>') +
        '</div><div class="modal-foot"><button class="btn" id="nf-cancel">取消</button><button class="btn primary" id="nf-ok">创建</button></div>');
      m.querySelector('#nf-cancel').onclick = App.closeModal;
      m.querySelector('#nf-ok').onclick = function () {
        var dir = m.querySelector('#nf-dir').value.trim() || '.';
        App.closeModal();
        App.mutate(function (d) {
          var sv = M.parseSave(d.doc);
          var cc = sv.computers[idx];
          var folder = findFolderByPath(cc.fs.rootEl, dir);
          if (!folder) { App.toast('目录不存在：' + dir, true); return; }
          if (isFolder) {
            var segs = m.querySelector('#nf-folder').value.split('/').filter(Boolean);
            var cur = folder;
            segs.forEach(function (sg) {
              var nx = null;
              X.children(cur, 'folder').forEach(function (x) { if (!nx && X.attr(x, 'name') === sg) nx = x; });
              if (!nx) { nx = X.element('folder', { name: sg }); cur.children.push(nx); }
              cur = nx;
            });
          } else {
            var name = SAN.filter(m.querySelector('#nf-name').value.trim() || 'newfile.txt');
            folder.children.push(X.element('file', { name: name }, SAN.filter(m.querySelector('#nf-content').value)));
            ui.selectedFile = { computerIndex: idx, folderPath: dir === '/' ? '.' : dir, name: SAN.defilter(name), rawName: name };
          }
        }, { toast: isFolder ? '已创建文件夹' : '已创建文件' });
      };
    }
    detail.querySelectorAll('#fe-newfile, #fe-newfile2').forEach(function (b) { b.onclick = function () { promptNew(false); }; });
    detail.querySelectorAll('#fe-newfolder, #fe-newfolder2').forEach(function (b) { b.onclick = function () { promptNew(true); }; });
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).catch(function () {}); return; }
    var ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (e) { /* ignore */ }
    ta.remove();
  }
  App.copyText = copyText;

  /* DEC result modal shared with the DEC tool */
  function openDecResultModal(res, rawBlob) {
    var m = App.modal('<div class="modal-head"><h2>DEC 解密结果</h2></div><div class="modal-body">' +
      '<div class="kv"><div class="k">Header</div><div class="mono">' + App.esc(res.header) + '</div>' +
      '<div class="k">IP</div><div class="mono">' + App.esc(res.ip) + '</div>' +
      '<div class="k">Extension</div><div class="mono">' + App.esc(res.extension || '(无)') + '</div>' +
      '<div class="k">Passcode</div><div class="mono">' + res.passcode + ' (0x' + res.passcode.toString(16) + ')</div></div>' +
      '<div class="section-title">内容（' + res.content.length + ' 字符）</div>' +
      '<textarea id="dec-out" style="min-height:240px" spellcheck="false">' + App.esc(res.content) + '</textarea></div>' +
      '<div class="modal-foot"><button class="btn" id="dec-copy">复制</button><button class="btn primary" id="dec-close">关闭</button></div>', { wide: true });
    m.querySelector('#dec-close').onclick = App.closeModal;
    m.querySelector('#dec-copy').onclick = function () { copyText(res.content); App.toast('已复制解密内容'); };
    void rawBlob;
  }
  App.openDecResultModal = openDecResultModal;
})();
