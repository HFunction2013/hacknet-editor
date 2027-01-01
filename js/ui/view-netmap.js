/* Hacknet Editor - ui/view-netmap.js
 * SVG network map: nodes are placed from <location>, edges from <links>.
 * Supports zoom / pan, node dragging (writes location back), search highlight,
 * type filters and a selection side panel.
 */
(function () {
  'use strict';
  var App = globalThis.App;
  var HN = globalThis.HNCore;
  var X = HN.xml, M = HN.model, S = HN.schema;

  var W = 1000, H = 700, PAD = 60;

  var COLORS = {
    player: '#00ff9d', mail: '#ffc857', eos: '#c58bff',
    '1': '#5ec8ff', '2': '#3fe0c5', '3': '#ff9d5c', '4': '#8aa59d'
  };

  function colorOf(c) {
    if (c.spec === 'player') return COLORS.player;
    if (c.spec === 'mail') return COLORS.mail;
    if (c.type === '5') return COLORS.eos;
    return COLORS[c.type] || COLORS['4'];
  }

  function typeKey(c) {
    if (c.spec === 'player') return 'player';
    if (c.spec === 'mail') return 'mail';
    if (c.type === '5') return 'eos';
    return ({ '1': 'corp', '2': 'home', '3': 'server', '4': 'empty' })[c.type] || 'empty';
  }

  function bounds(computers) {
    var xs = computers.map(function (c) { return c.x; }).concat([0, 1]);
    var ys = computers.map(function (c) { return c.y; }).concat([0, 1]);
    return { minX: Math.min.apply(null, xs), maxX: Math.max.apply(null, xs), minY: Math.min.apply(null, ys), maxY: Math.max.apply(null, ys) };
  }

  function layoutFor(computers) {
    return { pos: HN.graph.netmapLayout(computers, W, H, PAD), b: bounds(computers) };
  }
  function toWorld(computers, b, nx, ny) {
    var spanX = (b.maxX - b.minX) || 1, spanY = (b.maxY - b.minY) || 1;
    return { x: PAD + ((nx - b.minX) / spanX) * (W - PAD * 2), y: PAD + ((ny - b.minY) / spanY) * (H - PAD * 2) };
  }
  function fromWorld(b, wx, wy) {
    var spanX = (b.maxX - b.minX) || 1, spanY = (b.maxY - b.minY) || 1;
    return { x: (wx - PAD) / (W - PAD * 2) * spanX + b.minX, y: (wy - PAD) / (H - PAD * 2) * spanY + b.minY };
  }

  function viewBox(map) {
    var z = map.cz || 1;
    var vw = W / z, vh = H / z;
    var vx = (map.cx === undefined ? W / 2 : map.cx) - vw / 2;
    var vy = (map.cy === undefined ? H / 2 : map.cy) - vh / 2;
    return { x: vx, y: vy, w: vw, h: vh };
  }

  function matchesFilter(c, filter) {
    if (filter === 'all') return true;
    if (filter === 'visible') return c.visible;
    if (filter === 'hidden') return !c.visible;
    if (filter === 'daemon') return c.daemons.length > 0;
    if (filter === 'files') return c.fileCount > 0;
    return typeKey(c) === filter;
  }

  App.registerView('netmap', {
    label: '网络地图',
    icon: '◎',
    render: function (doc) {
      var s = M.parseSave(doc.doc);
      var li = layoutFor(s.computers);
      var pos = li.pos;
      var map = doc.ui.map;
      var visibleSet = {};
      s.visible.forEach(function (i) { visibleSet[i] = true; });
      s.computers.forEach(function (c) { c.visible = !!visibleSet[c.index]; });
      var vb = viewBox(map);
      var q = (map.query || '').toLowerCase();

      var edges = '';
      var seenEdge = {};
      s.computers.forEach(function (c) {
        c.links.forEach(function (l) {
          var t = s.computers[l];
          if (!t) return;
          var key = c.index < l ? c.index + '-' + l : l + '-' + c.index;
          if (seenEdge[key]) return;
          seenEdge[key] = true;
          var a = pos[c.index], b = pos[l];
          var hot = q && (matcher(c, q) || matcher(t, q));
          edges += '<line class="edge-svg' + (hot ? ' flow' : '') + '" x1="' + a.x.toFixed(1) + '" y1="' + a.y.toFixed(1) + '" x2="' + b.x.toFixed(1) + '" y2="' + b.y.toFixed(1) + '"/>';
        });
      });

      var nodes = '';
      s.computers.forEach(function (c) {
        var p = pos[c.index];
        var ok = matchesFilter(c, map.filter);
        var hit = q && matcher(c, q);
        var cls = 'node-svg' + (!ok ? ' dim' : '') + (hit ? ' hit' : '') + (map.sel === c.index ? ' selected' : '');
        var col = colorOf(c);
        var short = c.name.length > 18 ? c.name.slice(0, 17) + '…' : c.name;
        nodes += '<g class="' + cls + '" data-idx="' + c.index + '" transform="translate(' + p.x.toFixed(1) + ',' + p.y.toFixed(1) + ')">' +
          '<title>' + App.esc('[' + c.index + '] ' + c.name + '\n' + c.id + ' · ' + c.ip + '\n' + M.nodeTypeLabel(c) + (c.visible ? '' : ' · 未揭示') + (c.visible ? '' : ' (未揭示)')) + '</title>' +
          '<circle class="halo" r="17" stroke="' + col + '"/>' +
          '<circle class="core" r="' + (c.spec === 'player' ? 10 : c.type === '5' ? 6 : 8) + '" stroke="' + col + '"' + (c.visible ? '' : ' stroke-dasharray="3 2"') + '/>' +
          (map.labels ? '<text y="26" text-anchor="middle">' + App.esc(short) + '</text>' : '') +
          '</g>';
      });

      var sel = map.sel !== null && s.computers[map.sel] ? s.computers[map.sel] : null;
      var side = '';
      if (sel) {
        side = '<div class="map-side"><h3>[' + sel.index + '] ' + App.esc(sel.name) + '</h3>' +
          '<div class="kv" style="grid-template-columns:64px 1fr;font-size:11.5px">' +
          '<span class="k">id</span><span class="mono">' + App.esc(sel.id) + '</span>' +
          '<span class="k">IP</span><span class="mono">' + App.esc(sel.ip) + '</span>' +
          '<span class="k">类型</span><span>' + App.esc(M.nodeTypeLabel(sel)) + '</span>' +
          '<span class="k">安全</span><span>lv ' + sel.level + ' · trace ' + sel.traceTime + ' · 端口 ' + sel.portsToCrack + '</span>' +
          '<span class="k">账号</span><span>' + sel.users.length + ' 个</span>' +
          '<span class="k">文件</span><span>' + sel.fileCount + ' 个</span>' +
          '<span class="k">守护</span><span>' + (sel.daemons.map(function (d) { return d.label; }).join('、') || '无') + '</span>' +
          '</div>' +
          '<div class="form-inline" style="margin-top:8px">' +
          '<button class="btn sm primary" data-map-open="' + sel.index + '">在节点浏览中编辑</button>' +
          '<button class="btn sm" data-map-center="' + sel.index + '">居中</button>' +
          '<button class="btn sm ghost" data-map-unsel="1">取消选择</button></div></div>';
      }

      var html = '<div class="page-head"><h1>网络地图</h1><div class="sub">' + s.computers.length + ' 个节点 · 可见 ' + s.visible.length + ' · 拖动节点可改写 location</div></div>' +
        '<div class="netmap-wrap" id="netmap-wrap">' +
        '<svg id="netmap-svg" viewBox="' + [vb.x, vb.y, vb.w, vb.h].join(' ') + '" preserveAspectRatio="xMidYMid meet">' +
        '<g id="edges-g">' + edges + '</g><g id="nodes-g">' + nodes + '</g></svg>' +
        '<div class="map-overlay">' +
        '<input type="search" id="map-search" placeholder="搜索节点 name / id / ip" value="' + App.esc(map.query || '') + '" style="width:210px;height:30px">' +
        '<select id="map-filter" style="width:120px;height:30px">' +
        ['all:全部', 'visible:已揭示', 'hidden:未揭示', 'player:玩家', 'mail:邮件', 'eos:eOS 设备', 'corp:企业', 'home:家用', 'server:服务器', 'empty:空', 'daemon:有守护进程', 'files:有文件']
          .map(function (o) { var kv = o.split(':'); return '<option value="' + kv[0] + '"' + (map.filter === kv[0] ? ' selected' : '') + '>' + kv[1] + '</option>'; }).join('') +
        '</select>' +
        '<button class="btn sm" id="map-zoom-in" title="放大">＋</button>' +
        '<button class="btn sm" id="map-zoom-out" title="缩小">－</button>' +
        '<button class="btn sm" id="map-fit">适应</button>' +
        '<label class="chk" style="background:rgba(8,18,16,.8);padding:3px 8px;border-radius:6px;border:1px solid var(--line)"><input type="checkbox" id="map-labels"' + (map.labels ? ' checked' : '') + '> 名称</label>' +
        '</div>' + side +
        '<div class="map-legend">' +
        '<span><i style="background:' + COLORS.player + '"></i>玩家</span>' +
        '<span><i style="background:' + COLORS.mail + '"></i>邮件</span>' +
        '<span><i style="background:' + COLORS.eos + '"></i>eOS</span>' +
        '<span><i style="background:' + COLORS['1'] + '"></i>企业</span>' +
        '<span><i style="background:' + COLORS['2'] + '"></i>家用</span>' +
        '<span><i style="background:' + COLORS['3'] + '"></i>服务器</span>' +
        '<span><i style="background:' + COLORS['4'] + '"></i>空</span>' +
        '<span>虚线 = 未揭示节点</span><span>滚轮缩放 · 空白处拖动平移</span>' +
        '</div></div>';
      return html;
    },
    mount: function (root, doc) {
      var wrap = root.querySelector('#netmap-wrap');
      var svg = root.querySelector('#netmap-svg');
      var map = doc.ui.map;
      var s = M.parseSave(doc.doc);
      s.computers.forEach(function (c) {
        c.visible = s.visible.indexOf(c.index) >= 0;
      });
      var li = layoutFor(s.computers);
      var pos = li.pos;

      function applyVB() {
        var vb = viewBox(map);
        svg.setAttribute('viewBox', [vb.x, vb.y, vb.w, vb.h].join(' '));
      }

      function worldPoint(evt) {
        var pt = svg.createSVGPoint();
        pt.x = evt.clientX; pt.y = evt.clientY;
        var ctm = svg.getScreenCTM();
        if (!ctm) return { x: 0, y: 0 };
        var p = pt.matrixTransform(ctm.inverse());
        return { x: p.x, y: p.y };
      }

      function zoomAt(evt, factor) {
        var vb = viewBox(map);
        var p = worldPoint(evt);
        var nz = Math.min(6, Math.max(0.35, map.cz * factor));
        var nw = W / nz, nh = H / nz;
        var rx = (p.x - vb.x) / vb.w, ry = (p.y - vb.y) / vb.h;
        map.cz = nz;
        map.cx = p.x - rx * nw + nw / 2;
        map.cy = p.y - ry * nh + nh / 2;
        applyVB();
      }

      svg.addEventListener('wheel', function (e) {
        e.preventDefault();
        zoomAt(e, e.deltaY < 0 ? 1.12 : 1 / 1.12);
      }, { passive: false });

      var drag = null; // {type:'pan'|'node', ...}
      svg.addEventListener('pointerdown', function (e) {
        var nodeEl = e.target.closest('.node-svg');
        var wp = worldPoint(e);
        if (nodeEl) {
          var idx = Number(nodeEl.dataset.idx);
          drag = { type: 'node', idx: idx, el: nodeEl, start: wp, moved: false, ox: pos[idx].x, oy: pos[idx].y, startEvt: e };
          svg.setPointerCapture(e.pointerId);
        } else if (!e.target.closest('.map-side') && !e.target.closest('.map-overlay')) {
          drag = { type: 'pan', startClient: { x: e.clientX, y: e.clientY }, startVB: viewBox(map), moved: false };
          svg.classList.add('dragging');
        }
      });

      svg.addEventListener('pointermove', function (e) {
        if (!drag) return;
        if (drag.type === 'pan') {
          var rect = svg.getBoundingClientRect();
          var dx = (e.clientX - drag.startClient.x) / rect.width * drag.startVB.w;
          var dy = (e.clientY - drag.startClient.y) / rect.height * drag.startVB.h;
          if (Math.abs(e.clientX - drag.startClient.x) + Math.abs(e.clientY - drag.startClient.y) > 3) drag.moved = true;
          map.cx = drag.startVB.x + drag.startVB.w / 2 - dx;
          map.cy = drag.startVB.y + drag.startVB.h / 2 - dy;
          applyVB();
        } else if (drag.type === 'node') {
          var wp = worldPoint(e);
          var dx2 = wp.x - drag.start.x, dy2 = wp.y - drag.start.y;
          if (Math.abs(dx2) + Math.abs(dy2) > 0.01) drag.moved = true;
          var nx = Math.max(8, Math.min(W - 8, drag.ox + dx2));
          var ny = Math.max(8, Math.min(H - 8, drag.oy + dy2));
          drag.nx = nx; drag.ny = ny;
          drag.el.setAttribute('transform', 'translate(' + nx.toFixed(1) + ',' + ny.toFixed(1) + ')');
        }
      });

      svg.addEventListener('pointerup', function (e) {
        if (!drag) return;
        var d = drag; drag = null;
        svg.classList.remove('dragging');
        if (d.type === 'pan') {
          if (!d.moved) {
            // click on empty area: clear selection
            if (map.sel !== null) { map.sel = null; App.render(); }
          }
          return;
        }
        if (d.type === 'node') {
          if (d.moved) {
            var nwpt = fromWorld(li.b, d.nx, d.ny);
            App.mutate(function (doc2) {
              var sv = M.parseSave(doc2.doc);
              var c = sv.computers[d.idx];
              if (!c || !c.locEl) return;
              X.setAttr(c.locEl, 'x', String(Math.round(nwpt.x * 1e5) / 1e5));
              X.setAttr(c.locEl, 'y', String(Math.round(nwpt.y * 1e5) / 1e5));
            }, { toast: '已移动节点 [' + d.idx + '] 并写回 location' });
          } else {
            map.sel = d.idx;
            App.render();
          }
        }
      });
      svg.addEventListener('pointercancel', function () { drag = null; svg.classList.remove('dragging'); });

      var searchEl = root.querySelector('#map-search');
      searchEl.addEventListener('input', function () {
        map.query = searchEl.value;
        var pos = searchEl.selectionStart;
        App.render();
        var el2 = document.querySelector('#map-search');
        if (el2) { el2.focus(); el2.setSelectionRange(pos, pos); }
      });
      root.querySelector('#map-filter').addEventListener('change', function (e) { map.filter = e.target.value; App.render(); });
      root.querySelector('#map-zoom-in').onclick = function () { map.cz = Math.min(6, (map.cz || 1) * 1.25); App.render(); };
      root.querySelector('#map-zoom-out').onclick = function () { map.cz = Math.max(0.35, (map.cz || 1) / 1.25); App.render(); };
      root.querySelector('#map-fit').onclick = function () { map.cz = 1; map.cx = W / 2; map.cy = H / 2; App.render(); };
      root.querySelector('#map-labels').onchange = function (e) { map.labels = e.target.checked; App.render(); };

      var openBtn = root.querySelector('[data-map-open]');
      if (openBtn) openBtn.onclick = function () { doc.ui.selectedNode = Number(openBtn.dataset.mapOpen); doc.ui.selectedFile = null; App.setView('nodes'); };
      var centerBtn = root.querySelector('[data-map-center]');
      if (centerBtn) centerBtn.onclick = function () {
        var c = s.computers[Number(centerBtn.dataset.mapCenter)];
        map.cx = pos[c.index].x; map.cy = pos[c.index].y; map.cz = Math.max(map.cz || 1, 2.2);
        App.render();
      };
      var unsel = root.querySelector('[data-map-unsel]');
      if (unsel) unsel.onclick = function () { map.sel = null; App.render(); };
    }
  });

  function matcher(c, q) {
    return (c.name + ' ' + c.id + ' ' + c.ip).toLowerCase().indexOf(q) >= 0;
  }
})();
