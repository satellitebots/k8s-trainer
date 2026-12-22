/* World: Incident Room (troubleshooting) */
(function (root) {
  "use strict";
  const A = root.ARCADE, R = A.range, esc = s => A.esc(s);

  // [symptom (shown as terminal output), right call, wrong calls, why]
  const CASES = [
    ["web-6d4  0/1  ImagePullBackOff\nEvents: Failed to pull image \"nginx:1.27-alpien\": not found", "Fix the image tag in the Deployment (k set image or k edit)", ["Raise the memory limit", "Restart the kubelet", "Delete the node"], "The image reference doesn't exist (typo). Fix the spec and the Deployment rolls a new ReplicaSet."],
    ["api-7f2  0/1  CrashLoopBackOff  (restarts: 6)\nLast State: Terminated  Reason: Error  Exit Code: 1", "Read the crashed container's logs: k logs api-7f2 --previous", ["Scale the Deployment to 0 and back", "Add a toleration", "Recreate the Service"], "Exit 1 is the app failing on its own. --previous shows the output of the run that crashed."],
    ["db-0  0/1  CrashLoopBackOff\nLast State: Terminated  Reason: OOMKilled  Exit Code: 137", "Raise the container's memory limit (or fix the leak)", ["Raise the CPU request", "Add a readiness probe", "Change the restartPolicy to Never"], "OOMKilled means the cgroup memory limit was hit. 137 = 128 + SIGKILL (9)."],
    ["job-x  0/1  Pending\nEvents: 0/3 nodes are available: 3 Insufficient cpu.", "Lower the pod's CPU request or free up/add capacity", ["Raise the CPU limit", "Add a nodeSelector", "Restart CoreDNS"], "The scheduler uses requests, not limits or actual usage. Compare with k describe node → Allocated resources."],
    ["web-9  0/1  Pending\nEvents: 0/3 nodes are available: 1 node(s) had untolerated taint {node-role.kubernetes.io/control-plane: }, 2 node(s) didn't match Pod's node affinity/selector.", "Fix the nodeSelector/affinity or label a worker to match", ["Remove the control-plane taint", "Increase replicas", "Delete the PVC"], "The workers fail on the selector, and the control plane is tainted. The fix is the selector or the node labels, not untainting the control plane."],
    ["pg-0  0/1  Pending\nEvents: pod has unbound immediate PersistentVolumeClaims", "Check the PVC: k get pvc / describe it (no matching PV or StorageClass)", ["Add a toleration", "Raise the memory limit", "Restart the scheduler"], "The pod waits for its claim. Find out why the claim is Pending: class name, size, access mode, or no provisioner."],
    ["app-1  0/1  CreateContainerConfigError\nEvents: Error: configmap \"app-config\" not found", "Create the missing ConfigMap in the pod's namespace", ["Pull the image again", "Set privileged: true", "Drain the node"], "Referenced ConfigMaps and Secrets have to exist in the same namespace (unless marked optional)."],
    ["web-2  0/1  Running   (READY 0/1)\nEvents: Readiness probe failed: HTTP probe failed with statuscode: 503", "Fix the readiness probe or the app. Until it passes, the pod gets no Service traffic", ["The pod will be restarted, so wait", "Delete the Service", "Change the QoS class"], "A failing readiness probe only removes the pod from endpoints. It's liveness failures that restart containers."],
    ["$ k get endpointslices -l kubernetes.io/service-name=web\nENDPOINTS: <unset>\nService selector: app=web     Pods' labels: app=Web", "Make the Service selector and pod labels match (labels are case-sensitive)", ["Restart kube-proxy", "Change the Service to NodePort", "Add a NetworkPolicy"], "No endpoints almost always means a selector mismatch, or pods that aren't Ready."],
    ["$ k get nodes\nw-2   NotReady   <none>   40d   v1.32.1\n(on w-2) systemctl is-active kubelet → inactive", "On w-2: journalctl -u kubelet, fix the cause, then systemctl enable --now kubelet", ["k uncordon w-2", "k delete node w-2", "Restart the API server"], "A node's Ready status comes from its kubelet. Get that running again first."],
    ["$ k get pods\nThe connection to the server 10.0.0.10:6443 was refused", "On the control plane: crictl ps -a | grep apiserver and check /etc/kubernetes/manifests/kube-apiserver.yaml", ["k rollout restart deploy kube-apiserver", "Re-run kubeadm init", "Restart CoreDNS"], "The API server is a static pod. With kubectl dead, use crictl and the manifest (RKE2: /var/lib/rancher/rke2/agent/pod-manifests)."],
    ["web-5  0/1  ContainerCreating (5m)\nEvents: Failed to create pod sandbox: plugin type=\"cilium-cni\" failed: unable to connect to Cilium daemon", "Check the Cilium agent pod on that node (k -n kube-system get pods -o wide -l k8s-app=cilium)", ["Pull a different image", "Raise the pod's memory", "Delete the Deployment"], "Sandbox setup calls the CNI. If the node's CNI agent isn't ready, every new pod on that node stays in ContainerCreating."],
    ["$ k run t --rm -it --image=busybox -- nslookup kubernetes.default\n;; connection timed out; no servers could be reached\n(coredns pods: CrashLoopBackOff)", "Fix CoreDNS: k -n kube-system logs deploy/coredns (often a forwarding loop or a bad Corefile)", ["Restart every node", "Change the Service CIDR", "Delete kube-proxy"], "Pod DNS goes to the kube-dns Service. CoreDNS has to be healthy and reachable."],
    ["app-3  0/1  CrashLoopBackOff\nLast State: Terminated  Exit Code: 127", "Fix the container command/args: the binary wasn't found", ["Raise limits", "Fix RBAC", "Add a PVC"], "127 is the shell's 'command not found'. Check command:/args: against what's in the image."],
    ["web-8  1/1  Running  (restarts: 12)\nEvents: Liveness probe failed: Get \"http://10.42.1.9:8081/healthz\": connection refused", "Fix the liveness probe port/path (the app listens on 8080)", ["Remove the readiness probe", "Increase replicas", "Switch to a StatefulSet"], "Failing liveness probes make the kubelet kill and restart the container: repeated restarts with no crash in the logs."],
    ["deployment \"web\" exceeded its progress deadline\nnew ReplicaSet pods: ImagePullBackOff", "k rollout undo deploy/web, then fix the image", ["k delete rs --all", "Raise maxSurge", "Drain all nodes"], "The old ReplicaSet is still serving (maxUnavailable kept it up). Undo restores the last good template."],
    ["Error from server (Forbidden): pods is forbidden: User \"system:serviceaccount:dev:bot\" cannot list resource \"pods\" in API group \"\" in the namespace \"dev\"", "Create a Role with list on pods and a RoleBinding to dev:bot", ["Restart the pod", "Give the pod a NodePort", "Add an imagePullSecret"], "The message tells you the subject, verb, resource, group and namespace to grant."],
    ["$ k -n kube-system get pods | grep scheduler\n(nothing)   New pods stay Pending with no events at all", "Check the kube-scheduler static pod manifest for a YAML or flag error, then crictl ps -a and its logs", ["Delete pending pods", "Add tolerations", "Restart CoreDNS"], "Pending with no FailedScheduling event means no scheduler is running to even try."],
  ];
  A.opsCases = CASES;
  A.register({
    id: "ops-triage", world: "ops", title: "Triage Blitz", mode: "blitz", time: 90, stars: [5, 9, 13],
    blurb: "Pager goes off: read the status and events, then pick the move that actually fixes it.",
    how: "Read the status column and the last event line. They usually name the culprit. Keys 1 to 4 work.",
    gen(rng, i, ctx) { if (!ctx.o) ctx.o = rng.shuffle(R(CASES.length)); const c = CASES[ctx.o[i % CASES.length]]; const opts = rng.shuffle([c[1]].concat(c[2])); return { c, options: opts, correct: opts.indexOf(c[1]) }; },
    render(r, ui) { A.UI.mc(ui.el, { prompt: `<div class="yaml">${esc(r.c[0])}</div><p>Best next move?</p>`, options: r.options.map(esc), correct: r.correct, explain: `<p>${r.c[3]}</p>` }, ui.done); },
  });

  /* ---------- exit codes and backoff ---------- */
  const CODES = { 0: "Completed successfully", 1: "Generic application error", 126: "Command found but not executable (permissions)", 127: "Command not found", 137: "Killed by SIGKILL (OOMKilled or force-killed)", 139: "Segmentation fault (SIGSEGV)", 143: "Terminated by SIGTERM (graceful stop)" };
  A.exitCodes = CODES;
  A.backoff = n => Math.min(10 * Math.pow(2, n - 1), 300);
  function exitRound(rng, i) {
    const t = ["code", "signal", "backoff"][i % 3];
    if (t === "code") { const code = rng.pick(Object.keys(CODES)); const opts = rng.shuffle([CODES[code]].concat(rng.sample(Object.keys(CODES).filter(c => c !== code).map(c => CODES[c]), 3))); return { t, code, options: opts, correct: opts.indexOf(CODES[code]) }; }
    if (t === "signal") { const sig = rng.pick([9, 15, 11, 2, 6]); return { t, code: 128 + sig, ans: sig }; }
    const n = rng.int(1, 8); return { t, n, ans: A.backoff(n) };
  }
  A.exitRound = exitRound;
  A.register({
    id: "ops-exit", world: "ops", title: "Exit Codes & Backoff", mode: "rounds", rounds: 6,
    blurb: "Decode the exit codes in kubectl describe and predict CrashLoopBackOff timing.",
    how: "Codes above 128 mean killed by signal (code − 128). The kubelet's restart backoff starts at 10s, doubles each time, and caps at 5 minutes. It resets after the container runs cleanly for 10 minutes.",
    gen: exitRound,
    render(r, ui) {
      if (r.t === "code") return A.UI.mc(ui.el, { prompt: `<div class="yaml">Last State:  Terminated\n  Exit Code: <i>${r.code}</i></div><p>What does it mean?</p>`, options: r.options, correct: r.correct, explain: `<p>${r.code}: <b>${CODES[r.code]}</b>.${+r.code > 128 ? ` ${r.code} − 128 = signal ${r.code - 128}.` : ""}</p>` }, ui.done);
      if (r.t === "signal") return A.UI.num(ui.el, { prompt: `<p>A container exited with code <b>${r.code}</b>. Which signal number killed it?</p>`, answer: r.ans, explain: `<p>${r.code} − 128 = <b>${r.ans}</b>${{ 9: " (SIGKILL: OOM killer or a hard kill)", 15: " (SIGTERM: normal stop, for example during a rollout or drain)", 11: " (SIGSEGV)", 2: " (SIGINT)", 6: " (SIGABRT)" }[r.ans]}.</p>` }, ui.done);
      A.UI.num(ui.el, { prompt: `<p>A container keeps crashing right after it starts. How many seconds does the kubelet wait before restart number <b>${r.n}</b>?</p>`, answer: r.ans, explain: `<p>10 × 2<sup>${r.n - 1}</sup>${10 * Math.pow(2, r.n - 1) > 300 ? ", capped at 300" : ""} = <b>${r.ans}</b>s. That growing gap is the "BackOff" in CrashLoopBackOff.</p>` }, ui.done);
    },
  });

  /* ---------- where to look ---------- */
  const WHERE = [
    ["kubelet logs on a systemd node", "journalctl -u kubelet", ["kubectl logs kubelet -n kube-system", "/var/log/kubelet.yaml", "crictl logs kubelet"]],
    ["static pod manifests (kubeadm)", "/etc/kubernetes/manifests", ["/var/lib/kubelet/pods", "/etc/kubernetes/static", "/etc/cni/net.d"]],
    ["static pod manifests (RKE2)", "/var/lib/rancher/rke2/agent/pod-manifests", ["/etc/kubernetes/manifests", "/etc/rancher/rke2/manifests", "/var/lib/rancher/rke2/server/db"]],
    ["the kubelet's own config file (kubeadm)", "/var/lib/kubelet/config.yaml", ["/etc/kubernetes/kubelet.conf", "/etc/kubernetes/manifests/kubelet.yaml", "/etc/default/kubelet.yaml"]],
    ["etcd TLS certs (kubeadm)", "/etc/kubernetes/pki/etcd/", ["/var/lib/etcd/certs", "/etc/etcd/tls", "/root/.kube/etcd"]],
    ["admin kubeconfig on an RKE2 server", "/etc/rancher/rke2/rke2.yaml", ["/etc/kubernetes/admin.conf", "~/.kube/rke2.conf", "/var/lib/rancher/rke2/admin.conf"]],
    ["RKE2 server/agent config (cni, tls-san, profile)", "/etc/rancher/rke2/config.yaml", ["/var/lib/rancher/rke2/config.toml", "/etc/kubernetes/rke2.yaml", "/etc/rke2/settings.conf"]],
    ["CNI config files the runtime loads", "/etc/cni/net.d/", ["/opt/cni/bin/", "/var/lib/cni/networks", "/etc/kubernetes/cni"]],
    ["container list when kubectl can't reach the API", "crictl ps -a", ["docker ps -a", "kubectl get pods --local", "systemctl list-containers"]],
    ["Kubernetes events for a namespace, newest last", "kubectl get events -n NS --sort-by=.lastTimestamp", ["kubectl logs events -n NS", "kubectl describe ns NS --events", "journalctl -u events"]],
    ["the cluster configuration kubeadm used", "kubectl -n kube-system get cm kubeadm-config -o yaml", ["/etc/kubeadm/config.yaml always", "kubectl get clusterconfig", "kubeadm show config"]],
    ["per-container logs on disk", "/var/log/pods/", ["/var/log/kube/", "/var/lib/containers/logs/", "/tmp/k8s-logs/"]],
  ];
  A.opsWhere = WHERE;
  A.register({
    id: "ops-where", world: "ops", title: "Where Do I Look?", mode: "rounds", rounds: 8,
    blurb: "Paths and commands for when things are broken on the node itself, for kubeadm (the exam) and RKE2 (your clusters).",
    how: "Pick the location or command. These are the ones you type from memory under time pressure.",
    gen(rng, i, ctx) { if (!ctx.o) ctx.o = rng.shuffle(R(WHERE.length)); const w = WHERE[ctx.o[i % WHERE.length]]; const opts = rng.shuffle([w[1]].concat(w[2])); return { w, options: opts, correct: opts.indexOf(w[1]) }; },
    render(r, ui) { A.UI.mc(ui.el, { prompt: `<p>Where is or how do you get: <b>${esc(r.w[0])}</b>?</p>`, options: r.options.map(o => `<code style="background:none;padding:0">${esc(o)}</code>`), correct: r.correct, explain: `<p><code>${esc(r.w[1])}</code></p>` }, ui.done); },
  });
})(typeof window !== "undefined" ? window : globalThis);
