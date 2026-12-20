K8S.add({
  id: "d1", kind: "day", short: "Terminal & exam ops", title: "Day 1 · Terminal speed and exam ops",
  blurb: "The exam is a speed test in a terminal. Set up your shell, learn the imperative shortcuts, get fast with vim, and learn where things live on an RKE2 node.",
  objectives: [
    "Generate any common manifest with <code>--dry-run=client -o yaml</code> instead of typing it",
    "Pull any field out of the API with jsonpath, custom-columns and sort-by",
    "Edit YAML in vim without fighting indentation",
    "Know where RKE2 keeps manifests, sockets, certs, logs and kubeconfig, and how that differs from the kubeadm cluster on the exam"
  ],
  sections: [
    {
      id: "exam", title: "1.1 The exam and how to beat the clock", tag: "core",
      blurb: "Format, environment, pass mark, and the time strategy that matters more than any single topic.",
      learn: `
<p>The CKA is 2 hours of hands-on tasks in a browser-based Linux desktop with a terminal. The exam runs on a recent Kubernetes release (v1.37 as of late 2026). The pass mark is 66%. Each task tells you which cluster context to use, and some tasks have you SSH into a node.</p>
<div class="two">
<div class="panel"><h3>What you get</h3><ul>
<li>A terminal with <code>kubectl</code>, <code>vim</code>/<code>nano</code>, and usually <code>k</code> aliased already</li>
<li>One browser tab for the official docs: kubernetes.io/docs, the Kubernetes blog, and helm.sh/docs</li>
<li>Several clusters. <b>Every task starts with a <code>kubectl config use-context</code> command. Run it, every time.</b></li>
<li>Two killer.sh simulator sessions with your registration, each open for 36 hours. They're harder than the real exam on purpose.</li></ul></div>
<div class="panel"><h3>What kills people</h3><ul>
<li>Typing YAML from scratch instead of generating it</li>
<li>Getting stuck 20 minutes on one hard task</li>
<li>Forgetting to switch context and solving the task on the wrong cluster</li>
<li>Forgetting to exit an SSH session and running the next task on a node</li>
<li>Not knowing where things are in the docs</li></ul></div>
</div>
<h3>Time strategy</h3>
<ol>
<li><b>Two passes.</b> First pass: do everything you can finish in about 5 minutes and flag the rest. Second pass: the flagged ones, highest weight first. Every task shows its weight.</li>
<li><b>Partial credit exists.</b> If a task has three parts and you can do two, do them.</li>
<li><b>Verify cheaply.</b> After each task, run one <code>kubectl get</code> to confirm. Don't over-verify.</li>
<li><b>Budget:</b> 120 minutes for 15 to 20 tasks is about 6 to 8 minutes each. If you're past 10 minutes and not close, flag it and move on.</li>
</ol>
<div class="tip"><b>Docs fluency is a skill</b>Know where these pages are: kubectl Quick Reference (the cheat sheet), "Configure a Pod to Use a PersistentVolume", "Network Policies", "Upgrading kubeadm clusters", "Operating etcd clusters", "Gateway API", "Using RBAC Authorization". Practice finding them with the docs search box, not Google.</div>`,
      quiz: [
        { q: "A task says <code>kubectl config use-context k8s-c2</code>. You're already on k8s-c2 from the previous task. Should you still run it?", o: ["No, it's redundant", "Yes, always; it costs 2 seconds and prevents solving a task on the wrong cluster", "Only for troubleshooting tasks", "Only if the prompt changed"], a: 1, why: "Wrong-context answers score zero. Make it a reflex." },
        { q: "You're 11 minutes into a task worth 4% and not close. Best move?", o: ["Keep going, you've invested time", "Flag it, move on, come back in the second pass", "Skip it permanently", "Restart the task from scratch"], a: 1, why: "Time is the scarce resource. Bank the easy points first." },
        { q: "What's the pass mark for the CKA?", o: ["50%", "66%", "75%", "80%"], a: 1, why: "66%. You can get several tasks wrong and still pass comfortably." },
        { q: "After SSHing into a node for a task, what must you do before the next task?", o: ["Reboot the node", "exit back to the main terminal so kubectl targets the right place", "Run kubeadm reset", "Nothing"], a: 1, why: "A classic mistake: running the next task's kubectl commands from inside a node shell." }
      ]
    },
    {
      id: "speed", title: "1.2 kubectl at exam speed", tag: "core", domain: "work",
      blurb: "Aliases, imperative commands, --dry-run, explain, jsonpath, custom-columns. The 20 commands that save you 30 minutes.",
      learn: `
<h3>Set up your shell (first 60 seconds of the exam)</h3>
<pre><code>alias k=kubectl                       # often already set
export do="--dry-run=client -o yaml"  # k run x --image=nginx $do > x.yaml
export now="--force --grace-period=0" # k delete pod x $now
source &lt;(kubectl completion bash); complete -o default -F __start_kubectl k</code></pre>
<h3>Generate, don't type</h3>
<table><tr><th>Need</th><th>Command</th></tr>
<tr><td>Pod</td><td><code>k run web --image=nginx --labels=tier=front --port=80 $do</code></td></tr>
<tr><td>Deployment</td><td><code>k create deploy api --image=nginx --replicas=3 $do</code></td></tr>
<tr><td>Service</td><td><code>k expose deploy api --name=api-svc --port=8080 --target-port=80</code></td></tr>
<tr><td>NodePort</td><td><code>k expose deploy api --type=NodePort --port=80 $do</code> then add <code>nodePort:</code></td></tr>
<tr><td>ConfigMap / Secret</td><td><code>k create cm app --from-literal=K=V</code> · <code>k create secret generic db --from-literal=pw=x</code></td></tr>
<tr><td>Job / CronJob</td><td><code>k create job j --image=busybox -- sh -c 'echo hi'</code> · <code>k create cronjob c --image=busybox --schedule="*/5 * * * *" -- date</code></td></tr>
<tr><td>Role / binding</td><td><code>k create role r --verb=get,list --resource=pods</code> · <code>k create rolebinding rb --role=r --serviceaccount=ns:sa</code></td></tr>
<tr><td>Ingress</td><td><code>k create ingress web --rule="host/path=svc:80"</code></td></tr>
<tr><td>Temp debug pod</td><td><code>k run tmp --rm -it --image=busybox --restart=Never -- sh</code></td></tr>
</table>
<p>Anything without a generator (PV, PVC, NetworkPolicy, StorageClass, HTTPRoute): copy the example from the docs page, then edit it.</p>
<h3>Ask the API, not your memory</h3>
<pre><code>k explain pod.spec.containers.resources            # field docs, offline
k explain deploy.spec.strategy --recursive | less
k api-resources | grep -i netpol                    # short names and API groups</code></pre>
<h3>Getting specific output</h3>
<pre><code>k get pods -A --sort-by=.metadata.creationTimestamp
k get pods -o custom-columns=NAME:.metadata.name,NODE:.spec.nodeName
k get nodes -o jsonpath='{range .items[*]}{.metadata.name} {.status.nodeInfo.kubeletVersion}{"\\n"}{end}'
k get pods --field-selector=status.phase!=Running -A
k top pods -A --sort-by=memory | head            # needs metrics-server (RKE2 ships it)</code></pre>
<div class="note"><b>Writing output to a file</b>Many exam tasks end with "write the result to /opt/course/x.txt". Use <code>--no-headers</code> and custom-columns so the file holds exactly what's asked, then <code>cat</code> it to check.</div>`,
      lab: {
        intro: "<p>Speed drill. Use the generators, not hand-written YAML.</p>",
        steps: [
          { task: "Generate a pod manifest for <code>web</code> (image nginx, label tier=front, port 80) into <code>web.yaml</code> without creating it.", answer: "kubectl run web --image=nginx --labels=tier=front --port=80 --dry-run=client -o yaml > web.yaml",
            accept: ["(kubectl|k) run web( --image[ =]nginx(:\\S+)?| --labels[ =]tier=front| --port[ =]80| --dry-run=client| -o yaml| \\$do)+ > web\\.yaml"], output: "", note: "Same as: k run web --image=nginx --labels=tier=front --port=80 $do > web.yaml" },
          { task: "Create deployment <code>api</code> with image nginx and 3 replicas.", answer: "kubectl create deployment api --image=nginx --replicas=3",
            accept: ["(kubectl|k) create (deployment|deploy) api( --image[ =]nginx(:\\S+)?| --replicas[ =]3)+"], output: "deployment.apps/api created" },
          { task: "Expose it as service <code>api-svc</code> on port 8080, target port 80.", answer: "kubectl expose deployment api --name=api-svc --port=8080 --target-port=80",
            accept: ["(kubectl|k) expose (deployment|deploy)[ /]api( --name[ =]api-svc| --port[ =]8080| --target-port[ =]80)+"], output: "service/api-svc exposed" },
          { task: "Show the documentation for the <code>resources</code> field of a pod's containers.", answer: "kubectl explain pod.spec.containers.resources",
            accept: ["(kubectl|k) explain (pod|pods|po)\\.spec\\.containers\\.resources( --recursive)?"],
            output: "KIND:       Pod\nVERSION:    v1\n\nFIELD: resources <ResourceRequirements>\n\nDESCRIPTION:\n    Compute Resources required by this container. Cannot be updated.\n\nFIELDS:\n  claims\t<[]ResourceClaim>\n  limits\t<map[string]Quantity>\n  requests\t<map[string]Quantity>" },
          { task: "List all pods in all namespaces sorted by creation time.", answer: "kubectl get pods -A --sort-by=.metadata.creationTimestamp",
            accept: ["(kubectl|k) get (pods|pod|po) (-A|--all-namespaces) --sort-by[ =]\\.metadata\\.creationTimestamp", "(kubectl|k) get (pods|pod|po) --sort-by[ =]\\.metadata\\.creationTimestamp (-A|--all-namespaces)"],
            output: "NAMESPACE     NAME                                  READY   STATUS    AGE\nkube-system   etcd-cp1                              1/1     Running   41d\nkube-system   kube-apiserver-cp1                    1/1     Running   41d\n...\ndefault       api-7c9f8d6b5-x2kqp                   1/1     Running   12s" },
          { task: "Print pod names and the node each runs on, no header, using custom-columns <code>NAME:.metadata.name,NODE:.spec.nodeName</code>.", answer: "kubectl get pods -o custom-columns=NAME:.metadata.name,NODE:.spec.nodeName --no-headers",
            accept: ["(kubectl|k) get (pods|pod|po) -o custom-columns=NAME:\\.metadata\\.name,NODE:\\.spec\\.nodeName --no-headers", "(kubectl|k) get (pods|pod|po) --no-headers -o custom-columns=NAME:\\.metadata\\.name,NODE:\\.spec\\.nodeName"],
            output: "api-7c9f8d6b5-x2kqp   worker-1\napi-7c9f8d6b5-9dlwz   worker-2\napi-7c9f8d6b5-mmr4t   worker-1" },
          { task: "Force-delete pod <code>web</code> immediately (no grace period).", answer: "kubectl delete pod web --force --grace-period=0",
            accept: ["(kubectl|k) delete (pod|po|pods) web( --force| --grace-period[ =]0| \\$now)+"], output: "Warning: Immediate deletion does not wait for confirmation that the running resource has been terminated.\npod \"web\" force deleted" }
        ]
      },
      live: {
        id: "day1-speed", scope: "ns", timebox: 12,
        intro: "<p>Six exam-style tasks against your real cluster. Start a timer when setup finishes.</p>",
        tasks: [
          "In <code>cka-d1</code> create pod <code>web</code> (image nginx:1.27) with label <code>tier=front</code> and containerPort 80.",
          "Create deployment <code>api</code> (nginx:1.27), 3 replicas, in <code>cka-d1</code>.",
          "Expose <code>api</code> as ClusterIP service <code>api-svc</code>, port 8080 → targetPort 80.",
          "Create configmap <code>app-cfg</code> in <code>cka-d1</code> with <code>MODE=prod</code> and <code>LOG=debug</code>.",
          "Write the names of all kube-system pods, oldest first, one per line, to <code>~/cka-answers/d1-pods.txt</code>.",
          "Write <code>&lt;node&gt; &lt;kubelet-version&gt;</code> for every node, one per line, to <code>~/cka-answers/d1-nodes.txt</code>."
        ],
        solution: `<pre><code>k -n cka-d1 run web --image=nginx:1.27 --labels=tier=front --port=80
k -n cka-d1 create deploy api --image=nginx:1.27 --replicas=3
k -n cka-d1 expose deploy api --name=api-svc --port=8080 --target-port=80
k -n cka-d1 create cm app-cfg --from-literal=MODE=prod --from-literal=LOG=debug
k -n kube-system get pods --sort-by=.metadata.creationTimestamp -o custom-columns=N:.metadata.name --no-headers > ~/cka-answers/d1-pods.txt
k get nodes -o jsonpath='{range .items[*]}{.metadata.name} {.status.nodeInfo.kubeletVersion}{"\\n"}{end}' > ~/cka-answers/d1-nodes.txt</code></pre>`
      },
      quiz: [
        { q: "Fastest way to get a correct Deployment manifest you can edit?", o: ["Copy from memory", "<code>kubectl create deploy x --image=nginx --dry-run=client -o yaml &gt; x.yaml</code>", "kubectl get deploy -o yaml from another namespace", "Write it in the docs search box"], a: 1, why: "Generators give you valid YAML with the right apiVersion and structure. Edit from there." },
        { q: "Which resource has <b>no</b> imperative <code>kubectl create</code> generator?", o: ["Role", "CronJob", "PersistentVolumeClaim", "Ingress"], a: 2, why: "PV, PVC, NetworkPolicy and StorageClass have no generators. Copy them from the docs." },
        { q: "<code>kubectl explain deploy.spec.strategy</code> does what?", o: ["Shows the current strategy of a deployment", "Prints the schema docs for that field, offline from the API server", "Changes the strategy", "Opens the docs website"], a: 1, why: "It reads OpenAPI docs from the API server. Faster than the website for field names." },
        { q: "To list pods that aren't Running across all namespaces:", o: ["k get pods -A | grep -v Running", "k get pods -A --field-selector=status.phase!=Running", "Both work; the second is cleaner for scripts", "Neither"], a: 2, why: "Both work. The field selector avoids grepping out the header and pods that merely contain 'Running' in a name." },
        { q: "<code>export do=\"--dry-run=client -o yaml\"</code> then <code>k run x --image=nginx $do</code>. What happens?", o: ["Creates pod x", "Prints the pod's YAML without creating it", "Error", "Creates and prints"], a: 1, why: "client dry-run renders the object locally and stops." }
      ]
    },
    {
      id: "vim", title: "1.3 vim and the shell for YAML", tag: "core",
      blurb: "Five vim settings and a dozen keystrokes that make YAML editing painless. Plus heredocs, grep and less.",
      learn: `
<h3>~/.vimrc (type it at the start of the exam)</h3>
<pre><code>set expandtab tabstop=2 shiftwidth=2 autoindent
set number</code></pre>
<p>That's enough to stop tabs from breaking YAML. <code>syntax on</code> is usually already set.</p>
<h3>Keystrokes that matter</h3>
<table><tr><th>Keys</th><th>Does</th></tr>
<tr><td><code>:set paste</code> then <code>i</code></td><td>Paste from the docs without auto-indent wrecking it (<code>:set nopaste</code> after)</td></tr>
<tr><td><code>V</code> then <code>j</code>/<code>k</code>, then <code>&gt;</code> or <code>&lt;</code></td><td>Indent or dedent a block of lines</td></tr>
<tr><td><code>dd</code> · <code>5dd</code> · <code>yy</code> · <code>p</code></td><td>Delete line, delete 5 lines, copy line, paste below</td></tr>
<tr><td><code>u</code> · <code>Ctrl-r</code></td><td>Undo, redo</td></tr>
<tr><td><code>/text</code> then <code>n</code></td><td>Search, next match</td></tr>
<tr><td><code>:%s/old/new/g</code></td><td>Replace everywhere in the file</td></tr>
<tr><td><code>gg</code> · <code>G</code> · <code>:42</code></td><td>Top, bottom, line 42</td></tr>
<tr><td><code>:wq</code> · <code>:q!</code></td><td>Save and quit, quit without saving</td></tr></table>
<h3>Shell habits</h3>
<pre><code>cat &lt;&lt;EOF | k apply -f -          # apply YAML without a file
apiVersion: v1
kind: Namespace
metadata: { name: demo }
EOF
k get pod x -o yaml | grep -A5 resources   # 5 lines after the match
k describe pod x | less                     # /Events to jump, q to quit
journalctl -u kubelet --since "10 min ago" | tail -50
Ctrl-r                                       # reverse-search shell history</code></pre>
<div class="warn"><b>kubectl edit gotcha</b>Some fields can't be changed on a running pod (most of the pod spec). <code>kubectl edit</code> saves your edited copy to <code>/tmp/kubectl-edit-xxxx.yaml</code> and refuses. The fix: <code>k replace --force -f /tmp/kubectl-edit-xxxx.yaml</code>, which deletes and recreates the pod.</div>`,
      lab: {
        intro: "<p>Shell moves you'll use daily.</p>",
        steps: [
          { task: "Show 5 lines after the match for <code>resources</code> in pod <code>api-0</code>'s YAML.", answer: "kubectl get pod api-0 -o yaml | grep -A5 resources",
            accept: ["(kubectl|k) get (pod|po|pods) api-0 -o yaml \\| grep -A ?5 resources"], output: "    resources:\n      limits:\n        memory: 256Mi\n      requests:\n        cpu: 100m\n        memory: 128Mi" },
          { task: "You edited pod <code>api-0</code> and kubectl saved your copy to <code>/tmp/kubectl-edit-1234.yaml</code> because the field is immutable. Force-replace the pod from that file.", answer: "kubectl replace --force -f /tmp/kubectl-edit-1234.yaml",
            accept: ["(kubectl|k) replace (--force -f|-f \\S+ --force|--force --filename|--filename \\S+ --force)( /tmp/kubectl-edit-1234\\.yaml)?( --force)?", "(kubectl|k) replace --force -f /tmp/kubectl-edit-1234\\.yaml( --grace-period[ =]0)?"],
            output: "pod \"api-0\" deleted\npod/api-0 replaced" },
          { task: "Show the last 50 kubelet log lines from the past 10 minutes (journalctl).", answer: "journalctl -u kubelet --since \"10 min ago\" | tail -50",
            accept: ["(sudo )?journalctl -u kubelet( --since ['\"]10 min(utes)? ago['\"])?( --no-pager)?( \\| tail( -n)? ?-?50)?", "(sudo )?journalctl -u rke2-(server|agent)( --since ['\"]10 min(utes)? ago['\"])?( --no-pager)?( \\| tail( -n)? ?-?50)?"],
            output: "Dec 20 20:41:02 node1 kubelet[812]: I1220 20:41:02.114 kubelet.go:2421] \"SyncLoop ADD\" source=\"api\" pods=[\"default/api-0\"]\n...",
            note: "On RKE2 the kubelet runs under rke2-server/rke2-agent; its log is /var/lib/rancher/rke2/agent/logs/kubelet.log." }
        ]
      },
      quiz: [
        { q: "Pasting YAML from the docs into vim gives a staircase of indentation. Fix?", o: ["Use nano", "<code>:set paste</code> before inserting", "Turn off syntax", "Use tabs"], a: 1, why: "Paste mode disables auto-indent during the paste." },
        { q: "How do you indent 6 lines by one level in vim?", o: ["Press Tab 6 times", "<code>V</code>, select 6 lines, then <code>&gt;</code>", ":indent 6", "gg=G"], a: 1, why: "Visual line mode plus > shifts by shiftwidth (2 with the vimrc above)." },
        { q: "<code>kubectl edit pod x</code> fails because the field is immutable. Fastest recovery?", o: ["Start over", "<code>kubectl replace --force -f /tmp/kubectl-edit-*.yaml</code>", "kubectl patch", "Restart kubelet"], a: 1, why: "kubectl saves your edit; replace --force deletes and recreates the pod with it." }
      ]
    },
    {
      id: "rke2", title: "1.4 RKE2 node tour vs the kubeadm exam cluster", tag: "core", domain: "arch",
      blurb: "Your clusters run RKE2; the exam runs kubeadm. Same Kubernetes, different file paths. Learn both maps.",
      learn: `
<p>RKE2 (Rancher's government-focused distribution) packages the same upstream components as kubeadm, but puts everything under <code>/var/lib/rancher/rke2</code> and runs the kubelet and containerd from one systemd service. Your hands-on practice will be on RKE2; the exam uses kubeadm. You need to know both, so this table matters.</p>
<table><tr><th>Thing</th><th>kubeadm (exam)</th><th>RKE2 (your clusters)</th></tr>
<tr><td>Service(s)</td><td><code>kubelet</code> + <code>containerd</code></td><td><code>rke2-server</code> (control plane) / <code>rke2-agent</code> (worker)</td></tr>
<tr><td>Static pod manifests</td><td><code>/etc/kubernetes/manifests/</code></td><td><code>/var/lib/rancher/rke2/agent/pod-manifests/</code></td></tr>
<tr><td>Admin kubeconfig</td><td><code>/etc/kubernetes/admin.conf</code></td><td><code>/etc/rancher/rke2/rke2.yaml</code></td></tr>
<tr><td>kubectl / crictl</td><td>on PATH</td><td><code>/var/lib/rancher/rke2/bin/</code> (add to PATH)</td></tr>
<tr><td>containerd socket</td><td><code>/run/containerd/containerd.sock</code></td><td><code>/run/k3s/containerd/containerd.sock</code></td></tr>
<tr><td>crictl config</td><td><code>/etc/crictl.yaml</code></td><td><code>/var/lib/rancher/rke2/agent/etc/crictl.yaml</code></td></tr>
<tr><td>PKI / certs</td><td><code>/etc/kubernetes/pki/</code></td><td><code>/var/lib/rancher/rke2/server/tls/</code></td></tr>
<tr><td>kubelet config</td><td><code>/var/lib/kubelet/config.yaml</code></td><td>flags generated by rke2; set via <code>kubelet-arg</code> in config</td></tr>
<tr><td>Cluster config</td><td><code>kubeadm-config</code> ConfigMap / init flags</td><td><code>/etc/rancher/rke2/config.yaml</code></td></tr>
<tr><td>kubelet logs</td><td><code>journalctl -u kubelet</code></td><td><code>/var/lib/rancher/rke2/agent/logs/kubelet.log</code> + <code>journalctl -u rke2-server</code></td></tr>
<tr><td>etcd snapshot</td><td><code>etcdctl snapshot save</code> with certs</td><td><code>rke2 etcd-snapshot save</code> (etcdctl works too)</td></tr>
<tr><td>Add-ons (CNI, CoreDNS, ingress)</td><td>you install them</td><td>bundled HelmCharts in <code>/var/lib/rancher/rke2/server/manifests/</code></td></tr></table>
<h3>Make your RKE2 node feel like the exam</h3>
<pre><code># on an RKE2 server node, as root
export PATH=$PATH:/var/lib/rancher/rke2/bin
export KUBECONFIG=/etc/rancher/rke2/rke2.yaml
export CRI_CONFIG_FILE=/var/lib/rancher/rke2/agent/etc/crictl.yaml
alias k=kubectl
crictl ps                       # containers on this node
k get nodes -o wide</code></pre>
<p>Put those lines in <code>/root/.bashrc</code> on your practice nodes.</p>
<div class="note"><b>Cilium on RKE2</b>RKE2 ships Canal by default. Cilium is enabled with <code>cni: cilium</code> in <code>config.yaml</code> and tuned through a <code>HelmChartConfig</code> named <code>rke2-cilium</code> in kube-system. To change Cilium settings, edit that HelmChartConfig, not the DaemonSet. RKE2 re-renders the chart and overwrites manual changes.</div>`,
      live: {
        id: "day1-rke2", scope: "node", timebox: 15,
        intro: "<p>Run on an RKE2 <b>server</b> node as root. Read-only: nothing on the node changes. Each answer goes in its own file under <code>~/cka-answers/</code>.</p>",
        tasks: [
          "<code>d1-manifests.txt</code>: the directory the kubelet watches for static pod manifests",
          "<code>d1-crisock.txt</code>: the containerd socket path RKE2 uses",
          "<code>d1-cni.txt</code>: the name of the CNI DaemonSet in kube-system",
          "<code>d1-routing.txt</code>: Cilium's routing mode from its config (<code>tunnel</code> or <code>native</code>)",
          "<code>d1-etcd.txt</code>: the number of etcd pods in the cluster",
          "<code>d1-k8sver.txt</code>: this node's kubelet version exactly as <code>kubectl get nodes</code> shows it"
        ],
        solution: `<pre><code>echo /var/lib/rancher/rke2/agent/pod-manifests > ~/cka-answers/d1-manifests.txt
echo /run/k3s/containerd/containerd.sock > ~/cka-answers/d1-crisock.txt
k -n kube-system get ds                    # -> cilium
k -n kube-system get cm cilium-config -o jsonpath='{.data.routing-mode}'
k -n kube-system get pods -l component=etcd --no-headers | wc -l
k get node $(hostname -s) -o jsonpath='{.status.nodeInfo.kubeletVersion}'</code></pre>`,
        rke2: "On the exam the answers would be <code>/etc/kubernetes/manifests</code> and <code>/run/containerd/containerd.sock</code>. Learn both pairs."
      },
      quiz: [
        { q: "On an RKE2 node, where do you drop a static pod manifest?", o: ["/etc/kubernetes/manifests", "/var/lib/rancher/rke2/agent/pod-manifests", "/etc/rancher/rke2/manifests", "/var/lib/kubelet/pods"], a: 1, why: "RKE2's kubelet watches the agent pod-manifests dir. /var/lib/rancher/rke2/server/manifests is different: it holds HelmChart add-ons." },
        { q: "And on the kubeadm cluster in the exam?", o: ["/etc/kubernetes/manifests", "/var/lib/rancher/rke2/agent/pod-manifests", "/opt/manifests", "/etc/cni/net.d"], a: 0, why: "kubeadm's kubelet staticPodPath defaults to /etc/kubernetes/manifests (check /var/lib/kubelet/config.yaml if unsure)." },
        { q: "You change a Cilium setting by editing the cilium DaemonSet on RKE2. An hour later it's reverted. Why?", o: ["Cilium bug", "RKE2 manages Cilium as a HelmChart; change it through the rke2-cilium HelmChartConfig", "etcd rollback", "kube-proxy"], a: 1, why: "RKE2's helm controller reconciles bundled charts. HelmChartConfig is the supported override." },
        { q: "<code>crictl ps</code> on an RKE2 node errors about the runtime endpoint. Fix?", o: ["Install Docker", "Point crictl at RKE2's config: CRI_CONFIG_FILE=/var/lib/rancher/rke2/agent/etc/crictl.yaml", "Restart rke2-server", "Use kubectl instead"], a: 1, why: "RKE2's containerd listens on /run/k3s/containerd/containerd.sock, not the default path." },
        { q: "Where's the admin kubeconfig on an RKE2 server?", o: ["/etc/kubernetes/admin.conf", "/etc/rancher/rke2/rke2.yaml", "~/.kube/config always", "/var/lib/rancher/rke2/server/cred/admin.kubeconfig only"], a: 1, why: "rke2.yaml is written at startup. Copy it to ~/.kube/config and fix the server address for remote use." }
      ]
    }
  ],
  debrief: "<p>By now you should be able to create common objects in seconds and know your way around both node layouts. Tomorrow: how the cluster is built.</p>"
});
