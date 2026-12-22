/* Cluster Arcade core: registry, seeded RNG, algorithm helpers, SVG drawing.
   Pure functions only (no DOM) so the generators can be tested in Node. */
(function (root) {
  "use strict";
  const A = root.ARCADE = root.ARCADE || {};
  A.games = A.games || [];
  // boss: which trainer questions feed this world's boss (by module id and/or CKA domain)
  A.worlds = [
    { id: "term", name: "Terminal Range", topic: "kubectl & exam ops", icon: "⌨", color: "#22c55e", boss: { mods: ["d1"] } },
    { id: "cp", name: "Control Plane Keep", topic: "Architecture, install, RBAC", icon: "🏰", color: "#f59e0b", boss: { domains: ["arch"], notMods: ["d1"] } },
    { id: "work", name: "Workload Works", topic: "Workloads & scheduling", icon: "⚙", color: "#06b6d4", boss: { domains: ["work"] } },
    { id: "store", name: "Volume Vault", topic: "Storage", icon: "🗄", color: "#a855f7", boss: { domains: ["store"] } },
    { id: "net", name: "Packet Port", topic: "Services & networking", icon: "⇄", color: "#3b82f6", boss: { domains: ["net"], mods: ["deep"] } },
    { id: "ops", name: "Incident Room", topic: "Troubleshooting", icon: "🚨", color: "#ef4444", boss: { domains: ["trouble"] } },
    { id: "final", name: "Exam Gauntlet", topic: "Everything, CKA-weighted", icon: "♛", color: "#eab308", boss: { all: true } },
  ];

  A.register = g => { A.games.push(g); return g; };
  A.game = id => A.games.find(g => g.id === id);

  /* ---------- RNG ---------- */
  A.rng = function (seed) {
    let a = (seed >>> 0) || 1;
    const r = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    r.int = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
    r.pick = arr => arr[Math.floor(r() * arr.length)];
    r.shuffle = arr => { const b = arr.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
    r.sample = (arr, k) => r.shuffle(arr).slice(0, k);
    r.chance = p => r() < p;
    return r;
  };
  A.seedFromString = s => { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

  /* ---------- small utils ---------- */
  A.esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  A.range = n => Array.from({ length: n }, (_, i) => i);
  A.letters = "ABCDEFGHIJKLMNOP".split("");
  A.gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
  A.egcd = (a, b) => { // returns {g,x,y,steps} with a*x + b*y = g
    const steps = [];
    function rec(a, b) {
      if (b === 0) { steps.push({ a, b, q: null }); return [a, 1, 0]; }
      const q = Math.floor(a / b); steps.push({ a, b, q });
      const [g, x, y] = rec(b, a % b);
      return [g, y, x - q * y];
    }
    const [g, x, y] = rec(a, b); return { g, x, y, steps };
  };
  A.modinv = (a, n) => { const { g, x } = A.egcd(((a % n) + n) % n, n); return g === 1 ? ((x % n) + n) % n : null; };
  A.modpow = (b, e, n) => { let r = 1n, B = BigInt(b) % BigInt(n), E = BigInt(e); const N = BigInt(n); while (E > 0n) { if (E & 1n) r = r * B % N; B = B * B % N; E >>= 1n; } return Number(r); };
  A.isPrime = n => { if (n < 2) return false; for (let i = 2; i * i <= n; i++) if (n % i === 0) return false; return true; };
  A.primesBetween = (lo, hi) => A.range(hi - lo + 1).map(i => i + lo).filter(A.isPrime);
  A.phi = n => { let r = n, m = n; for (let p = 2; p * p <= m; p++) if (m % p === 0) { while (m % p === 0) m /= p; r -= r / p; } if (m > 1) r -= r / m; return r; };

  /* ---------- graph algorithms ---------- */
  // edges: [{u,v,w}] with u,v indices; directed flag
  A.adj = (n, edges, directed) => { const g = A.range(n).map(() => []); edges.forEach((e, i) => { g[e.u].push({ to: e.v, w: e.w, i }); if (!directed) g[e.v].push({ to: e.u, w: e.w, i }); }); return g; };
  A.dijkstra = (n, edges, s, directed = true) => {
    const g = A.adj(n, edges, directed), dist = Array(n).fill(Infinity), done = Array(n).fill(false), order = [], prev = Array(n).fill(-1);
    dist[s] = 0;
    for (let k = 0; k < n; k++) {
      let u = -1; for (let i = 0; i < n; i++) if (!done[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i;
      if (u < 0) break; done[u] = true; order.push(u);
      g[u].forEach(({ to, w }) => { if (dist[u] + w < dist[to]) { dist[to] = dist[u] + w; prev[to] = u; } });
    }
    return { dist, order, prev };
  };
  A.bellmanFord = (n, edges, s) => { const d = Array(n).fill(Infinity); d[s] = 0; for (let k = 0; k < n - 1; k++) edges.forEach(e => { if (d[e.u] + e.w < d[e.v]) d[e.v] = d[e.u] + e.w; }); return d; };
  // DFS with alphabetical tie-break; returns pre/post and edge types for directed graphs
  A.dfs = (n, edges) => {
    const g = A.range(n).map(() => []); edges.forEach((e, i) => g[e.u].push({ to: e.v, i }));
    g.forEach(l => l.sort((a, b) => a.to - b.to));
    const pre = Array(n).fill(0), post = Array(n).fill(0), type = Array(edges.length).fill(null); let clock = 1;
    function visit(u) {
      pre[u] = clock++;
      g[u].forEach(({ to, i }) => { if (!pre[to]) { type[i] = "tree"; visit(to); } });
      post[u] = clock++;
    }
    for (let u = 0; u < n; u++) if (!pre[u]) visit(u);
    edges.forEach((e, i) => {
      if (type[i]) return; const { u, v } = e;
      if (pre[v] < pre[u] && post[u] < post[v]) type[i] = "back";
      else if (pre[u] < pre[v] && post[v] < post[u]) type[i] = "forward";
      else type[i] = "cross";
    });
    return { pre, post, type };
  };
  A.scc = (n, edges) => { // Tarjan
    const g = A.adj(n, edges, true); let idx = 0; const ind = Array(n).fill(-1), low = Array(n).fill(0), on = Array(n).fill(false), st = [], comp = Array(n).fill(-1); let c = 0;
    function sc(v) { ind[v] = low[v] = idx++; st.push(v); on[v] = true; g[v].forEach(({ to }) => { if (ind[to] < 0) { sc(to); low[v] = Math.min(low[v], low[to]); } else if (on[to]) low[v] = Math.min(low[v], ind[to]); }); if (low[v] === ind[v]) { let w; do { w = st.pop(); on[w] = false; comp[w] = c; } while (w !== v); c++; } }
    for (let v = 0; v < n; v++) if (ind[v] < 0) sc(v);
    const out = Array(c).fill(false), inn = Array(c).fill(false);
    edges.forEach(e => { if (comp[e.u] !== comp[e.v]) { out[comp[e.u]] = true; inn[comp[e.v]] = true; } });
    return { comp, count: c, sink: out.map(x => !x), source: inn.map(x => !x) };
  };
  A.kruskal = (n, edges) => { const p = A.range(n), f = x => p[x] === x ? x : (p[x] = f(p[x])); const order = A.range(edges.length).sort((a, b) => edges[a].w - edges[b].w); const pickd = []; order.forEach(i => { const a = f(edges[i].u), b = f(edges[i].v); if (a !== b) { p[a] = b; pickd.push(i); } }); return pickd; };
  A.prim = (n, edges, s = 0) => { const inT = Array(n).fill(false); inT[s] = true; const pickd = []; for (let k = 1; k < n; k++) { let best = -1; edges.forEach((e, i) => { if (inT[e.u] !== inT[e.v] && (best < 0 || e.w < edges[best].w)) best = i; }); if (best < 0) break; pickd.push(best); inT[edges[best].u] = inT[edges[best].v] = true; } return pickd; };
  A.connected = (n, edges) => { const g = A.adj(n, edges, false), seen = Array(n).fill(false), st = [0]; seen[0] = true; while (st.length) { const u = st.pop(); g[u].forEach(({ to }) => { if (!seen[to]) { seen[to] = true; st.push(to); } }); } return seen.every(Boolean); };
  A.maxflow = (n, edges, s, t) => { // Edmonds-Karp; edges [{u,v,c}]
    const cap = A.range(n).map(() => Array(n).fill(0)); edges.forEach(e => cap[e.u][e.v] += e.c);
    const f = A.range(n).map(() => Array(n).fill(0)); let total = 0;
    for (;;) {
      const prev = Array(n).fill(-1); prev[s] = s; const q = [s];
      while (q.length && prev[t] < 0) { const u = q.shift(); for (let v = 0; v < n; v++) if (prev[v] < 0 && cap[u][v] - f[u][v] > 0) { prev[v] = u; q.push(v); } }
      if (prev[t] < 0) break;
      let b = Infinity; for (let v = t; v !== s; v = prev[v]) b = Math.min(b, cap[prev[v]][v] - f[prev[v]][v]);
      for (let v = t; v !== s; v = prev[v]) { f[prev[v]][v] += b; f[v][prev[v]] -= b; }
      total += b;
    }
    const seen = Array(n).fill(false); seen[s] = true; const q = [s];
    while (q.length) { const u = q.shift(); for (let v = 0; v < n; v++) if (!seen[v] && cap[u][v] - f[u][v] > 0) { seen[v] = true; q.push(v); } }
    return { value: total, flow: f, cap, sSide: seen };
  };
  A.cutCapacity = (edges, inS) => edges.reduce((a, e) => a + (inS[e.u] && !inS[e.v] ? e.c : 0), 0);

  /* ---------- layout + SVG ---------- */
  A.circleLayout = (n, W = 420, H = 300, r) => { const R = r || Math.min(W, H) / 2 - 34; return A.range(n).map(i => ({ x: W / 2 + R * Math.cos(-Math.PI / 2 + 2 * Math.PI * i / n), y: H / 2 + R * Math.sin(-Math.PI / 2 + 2 * Math.PI * i / n) })); };
  // opts: {nodes:[{x,y,label}], edges:[{u,v,label,directed,curve}], W,H, nodeCls(i), edgeCls(i)}
  A.svgGraph = function (o) {
    const W = o.W || 420, H = o.H || 300, R = o.r || 17, N = o.nodes, out = [];
    out.push(`<svg class="gsvg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">`);
    const pairSeen = {};
    (o.edges || []).forEach((e, i) => {
      const a = N[e.u], b = N[e.v]; let dx = b.x - a.x, dy = b.y - a.y; const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
      const key = Math.min(e.u, e.v) + "-" + Math.max(e.u, e.v); const both = (o.edges || []).some(f => f.u === e.v && f.v === e.u && e.directed);
      const bend = e.curve != null ? e.curve : (both ? 22 : 0); pairSeen[key] = 1;
      const x1 = a.x + dx * R, y1 = a.y + dy * R, x2 = b.x - dx * (R + (e.directed ? 2 : 0)), y2 = b.y - dy * (R + (e.directed ? 2 : 0));
      const mx = (x1 + x2) / 2 - dy * bend, my = (y1 + y2) / 2 + dx * bend;
      const cls = "edge " + (o.edgeCls ? o.edgeCls(i) : "");
      const path = bend ? `M${x1},${y1} Q${mx},${my} ${x2},${y2}` : `M${x1},${y1} L${x2},${y2}`;
      const lx = bend ? (x1 + 2 * mx + x2) / 4 : mx, ly = bend ? (y1 + 2 * my + y2) / 4 : my;
      // arrowhead drawn as its own triangle so it takes the edge's CSS color (markers don't)
      let ah = "";
      if (e.directed) { let tx = x2 - (bend ? mx : x1), ty = y2 - (bend ? my : y1); const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl; const bx = x2 - tx * 11, by = y2 - ty * 11; ah = `<path class="ah" d="M${x2 + tx * 2},${y2 + ty * 2} L${bx - ty * 5.5},${by + tx * 5.5} L${bx + ty * 5.5},${by - tx * 5.5} z"/>`; }
      out.push(`<g class="${cls}" data-e="${i}"><path class="hit" d="${path}"/><path class="ln" d="${path}"/>${ah}` +
        (e.label != null && e.label !== "" ? `<g class="elab"><rect x="${lx - 4 - 4 * String(e.label).length}" y="${ly - 10}" width="${8 + 8 * String(e.label).length}" height="19" rx="5"/><text x="${lx}" y="${ly + 4}">${A.esc(e.label)}</text></g>` : "") + `</g>`);
    });
    N.forEach((p, i) => out.push(`<g class="node ${o.nodeCls ? o.nodeCls(i) : ""}" data-n="${i}"><circle cx="${p.x}" cy="${p.y}" r="${R}"/><text x="${p.x}" y="${p.y + 5}">${A.esc(p.label)}</text>${p.badge != null ? `<text class="nbadge" x="${p.x}" y="${p.y - R - 6}">${A.esc(p.badge)}</text>` : ""}</g>`));
    out.push("</svg>"); return out.join("");
  };

  /* ---------- level curve ---------- */
  A.levelFor = xp => { let lv = 1, need = 120; while (xp >= need) { xp -= need; lv++; need = Math.round(need * 1.18); } return { lv, into: xp, need }; };
  A.titles = ["Pod", "ReplicaSet", "Deployment", "StatefulSet", "DaemonSet", "Node", "Control Plane", "Cluster Admin", "CKA Ready", "SIG Lead"];
  A.titleFor = lv => A.titles[Math.min(A.titles.length - 1, Math.floor((lv - 1) / 2))];

  if (typeof module !== "undefined") module.exports = A;
})(typeof window !== "undefined" ? window : globalThis);
