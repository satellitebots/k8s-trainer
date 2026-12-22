module.exports = A => {
  const R = A.range;
  const labelOk = (e, L) => { const has = e.key in L; switch (e.operator) { case "In": return has && e.values.includes(L[e.key]); case "NotIn": return !has || !e.values.includes(L[e.key]); case "Exists": return has; default: return !has; } };
  const fits = (pod, n) => {
    if (n.unschedulable) return false;
    for (const t of n.taints) { if (t.effect === "PreferNoSchedule") continue; let ok = false; for (const o of pod.tolerations) { const eff = !o.effect || o.effect === t.effect; const key = o.operator === "Exists" ? (!o.key || o.key === t.key) : o.key === t.key && o.value === t.value; if (eff && key) ok = true; } if (!ok) return false; }
    for (const k in pod.nodeSelector || {}) if (n.labels[k] !== pod.nodeSelector[k]) return false;
    if (pod.affinity && !pod.affinity.every(e => labelOk(e, n.labels))) return false;
    return n.cpu - n.usedCpu >= pod.cpu && n.mem - n.usedMem >= pod.mem;
  };
  const pct = (v, tot, up) => { if (typeof v === "number") return v; const x = tot * Number(v.replace("%", "")) / 100; return up ? Math.ceil(x - 1e-9) : Math.floor(x + 1e-9); };
  const runs = (expr, dow) => { // brute force over every minute of a day
    const f = expr.split(" "); const exp = (s, lo, hi) => { const set = []; for (const part of s.split(",")) { const [r, st] = part.split("/"); const step = st ? Number(st) : 1; let a, b; if (r === "*") { a = lo; b = hi; } else if (r.includes("-")) { [a, b] = r.split("-").map(Number); } else { a = Number(r); b = st ? hi : a; } for (let v = a; v <= b; v += step) set.push(v); } return set; };
    if (!exp(f[4], 0, 6).includes(dow)) return 0; let c = 0; const M = exp(f[0], 0, 59), H = exp(f[1], 0, 23); for (let m = 0; m < 1440; m++) if (M.includes(m % 60) && H.includes(Math.floor(m / 60))) c++; return c;
  };
  const qos = cs => { // classic kubelet rule, written per resource
    let any = false, guaranteed = true;
    cs.forEach(c => { const lim = c.limits || {}, req = Object.assign({}, lim, c.requests || {}); if (Object.keys(lim).length || Object.keys(c.requests || {}).length) any = true; ["cpu", "memory"].forEach(k => { if (!(k in lim) || req[k] !== lim[k]) guaranteed = false; }); });
    return !any ? "BestEffort" : guaranteed ? "Guaranteed" : "Burstable";
  };
  return {
    "work-sched": r => { const f = r.nodes.filter(n => fits(r.pod, n)).map(n => n.name); return f.length === r.fits.length && f.every(x => r.fits.includes(x)) ? null : "fits mismatch"; },
    "work-roll": r => {
      if (r.t === "deploy") { const s = pct(r.ms, r.R0, true), u = pct(r.mu, r.R0, false); return r.maxPods === r.R0 + s && r.minAvail === r.R0 - u && !(s === 0 && u === 0) ? null : "deploy"; }
      if (r.t === "pdb") { const need = r.useMin ? pct(r.v, r.R0, true) : r.R0 - pct(r.v, r.R0, true); return r.ans === Math.max(0, r.healthy - need) ? null : "pdb"; }
      let d = r.cur; const ratio = r.util / r.target; if (ratio > 1.1 || ratio < 0.9) d = Math.ceil(r.cur * ratio); d = Math.max(r.min, Math.min(r.max, d)); return d === r.ans ? null : "hpa";
    },
    "work-qos": r => qos(r.cs) === r.ans ? null : "qos",
    "work-cron": r => runs(r.expr, { Monday: 1, Saturday: 6, Wednesday: 3 }[r.day]) === r.ans ? null : "cron " + r.expr,
    "store-bind": r => {
      const ok = r.pvs.filter(p => p.phase === "Available" && p.sc === r.pvc.sc && p.gi >= r.pvc.gi && r.pvc.modes.every(m => p.modes.indexOf(m) >= 0));
      let best = null; ok.forEach(p => { if (!best || p.gi < best.gi) best = p; }); if (new Set(r.pvs.map(p => p.gi)).size !== r.pvs.length) return "tied capacities";
      return (best ? best.name : null) === r.ans ? null : "bind";
    },
    "store-modes": r => {
      if (r.t === "fact") return r.options[r.correct] === r.f.ok && new Set(r.options).size === 4 ? null : "fact";
      const nodes = new Set(r.pods.map(p => p.node)).size; const exp = r.mode === "ReadWriteOncePod" ? r.pods.length === 1 : r.mode === "ReadWriteOnce" ? nodes === 1 : true;
      if (r.mode === "ReadOnlyMany" && r.pods.some(p => !p.ro)) return "rox rw pod"; return exp === r.ans ? null : "mount";
    },
  };
};
