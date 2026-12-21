K8S.add({
  id: "d12", kind: "day", short: "Troubleshooting II", title: "Day 12 · Troubleshooting II: nodes, kubelet, control plane",
  blurb: "NotReady nodes, a broken kubelet, a broken control plane manifest, certificates, and reading logs, events and resource usage.",
  objectives: [
    "Take a NotReady node from symptom to fix: conditions, kubelet status, logs, config",
    "Recover a control plane component broken by a bad static pod manifest",
    "Use logs, events and top to find which pod or node is the problem",
    "Do the same on RKE2, where the kubelet lives inside rke2-server/rke2-agent"
  ],
  sections: [
    {
      id: "nodes", title: "12.1 Broken nodes and kubelets", tag: "hard", domain: "trouble",
      blurb: "The usual exam breakages and the four commands that find them.",
      learn: `
<div class="walk" data-steps='[
 {"hl":["sym"],"t":"Symptom: <code>kubectl get nodes</code> shows node01 <b>NotReady</b>. Pods on it are stuck Terminating or Unknown after a few minutes."},
 {"hl":["cond"],"t":"<code>kubectl describe node node01</code>: read the Conditions. <i>Kubelet stopped posting node status</i> means the kubelet is down or can&apos;t reach the API. <i>NetworkReady=false</i> means the CNI. MemoryPressure/DiskPressure means resources."},
 {"hl":["svc"],"t":"SSH in. <code>systemctl status kubelet</code>: inactive? failed? <code>systemctl enable --now kubelet</code> if it was just stopped or disabled."},
 {"hl":["log"],"t":"If it fails on start: <code>journalctl -u kubelet -n 50 --no-pager</code>. The last lines name the problem: wrong path in a flag, missing CA file, bad kubeconfig, cgroup driver mismatch, runtime socket not found."},
 {"hl":["cfg"],"t":"Fix the file it complains about: <code>/var/lib/kubelet/config.yaml</code>, <code>/etc/kubernetes/kubelet.conf</code>, or the systemd drop-in in <code>/usr/lib/systemd/system/kubelet.service.d/</code>. Then <code>systemctl daemon-reload &amp;&amp; systemctl restart kubelet</code>."},
 {"hl":["rt"],"t":"Kubelet fine but pods won&apos;t start? Check the runtime: <code>systemctl status containerd</code>, <code>crictl ps</code>. Then back on the control plane, watch the node go Ready."}
]'>
<figure><svg viewBox="0 0 760 120">
  <rect data-id="sym" class="bx red" x="10" y="35" width="110" height="50"/><text x="65" y="57" text-anchor="middle" class="t-b">NotReady</text><text x="65" y="74" text-anchor="middle" class="t-sm">get nodes</text>
  <rect data-id="cond" class="bx yellow" x="135" y="35" width="115" height="50"/><text x="192" y="57" text-anchor="middle" class="t-b">conditions</text><text x="192" y="74" text-anchor="middle" class="t-sm">describe node</text>
  <rect data-id="svc" class="bx blue" x="265" y="35" width="115" height="50"/><text x="322" y="57" text-anchor="middle" class="t-b">service</text><text x="322" y="74" text-anchor="middle" class="t-sm">systemctl status</text>
  <rect data-id="log" class="bx blue" x="395" y="35" width="115" height="50"/><text x="452" y="57" text-anchor="middle" class="t-b">logs</text><text x="452" y="74" text-anchor="middle" class="t-sm">journalctl -u</text>
  <rect data-id="cfg" class="bx purple" x="525" y="35" width="115" height="50"/><text x="582" y="57" text-anchor="middle" class="t-b">config</text><text x="582" y="74" text-anchor="middle" class="t-sm">fix + restart</text>
  <rect data-id="rt" class="bx green" x="655" y="35" width="95" height="50"/><text x="702" y="57" text-anchor="middle" class="t-b">runtime</text><text x="702" y="74" text-anchor="middle" class="t-sm">crictl</text>
  <path class="ln" d="M120 60 H135 M250 60 H265 M380 60 H395 M510 60 H525 M640 60 H655"/>
</svg></figure></div>
<h3>Usual suspects on the exam</h3>
<table><tr><th>Log line says</th><th>Fix</th></tr>
<tr><td>unit inactive / disabled</td><td><code>systemctl enable --now kubelet</code></td></tr>
<tr><td><code>failed to load ... /etc/kubernetes/pki/ca-wrong.crt</code></td><td>Correct <code>clientCAFile</code> in <code>/var/lib/kubelet/config.yaml</code></td></tr>
<tr><td><code>exec: "/usr/local/bin/kubelet": no such file</code></td><td>Fix the binary path in the systemd drop-in (<code>which kubelet</code>), daemon-reload</td></tr>
<tr><td><code>connection refused</code> to the API server on the wrong port</td><td>Fix <code>server:</code> in <code>/etc/kubernetes/kubelet.conf</code></td></tr>
<tr><td><code>container runtime is down</code> / socket not found</td><td><code>systemctl start containerd</code>; check the runtime endpoint flag</td></tr></table>
<div class="vs"><div><h4>kubeadm (exam)</h4><pre><code>systemctl status kubelet
journalctl -u kubelet -n 50 --no-pager
cat /var/lib/kubelet/config.yaml
systemctl cat kubelet          # unit + drop-ins</code></pre></div>
<div><h4>RKE2</h4><pre><code>systemctl status rke2-agent    # or rke2-server
journalctl -u rke2-agent -n 50 --no-pager
tail -50 /var/lib/rancher/rke2/agent/logs/kubelet.log
cat /etc/rancher/rke2/config.yaml   # kubelet-arg: entries</code></pre></div></div>`,
      lab: {
        intro: "<p>node01 is NotReady. You're on the control plane; SSH works.</p>", prompt: "root@cp1:~#",
        steps: [
          { task: "Show node01's conditions (describe the node).", answer: "kubectl describe node node01", accept: ["(kubectl|k) describe (node|nodes|no)[ /]node01( \\| .+)?"],
            output: "Conditions:\n  Type             Status    Reason              Message\n  MemoryPressure   Unknown   NodeStatusUnknown   Kubelet stopped posting node status.\n  DiskPressure     Unknown   NodeStatusUnknown   Kubelet stopped posting node status.\n  Ready            Unknown   NodeStatusUnknown   Kubelet stopped posting node status." },
          { task: "SSH to node01.", answer: "ssh node01", accept: ["ssh (root@)?node01"], output: "root@node01:~#" },
          { task: "Check the kubelet service.", answer: "systemctl status kubelet", accept: ["systemctl status kubelet(\\.service)?( --no-pager)?"],
            output: "× kubelet.service - kubelet: The Kubernetes Node Agent\n     Loaded: loaded (/usr/lib/systemd/system/kubelet.service; enabled)\n    Drop-In: /usr/lib/systemd/system/kubelet.service.d\n             └─10-kubeadm.conf\n     Active: activating (auto-restart) (Result: exit-code)" },
          { task: "Read the last 30 kubelet log lines.", answer: "journalctl -u kubelet -n 30 --no-pager", accept: ["journalctl -u kubelet( -n ?\\d+| --no-pager| -e| --since \\S+( \\S+)*)*( \\| tail( -n)? ?-?\\d+)?"],
            output: "kubelet[4102]: E1221 00:31:07 run.go:72] \"command failed\" err=\"failed to construct kubelet dependencies: unable to load client CA file /etc/kubernetes/pki/CA.crt: open /etc/kubernetes/pki/CA.crt: no such file or directory\"" },
          { task: "Fix the CA path in the kubelet config with sed (<code>CA.crt</code> → <code>ca.crt</code> in /var/lib/kubelet/config.yaml).", answer: "sed -i 's#/etc/kubernetes/pki/CA.crt#/etc/kubernetes/pki/ca.crt#' /var/lib/kubelet/config.yaml",
            accept: ["sed -i ['\"]s(.)(/etc/kubernetes/pki/)?CA\\.crt\\1(/etc/kubernetes/pki/)?ca\\.crt\\1g?['\"] /var/lib/kubelet/config\\.yaml", "vim? /var/lib/kubelet/config\\.yaml"], output: "" },
          { task: "Restart the kubelet.", answer: "systemctl restart kubelet", accept: ["(systemctl daemon-reload && )?systemctl restart kubelet(\\.service)?"], output: "" },
          { task: "Leave the node and check it from the control plane (exit, then get nodes; join with <code>&amp;&amp;</code> or just exit).", answer: "exit", accept: ["exit", "logout", "exit && (kubectl|k) get (nodes|no)"], output: "logout\nConnection to node01 closed.", note: "kubectl get nodes now shows node01 Ready within a few seconds." }
        ]
      },
      quiz: [
        { q: "Node conditions all say 'Kubelet stopped posting node status'. First place to look?", o: ["CoreDNS", "The kubelet on that node: systemctl status kubelet, then its logs", "etcd", "The scheduler"], a: 1, why: "The node controller marks Unknown when the kubelet's lease stops renewing." },
        { q: "You edited the kubelet's systemd drop-in. What must you run before restarting?", o: ["kubeadm reset", "systemctl daemon-reload", "kubectl apply", "Nothing"], a: 1, why: "systemd caches unit files; reload picks up the edit." },
        { q: "On RKE2, where's the kubelet's own log?", o: ["journalctl -u kubelet", "/var/lib/rancher/rke2/agent/logs/kubelet.log", "/var/log/kubelet.log", "kubectl logs kubelet"], a: 1, why: "The kubelet runs as a child of rke2-server/rke2-agent, which writes its log there." },
        { q: "Node is Ready but every new pod on it is stuck ContainerCreating with 'failed to create pod sandbox'. Likely area?", o: ["Scheduler", "CNI or the container runtime on that node", "RBAC", "Quota"], a: 1, why: "Sandbox creation is runtime + CNI. Check the CNI agent pod on that node and containerd." }
      ]
    },
    {
      id: "cp", title: "12.2 Broken control plane", tag: "hard", domain: "trouble",
      blurb: "API server, scheduler, controller-manager: how each one fails and how to bring it back.",
      learn: `
<table><tr><th>Broken component</th><th>What you notice</th></tr>
<tr><td>kube-apiserver</td><td><code>kubectl</code> says connection refused or times out. Nothing else works.</td></tr>
<tr><td>kube-scheduler</td><td>New pods stay Pending with <b>no events at all</b> (no FailedScheduling either).</td></tr>
<tr><td>kube-controller-manager</td><td>Deployments don't create ReplicaSets/pods, scaling does nothing, endpoints don't update, nodes never go NotReady.</td></tr>
<tr><td>etcd</td><td>API server errors or hangs on writes.</td></tr></table>
<h3>Recovery loop</h3>
<pre><code>k -n kube-system get pods                        # if the API works: which one is crash-looping?
crictl ps -a | grep -E 'apiserver|scheduler|controller|etcd'   # if it doesn't
crictl logs &lt;id&gt;                                  # the reason: bad flag, wrong file path, typo
vim /etc/kubernetes/manifests/kube-scheduler.yaml # fix; the kubelet restarts it
watch crictl ps                                   # wait for Running
# the kubelet also logs manifest parse errors:
journalctl -u kubelet | grep -i "kube-scheduler" | tail</code></pre>
<div class="tip"><b>Back up before you edit</b><code>cp /etc/kubernetes/manifests/kube-apiserver.yaml /root/</code> first. Don't copy it to another file <i>inside</i> the manifests dir: the kubelet would try to run both.</div>
<h3>Certificates</h3>
<pre><code>kubeadm certs check-expiration
openssl x509 -in /etc/kubernetes/pki/apiserver.crt -noout -dates -subject -ext subjectAltName
kubeadm certs renew all && crictl rm -f $(crictl ps -q --name 'kube-apiserver|kube-controller|kube-scheduler|etcd')</code></pre>`,
      lab: {
        intro: "<p>New pods stay Pending with no events. You're on <code>cp1</code>.</p>", prompt: "root@cp1:~#",
        steps: [
          { task: "Look for the scheduler container, including exited ones.", answer: "crictl ps -a --name kube-scheduler", accept: ["crictl ps (-a --name[ =]kube-scheduler|--name[ =]kube-scheduler -a)", "crictl ps -a \\| grep( -i)? scheduler", "(kubectl|k) (-n kube-system|--namespace[ =]kube-system) get (pods|po)( \\| grep scheduler)?"],
            output: "CONTAINER      IMAGE          CREATED          STATE    NAME             ATTEMPT\n2b1f0d9c4a77   b6d7abed4d5b   15 seconds ago   Exited   kube-scheduler   7" },
          { task: "Read its logs.", answer: "crictl logs 2b1f0d9c4a77", accept: ["crictl logs( --tail[ =]?\\d+)? 2b1f0d9c4a77( --tail[ =]?\\d+)?"],
            output: "E1221 00:40:12 run.go:72] \"command failed\" err=\"stat /etc/kubernetes/scheduler.config: no such file or directory\"", note: "The manifest points --kubeconfig at scheduler.config; the real file is scheduler.conf." },
          { task: "Back up the manifest to /root first.", answer: "cp /etc/kubernetes/manifests/kube-scheduler.yaml /root/", accept: ["cp /etc/kubernetes/manifests/kube-scheduler\\.yaml /root/?(kube-scheduler\\.yaml(\\.bak)?)?"], output: "" },
          { task: "Fix the path with sed (<code>scheduler.config</code> → <code>scheduler.conf</code>) in the manifest.", answer: "sed -i 's#scheduler.config#scheduler.conf#g' /etc/kubernetes/manifests/kube-scheduler.yaml",
            accept: ["sed -i ['\"]s(.)scheduler\\\\?\\.config\\1scheduler\\.conf\\1g?['\"] /etc/kubernetes/manifests/kube-scheduler\\.yaml", "vim? /etc/kubernetes/manifests/kube-scheduler\\.yaml"], output: "" },
          { task: "Check the pending pods got scheduled (get pods in all namespaces, wide).", answer: "kubectl get pods -A -o wide", accept: ["(kubectl|k) get (pods|po) (-A|--all-namespaces)( -o wide)?", "(kubectl|k) get (pods|po)( -o wide)?"],
            output: "NAMESPACE   NAME                   READY   STATUS    NODE\ndefault     api-7c9f8d6b5-x2kqp    1/1     Running   node01\ndefault     api-7c9f8d6b5-9dlwz    1/1     Running   node02" }
        ]
      },
      quiz: [
        { q: "Pods Pending with no events at all, not even FailedScheduling. Which component?", o: ["kubelet", "kube-scheduler", "kube-proxy", "CoreDNS"], a: 1, why: "FailedScheduling events come from the scheduler. No scheduler, no events." },
        { q: "You scale a Deployment to 5 and nothing changes. Pods aren't Pending; they aren't created. Which component?", o: ["scheduler", "kube-controller-manager", "kubelet", "etcd"], a: 1, why: "The Deployment and ReplicaSet controllers live in controller-manager." },
        { q: "You save a backup as /etc/kubernetes/manifests/kube-apiserver.yaml.bak. Problem?", o: ["None", "The kubelet may try to run it as a second static pod; keep backups outside the manifests dir", "It deletes the original", "etcd corruption"], a: 1, why: "The kubelet reads every manifest file in that directory (dotfiles excepted)." },
        { q: "kubectl gets 'connection refused' to :6443. How do you see why the API server is failing?", o: ["kubectl logs", "crictl ps -a + crictl logs on the kube-apiserver container", "helm", "kubectl get events"], a: 1, why: "With the API down, go to the runtime directly." }
      ]
    },
    {
      id: "monitor", title: "12.3 Logs, events and resource usage", tag: "core", domain: "trouble",
      blurb: "Container output, cluster events, and metrics: which pod is eating the node.",
      learn: `
<pre><code>k logs pod                          # main container
k logs pod -c sidecar               # a specific container
k logs pod --previous               # the run before the last restart
k logs deploy/api --tail=50 -f      # one pod of a deployment, follow
k logs -l app=api --all-containers --prefix --max-log-requests=10
k get events -n shop --sort-by=.lastTimestamp
k get events -A --field-selector type=Warning
k events --for pod/api-0 -n shop    # newer subcommand
k top nodes
k top pods -A --sort-by=memory | head
k top pod api-0 --containers</code></pre>
<p>Container logs on disk live under <code>/var/log/pods/&lt;ns&gt;_&lt;pod&gt;_&lt;uid&gt;/&lt;container&gt;/</code> on the node, with symlinks in <code>/var/log/containers/</code>. Useful when the API is down or the pod is gone.</p>
<div class="note"><b>Exit codes</b>137 = killed by SIGKILL (often OOMKilled; check <code>lastState.terminated.reason</code>). 143 = SIGTERM. 1 or other = the app itself failed; read <code>--previous</code> logs.</div>`,
      lab: {
        intro: "<p>Namespace <code>shop</code>.</p>",
        steps: [
          { task: "Show the 5 pods using the most memory across the cluster.", answer: "kubectl top pods -A --sort-by=memory | head -6", accept: ["(kubectl|k) top (pods|pod|po) (-A|--all-namespaces) --sort-by[ =]memory( \\| head( -n)? ?-?\\d+)?"],
            output: "NAMESPACE     NAME                         CPU(cores)   MEMORY(bytes)\nshop          cache-6b7d9f8c4-k2mzt        12m          1803Mi\nmonitoring    prometheus-0                 41m          912Mi\nkube-system   cilium-2xk8d                 18m          402Mi\nkube-system   etcd-cp1                     33m          188Mi\nkube-system   kube-apiserver-cp1           58m          612Mi" },
          { task: "Pod <code>cache-6b7d9f8c4-k2mzt</code> restarted. Show why its last container run ended (jsonpath <code>{.status.containerStatuses[0].lastState.terminated.reason}</code>).", answer: "kubectl -n shop get pod cache-6b7d9f8c4-k2mzt -o jsonpath='{.status.containerStatuses[0].lastState.terminated.reason}'",
            accept: ["(kubectl|k) (-n shop |--namespace[ =]shop )?get (pod|po) cache-6b7d9f8c4-k2mzt( -n shop| --namespace[ =]shop)? -o jsonpath=['\"]?\\{\\.status\\.containerStatuses\\[0\\]\\.lastState\\.terminated\\.reason\\}['\"]?", "(kubectl|k) (-n shop |--namespace[ =]shop )?describe (pod|po) cache-6b7d9f8c4-k2mzt( -n shop| --namespace[ =]shop)?"], output: "OOMKilled" },
          { task: "List Warning events in shop, oldest to newest.", answer: "kubectl -n shop get events --field-selector type=Warning --sort-by=.lastTimestamp",
            accept: ["(kubectl|k) (-n shop |--namespace[ =]shop )?get (events|ev)( --field-selector[ =]type=Warning| --sort-by[ =]\\.lastTimestamp| -n shop| --namespace[ =]shop)+"],
            output: "LAST SEEN   TYPE      REASON      OBJECT                          MESSAGE\n12m         Warning   OOMKilling  node/node02                     Memory cgroup out of memory: Killed process 31377 (cache)\n2m          Warning   BackOff     pod/cache-6b7d9f8c4-k2mzt       Back-off restarting failed container cache" }
        ]
      },
      live: {
        id: "day12-node", scope: "node", timebox: 20,
        intro: "<p>Run as root on any RKE2 node. Setup drops a broken static pod in kube-system on that node (kube-system is exempt from the CIS Pod Security profile). Nothing else on the node changes, and reset removes it.</p>",
        tasks: [
          "Static pod <code>cka-broken</code> never starts. Find out why with <code>crictl</code>, the kubelet log and events. There is more than one fault.",
          "Fix it so the mirror pod is Running on nginx:1.27. The app expects its config file to contain <code>mode=prod</code>.",
          "Write this node's MemoryPressure status (True/False) to <code>~/cka-answers/d12-mem.txt</code>.",
          "Write this node's container runtime version, exactly as <code>kubectl get node -o wide</code> shows it, to <code>~/cka-answers/d12-cri.txt</code>."
        ],
        solution: `<pre><code>export PATH=$PATH:/var/lib/rancher/rke2/bin KUBECONFIG=/etc/rancher/rke2/rke2.yaml
k -n kube-system describe pod cka-broken-$(hostname -s)     # ErrImagePull: nginx:1.27-nope
sed -i 's#nginx:1.27-nope#nginx:1.27#' /var/lib/rancher/rke2/agent/pod-manifests/cka-broken.yaml
grep cka-broken /var/lib/rancher/rke2/agent/logs/kubelet.log | tail   # hostPath type check failed: /etc/cka/app.conf is not a file
mkdir -p /etc/cka && echo mode=prod &gt; /etc/cka/app.conf
k get node $(hostname -s) -o jsonpath='{.status.conditions[?(@.type=="MemoryPressure")].status}' &gt; ~/cka-answers/d12-mem.txt
k get node $(hostname -s) -o jsonpath='{.status.nodeInfo.containerRuntimeVersion}' &gt; ~/cka-answers/d12-cri.txt</code></pre>`,
        rke2: "Exam: same fix in <code>/etc/kubernetes/manifests/</code>, and the kubelet log is <code>journalctl -u kubelet</code>."
      },
      quiz: [
        { q: "Container exit code 137 and lastState reason OOMKilled. Fix?", o: ["Raise the CPU limit", "Raise the memory limit (or fix the leak)", "Add a liveness probe", "Restart the node"], a: 1, why: "137 = SIGKILL; OOMKilled = memory cgroup limit hit." },
        { q: "The pod was deleted and recreated, so <code>kubectl logs --previous</code> has nothing. Where else might old logs be?", o: ["etcd", "On the node under /var/log/pods/ (until cleaned up), or your log aggregation", "In the Deployment", "Nowhere"], a: 1, why: "--previous only covers the previous container in the same pod." },
        { q: "<code>kubectl top</code> errors with 'Metrics API not available'. Cause?", o: ["RBAC", "metrics-server isn't installed or isn't healthy", "Wrong context", "No pods"], a: 1, why: "kubeadm doesn't install it; RKE2 does." }
      ]
    }
  ],
  debrief: "<p>That's every exam domain covered. The next two days are full mock exams on your cluster. Treat them like the real thing: timer on, docs tab only, no hints.</p>"
});
