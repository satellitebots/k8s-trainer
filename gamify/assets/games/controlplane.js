/* World: Control Plane Keep (architecture, install, lifecycle, RBAC) */
(function (root) {
  "use strict";
  const A = root.ARCADE, R = A.range, esc = s => A.esc(s);

  /* ---------- RBAC ---------- */
  const GROUP = { pods: "", "pods/log": "", "pods/exec": "", secrets: "", configmaps: "", nodes: "", deployments: "apps", "deployments/scale": "apps" };
  const CLUSTER_SCOPED = new Set(["nodes"]);
  const ruleMatch = (rule, verb, res) => (rule.apiGroups.includes("*") || rule.apiGroups.includes(GROUP[res])) && (rule.resources.includes("*") || rule.resources.includes(res)) && (rule.verbs.includes("*") || rule.verbs.includes(verb));
  const subjMatch = (s, who) => s.kind === "User" ? who.user === s.name : s.kind === "Group" ? (who.groups || []).includes(s.name) : who.sa && who.sa.ns === s.namespace && who.sa.name === s.name;
  A.rbacAllowed = (cfg, who, verb, res, ns) => {
    const why = [];
    for (const b of cfg.bindings) {
      if (!b.subjects.some(s => subjMatch(s, who))) continue;
      const role = b.roleRef.kind === "ClusterRole" ? cfg.roles.find(r => r.kind === "ClusterRole" && r.name === b.roleRef.name) : cfg.roles.find(r => r.kind === "Role" && r.name === b.roleRef.name && r.ns === b.ns);
      if (!role) { why.push(`${b.kind} ${b.name} points at ${b.roleRef.kind} ${b.roleRef.name}${b.kind === "RoleBinding" && b.roleRef.kind === "Role" ? " in " + b.ns : ""}, which doesn't exist`); continue; }
      if (b.kind === "RoleBinding" && (CLUSTER_SCOPED.has(res) || ns !== b.ns)) { why.push(`${b.kind} ${b.name} only grants inside namespace ${b.ns}`); continue; }
      if (role.rules.some(rule => ruleMatch(rule, verb, res))) return { ok: true, via: b.name, why };
      why.push(`${b.name} → ${role.name} has no rule for ${verb} ${res}`);
    }
    return { ok: false, why };
  };
  function rbacRound(rng) {
    for (;;) {
      const roles = [
        { kind: "Role", name: "pod-reader", ns: "dev", rules: [{ apiGroups: [""], resources: ["pods"], verbs: ["get", "list", "watch"] }] },
        { kind: "Role", name: "deployer", ns: "dev", rules: [{ apiGroups: ["apps"], resources: ["deployments"], verbs: ["get", "list", "create", "update", "patch"] }] },
        { kind: "ClusterRole", name: "secret-reader", rules: [{ apiGroups: [""], resources: ["secrets"], verbs: ["get", "list"] }] },
        { kind: "ClusterRole", name: "node-viewer", rules: [{ apiGroups: [""], resources: ["nodes"], verbs: ["get", "list"] }] },
        { kind: "ClusterRole", name: "log-reader", rules: [{ apiGroups: [""], resources: ["pods", "pods/log"], verbs: ["get"] }] },
      ];
      const subjects = [{ kind: "User", name: "jane" }, { kind: "Group", name: "ops" }, { kind: "ServiceAccount", name: "bot", namespace: "dev" }];
      const tpl = [
        () => ({ kind: "RoleBinding", name: "jane-pods", ns: "dev", roleRef: { kind: "Role", name: "pod-reader" }, subjects: [subjects[0]] }),
        () => ({ kind: "RoleBinding", name: "bot-deploy", ns: "dev", roleRef: { kind: "Role", name: "deployer" }, subjects: [subjects[2]] }),
        () => ({ kind: "RoleBinding", name: "jane-secrets", ns: rng.pick(["dev", "prod"]), roleRef: { kind: "ClusterRole", name: "secret-reader" }, subjects: [subjects[0]] }),
        () => ({ kind: "ClusterRoleBinding", name: "ops-nodes", roleRef: { kind: "ClusterRole", name: "node-viewer" }, subjects: [subjects[1]] }),
        () => ({ kind: "RoleBinding", name: "prod-pods", ns: "prod", roleRef: { kind: "Role", name: "pod-reader" }, subjects: [rng.pick(subjects)] }),
        () => ({ kind: "ClusterRoleBinding", name: "logs-all", roleRef: { kind: "ClusterRole", name: "log-reader" }, subjects: [rng.pick(subjects)] }),
        () => ({ kind: "RoleBinding", name: "node-in-dev", ns: "dev", roleRef: { kind: "ClusterRole", name: "node-viewer" }, subjects: [rng.pick(subjects)] }),
      ];
      const bindings = rng.sample(tpl, rng.int(3, 4)).map(f => f());
      const whoPick = rng.pick([{ user: "jane", groups: ["ops"] }, { user: "jane", groups: [] }, { user: "sam", groups: ["ops"] }, { sa: { ns: "dev", name: "bot" }, user: "system:serviceaccount:dev:bot", groups: ["system:serviceaccounts", "system:serviceaccounts:dev"] }]);
      const res = rng.pick(Object.keys(GROUP)), verb = rng.pick(["get", "list", "create", "delete", "watch", "patch"]), ns = CLUSTER_SCOPED.has(res) ? null : rng.pick(["dev", "prod"]);
      const cfg = { roles, bindings }; const out = A.rbacAllowed(cfg, whoPick, verb, res, ns);
      if (!out.ok && rng.chance(0.4)) continue; // aim for a mix
      return { cfg, who: whoPick, verb, res, ns, out };
    }
  }
  A.rbacRound = rbacRound;
  const rulesTxt = r => r.rules.map(x => `[${x.apiGroups.map(g => g === "" ? '""' : g).join(",")}] ${x.resources.join(",")}: ${x.verbs.join(",")}`).join("; ");
  A.register({
    id: "cp-rbac", world: "cp", title: "RBAC Judge", mode: "rounds", rounds: 8,
    blurb: "Be the authorizer. Given the Roles, ClusterRoles and bindings, does kubectl auth can-i say yes or no?",
    how: "RBAC only allows, and any one matching binding is enough. A RoleBinding grants only in its own namespace, even when it points at a ClusterRole, and never for cluster-scoped resources like nodes. Subresources such as pods/log are separate. Service accounts are <code>system:serviceaccount:&lt;ns&gt;:&lt;name&gt;</code>.",
    gen: rbacRound,
    render(r, ui) {
      const rl = r.cfg.roles.map(x => `${x.kind.padEnd(11)} ${(x.ns ? x.ns + "/" : "") + x.name}`.padEnd(32) + rulesTxt(x)).join("\n");
      const bl = r.cfg.bindings.map(b => `${b.kind.padEnd(18)} ${(b.ns ? b.ns + "/" : "") + b.name}`.padEnd(34) + ` → ${b.roleRef.kind} ${b.roleRef.name}   subjects: ${b.subjects.map(s => s.kind + " " + (s.namespace ? s.namespace + ":" : "") + s.name).join(", ")}`).join("\n");
      const as = r.who.sa ? "system:serviceaccount:dev:bot" : r.who.user; const groups = r.who.groups.filter(g => !g.startsWith("system:"));
      A.UI.prompt(ui.el, `<div class="yaml">${esc(rl)}</div><div class="yaml">${esc(bl)}</div><p><code>kubectl auth can-i ${r.verb} ${r.res}${r.ns ? " -n " + r.ns : ""} --as=${esc(as)}${groups.length ? " --as-group=" + groups.join(",") : ""}</code></p>`);
      A.UI.mc(ui.el, { options: ["yes", "no"], correct: r.out.ok ? 0 : 1, explain: `<p><b>${r.out.ok ? "yes" : "no"}</b>${r.out.ok ? `, via ${r.out.via}.` : "."} ${r.out.why.length ? r.out.why.map(esc).join(". ") + "." : r.out.ok ? "" : "No binding names this subject."}</p>` }, ui.done);
    },
  });

  /* ---------- runbook order ---------- */
  const RUNBOOKS = [
    { name: "Upgrade the first control-plane node with kubeadm (1.31 → 1.32)", steps: ["apt-mark unhold kubeadm; apt-get install kubeadm='1.32.x-*'; apt-mark hold kubeadm", "kubeadm upgrade plan", "kubeadm upgrade apply v1.32.x", "kubectl drain cp-1 --ignore-daemonsets", "apt-get install kubelet='1.32.x-*' kubectl='1.32.x-*' (unhold/hold around it)", "systemctl daemon-reload; systemctl restart kubelet", "kubectl uncordon cp-1"], why: "kubeadm itself first, then plan and apply on the control plane. Drain only before you touch the kubelet, then restart it and uncordon." },
    { name: "Upgrade a worker node with kubeadm", steps: ["Upgrade the kubeadm package on the worker", "kubeadm upgrade node", "kubectl drain w-1 --ignore-daemonsets (run from a control-plane node)", "Upgrade the kubelet and kubectl packages", "systemctl daemon-reload; systemctl restart kubelet", "kubectl uncordon w-1"], why: "Workers run kubeadm upgrade node (not apply), which updates the local kubelet config. Drain before the kubelet package changes." },
    { name: "Restore etcd from a snapshot (kubeadm, stacked etcd)", steps: ["etcdutl snapshot restore /opt/snap.db --data-dir /var/lib/etcd-restore", "Edit /etc/kubernetes/manifests/etcd.yaml: point the etcd-data hostPath at /var/lib/etcd-restore", "Wait for the etcd static pod (and the API server) to come back", "kubectl get pods -A to confirm the restored state"], why: "Restore into a new data dir, then repoint the static pod. The kubelet notices the manifest change and recreates etcd." },
    { name: "Give a new user certificate access", steps: ["openssl genrsa -out jane.key 2048", "openssl req -new -key jane.key -subj \"/CN=jane/O=dev\" -out jane.csr", "Create a CertificateSigningRequest (signerName kubernetes.io/kube-apiserver-client) with the base64 CSR", "kubectl certificate approve jane", "kubectl get csr jane -o jsonpath='{.status.certificate}' | base64 -d > jane.crt", "kubectl config set-credentials jane --client-key=jane.key --client-certificate=jane.crt --embed-certs", "kubectl config set-context jane --cluster=<cluster> --user=jane"], why: "Key → CSR → API object → approve → fetch the signed cert → kubeconfig. Bind RBAC whenever you like, since without it jane is authenticated but can do nothing." },
    { name: "Patch and reboot a worker safely", steps: ["kubectl drain w-2 --ignore-daemonsets --delete-emptydir-data", "Patch the OS and reboot the node", "Wait until kubectl get nodes shows w-2 Ready", "kubectl uncordon w-2"], why: "drain cordons and evicts (respecting PDBs). The node stays unschedulable after the reboot until you uncordon it." },
    { name: "Fix a node that went NotReady because the kubelet stopped", steps: ["ssh to the node; systemctl status kubelet", "journalctl -u kubelet --no-pager | tail -50 to find the error", "Fix the cause (bad flag or path in the kubelet config, swap on, wrong CA path)", "systemctl daemon-reload; systemctl restart kubelet (and systemctl enable kubelet)", "kubectl get nodes until it shows Ready"], why: "Status, then logs, then fix, then restart and verify. Enable it too, so it survives a reboot." },
  ];
  A.runbooks = RUNBOOKS;
  A.register({
    id: "cp-runbook", world: "cp", title: "Runbook Order", mode: "rounds", rounds: 4,
    blurb: "The steps are shuffled. Tap them in the order you'd run them on the exam: upgrades, etcd restore, new users, node maintenance.",
    how: "Tap the steps from first to last. A wrong tap costs accuracy and doesn't advance.",
    gen(rng, i, ctx) { if (!ctx.o) ctx.o = rng.shuffle(R(RUNBOOKS.length)); const b = RUNBOOKS[ctx.o[i % RUNBOOKS.length]]; return { b, order: rng.shuffle(R(b.steps.length)) }; },
    render(r, ui) {
      A.UI.prompt(ui.el, `<p><b>${esc(r.b.name)}</b>: tap the steps in order.</p>`);
      const done = document.createElement("ol"); done.className = "yaml"; done.style.whiteSpace = "normal"; done.style.paddingLeft = "28px"; ui.el.appendChild(done);
      const box = document.createElement("div"); box.className = "opts"; ui.el.appendChild(box); let k = 0, miss = 0;
      r.order.forEach(idx => { const b = document.createElement("button"); b.className = "opt"; b.innerHTML = `<span style="font-family:var(--mono);font-size:14px">${esc(r.b.steps[idx])}</span>`; b.onclick = () => {
        if (b.disabled) return;
        if (idx === k) { b.disabled = true; b.style.display = "none"; done.insertAdjacentHTML("beforeend", `<li>${esc(r.b.steps[idx])}</li>`); k++; if (k === r.b.steps.length) ui.done({ ok: miss === 0, score: Math.max(0, 1 - miss / r.b.steps.length), explain: `<p>${r.b.why}</p>` }); }
        else { miss++; b.classList.add("wrong"); setTimeout(() => b.classList.remove("wrong"), 500); }
      }; box.appendChild(b); });
    },
  });

  /* ---------- version skew ---------- */
  const SKEW = {
    kubelet: (api, v) => v <= api && v >= api - 3,
    "kube-proxy": (api, v) => v <= api && v >= api - 3,
    "kube-controller-manager": (api, v) => v <= api && v >= api - 1,
    "kube-scheduler": (api, v) => v <= api && v >= api - 1,
    kubectl: (api, v) => Math.abs(v - api) <= 1,
  };
  A.skewOk = (comp, api, v) => SKEW[comp](api, v);
  function skewRound(rng, i) {
    const api = rng.int(30, 34);
    if (i % 4 === 3) { const from = rng.int(27, 31), to = from + rng.int(2, 4); return { t: "hops", from, to, ans: to - from }; }
    const comp = rng.pick(Object.keys(SKEW)); const v = api + rng.int(-4, 1);
    return { t: "skew", comp, api, v, ans: A.skewOk(comp, api, v) };
  }
  A.skewRound = skewRound;
  A.register({
    id: "cp-skew", world: "cp", title: "Version Skew", mode: "rounds", rounds: 8,
    blurb: "Which component versions may run against which API server, and how many hops an upgrade takes.",
    how: "Nothing may be newer than kube-apiserver except kubectl (±1). kubelet and kube-proxy may be up to 3 minors older. The controller manager and scheduler may be at most 1 older. Upgrades go one minor version at a time.",
    gen: skewRound,
    render(r, ui) {
      if (r.t === "hops") return A.UI.num(ui.el, { prompt: `<p>The cluster runs v1.${r.from}. How many <code>kubeadm upgrade apply</code> runs does it take to reach v1.${r.to}?</p>`, answer: r.ans, explain: `<p><b>${r.ans}</b>: one per minor version (${A.range(r.ans).map(k => `1.${r.from + k}→1.${r.from + k + 1}`).join(", ")}). Minor versions can't be skipped, and the kubelets have to keep up within 3 minors.</p>` }, ui.done);
      A.UI.mc(ui.el, { prompt: `<p>kube-apiserver is at <b>v1.${r.api}</b>. Is <b>${r.comp} v1.${r.v}</b> supported?</p>`, options: ["Supported", "Not supported"], correct: r.ans ? 0 : 1,
        explain: `<p><b>${r.ans ? "Supported" : "Not supported"}</b>. ${r.comp === "kubectl" ? "kubectl may be one minor older or newer than the API server." : r.comp === "kubelet" || r.comp === "kube-proxy" ? `${r.comp} may be up to three minors older (1.${r.api - 3}–1.${r.api}) and never newer.` : `${r.comp} may be the same or one minor older (1.${r.api - 1}–1.${r.api}).`}</p>` }, ui.done);
    },
  });
})(typeof window !== "undefined" ? window : globalThis);
