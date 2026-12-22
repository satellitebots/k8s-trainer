/* World: Terminal Range (kubectl & exam ops) */
(function (root) {
  "use strict";
  const A = root.ARCADE, R = A.range, esc = s => A.esc(s);

  // each template: (params) => {task, ok, bad[3], why}. k = kubectl alias, as on the exam.
  const CMDS = [
    p => ({ task: `Create a Deployment <b>${p.app}</b> with image ${p.img} and ${p.n} replicas.`, ok: `k create deploy ${p.app} --image=${p.img} --replicas=${p.n}`, bad: [`k create deploy ${p.app} --image=${p.img} --replica=${p.n}`, `k run ${p.app} --image=${p.img} --replicas=${p.n}`, `k create deployment ${p.app} ${p.img} --replicas=${p.n}`], why: "kubectl run makes a single Pod and has no --replicas. The image must be passed with --image." }),
    p => ({ task: `Expose Deployment <b>${p.app}</b>: Service port ${p.sp}, container port ${p.cp}.`, ok: `k expose deploy ${p.app} --port=${p.sp} --target-port=${p.cp}`, bad: [`k expose deploy ${p.app} --port=${p.cp} --target-port=${p.sp}`, `k expose deploy ${p.app} --port=${p.sp} --targetPort=${p.cp}`, `k create svc ${p.app} --port=${p.sp}:${p.cp}`], why: "--port is the Service port and --target-port is the container port. Flags are kebab-case." }),
    p => ({ task: `Start a throwaway pod that runs <code>wget -qO- http://${p.app}</code> once and is deleted after.`, ok: `k run tmp --rm -it --restart=Never --image=busybox:1.36 -- wget -qO- http://${p.app}`, bad: [`k run tmp --rm --restart=Never --image=busybox:1.36 -- wget -qO- http://${p.app}`, `k run tmp --rm -it --image=busybox:1.36 wget -qO- http://${p.app} --restart=Never`, `k exec tmp --rm -it --image=busybox:1.36 -- wget -qO- http://${p.app}`], why: "--rm needs an attached session (-it). Everything after <code>--</code> is the container command, so flags placed after the command go to wget, not to kubectl." }),
    p => ({ task: `Write a Deployment manifest for <b>${p.app}</b> to a file without creating anything.`, ok: `k create deploy ${p.app} --image=${p.img} --dry-run=client -o yaml > ${p.app}.yaml`, bad: [`k create deploy ${p.app} --image=${p.img} -o yaml > ${p.app}.yaml`, `k get deploy ${p.app} -o yaml > ${p.app}.yaml`, `k create deploy ${p.app} --image=${p.img} --output-file=${p.app}.yaml`], why: "Without --dry-run=client the object is created. get only works on objects that already exist." }),
    p => ({ task: `Scale Deployment <b>${p.app}</b> to ${p.n} replicas.`, ok: `k scale deploy ${p.app} --replicas=${p.n}`, bad: [`k scale deploy ${p.app} ${p.n}`, `k autoscale deploy ${p.app} --max=${p.n}`, `k set replicas deploy/${p.app} ${p.n}`], why: "scale takes --replicas. autoscale creates an HPA, which is a different thing." }),
    p => ({ task: `Change the image of container <b>nginx</b> in Deployment ${p.app} to ${p.img2}.`, ok: `k set image deploy/${p.app} nginx=${p.img2}`, bad: [`k set image deploy/${p.app} ${p.img2}`, `k set image deploy/${p.app} --image=${p.img2}`, `k rollout image deploy/${p.app} nginx=${p.img2}`], why: "set image takes container=image pairs." }),
    p => ({ task: `Roll Deployment ${p.app} back to revision ${p.n}.`, ok: `k rollout undo deploy/${p.app} --to-revision=${p.n}`, bad: [`k rollout undo deploy/${p.app} --revision=${p.n}`, `k rollback deploy/${p.app} ${p.n}`, `k rollout history deploy/${p.app} --undo=${p.n}`], why: "Check <code>k rollout history</code> first, then undo with --to-revision." }),
    p => ({ task: `Drain node <b>${p.node}</b>, which runs DaemonSet pods and pods using emptyDir.`, ok: `k drain ${p.node} --ignore-daemonsets --delete-emptydir-data`, bad: [`k drain ${p.node} --ignore-daemonset --delete-emptydir-data`, `k cordon ${p.node} --evict`, `k drain ${p.node} --force-daemonsets`], why: "DaemonSet pods can't be evicted (they'd come straight back), and emptyDir data is lost, so drain makes you say both explicitly." }),
    p => ({ task: `In namespace <b>${p.ns}</b>, create Role <b>pod-reader</b> allowing get, list and watch on pods.`, ok: `k create role pod-reader --verb=get,list,watch --resource=pods -n ${p.ns}`, bad: [`k create role pod-reader --verbs=get,list,watch --resource=pods -n ${p.ns}`, `k create clusterrole pod-reader --verb=get,list,watch --resource=pods -n ${p.ns}`, `k create role pod-reader --verb=get --verb=list --verb=watch --resources=pods -n ${p.ns}`], why: "The flags are --verb and --resource, both singular. A ClusterRole isn't a Role, even with -n." }),
    p => ({ task: `Bind Role pod-reader to ServiceAccount <b>bot</b> in namespace ${p.ns}.`, ok: `k create rolebinding bot-read --role=pod-reader --serviceaccount=${p.ns}:bot -n ${p.ns}`, bad: [`k create rolebinding bot-read --role=pod-reader --serviceaccount=bot -n ${p.ns}`, `k create rolebinding bot-read --role=pod-reader --user=${p.ns}:bot -n ${p.ns}`, `k create rolebinding bot-read --clusterrole=pod-reader --serviceaccount=${p.ns}:bot -n ${p.ns}`], why: "--serviceaccount takes namespace:name. pod-reader is a Role, so use --role, not --clusterrole." }),
    p => ({ task: `Check whether ServiceAccount bot in ${p.ns} may list pods there.`, ok: `k auth can-i list pods -n ${p.ns} --as=system:serviceaccount:${p.ns}:bot`, bad: [`k auth can-i list pods -n ${p.ns} --as=bot`, `k auth can-i list pods -n ${p.ns} --as=serviceaccount:${p.ns}:bot`, `k can-i list pods -n ${p.ns} --as=system:serviceaccount:${p.ns}:bot`], why: "Service accounts authenticate as system:serviceaccount:&lt;ns&gt;:&lt;name&gt;." }),
    p => ({ task: `Back up etcd on a kubeadm control-plane node to /opt/snap.db.`, ok: `ETCDCTL_API=3 etcdctl --endpoints=https://127.0.0.1:2379 --cacert=/etc/kubernetes/pki/etcd/ca.crt --cert=/etc/kubernetes/pki/etcd/server.crt --key=/etc/kubernetes/pki/etcd/server.key snapshot save /opt/snap.db`, bad: [`ETCDCTL_API=3 etcdctl --endpoints=https://127.0.0.1:2379 --cert=/etc/kubernetes/pki/etcd/server.crt --key=/etc/kubernetes/pki/etcd/server.key snapshot save /opt/snap.db`, `ETCDCTL_API=3 etcdctl --endpoints=https://127.0.0.1:2379 --cacert=/etc/kubernetes/pki/etcd/ca.crt --cert=/etc/kubernetes/pki/etcd/server.crt --key=/etc/kubernetes/pki/etcd/server.key snapshot backup /opt/snap.db`, `ETCDCTL_API=3 etcdctl --endpoints=https://127.0.0.1:2379 --ca-file=/etc/kubernetes/pki/etcd/ca.crt --cert=/etc/kubernetes/pki/etcd/server.crt --key=/etc/kubernetes/pki/etcd/server.key snapshot save /opt/snap.db`], why: "etcdctl needs all three TLS files (--cacert, --cert, --key), and the subcommand is snapshot save. Copy the paths from the etcd static pod manifest. On RKE2 use <code>rke2 etcd-snapshot save</code>." }),
    p => ({ task: `Show pods in every namespace sorted by memory use.`, ok: `k top pod -A --sort-by=memory`, bad: [`k top pod -A --sort=memory`, `k get pods -A --sort-by=memory`, `k top pod -A --sort-by=mem`], why: "top needs metrics-server. --sort-by accepts cpu or memory." }),
    p => ({ task: `Label node ${p.node} with disktype=ssd.`, ok: `k label node ${p.node} disktype=ssd`, bad: [`k label node ${p.node} disktype:ssd`, `k annotate node ${p.node} disktype=ssd`, `k label ${p.node} disktype=ssd`], why: "Labels are key=value, and you have to name the resource type. Annotations can't be used by selectors." }),
    p => ({ task: `Remove taint gpu=true:NoSchedule from node ${p.node}.`, ok: `k taint node ${p.node} gpu=true:NoSchedule-`, bad: [`k taint node ${p.node} gpu=true:NoSchedule --remove`, `k untaint node ${p.node} gpu`, `k taint node ${p.node} -gpu=true:NoSchedule`], why: "A trailing minus removes a taint. The same trick works for labels: <code>k label node n key-</code>." }),
    p => ({ task: `Switch your current context's default namespace to <b>${p.ns}</b>.`, ok: `k config set-context --current --namespace=${p.ns}`, bad: [`k config use-context ${p.ns}`, `k config set-namespace ${p.ns}`, `k namespace ${p.ns}`], why: "use-context switches contexts, not namespaces. On the exam, always run the given <code>k config use-context ...</code> line first." }),
  ];
  A.kubectlCmds = CMDS;
  const PAR = rng => ({ app: rng.pick(["web", "api", "shop", "cart", "auth"]), img: rng.pick(["nginx:1.27", "httpd:2.4", "redis:7"]), img2: rng.pick(["nginx:1.28", "nginx:1.27-alpine"]), n: rng.int(2, 6), sp: rng.pick([80, 8080, 443]), cp: rng.pick([3000, 8000, 9090]), node: rng.pick(["w-1", "w-2", "node01"]), ns: rng.pick(["dev", "prod", "team-a"]) });
  A.register({
    id: "term-cmd", world: "term", title: "Command Builder", mode: "blitz", time: 90, stars: [6, 11, 16],
    blurb: "Pick the kubectl or etcdctl line that does the job. The wrong options are the flag typos and mix-ups that cost exam minutes.",
    how: "<code>k</code> = kubectl. Read each flag. Every wrong option either fails or does something different. Keys 1 to 4 work.",
    gen(rng, i, ctx) { if (!ctx.o) ctx.o = rng.shuffle(R(CMDS.length)); const p = PAR(rng); if (p.sp === p.cp) p.cp = 3000; const c = CMDS[ctx.o[i % CMDS.length]](p); const opts = rng.shuffle([c.ok].concat(c.bad)); return { c, options: opts, correct: opts.indexOf(c.ok) }; },
    render(r, ui) { A.UI.mc(ui.el, { prompt: `<p>${r.c.task}</p>`, options: r.options.map(o => `<code style="background:none;padding:0;white-space:normal;word-break:break-all">${esc(o)}</code>`), correct: r.correct, explain: `<p>${r.c.why}</p>` }, ui.done); },
  });

  /* ---------- JSONPath ---------- */
  // mini evaluator for the subset kubectl users actually type: .a.b, [n], [*], [?(@.x.y=="v")]
  A.jp = (data, expr) => {
    const body = expr.replace(/^\{|\}$/g, ""); const toks = body.match(/\.[A-Za-z0-9_]+|\[\*\]|\[\d+\]|\[\?\(@[^\]]*\)\]/g) || [];
    let cur = [data];
    toks.forEach(t => {
      const next = [];
      cur.forEach(v => {
        if (v == null) return;
        if (t === "[*]") { if (Array.isArray(v)) next.push(...v); }
        else if (/^\[\d+\]$/.test(t)) { const n = +t.slice(1, -1); if (Array.isArray(v) && n < v.length) next.push(v[n]); }
        else if (t.startsWith("[?(")) { const m = t.match(/^\[\?\(@((?:\.[A-Za-z0-9_]+)+)=="([^"]*)"\)\]$/); const path = m[1].split(".").slice(1); if (Array.isArray(v)) v.forEach(x => { let y = x; path.forEach(k => y = y == null ? y : y[k]); if (String(y) === m[2]) next.push(x); }); }
        else { const k = t.slice(1); if (v[k] !== undefined) next.push(v[k]); }
      });
      cur = next;
    });
    return cur.map(x => typeof x === "object" ? JSON.stringify(x) : String(x)).join(" ");
  };
  const EXPRS = [
    "{.items[*].metadata.name}", "{.items[0].metadata.name}", "{.items[*].spec.nodeName}", "{.items[*].status.podIP}",
    "{.items[*].spec.containers[*].image}", "{.items[0].spec.containers[*].name}", "{.items[?(@.status.phase==\"Running\")].metadata.name}",
    "{.items[?(@.spec.nodeName==\"w-1\")].metadata.name}", "{.items[*].metadata.labels.app}", "{.items[1].status.phase}", "{.items[2].spec.nodeName}",
  ];
  A.jpExprs = EXPRS;
  function jpData(rng) {
    const names = rng.sample(["web-7d9f", "api-5c2a", "db-0", "cache-x1", "job-q8"], 3);
    return { kind: "List", items: names.map(n => ({ metadata: { name: n, labels: { app: n.split("-")[0] } }, spec: { nodeName: rng.pick(["w-1", "w-2"]), containers: [{ name: "app", image: rng.pick(["nginx:1.27", "redis:7", "busybox:1.36"]) }].concat(rng.chance(0.4) ? [{ name: "sidecar", image: "envoy:1.30" }] : []) }, status: { phase: rng.pick(["Running", "Running", "Pending"]), podIP: `10.42.${rng.int(1, 3)}.${rng.int(2, 250)}` } })) };
  }
  function jpRound(rng, i) {
    for (;;) {
      const data = jpData(rng); const picks = rng.sample(EXPRS, 4); const outs = picks.map(e => A.jp(data, e));
      if (new Set(outs).size !== 4 || outs.some(o => o === "")) continue;
      return { data, picks, outs, t: i % 2 ? "expr" : "out", target: 0 };
    }
  }
  A.jpRound = jpRound;
  const podsTable = d => `<div class="yaml">NAME        NODE  PHASE    IP            APP     CONTAINERS (name=image)\n${d.items.map(p => `${p.metadata.name.padEnd(11)} ${p.spec.nodeName.padEnd(5)} ${p.status.phase.padEnd(8)} ${p.status.podIP.padEnd(13)} ${p.metadata.labels.app.padEnd(7)} ${p.spec.containers.map(c => c.name + "=" + c.image).join(", ")}`).join("\n")}</div>`;
  A.register({
    id: "term-jsonpath", world: "term", title: "JSONPath Sniper", mode: "rounds", rounds: 6,
    blurb: "Read and write kubectl -o jsonpath expressions against a live-looking pod list.",
    how: "<code>kubectl get pods -o jsonpath='{...}'</code> walks the JSON from the List object. <code>[*]</code> fans out, <code>[n]</code> picks one item, and <code>[?(@.field==\"x\")]</code> filters. Multiple results print space-separated.",
    gen: jpRound,
    render(r, ui) {
      const order = ui.rng.shuffle(R(4));
      if (r.t === "out") return A.UI.mc(ui.el, { prompt: `${podsTable(r.data)}<p>What does <code>k get pods -o jsonpath='${esc(r.picks[0])}'</code> print?</p>`, options: order.map(k => `<code style="background:none;padding:0">${esc(r.outs[k])}</code>`), correct: order.indexOf(0), explain: `<p>It prints <code>${esc(r.outs[0])}</code>. Item order follows the list (${r.data.items.map(p => p.metadata.name).join(", ")}), and indexes start at 0.</p>` }, ui.done);
      A.UI.mc(ui.el, { prompt: `${podsTable(r.data)}<p>Which expression prints exactly <code>${esc(r.outs[0])}</code>?</p>`, options: order.map(k => `<code style="background:none;padding:0">${esc(r.picks[k])}</code>`), correct: order.indexOf(0), explain: `<p>${order.map(k => `<code>${esc(r.picks[k])}</code> → <code>${esc(r.outs[k])}</code>`).join("<br>")}</p>` }, ui.done);
    },
  });
})(typeof window !== "undefined" ? window : globalThis);
