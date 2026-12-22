/* World: Packet Port (Services & networking) */
(function (root) {
  "use strict";
  const A = root.ARCADE, R = A.range, esc = s => A.esc(s);

  /* ---------- label selectors (shared) ---------- */
  // sel: {matchLabels:{k:v}, matchExpressions:[{key, operator, values}]}; empty selector matches everything
  A.selMatch = (sel, labels) => {
    if (!sel) return false;
    const ml = sel.matchLabels || {}, me = sel.matchExpressions || [];
    if (!Object.keys(ml).every(k => labels[k] === ml[k])) return false;
    return me.every(e => {
      const has = Object.prototype.hasOwnProperty.call(labels, e.key);
      if (e.operator === "In") return has && e.values.includes(labels[e.key]);
      if (e.operator === "NotIn") return !has || !e.values.includes(labels[e.key]); // missing key counts as NotIn
      if (e.operator === "Exists") return has;
      if (e.operator === "DoesNotExist") return !has;
      return false;
    });
  };
  const selYaml = (sel, ind = "  ") => {
    const lines = []; const ml = sel.matchLabels || {}, me = sel.matchExpressions || [];
    if (!Object.keys(ml).length && !me.length) return " {}";
    if (Object.keys(ml).length) { lines.push(ind + "<b>matchLabels</b>:"); Object.keys(ml).forEach(k => lines.push(ind + "  " + esc(k) + ": <i>" + esc(ml[k]) + "</i>")); }
    if (me.length) { lines.push(ind + "<b>matchExpressions</b>:"); me.forEach(e => lines.push(ind + "  - {key: " + esc(e.key) + ", operator: <i>" + e.operator + "</i>" + (e.values ? ", values: [" + e.values.map(esc).join(", ") + "]" : "") + "}")); }
    return "\n" + lines.join("\n");
  };
  A.selYaml = selYaml;
  const podCard = (p, tag = "div", extra = "") => `<${tag} class="k8pod" ${extra}><b>${esc(p.name)}</b>${p.ns ? `<small>ns: ${esc(p.ns)}</small>` : ""}${Object.keys(p.labels).map(k => `<span>${esc(k)}=${esc(p.labels[k])}</span>`).join("")}${p.extra || ""}</${tag}>`;
  A.podCard = podCard;

  const APPS = ["web", "api", "db", "cache", "worker"], TIERS = ["frontend", "backend", "data"], ENVS = ["prod", "staging", "dev"];
  function randPods(rng, n) {
    const out = []; const used = new Set();
    while (out.length < n) {
      const app = rng.pick(APPS), labels = { app };
      if (rng.chance(0.75)) labels.env = rng.pick(ENVS);
      if (rng.chance(0.6)) labels.tier = rng.pick(TIERS);
      if (rng.chance(0.3)) labels.canary = "true";
      const key = JSON.stringify(labels); if (used.has(key)) continue; used.add(key);
      out.push({ name: app + "-" + "abcdefghjk"[out.length] + rng.int(1, 9), labels });
    }
    return out;
  }
  function selectorRound(rng) {
    for (;;) {
      const pods = randPods(rng, 7); const kind = rng.pick(["Service", "Deployment", "NetworkPolicy"]);
      const sel = {}; const anyPod = rng.pick(pods);
      if (rng.chance(0.8)) { sel.matchLabels = { app: anyPod.labels.app }; if (anyPod.labels.env && rng.chance(0.5)) sel.matchLabels.env = anyPod.labels.env; }
      if (kind !== "Service" && rng.chance(0.85)) {
        const op = rng.pick(["In", "NotIn", "Exists", "DoesNotExist"]); const key = rng.pick(["env", "tier", "canary"]);
        const e = { key, operator: op }; if (op === "In" || op === "NotIn") e.values = key === "env" ? rng.sample(ENVS, 2) : key === "tier" ? rng.sample(TIERS, 2) : ["true"];
        sel.matchExpressions = [e];
      }
      if (!sel.matchLabels && !sel.matchExpressions) continue;
      const hits = pods.filter(p => A.selMatch(sel, p.labels)).map(p => p.name);
      if (hits.length >= 1 && hits.length <= 5) return { kind, pods, sel, hits };
    }
  }
  A.register({
    id: "net-select", world: "net", title: "Selector Sniper", mode: "rounds", rounds: 6,
    blurb: "Tap every pod a Service, Deployment or NetworkPolicy selector picks up. Watch NotIn and DoesNotExist.",
    how: "matchLabels entries and matchExpressions are all ANDed. <b>NotIn</b> also matches pods that don't have the key at all. A Service selector only supports plain key=value labels.",
    gen: selectorRound,
    render(r, ui) {
      const field = r.kind === "Service" ? "spec.selector" : r.kind === "Deployment" ? "spec.selector" : "spec.podSelector";
      const y = r.kind === "Service" ? `<b>kind</b>: Service\n<b>${field}</b>:\n${Object.keys(r.sel.matchLabels).map(k => "  " + esc(k) + ": <i>" + esc(r.sel.matchLabels[k]) + "</i>").join("\n")}` : `<b>kind</b>: ${r.kind}\n<b>${field}</b>:${selYaml(r.sel)}`;
      A.UI.prompt(ui.el, `<p>Which pods does this select? Tap them all, then submit.</p><div class="yaml">${y}</div>`);
      const box = document.createElement("div"); box.className = "cols"; ui.el.appendChild(box); const sel = new Set();
      box.innerHTML = r.pods.map((p, i) => podCard(p, "button", `data-i="${i}"`)).join("");
      box.onclick = e => { const b = e.target.closest("button"); if (!b || b.disabled) return; const n = r.pods[+b.dataset.i].name; sel.has(n) ? sel.delete(n) : sel.add(n); b.classList.toggle("sel"); };
      const go = A.UI.button(ui.el, "Submit", () => {
        if (go.disabled) return; go.disabled = true; let hit = 0, miss = 0;
        box.querySelectorAll("button").forEach(b => { const n = r.pods[+b.dataset.i].name, want = r.hits.includes(n); b.disabled = true; b.classList.remove("sel"); if (want) { b.classList.add("right"); if (sel.has(n)) hit++; } else if (sel.has(n)) { miss++; b.classList.add("wrong"); } });
        ui.done({ ok: hit === r.hits.length && miss === 0, score: Math.max(0, (hit - miss) / r.hits.length), explain: `<p>It matches ${r.hits.join(", ")} (in green). Every matchLabels entry and every expression has to hold.${(r.sel.matchExpressions || []).some(e => e.operator === "NotIn") ? " NotIn also matched pods that have no such label at all, which catches a lot of people out." : ""}${(r.sel.matchExpressions || []).some(e => e.operator === "DoesNotExist") ? " DoesNotExist only matches pods that lack the key entirely." : ""}</p>` });
      }); go.style.marginTop = "10px";
    },
  });

  /* ---------- NetworkPolicy ---------- */
  // policy: {name, ns, podSelector, types:["Ingress"|"Egress"], ingress:[rule]|undefined, egress:[rule]|undefined}
  // rule: {peers:[{pod?:sel, ns?:sel}] | undefined (all), ports:[n] | undefined (all)}
  function peerMatch(peer, policyNs, pod, nsLabels) {
    if (peer.ns && !A.selMatch(peer.ns, nsLabels[pod.ns])) return false;
    if (!peer.ns && pod.ns !== policyNs) return false; // podSelector alone = same namespace as the policy
    if (peer.pod && !A.selMatch(peer.pod, pod.labels)) return false;
    return true;
  }
  const ruleOk = (rule, policyNs, peerPod, port, nsLabels) => (!rule.peers || rule.peers.some(p => peerMatch(p, policyNs, peerPod, nsLabels))) && (!rule.ports || rule.ports.includes(port));
  A.npAllowed = (world, src, dst, port) => {
    const { policies, nsLabels } = world;
    const egressPols = policies.filter(p => p.ns === src.ns && p.types.includes("Egress") && A.selMatch(p.podSelector, src.labels));
    const egressOk = !egressPols.length || egressPols.some(p => (p.egress || []).some(r => ruleOk(r, p.ns, dst, port, nsLabels)));
    const ingressPols = policies.filter(p => p.ns === dst.ns && p.types.includes("Ingress") && A.selMatch(p.podSelector, dst.labels));
    const ingressOk = !ingressPols.length || ingressPols.some(p => (p.ingress || []).some(r => ruleOk(r, p.ns, src, port, nsLabels)));
    return { ok: egressOk && ingressOk, egressOk, ingressOk, egressPols: egressPols.map(p => p.name), ingressPols: ingressPols.map(p => p.name) };
  };
  function npWorld(rng) {
    const nsLabels = { shop: { "kubernetes.io/metadata.name": "shop", team: "shop" }, tools: { "kubernetes.io/metadata.name": "tools", team: "ops" } };
    const pods = [
      { name: "web", ns: "shop", labels: { app: "web", tier: "frontend" }, port: 80 },
      { name: "api", ns: "shop", labels: { app: "api", tier: "backend" }, port: 8080 },
      { name: "db", ns: "shop", labels: { app: "db", tier: "data" }, port: 5432 },
      { name: "prom", ns: "tools", labels: { app: "prom" }, port: 9090 },
      { name: "debug", ns: "tools", labels: { app: "debug" }, port: 80 },
    ];
    const T = {
      denyIn: () => ({ name: "default-deny-ingress", ns: "shop", podSelector: {}, types: ["Ingress"], ingress: [] }),
      dbFromApi: () => ({ name: "db-from-api", ns: "shop", podSelector: { matchLabels: { app: "db" } }, types: ["Ingress"], ingress: [{ peers: [{ pod: { matchLabels: { app: "api" } } }], ports: [5432] }] }),
      apiFromWeb: () => ({ name: "api-from-web", ns: "shop", podSelector: { matchLabels: { app: "api" } }, types: ["Ingress"], ingress: [{ peers: [{ pod: { matchLabels: { tier: "frontend" } } }], ports: [8080] }] }),
      opsAnd: () => ({ name: "metrics-from-prom", ns: "shop", podSelector: { matchLabels: { tier: rng.pick(["backend", "data"]) } }, types: ["Ingress"], ingress: [{ peers: [{ ns: { matchLabels: { team: "ops" } }, pod: { matchLabels: { app: "prom" } } }] }] }),
      opsOr: () => ({ name: "from-ops-or-web", ns: "shop", podSelector: { matchLabels: { app: "api" } }, types: ["Ingress"], ingress: [{ peers: [{ ns: { matchLabels: { team: "ops" } } }, { pod: { matchLabels: { app: "web" } } }] }] }),
      webEgress: () => ({ name: "web-egress", ns: "shop", podSelector: { matchLabels: { app: "web" } }, types: ["Egress"], egress: [{ peers: [{ pod: { matchLabels: { app: "api" } } }], ports: [8080] }] }),
      toolsDenyEgress: () => ({ name: "tools-deny-egress", ns: "tools", podSelector: { matchLabels: { app: "debug" } }, types: ["Egress"], egress: [] }),
      allowAllIn: () => ({ name: "allow-all-to-web", ns: "shop", podSelector: { matchLabels: { app: "web" } }, types: ["Ingress"], ingress: [{}] }),
    };
    const keys = rng.sample(Object.keys(T), rng.int(2, 3));
    return { nsLabels, pods, policies: keys.map(k => T[k]()) };
  }
  A.npWorld = npWorld;
  const peerYaml = p => { const parts = []; if (p.ns) parts.push("namespaceSelector:" + selYaml(p.ns, "      ").replace(/^\n/, "\n")); if (p.pod) parts.push("podSelector:" + selYaml(p.pod, "      ")); return "    - " + parts.join("\n      "); };
  function policyYaml(p) {
    const L = [`<b>name</b>: ${esc(p.name)}`, `<b>namespace</b>: ${esc(p.ns)}`, `<b>podSelector</b>:${selYaml(p.podSelector)}`, `<b>policyTypes</b>: [${p.types.join(", ")}]`];
    [["ingress", "from"], ["egress", "to"]].forEach(([k, peerKey]) => {
      if (!p[k]) return; if (!p[k].length) { L.push(`<b>${k}</b>: []`); return; }
      L.push(`<b>${k}</b>:`); p[k].forEach(r => { if (!r.peers && !r.ports) { L.push("  - {}"); return; } let first = true; const pre = () => { const s = first ? "  - " : "    "; first = false; return s; }; if (r.peers) { L.push(pre() + peerKey + ":"); r.peers.forEach(pe => L.push(peerYaml(pe))); } if (r.ports) L.push(pre() + "ports: [" + r.ports.map(n => "{port: " + n + "}").join(", ") + "]"); });
    });
    return `<div class="yaml">${L.join("\n")}</div>`;
  }
  A.register({
    id: "net-policy", world: "net", title: "Policy Firewall", mode: "rounds", rounds: 6,
    blurb: "Read real NetworkPolicies and decide what traffic gets through: AND vs OR peers, default deny, and egress.",
    how: "A pod is isolated for a direction only if some policy selects it for that direction. Then only the listed rules allow traffic, and all matching policies are ORed. Traffic needs egress allowed at the source <i>and</i> ingress allowed at the destination. namespaceSelector plus podSelector in one list item means AND; as two items they mean OR.",
    gen(rng, i) {
      for (;;) {
        const w = npWorld(rng);
        if (i % 2 === 0) { const src = rng.pick(w.pods), dst = rng.pick(w.pods.filter(p => p !== src)); const port = rng.chance(0.75) ? dst.port : rng.pick([80, 8080, 5432, 9090].filter(x => x !== dst.port)); const res = A.npAllowed(w, src, dst, port); return Object.assign(w, { t: "pair", src, dst, port, res }); }
        const dst = rng.pick(w.pods); const srcs = w.pods.filter(p => p !== dst && A.npAllowed(w, p, dst, dst.port).ok).map(p => p.name);
        if (srcs.length === w.pods.length - 1 && rng.chance(0.7)) continue;
        return Object.assign(w, { t: "set", dst, srcs });
      }
    },
    render(r, ui) {
      const podsRow = `<div class="cols">${r.pods.map(p => podCard(Object.assign({}, p, { extra: `<small>listens on ${p.port}</small>` }))).join("")}</div>`;
      const pol = `<div class="cols">${r.policies.map(policyYaml).join("")}</div>`;
      const nsInfo = `<p class="muted small">Namespace labels: shop has team=shop, tools has team=ops (and each has kubernetes.io/metadata.name).</p>`;
      if (r.t === "pair") {
        const why = `<p>${r.res.ok ? "<b>Allowed.</b>" : "<b>Blocked.</b>"} Egress from ${r.src.name}: ${r.res.egressPols.length ? `isolated by ${r.res.egressPols.join(", ")}, ${r.res.egressOk ? "and a rule allows it" : "and no rule allows it"}` : "not isolated, so allowed"}. Ingress to ${r.dst.name}: ${r.res.ingressPols.length ? `isolated by ${r.res.ingressPols.join(", ")}, ${r.res.ingressOk ? "and a rule allows it" : "and no rule allows it"}` : "not isolated, so allowed"}.</p>`;
        A.UI.prompt(ui.el, `${podsRow}${nsInfo}${pol}<p>Can <b>${r.src.name}</b> (${r.src.ns}) open a connection to <b>${r.dst.name}</b> (${r.dst.ns}) on port <b>${r.port}</b>?</p>`);
        return A.UI.mc(ui.el, { options: ["Allowed", "Blocked"], correct: r.res.ok ? 0 : 1, explain: why }, ui.done);
      }
      A.UI.prompt(ui.el, `${pol}${nsInfo}<p>Tap every pod that can connect to <b>${r.dst.name}</b> on its port ${r.dst.port}.</p>`);
      const box = document.createElement("div"); box.className = "cols"; ui.el.appendChild(box); const sel = new Set();
      const others = r.pods.filter(p => p !== r.dst); box.innerHTML = others.map((p, i) => podCard(p, "button", `data-i="${i}"`)).join("");
      box.onclick = e => { const b = e.target.closest("button"); if (!b || b.disabled) return; const n = others[+b.dataset.i].name; sel.has(n) ? sel.delete(n) : sel.add(n); b.classList.toggle("sel"); };
      const go = A.UI.button(ui.el, "Submit", () => {
        if (go.disabled) return; go.disabled = true; let right = 0;
        box.querySelectorAll("button").forEach(b => { const n = others[+b.dataset.i].name, want = r.srcs.includes(n); b.disabled = true; b.classList.remove("sel"); if (want === sel.has(n)) right++; b.classList.add(want ? "right" : sel.has(n) ? "wrong" : "x"); });
        ui.done({ ok: right === others.length, score: right / others.length, explain: `<p>${r.srcs.length ? `Allowed sources: ${r.srcs.join(", ")} (in green).` : "Nothing can reach it."} Check each source's egress first, then ${r.dst.name}'s ingress.</p>` });
      }); go.style.marginTop = "10px";
    },
  });

  /* ---------- DNS ---------- */
  A.dnsResolve = (q, clientNs, records) => {
    const tries = q.endsWith(".") ? [q.slice(0, -1)] : (q.split(".").length - 1 < 5 ? [`${q}.${clientNs}.svc.cluster.local`, `${q}.svc.cluster.local`, `${q}.cluster.local`, q] : [q]);
    for (const t of tries) if (records[t]) return { name: t, ips: records[t], tries };
    return { name: null, ips: null, tries };
  };
  function dnsRound(rng) {
    for (;;) {
      const nss = ["shop", "tools", "auth"]; const client = rng.pick(nss); const svcs = []; const records = {};
      const usedIp = new Set(); const ip = () => { let x; do { x = `10.43.${rng.int(0, 255)}.${rng.int(2, 254)}`; } while (usedIp.has(x)); usedIp.add(x); return x; };
      ["api", "web", "db"].forEach(name => rng.sample(nss, rng.int(1, 2)).forEach(ns => svcs.push({ name, ns, ip: ip() })));
      svcs.push({ name: "db-hs", ns: "shop", headless: true, pods: ["db-0", "db-1", "db-2"].map((p, k) => ({ p, ip: `10.42.${k + 1}.${rng.int(2, 250)}` })) });
      svcs.forEach(s => { const f = `${s.name}.${s.ns}.svc.cluster.local`; if (s.headless) { records[f] = s.pods.map(x => x.ip); s.pods.forEach(x => records[`${x.p}.${s.name}.${s.ns}.svc.cluster.local`] = [x.ip]); } else records[f] = [s.ip]; });
      const target = rng.pick(svcs.filter(s => !s.headless)); const forms = [target.name, `${target.name}.${target.ns}`, `${target.name}.${target.ns}.svc`, `${target.name}.${target.ns}.svc.cluster.local`, `${target.name}.${rng.pick(nss)}`, "db-1.db-hs.shop", "db-hs.shop", `${target.name}.svc.cluster.local`];
      const q = rng.pick(forms); const res = A.dnsResolve(q, client, records);
      const cands = [...new Set(svcs.filter(s => !s.headless).map(s => s.ip).concat(svcs[svcs.length - 1].pods.map(x => x.ip)))];
      const ans = res.ips ? (res.ips.length > 1 ? "multi" : res.ips[0]) : "NXDOMAIN";
      if (ans === "multi") { const opts = rng.shuffle(["The 3 pod IPs of db-0..db-2", "One ClusterIP", "NXDOMAIN", "Only db-0's IP"]); return { client, svcs, q, res, options: opts, correct: opts.indexOf("The 3 pod IPs of db-0..db-2") }; }
      const distract = rng.sample(cands.filter(c => c !== ans), 2); const opts = rng.shuffle([ans, ...distract, ...(ans === "NXDOMAIN" ? [rng.pick(cands.filter(c => !distract.includes(c)))] : ["NXDOMAIN"])]);
      if (new Set(opts).size !== 4) continue;
      return { client, svcs, q, res, options: opts, correct: opts.indexOf(ans) };
    }
  }
  A.dnsRound = dnsRound;
  A.register({
    id: "net-dns", world: "net", title: "DNS Detective", mode: "rounds", rounds: 6,
    blurb: "A pod looks up a name. Follow the search path and say what comes back, including headless and StatefulSet records.",
    how: "Pods use the search list <code>&lt;ns&gt;.svc.cluster.local svc.cluster.local cluster.local</code> with ndots:5, so short names are tried with each suffix in order. A headless Service returns the pod IPs, and StatefulSet pods get <code>pod.svc.ns.svc.cluster.local</code>.",
    gen: dnsRound,
    render(r, ui) {
      const table = `<div class="yaml">${r.svcs.map(s => `${esc(s.ns.padEnd(6))} svc/${esc(s.name.padEnd(7))} ${s.headless ? "ClusterIP: None  → " + s.pods.map(x => x.p + " " + x.ip).join(", ") : "ClusterIP: " + s.ip}`).join("\n")}</div>`;
      A.UI.prompt(ui.el, `${table}<p>A pod in namespace <b>${r.client}</b> runs <code>nslookup ${esc(r.q)}</code>. What does it get?</p>`);
      A.UI.mc(ui.el, { options: r.options, correct: r.correct, explain: `<p>Names tried in order: ${r.res.tries.map(t => `<code>${esc(t)}</code>`).join(" → ")}. ${r.res.name ? `<code>${esc(r.res.name)}</code> exists and returns ${r.res.ips.join(", ")}.` : "None of them exist: NXDOMAIN."} A short name only finds Services in the pod's own namespace. Use <code>svc.ns</code> to cross namespaces.</p>` }, ui.done);
    },
  });

  /* ---------- Service ports and endpoints ---------- */
  function portRound(rng, i) {
    const t = ["target", "node", "eps"][i % 3];
    const cport = rng.pick([8080, 3000, 9000, 5000]), named = rng.chance(0.5), pname = rng.pick(["http", "web", "app"]);
    const svcPort = rng.pick([80, 8080, 443]), nodePort = rng.int(30000, 32767);
    const svc = { name: "shop-api", port: svcPort, targetPort: named ? pname : cport, nodePort, type: "NodePort", selector: { app: "api" } };
    const container = { ports: [{ name: pname, containerPort: cport }, { name: "metrics", containerPort: 9100 }] };
    if (t === "target") return { t, svc, container, ans: cport };
    if (t === "node") return { t, svc, container, ans: nodePort };
    const pods = R(6).map(k => ({ name: "pod-" + k, labels: rng.chance(0.75) ? { app: "api" } : { app: rng.pick(["api-v2", "web"]) }, ready: rng.chance(0.7), ns: rng.chance(0.85) ? "shop" : "tools" }));
    const ans = pods.filter(p => p.ns === "shop" && A.selMatch({ matchLabels: svc.selector }, p.labels) && p.ready).length;
    return { t, svc, container, pods, ans };
  }
  A.portRound = portRound;
  A.register({
    id: "net-ports", world: "net", title: "Port Mapper", mode: "rounds", rounds: 6,
    blurb: "port vs targetPort vs nodePort vs containerPort, named ports, and which pods actually become endpoints.",
    how: "Clients hit <b>port</b> on the ClusterIP. Traffic goes to <b>targetPort</b> on the pod, and a name there is looked up in the container's ports. <b>nodePort</b> opens the Service on every node. Only <i>Ready</i> pods in the Service's namespace that match its selector become endpoints.",
    gen: portRound,
    render(r, ui) {
      const s = r.svc; const y = `<div class="yaml"><b>kind</b>: Service   <b>namespace</b>: shop\n<b>spec</b>:\n  type: ${s.type}\n  selector: {app: api}\n  ports:\n  - port: <i>${s.port}</i>\n    targetPort: <i>${s.targetPort}</i>\n    nodePort: <i>${s.nodePort}</i></div><div class="yaml"><b>pod template</b> containers[0].ports:\n${r.container.ports.map(p => `  - name: ${p.name}\n    containerPort: ${p.containerPort}`).join("\n")}</div>`;
      if (r.t === "target") return A.UI.num(ui.el, { prompt: `${y}<p>A pod runs <code>curl shop-api.shop:${s.port}</code>. On which container port does the request arrive?</p>`, answer: r.ans, explain: `<p>Port ${s.port} on the ClusterIP forwards to targetPort ${s.targetPort}${typeof s.targetPort === "string" ? `, which is the named container port ${s.targetPort} = <b>${r.ans}</b>` : ` = <b>${r.ans}</b>`}. Named targetPorts let pods change their port number without editing the Service.</p>` }, ui.done);
      if (r.t === "node") return A.UI.num(ui.el, { prompt: `${y}<p>From outside the cluster, which port on a node's IP reaches this Service?</p>`, answer: r.ans, explain: `<p>The nodePort, <b>${r.ans}</b>, is open on every node (default range 30000–32767). ${s.port} only exists on the ClusterIP inside the cluster.</p>` }, ui.done);
      A.UI.num(ui.el, { prompt: `${y}<div class="cols">${r.pods.map(p => podCard(Object.assign({}, p, { extra: `<small>${p.ready ? "Ready" : "NOT ready"}</small>` }))).join("")}</div><p>How many endpoints does <code>shop-api</code> have?</p>`, answer: r.ans, explain: `<p><b>${r.ans}</b>: pods in namespace shop with exactly app=api that are Ready. Pods that aren't Ready stay in the EndpointSlice marked not-ready and get no traffic. <code>kubectl get endpointslices -l kubernetes.io/service-name=shop-api</code> shows them.</p>` }, ui.done);
    },
  });

  /* ---------- CIDR ---------- */
  const ip2n = s => s.split(".").reduce((a, x) => a * 256 + +x, 0), n2ip = n => [24, 16, 8, 0].map(b => Math.floor(n / Math.pow(2, b)) % 256).join(".");
  A.inCidr = (ip, cidr) => { const [base, len] = cidr.split("/"); const size = Math.pow(2, 32 - +len); const b = ip2n(base); return Math.floor(ip2n(ip) / size) === Math.floor(b / size); };
  A.ip2n = ip2n; A.n2ip = n2ip;
  function cidrRound(rng, i) {
    const t = ["nodes", "which", "size", "contains"][i % 4];
    if (t === "nodes") { const pre = rng.pick([14, 16, 16, 18]), mask = rng.pick([22, 24, 24, 26]); return { t, pre, mask, ans: Math.pow(2, mask - pre) }; }
    if (t === "size") { const len = rng.int(20, 28); return { t, len, ans: Math.pow(2, 32 - len) }; }
    if (t === "which") { const nodes = rng.sample(R(40), 4).map((k, j) => ({ name: "node-" + (j + 1), cidr: `10.42.${k}.0/24` })); const pick = rng.pick(nodes); const ip = pick.cidr.replace(".0/24", "." + rng.int(2, 254)); return { t, nodes, ip, ans: pick.name }; }
    const cidr = rng.pick(["10.43.0.0/16", "10.96.0.0/12", "172.20.0.0/14", "10.0.0.0/20"]); const [b, len] = cidr.split("/"); const size = Math.pow(2, 32 - +len);
    const inside = rng.chance(0.5); const n = inside ? ip2n(b) + rng.int(1, size - 2) : ip2n(b) + size + rng.int(0, 4000);
    return { t, cidr, ip: n2ip(n), ans: A.inCidr(n2ip(n), cidr) };
  }
  A.cidrRound = cidrRound;
  A.register({
    id: "net-cidr", world: "net", title: "CIDR Calculator", mode: "rounds", rounds: 8,
    blurb: "Pod and Service CIDRs, per-node ranges, and whether an IP falls inside a range. RKE2 defaults: pods 10.42.0.0/16, Services 10.43.0.0/16.",
    how: "A /n block has 2<sup>32−n</sup> addresses. Splitting a /p cluster range into /m node ranges gives 2<sup>m−p</sup> nodes.",
    gen: cidrRound,
    render(r, ui) {
      if (r.t === "nodes") return A.UI.num(ui.el, { prompt: `<p>cluster-cidr is a <b>/${r.pre}</b> and node-cidr-mask-size is <b>${r.mask}</b>. How many nodes can get a pod range?</p>`, answer: r.ans, explain: `<p>2<sup>${r.mask} − ${r.pre}</sup> = <b>${r.ans}</b>. When the ranges run out, new nodes get no podCIDR and their pods can't start networking.</p>` }, ui.done);
      if (r.t === "size") return A.UI.num(ui.el, { prompt: `<p>How many IP addresses are in a <b>/${r.len}</b>?</p>`, answer: r.ans, explain: `<p>2<sup>32 − ${r.len}</sup> = <b>${r.ans}</b>.</p>` }, ui.done);
      if (r.t === "which") { const opts = r.nodes.map(n => `${n.name} (${n.cidr})`); return A.UI.mc(ui.el, { prompt: `<p>Which node hosts the pod with IP <b>${r.ip}</b>? (host-local IPAM, one /24 per node)</p>`, options: opts, correct: r.nodes.findIndex(n => n.name === r.ans), explain: `<p>${r.ip} sits in ${r.nodes.find(n => n.name === r.ans).cidr}. <code>kubectl get nodes -o custom-columns=N:.metadata.name,CIDR:.spec.podCIDR</code> shows the mapping. With Cilium cluster-pool IPAM, look at <code>kubectl get ciliumnodes</code> instead.</p>` }, ui.done); }
      A.UI.mc(ui.el, { prompt: `<p>Is <b>${r.ip}</b> inside <b>${r.cidr}</b>?</p>`, options: ["Yes", "No"], correct: r.ans ? 0 : 1, explain: `<p>${r.cidr} spans ${r.cidr.split("/")[0]} to ${n2ip(ip2n(r.cidr.split("/")[0]) + Math.pow(2, 32 - +r.cidr.split("/")[1]) - 1)}, so <b>${r.ans ? "yes" : "no"}</b>.</p>` }, ui.done);
    },
  });
})(typeof window !== "undefined" ? window : globalThis);
