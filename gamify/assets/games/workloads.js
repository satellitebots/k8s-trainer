/* World: Workload Works (workloads & scheduling) */
(function (root) {
  "use strict";
  const A = root.ARCADE, R = A.range, esc = s => A.esc(s);

  /* ---------- scheduler feasibility ---------- */
  const tolerates = (tols, t) => tols.some(o => (!o.effect || o.effect === t.effect) && (o.operator === "Exists" ? (!o.key || o.key === t.key) : (o.key === t.key && o.value === t.value)));
  A.schedFeasible = (pod, node) => {
    const why = [];
    if (node.unschedulable) why.push("cordoned");
    node.taints.filter(t => t.effect !== "PreferNoSchedule").forEach(t => { if (!tolerates(pod.tolerations, t)) why.push(`untolerated taint ${t.key}${t.value ? "=" + t.value : ""}:${t.effect}`); });
    Object.keys(pod.nodeSelector || {}).forEach(k => { if (node.labels[k] !== pod.nodeSelector[k]) why.push(`nodeSelector ${k}=${pod.nodeSelector[k]}`); });
    if (pod.affinity && !A.selMatch({ matchExpressions: pod.affinity }, node.labels)) why.push("required nodeAffinity");
    if (node.cpu - node.usedCpu < pod.cpu) why.push(`not enough CPU (${node.cpu - node.usedCpu}m free)`);
    if (node.mem - node.usedMem < pod.mem) why.push(`not enough memory (${node.mem - node.usedMem}Mi free)`);
    return why;
  };
  function schedRound(rng) {
    for (;;) {
      const nodes = [{ name: "cp-1", labels: { "node-role.kubernetes.io/control-plane": "true", zone: "a" }, taints: [{ key: "node-role.kubernetes.io/control-plane", value: "", effect: "NoSchedule" }] }];
      ["w-1", "w-2", "w-3", "w-4"].forEach(n => nodes.push({ name: n, labels: { zone: rng.pick(["a", "b"]), disktype: rng.pick(["ssd", "hdd"]) }, taints: [] }));
      nodes.forEach(n => { n.cpu = rng.pick([2000, 4000]); n.mem = rng.pick([4096, 8192]); n.usedCpu = rng.int(2, 18) * 100; n.usedMem = rng.int(4, 30) * 128; n.unschedulable = false; });
      const w = nodes.slice(1); rng.pick(w).taints.push({ key: "gpu", value: "true", effect: rng.pick(["NoSchedule", "NoExecute"]) });
      if (rng.chance(0.5)) rng.pick(w).taints.push({ key: "maintenance", value: "", effect: "PreferNoSchedule" });
      if (rng.chance(0.5)) rng.pick(w).unschedulable = true;
      if (rng.chance(0.5)) rng.pick(w).labels.gpu = "true";
      const pod = { cpu: rng.pick([250, 500, 1000, 1500]), mem: rng.pick([256, 512, 1024, 2048]), tolerations: [] };
      if (rng.chance(0.45)) pod.nodeSelector = { disktype: rng.pick(["ssd", "hdd"]) };
      else if (rng.chance(0.6)) pod.affinity = [rng.pick([{ key: "zone", operator: "In", values: [rng.pick(["a", "b"])] }, { key: "gpu", operator: "DoesNotExist" }, { key: "disktype", operator: "NotIn", values: ["hdd"] }, { key: "gpu", operator: "Exists" }])];
      if (rng.chance(0.5)) pod.tolerations.push(rng.pick([{ key: "gpu", operator: "Equal", value: "true", effect: "NoSchedule" }, { key: "gpu", operator: "Exists" }, { key: "node-role.kubernetes.io/control-plane", operator: "Exists", effect: "NoSchedule" }, { key: "gpu", operator: "Equal", value: "false", effect: "NoSchedule" }]));
      const fits = nodes.filter(n => !A.schedFeasible(pod, n).length).map(n => n.name);
      if (fits.length <= 3) return { nodes, pod, fits };
    }
  }
  A.schedRound = schedRound;
  const podYaml = p => {
    const L = ["<b>kind</b>: Pod", "<b>spec</b>:", "  containers:", "  - name: app", "    resources:", `      requests: {cpu: <i>${p.cpu}m</i>, memory: <i>${p.mem}Mi</i>}`];
    if (p.nodeSelector) L.push("  nodeSelector:", ...Object.keys(p.nodeSelector).map(k => `    ${k}: <i>${p.nodeSelector[k]}</i>`));
    if (p.affinity) L.push("  affinity:", "    nodeAffinity:", "      requiredDuringSchedulingIgnoredDuringExecution:", "        nodeSelectorTerms:", "        - matchExpressions:", ...p.affinity.map(e => `          - {key: ${e.key}, operator: <i>${e.operator}</i>${e.values ? ", values: [" + e.values.join(", ") + "]" : ""}}`));
    if (p.tolerations.length) L.push("  tolerations:", ...p.tolerations.map(t => `  - {key: ${t.key}, operator: ${t.operator}${t.value != null ? ", value: \"" + t.value + "\"" : ""}${t.effect ? ", effect: " + t.effect : ""}}`));
    return `<div class="yaml">${L.join("\n")}</div>`;
  };
  A.register({
    id: "work-sched", world: "work", title: "Scheduler Says", mode: "rounds", rounds: 5,
    blurb: "You are kube-scheduler's filter step. Tap every node the pod could land on: taints, tolerations, selectors, affinity, cordons and free resources.",
    how: "A node is out if it is cordoned, has a NoSchedule/NoExecute taint the pod doesn't tolerate, fails nodeSelector or required affinity, or lacks free CPU/memory for the <i>requests</i>. PreferNoSchedule never blocks. <b>NotIn</b> and <b>DoesNotExist</b> match nodes without the label.",
    gen: schedRound,
    render(r, ui) {
      A.UI.prompt(ui.el, `${podYaml(r.pod)}<p>Tap every node where this pod can be scheduled (possibly none), then submit.</p>`);
      const box = document.createElement("div"); box.className = "cols"; ui.el.appendChild(box); const sel = new Set();
      box.innerHTML = r.nodes.map((n, i) => `<button class="k8pod" data-i="${i}"><b>${n.name}${n.unschedulable ? " (SchedulingDisabled)" : ""}</b>${Object.keys(n.labels).map(k => `<span>${esc(k)}=${esc(n.labels[k])}</span>`).join("")}${n.taints.map(t => `<small>taint ${esc(t.key)}${t.value ? "=" + esc(t.value) : ""}:${t.effect}</small>`).join("")}<small>free: ${n.cpu - n.usedCpu}m CPU, ${n.mem - n.usedMem}Mi mem</small></button>`).join("");
      box.onclick = e => { const b = e.target.closest("button"); if (!b || b.disabled) return; const n = r.nodes[+b.dataset.i].name; sel.has(n) ? sel.delete(n) : sel.add(n); b.classList.toggle("sel"); };
      const go = A.UI.button(ui.el, "Submit", () => {
        if (go.disabled) return; go.disabled = true; let right = 0;
        box.querySelectorAll("button").forEach(b => { const n = r.nodes[+b.dataset.i].name, want = r.fits.includes(n); b.disabled = true; b.classList.remove("sel"); if (want === sel.has(n)) right++; if (want) b.classList.add("right"); else if (sel.has(n)) b.classList.add("wrong"); });
        ui.done({ ok: right === r.nodes.length, score: right / r.nodes.length, explain: `<p>${r.fits.length ? "Fits: " + r.fits.join(", ") + "." : "No node fits, so the pod stays <b>Pending</b> and <code>kubectl describe pod</code> shows a FailedScheduling event."}</p><ul>${r.nodes.filter(n => !r.fits.includes(n.name)).map(n => `<li>${n.name}: ${A.schedFeasible(r.pod, n).join(", ")}</li>`).join("")}</ul>` });
      }); go.style.marginTop = "10px";
    },
  });

  /* ---------- rollout, PDB, HPA math ---------- */
  const scaled = (v, total, up) => typeof v === "number" ? v : (up ? Math.ceil(total * parseInt(v) / 100) : Math.floor(total * parseInt(v) / 100));
  A.rollMath = { scaled };
  function rollRound(rng, i) {
    const t = ["deploy", "pdb", "hpa"][i % 3];
    if (t === "deploy") {
      for (;;) {
        const R0 = rng.int(3, 20), pv = () => rng.chance(0.5) ? rng.pick([0, 1, 2, 3]) : rng.pick(["10%", "25%", "30%", "50%"]);
        const ms = pv(), mu = pv(); const s = scaled(ms, R0, true), u = scaled(mu, R0, false); if (s === 0 && u === 0) continue;
        return { t, R0, ms, mu, s, u, maxPods: R0 + s, minAvail: R0 - u };
      }
    }
    if (t === "pdb") {
      const R0 = rng.int(3, 12), useMin = rng.chance(0.5), v = rng.chance(0.5) ? rng.int(1, R0 - 1) : rng.pick(["20%", "25%", "50%", "60%", "75%"]);
      const healthy = R0 - (rng.chance(0.3) ? 1 : 0);
      const minA = useMin ? scaled(v, R0, true) : R0 - scaled(v, R0, true);
      return { t, R0, useMin, v, healthy, ans: Math.max(0, healthy - minA), minA };
    }
    for (;;) {
      const cur = rng.int(2, 10), target = rng.pick([50, 60, 70, 80]), util = rng.int(20, 160), min = rng.int(1, 3), max = rng.int(8, 15);
      const ratio = util / target; let des = Math.abs(ratio - 1) <= 0.1 ? cur : Math.ceil(cur * ratio); const raw = des; des = Math.min(max, Math.max(min, des));
      if (cur < min || cur > max) continue;
      if (Math.abs(Math.abs(ratio - 1) - 0.1) < 1e-6) continue; // exactly on the tolerance edge: float noise decides, skip it
      return { t, cur, target, util, min, max, ratio, raw, ans: des };
    }
  }
  A.rollRound = rollRound;
  A.register({
    id: "work-roll", world: "work", title: "Rollout Math", mode: "rounds", rounds: 6,
    blurb: "maxSurge and maxUnavailable bounds, PodDisruptionBudget headroom, and HPA's replica formula, with the real rounding rules.",
    how: "Deployment: maxSurge % rounds <b>up</b>, maxUnavailable % rounds <b>down</b>. PDB percentages round <b>up</b>. HPA: desired = ceil(current × metric / target), no change within 10% of the target, then clamped to [min, max].",
    gen: rollRound,
    render(r, ui) {
      if (r.t === "deploy") return A.UI.fields(ui.el, { prompt: `<div class="yaml">replicas: <i>${r.R0}</i>\nstrategy:\n  type: RollingUpdate\n  rollingUpdate: {maxSurge: <i>${r.ms}</i>, maxUnavailable: <i>${r.mu}</i>}</div><p>During a rollout:</p>`,
        fields: [{ label: "most pods at once (old + new)", answer: r.maxPods }, { label: "fewest available pods", answer: r.minAvail }],
        explain: `<p>maxSurge ${r.ms} → ${r.s}${typeof r.ms === "string" ? " (rounded up)" : ""}, so up to ${r.R0} + ${r.s} = <b>${r.maxPods}</b> pods. maxUnavailable ${r.mu} → ${r.u}${typeof r.mu === "string" ? " (rounded down)" : ""}, so at least ${r.R0} − ${r.u} = <b>${r.minAvail}</b> stay available. Both can't be 0. The defaults are 25% / 25%.</p>` }, ui.done);
      if (r.t === "pdb") return A.UI.num(ui.el, { prompt: `<div class="yaml"><b>kind</b>: PodDisruptionBudget\nspec:\n  ${r.useMin ? "minAvailable" : "maxUnavailable"}: <i>${r.v}</i>\n  selector: {matchLabels: {app: web}}</div><p>The Deployment has ${r.R0} replicas and <b>${r.healthy}</b> of them are healthy right now. How many pods can <code>kubectl drain</code> evict right now?</p>`, answer: r.ans,
        explain: `<p>The required minimum is ${r.minA}${typeof r.v === "string" ? " (percentages round up)" : ""}${r.useMin ? "" : ` (= ${r.R0} − ${scaled(r.v, r.R0, true)})`}. Allowed disruptions = healthy − required = ${r.healthy} − ${r.minA} → <b>${r.ans}</b>. At 0, drain retries evictions until the budget frees up, which looks like a hang.</p>` }, ui.done);
      A.UI.num(ui.el, { prompt: `<div class="yaml"><b>kind</b>: HorizontalPodAutoscaler\nspec:\n  minReplicas: <i>${r.min}</i>\n  maxReplicas: <i>${r.max}</i>\n  metrics: [{resource: {name: cpu, target: {averageUtilization: <i>${r.target}</i>}}}]</div><p>There are ${r.cur} replicas, averaging <b>${r.util}%</b> CPU. What replica count will the HPA set?</p>`, answer: r.ans,
        explain: `<p>Ratio = ${r.util}/${r.target} = ${r.ratio.toFixed(3)}. ${Math.abs(r.ratio - 1) <= 0.1 ? "That is within the 10% tolerance, so there's no change." : `ceil(${r.cur} × ${r.ratio.toFixed(3)}) = ${r.raw}`}${r.raw !== r.ans ? `, then clamped to [${r.min}, ${r.max}]` : ""} → <b>${r.ans}</b>. Utilization is measured against the pod's CPU <i>request</i>, so pods without requests leave the HPA with nothing to compute.</p>` }, ui.done);
    },
  });

  /* ---------- QoS class ---------- */
  A.qosOf = cs => {
    const norm = cs.map(c => { const req = Object.assign({}, c.limits || {}, c.requests || {}); return { req, lim: c.limits || {} }; }); // requests default to limits
    if (norm.every(c => !Object.keys(c.req).length && !Object.keys(c.lim).length)) return "BestEffort";
    if (norm.every(c => ["cpu", "memory"].every(k => c.lim[k] != null && c.req[k] === c.lim[k]))) return "Guaranteed";
    return "Burstable";
  };
  function qosRound(rng) {
    const n = rng.int(1, 2); const val = { cpu: ["100m", "250m", "500m"], memory: ["128Mi", "256Mi", "512Mi"] };
    const style = rng.pick(["none", "equal", "limitsOnly", "mixed", "partial"]);
    const cs = R(n).map((_, k) => {
      const c = { name: k ? "sidecar" : "app" }; const pick = key => rng.pick(val[key]);
      if (style === "none") return c;
      if (style === "equal" || style === "limitsOnly") { const v = { cpu: pick("cpu"), memory: pick("memory") }; c.limits = v; if (style === "equal") c.requests = Object.assign({}, v); return c; }
      if (style === "partial") { if (k === 0) { const v = { cpu: pick("cpu"), memory: pick("memory") }; c.limits = v; c.requests = Object.assign({}, v); } return c; }
      c.requests = { cpu: pick("cpu"), memory: pick("memory") }; c.limits = { cpu: c.requests.cpu, memory: rng.pick(val.memory) }; return c;
    });
    return { cs, ans: A.qosOf(cs) };
  }
  A.qosRound = qosRound;
  A.register({
    id: "work-qos", world: "work", title: "QoS Classifier", mode: "rounds", rounds: 6,
    blurb: "Guaranteed, Burstable or BestEffort? It decides who the kubelet evicts first under memory pressure.",
    how: "Guaranteed: every container has CPU and memory limits, with requests equal to them (requests default to limits when left out). BestEffort: no requests or limits anywhere. Anything else is Burstable.",
    gen: qosRound,
    render(r, ui) {
      const y = r.cs.map(c => `- name: ${c.name}${c.requests || c.limits ? "\n  resources:" + (c.requests ? `\n    requests: {cpu: <i>${c.requests.cpu}</i>, memory: <i>${c.requests.memory}</i>}` : "") + (c.limits ? `\n    limits:   {cpu: <i>${c.limits.cpu}</i>, memory: <i>${c.limits.memory}</i>}` : "") : ""}`).join("\n");
      const opts = ["Guaranteed", "Burstable", "BestEffort"];
      A.UI.mc(ui.el, { prompt: `<div class="yaml">containers:\n${y}</div><p>What QoS class does this pod get?</p>`, options: opts, correct: opts.indexOf(r.ans),
        explain: `<p><b>${r.ans}</b>. ${r.ans === "Guaranteed" ? "Every container's requests equal its limits for both CPU and memory (when only limits are set, requests copy them)." : r.ans === "BestEffort" ? "There are no requests or limits at all, so it is evicted first." : "Some resources are set, but not equal requests and limits for CPU and memory in every container."} Check with <code>kubectl get pod -o jsonpath='{.status.qosClass}'</code>.</p>` }, ui.done);
    },
  });

  /* ---------- cron ---------- */
  const parseField = (f, lo, hi) => { const out = new Set(); f.split(",").forEach(part => { let [rng, step] = part.split("/"); step = step ? +step : 1; let a = lo, b = hi; if (rng !== "*") { const [x, y] = rng.split("-"); a = +x; b = y != null ? +y : (step > 1 ? hi : +x); } for (let v = a; v <= b; v += step) out.add(v); }); return out; };
  A.cronRuns = (expr, dow) => { const [mi, ho, dm, mo, dw] = expr.split(" "); const M = parseField(mi, 0, 59), H = parseField(ho, 0, 23), W = parseField(dw, 0, 6); if (!W.has(dow)) return 0; void dm; void mo; return M.size * H.size; };
  function cronRound(rng) {
    const mins = rng.pick(["0", "*/15", "*/10", "30", "0,30", "*/20", "5"]), hrs = rng.pick(["*", "9-17", "*/2", "0", "8-18/2", "6,18", "*/6"]), dows = rng.pick(["*", "1-5", "0,6", "1"]);
    const expr = `${mins} ${hrs} * * ${dows}`; const day = rng.pick([[1, "Monday"], [6, "Saturday"], [3, "Wednesday"]]);
    return { expr, day: day[1], ans: A.cronRuns(expr, day[0]) };
  }
  A.cronRound = cronRound;
  A.register({
    id: "work-cron", world: "work", title: "Cron Clock", mode: "rounds", rounds: 6,
    blurb: "Read CronJob schedules: how many Jobs does one fire on a given day?",
    how: "Fields: minute hour day-of-month month day-of-week (0 = Sunday). <code>*/n</code> means every n starting at the low end, <code>a-b/n</code> means every n from a to b, and commas list values.",
    gen: cronRound,
    render(r, ui) { A.UI.num(ui.el, { prompt: `<div class="yaml"><b>kind</b>: CronJob\nspec:\n  schedule: <i>"${r.expr}"</i></div><p>How many Jobs does it create on a <b>${r.day}</b>?</p>`, answer: r.ans, explain: `<p>Minutes × hours on matching days: <b>${r.ans}</b>${r.ans === 0 ? " (the day-of-week field excludes this day)" : ""}. A CronJob's schedule uses the controller manager's time zone unless you set <code>spec.timeZone</code>. Also think about <code>concurrencyPolicy</code> (Allow / Forbid / Replace) when Jobs run long.</p>` }, ui.done); },
  });
})(typeof window !== "undefined" ? window : globalThis);
