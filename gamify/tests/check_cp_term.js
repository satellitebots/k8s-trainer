module.exports = A => {
  const GROUP = { pods: "", "pods/log": "", "pods/exec": "", secrets: "", configmaps: "", nodes: "", deployments: "apps", "deployments/scale": "apps" };
  // expand bindings into a set of "scope|group|resource|verb" grants for the subject, then look the request up
  const grants = (cfg, who) => {
    const out = new Set(); const verbs = ["get", "list", "watch", "create", "update", "patch", "delete"];
    cfg.bindings.forEach(b => {
      const mine = b.subjects.some(s => (s.kind === "User" && s.name === who.user) || (s.kind === "Group" && who.groups.includes(s.name)) || (s.kind === "ServiceAccount" && who.sa && s.namespace === who.sa.ns && s.name === who.sa.name));
      if (!mine) return;
      const role = cfg.roles.find(r => r.kind === b.roleRef.kind && r.name === b.roleRef.name && (r.kind === "ClusterRole" || r.ns === b.ns)); if (!role) return;
      role.rules.forEach(rule => Object.keys(GROUP).forEach(res => verbs.forEach(v => {
        const g = GROUP[res]; if (!(rule.apiGroups.includes("*") || rule.apiGroups.includes(g))) return; if (!(rule.resources.includes("*") || rule.resources.includes(res))) return; if (!(rule.verbs.includes("*") || rule.verbs.includes(v))) return;
        if (b.kind === "ClusterRoleBinding") out.add("*|" + res + "|" + v); else if (res !== "nodes") out.add(b.ns + "|" + res + "|" + v);
      })));
    });
    return out;
  };
  const jp = { // independent accessors for each expression
    "{.items[*].metadata.name}": d => d.items.map(p => p.metadata.name),
    "{.items[0].metadata.name}": d => [d.items[0].metadata.name],
    "{.items[*].spec.nodeName}": d => d.items.map(p => p.spec.nodeName),
    "{.items[*].status.podIP}": d => d.items.map(p => p.status.podIP),
    "{.items[*].spec.containers[*].image}": d => d.items.flatMap(p => p.spec.containers.map(c => c.image)),
    "{.items[0].spec.containers[*].name}": d => d.items[0].spec.containers.map(c => c.name),
    "{.items[?(@.status.phase==\"Running\")].metadata.name}": d => d.items.filter(p => p.status.phase === "Running").map(p => p.metadata.name),
    "{.items[?(@.spec.nodeName==\"w-1\")].metadata.name}": d => d.items.filter(p => p.spec.nodeName === "w-1").map(p => p.metadata.name),
    "{.items[*].metadata.labels.app}": d => d.items.map(p => p.metadata.labels.app),
    "{.items[1].status.phase}": d => [d.items[1].status.phase],
    "{.items[2].spec.nodeName}": d => [d.items[2].spec.nodeName],
  };
  const mcOk = r => new Set(r.options).size === r.options.length && r.correct >= 0 ? null : "options";
  return {
    "cp-rbac": r => { const g = grants(r.cfg, r.who); const ok = g.has("*|" + r.res + "|" + r.verb) || (!!r.ns && g.has(r.ns + "|" + r.res + "|" + r.verb)); return ok === r.out.ok ? null : "rbac mismatch " + JSON.stringify([r.verb, r.res, r.ns, r.who.user]); },
    "cp-runbook": r => r.order.length === r.b.steps.length && new Set(r.order).size === r.order.length ? null : "order",
    "cp-skew": r => {
      if (r.t === "hops") return r.ans === r.to - r.from ? null : "hops";
      const d = r.v - r.api; const ok = { kubelet: d <= 0 && d >= -3, "kube-proxy": d <= 0 && d >= -3, "kube-controller-manager": d === 0 || d === -1, "kube-scheduler": d === 0 || d === -1, kubectl: d >= -1 && d <= 1 }[r.comp];
      return ok === r.ans ? null : "skew";
    },
    "term-cmd": r => mcOk(r) || (r.options[r.correct] !== r.c.ok ? "key" : r.c.bad.includes(r.c.ok) ? "bad equals ok" : null),
    "term-jsonpath": r => { for (let k = 0; k < 4; k++) { const f = jp[r.picks[k]]; if (!f) return "no accessor " + r.picks[k]; if (f(r.data).join(" ") !== r.outs[k]) return "jsonpath " + r.picks[k]; } return new Set(r.outs).size === 4 ? null : "dup outs"; },
  };
};
