/* Hacknet Editor - core/graph.js
 * Layout helpers: netmap positions come straight from the save (<location>),
 * mission graphs are layered with a BFS / longest-path pass that tolerates
 * cycles (back edges are reported by model.buildMissionGraph consumers).
 */
(function () {
  'use strict';
  var NS = (globalThis.HNCore = globalThis.HNCore || {});

  /* Map save coordinates (0..1) into a pixel viewport. */
  function netmapLayout(computers, width, height, pad) {
    pad = pad === undefined ? 40 : pad;
    var xs = computers.map(function (c) { return c.x; });
    var ys = computers.map(function (c) { return c.y; });
    var minX = Math.min.apply(null, xs.concat([0])), maxX = Math.max.apply(null, xs.concat([1]));
    var minY = Math.min.apply(null, ys.concat([0])), maxY = Math.max.apply(null, ys.concat([1]));
    var spanX = (maxX - minX) || 1, spanY = (maxY - minY) || 1;
    var out = {};
    computers.forEach(function (c) {
      out[c.index] = {
        x: pad + ((c.x - minX) / spanX) * (width - pad * 2),
        y: pad + ((c.y - minY) / spanY) * (height - pad * 2)
      };
    });
    return out;
  }

  /* Layered layout for a mission graph produced by model.buildMissionGraph. */
  function missionLayout(graph) {
    var nodes = graph.nodes, edges = graph.edges;
    var level = {}, incoming = {};
    nodes.forEach(function (n) { level[n.key] = 0; incoming[n.key] = 0; });
    edges.forEach(function (e) { if (incoming[e.to] !== undefined) incoming[e.to]++; });

    var roots = nodes.filter(function (n) { return incoming[n.key] === 0; });
    if (roots.length === 0 && nodes.length) roots = [nodes[0]];
    var queue = roots.map(function (n) { return n.key; });
    var guard = 0;
    var adj = {};
    edges.forEach(function (e) { (adj[e.from] = adj[e.from] || []).push(e.to); });

    var visited = {};
    while (queue.length && guard++ < nodes.length * 4 + 16) {
      var k = queue.shift();
      if (visited[k]) continue;
      visited[k] = true;
      (adj[k] || []).forEach(function (to) {
        if (level[to] === undefined) return;
        if (level[to] < level[k] + 1) level[to] = level[k] + 1;
        if (!visited[to]) queue.push(to);
      });
    }
    // Disconnected leftovers: assign by simple chain from any unvisited node.
    nodes.forEach(function (n) {
      if (!visited[n.key]) {
        visited[n.key] = true;
        (adj[n.key] || []).forEach(function (to) {
          if (level[to] < level[n.key] + 1) level[to] = level[n.key] + 1;
        });
      }
    });

    var cols = {};
    nodes.forEach(function (n) { (cols[level[n.key]] = cols[level[n.key]] || []).push(n); });
    var colKeys = Object.keys(cols).map(Number).sort(function (a, b) { return a - b; });
    var maxRows = Math.max.apply(null, colKeys.map(function (c) { return cols[c].length; }).concat([1]));
    var colW = 240, rowH = 96, padX = 40, padY = 40;
    var pos = {};
    colKeys.forEach(function (ci, cx) {
      cols[ci].forEach(function (n, ry) {
        var rows = cols[ci].length;
        pos[n.key] = {
          x: padX + cx * colW,
          y: padY + (ry + (maxRows - rows) / 2) * rowH,
          level: ci
        };
      });
    });
    return {
      positions: pos,
      width: padX * 2 + Math.max(0, colKeys.length - 1) * colW + 200,
      height: padY * 2 + (maxRows - 1) * rowH + 70
    };
  }

  /* Find edges that close a cycle (target already on the path from a root). */
  function findCycles(graph) {
    var color = {}, cycles = [];
    var adj = {};
    graph.edges.forEach(function (e) { (adj[e.from] = adj[e.from] || []).push(e); });
    var stack = [];
    function dfs(k) {
      color[k] = 1; stack.push(k);
      (adj[k] || []).forEach(function (e) {
        if (color[e.to] === 1) {
          var i = stack.indexOf(e.to);
          cycles.push({ edge: e, path: stack.slice(i).concat([e.to]) });
        } else if (!color[e.to]) dfs(e.to);
      });
      stack.pop(); color[k] = 2;
    }
    graph.nodes.forEach(function (n) { if (!color[n.key]) dfs(n.key); });
    return cycles;
  }

  NS.graph = { netmapLayout: netmapLayout, missionLayout: missionLayout, findCycles: findCycles };
})();
