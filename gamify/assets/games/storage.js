/* World: Volume Vault (storage) */
(function (root) {
  "use strict";
  const A = root.ARCADE, R = A.range;
  const MODES = ["ReadWriteOnce", "ReadOnlyMany", "ReadWriteMany", "ReadWriteOncePod"], SHORT = { ReadWriteOnce: "RWO", ReadOnlyMany: "ROX", ReadWriteMany: "RWX", ReadWriteOncePod: "RWOP" };

  // binder: Available PVs of the same class whose modes include every requested mode and capacity >= request; smallest wins
  A.pvBind = (pvc, pvs) => { const c = pvs.filter(p => p.phase === "Available" && p.sc === pvc.sc && pvc.modes.every(m => p.modes.includes(m)) && p.gi >= pvc.gi).sort((a, b) => a.gi - b.gi); return c.length ? c[0].name : null; };
  function bindRound(rng) {
    for (;;) {
      const sc = rng.pick(["manual", "fast", "slow"]);
      const pvc = { gi: rng.pick([1, 2, 5, 8, 10]), modes: [rng.pick(["ReadWriteOnce", "ReadWriteOnce", "ReadWriteMany", "ReadOnlyMany"])], sc };
      const caps = rng.sample([1, 2, 3, 5, 8, 10, 12, 20], 4);
      const pvs = caps.map((gi, k) => ({ name: "pv-" + "abcd"[k], gi, sc: rng.chance(0.75) ? sc : rng.pick(["manual", "fast", "slow"].filter(x => x !== sc)), modes: rng.chance(0.6) ? [pvc.modes[0]] : rng.sample(MODES.slice(0, 3), 2), phase: rng.chance(0.85) ? "Available" : "Bound" }));
      const ans = A.pvBind(pvc, pvs); if (!ans && !rng.chance(0.25)) continue;
      return { pvc, pvs, ans };
    }
  }
  A.bindRound = bindRound;
  A.register({
    id: "store-bind", world: "store", title: "PV Matchmaker", mode: "rounds", rounds: 6,
    blurb: "A PVC shows up. Which PersistentVolume does the binder pick, or does the claim sit Pending?",
    how: "A PV must be Available, have the same storageClassName, support every requested access mode, and be at least as large as the request. Among those, the <b>smallest</b> wins. A 2Gi claim can bind a 10Gi PV and get all 10Gi.",
    gen: bindRound,
    render(r, ui) {
      const y = `<div class="yaml"><b>kind</b>: PersistentVolumeClaim\nspec:\n  storageClassName: <i>${r.pvc.sc}</i>\n  accessModes: [${r.pvc.modes.join(", ")}]\n  resources: {requests: {storage: <i>${r.pvc.gi}Gi</i>}}</div>`;
      const tbl = `<div class="yaml">NAME   CAPACITY  MODES        CLASS    STATUS\n${r.pvs.map(p => `${p.name}   ${(p.gi + "Gi").padEnd(9)} ${p.modes.map(m => SHORT[m]).join(",").padEnd(12)} ${p.sc.padEnd(8)} ${p.phase}`).join("\n")}</div>`;
      const opts = r.pvs.map(p => p.name).concat(["None, stays Pending"]); const correct = r.ans ? opts.indexOf(r.ans) : 4;
      A.UI.mc(ui.el, { prompt: `${y}${tbl}<p>Which PV does this claim bind to?</p>`, options: opts, correct,
        explain: `<p>${r.pvs.map(p => { const why = []; if (p.phase !== "Available") why.push("already Bound"); if (p.sc !== r.pvc.sc) why.push("wrong class"); if (!r.pvc.modes.every(m => p.modes.includes(m))) why.push("missing access mode"); if (p.gi < r.pvc.gi) why.push("too small"); return `${p.name}: ${why.length ? why.join(", ") : "candidate"}`; }).join("; ")}. ${r.ans ? `The smallest candidate is <b>${r.ans}</b>.` : "No candidate, so the claim stays <b>Pending</b> (with a StorageClass that has a provisioner, a new PV would be created instead)."}</p>` }, ui.done);
    },
  });

  // access modes are enforced per node (RWO) or per pod (RWOP)
  A.canMount = (mode, pods) => { const nodes = new Set(pods.map(p => p.node)); if (mode === "ReadWriteOncePod") return pods.length <= 1; if (mode === "ReadWriteOnce") return nodes.size <= 1; return true; };
  const REC = [
    { q: "reclaimPolicy: Retain. You delete the PVC. What happens to the PV?", ok: "It goes to Released and keeps its data. It won't bind again until you remove spec.claimRef", bad: ["It is deleted together with the disk", "It goes back to Available automatically", "It is wiped and becomes Available"], why: "Retain is for data you care about. Released PVs stay put until an admin cleans them up." },
    { q: "reclaimPolicy: Delete (typical for dynamically provisioned volumes). You delete the PVC. What happens?", ok: "The PV and the backing storage are deleted", bad: ["The PV becomes Released and keeps its data", "Nothing until the pod is deleted", "The PV becomes Available"], why: "Dynamically provisioned PVs inherit the StorageClass reclaimPolicy, which defaults to Delete." },
    { q: "The StorageClass has volumeBindingMode: WaitForFirstConsumer. You create a PVC and nothing else. What is its status?", ok: "Pending, until a pod that uses it is scheduled", bad: ["Bound immediately", "Lost", "Failed"], why: "Binding waits so the volume is provisioned in the zone where the pod lands. Pending here is expected." },
    { q: "You delete a PVC while a running pod still mounts it. What happens?", ok: "The PVC sits in Terminating until the pod is gone (storage object in use protection)", bad: ["It is deleted at once and the pod crashes", "The deletion is rejected with an error", "The PV is deleted but the PVC remains"], why: "The kubernetes.io/pvc-protection finalizer holds the PVC until no pod uses it." },
    { q: "Can you grow a bound PVC from 5Gi to 10Gi by editing spec.resources.requests.storage?", ok: "Yes, if its StorageClass has allowVolumeExpansion: true", bad: ["Never; you must recreate it", "Yes, always", "Only by editing the PV"], why: "Shrinking is never allowed." },
    { q: "Which access mode lets exactly one pod in the whole cluster mount the volume?", ok: "ReadWriteOncePod", bad: ["ReadWriteOnce", "ReadOnlyMany", "ReadWriteMany"], why: "RWO is per <i>node</i>, so several pods on the same node can share it. RWOP is per pod." },
  ];
  A.storeFacts = REC;
  function modeRound(rng, i, ctx) {
    if (i % 2 === 1) { if (!ctx.o) ctx.o = rng.shuffle(R(REC.length)); const f = REC[ctx.o[(i >> 1) % REC.length]]; const opts = rng.shuffle([f.ok].concat(f.bad)); return { t: "fact", f, options: opts, correct: opts.indexOf(f.ok) }; }
    const mode = rng.pick(MODES); const n = rng.int(2, 3); const pods = R(n).map(k => ({ name: "pod-" + k, node: rng.pick(["w-1", "w-2"]), ro: mode === "ReadOnlyMany" }));
    return { t: "mount", mode, pods, ans: A.canMount(mode, pods) };
  }
  A.modeRound = modeRound;
  A.register({
    id: "store-modes", world: "store", title: "Access & Reclaim", mode: "rounds", rounds: 6,
    blurb: "Who can mount what, and what happens to the data when claims go away.",
    how: "RWO is one <i>node</i> read-write, ROX many nodes read-only, RWX many nodes read-write, RWOP exactly one pod. Then reclaim policies, binding modes and PVC protection.",
    gen: modeRound,
    render(r, ui) {
      if (r.t === "fact") return A.UI.mc(ui.el, { prompt: `<p>${r.f.q}</p>`, options: r.options, correct: r.correct, explain: `<p>${r.f.why}</p>` }, ui.done);
      A.UI.prompt(ui.el, `<p>A PV with access mode <b>${r.mode}</b> (${SHORT[r.mode]}) is claimed by one PVC. These pods all use that PVC:</p><div class="yaml">${r.pods.map(p => `${p.name}  on ${p.node}  mount ${p.ro ? "readOnly: true" : "read-write"}`).join("\n")}</div><p>Can all of them run with the volume mounted as listed?</p>`);
      A.UI.mc(ui.el, { options: ["Yes", "No"], correct: r.ans ? 0 : 1, explain: `<p><b>${r.ans ? "Yes" : "No"}</b>. ${r.mode === "ReadWriteOnce" ? "RWO allows any number of pods, but all on <i>one node</i>." : r.mode === "ReadWriteOncePod" ? "RWOP allows a single pod." : r.mode === "ReadOnlyMany" ? "ROX allows many nodes, all mounting read-only." : "RWX allows read-write mounts from many nodes (NFS, CephFS, and similar)."} When RWO is used across nodes, block storage fails at attach time and the second pod sits in ContainerCreating with a Multi-Attach error. Some backends, such as NFS, don't enforce it, but the exam expects the rules above.</p>` }, ui.done);
    },
  });
})(typeof window !== "undefined" ? window : globalThis);
