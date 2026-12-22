// Independent re-implementations of the Kubernetes rules the networking games compute.
module.exports = A => {
  const matches = (sel, L) => { // written as "find a reason to reject"
    for (const [k, v] of Object.entries(sel.matchLabels || {})) if (L[k] !== v) return false;
    for (const e of sel.matchExpressions || []) {
      const v = L[e.key], present = e.key in L, inSet = present && (e.values || []).indexOf(v) >= 0;
      const ok = { In: inSet, NotIn: !inSet, Exists: present, DoesNotExist: !present }[e.operator];
      if (!ok) return false;
    }
    return true;
  };
  // NetworkPolicy: enumerate the allowed (peerName, port) pairs per pod and direction
  const allowedSet = (w, pod, dir) => {
    const key = dir === "in" ? "ingress" : "egress", type = dir === "in" ? "Ingress" : "Egress";
    const pols = w.policies.filter(p => p.ns === pod.ns && p.types.indexOf(type) >= 0 && matches(p.podSelector, pod.labels));
    if (pols.length === 0) return null; // not isolated
    const set = new Set(); const ports = [80, 8080, 5432, 9090, 9100];
    pols.forEach(p => (p[key] || []).forEach(rule => w.pods.forEach(peer => {
      const peerOk = !rule.peers || rule.peers.some(pe => (pe.ns ? matches(pe.ns, w.nsLabels[peer.ns]) : peer.ns === p.ns) && (!pe.pod || matches(pe.pod, peer.labels)));
      if (peerOk) ports.forEach(pt => { if (!rule.ports || rule.ports.indexOf(pt) >= 0) set.add(peer.name + ":" + pt); });
    })));
    return set;
  };
  const npOk = (w, src, dst, port) => { const e = allowedSet(w, src, "out"), i = allowedSet(w, dst, "in"); return (!e || e.has(dst.name + ":" + port)) && (!i || i.has(src.name + ":" + port)); };
  const resolve = (q, ns, svcs) => {
    const recs = new Map(); svcs.forEach(s => { const f = s.name + "." + s.ns + ".svc.cluster.local"; if (s.headless) { recs.set(f, s.pods.map(x => x.ip)); s.pods.forEach(x => recs.set(x.p + "." + f, [x.ip])); } else recs.set(f, [s.ip]); });
    const dots = (q.match(/\./g) || []).length; const search = [ns + ".svc.cluster.local", "svc.cluster.local", "cluster.local"];
    const order = dots >= 5 ? [q] : search.map(d => q + "." + d).concat([q]);
    for (const n of order) if (recs.has(n)) return recs.get(n); return null;
  };
  const cidrHas = (ip, cidr) => { const toInt = s => s.split(".").reduce((a, x) => ((a << 8) | +x) >>> 0, 0); const [b, l] = cidr.split("/"); const mask = +l === 0 ? 0 : (~0 << (32 - +l)) >>> 0; return ((toInt(ip) & mask) >>> 0) === ((toInt(b) & mask) >>> 0); };
  const mcOk = r => !r.options || new Set(r.options).size === r.options.length ? null : "dup options";
  return {
    "net-select": r => { const h = r.pods.filter(p => matches(r.sel, p.labels)).map(p => p.name); if (r.kind === "Service" && r.sel.matchExpressions) return "service with expressions"; return h.length === r.hits.length && h.every(x => r.hits.includes(x)) ? null : "selector mismatch"; },
    "net-policy": r => {
      if (r.t === "pair") return npOk(r, r.src, r.dst, r.port) === r.res.ok ? null : "pair mismatch " + r.policies.map(p => p.name);
      const s = r.pods.filter(p => p !== r.dst && npOk(r, p, r.dst, r.dst.port)).map(p => p.name); return s.length === r.srcs.length && s.every(x => r.srcs.includes(x)) ? null : "set mismatch";
    },
    "net-dns": r => {
      const e = mcOk(r); if (e) return e; const ips = r.svcs.flatMap(s => s.headless ? s.pods.map(x => x.ip) : [s.ip]); if (new Set(ips).size !== ips.length) return "duplicate IPs";
      const got = resolve(r.q, r.client, r.svcs); const ans = r.options[r.correct];
      if (!got) return ans === "NXDOMAIN" ? null : "expected NXDOMAIN";
      if (got.length > 1) return ans.startsWith("The 3 pod IPs") ? null : "expected multi";
      return ans === got[0] ? null : "ip mismatch " + r.q;
    },
    "net-ports": r => {
      if (r.t === "target") { const tp = r.svc.targetPort; const c = typeof tp === "number" ? tp : r.container.ports.find(p => p.name === tp).containerPort; return c === r.ans ? null : "target"; }
      if (r.t === "node") return r.ans === r.svc.nodePort && r.ans >= 30000 && r.ans <= 32767 ? null : "node";
      let n = 0; r.pods.forEach(p => { if (p.ns === "shop" && p.ready && p.labels.app === "api" && Object.keys(p.labels).length >= 1) n++; }); return n === r.ans ? null : "eps";
    },
    "net-cidr": r => {
      if (r.t === "nodes") return r.ans === 2 ** (r.mask - r.pre) ? null : "nodes";
      if (r.t === "size") return r.ans === 2 ** (32 - r.len) ? null : "size";
      if (r.t === "which") { const hit = r.nodes.filter(n => cidrHas(r.ip, n.cidr)); return hit.length === 1 && hit[0].name === r.ans ? null : "which"; }
      return cidrHas(r.ip, r.cidr) === r.ans ? null : "contains " + r.ip + " " + r.cidr;
    },
  };
};
