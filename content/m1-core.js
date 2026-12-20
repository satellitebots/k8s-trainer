K8S.lib({
  id: "core", num: 1, short: "Core concepts", title: "Kubernetes core concepts",
  blurb: "The control plane, the node agents, and what really happens between kubectl apply and a running pod. Workloads, labels and selectors, and kubectl fluency.",
  sections: [
    {
      id: "arch", title: "1.1 Architecture and the life of a pod",
      blurb: "API server, etcd, scheduler, controllers, kubelet, container runtime, CNI. Who talks to whom.",
      learn: `
<p>Kubernetes is a set of control loops around one database. Everything goes through the <b>API server</b>; it's the only component that talks to <b>etcd</b>. Every other piece watches the API server for objects it cares about and works to make reality match.</p>
<div class="walk" data-steps='[
 {"hl":["kubectl","a1","api"],"t":"You run <code>kubectl apply -f deploy.yaml</code>. kubectl sends a REST request to the API server, which authenticates, authorizes (RBAC), runs admission controllers and validates the object."},
 {"hl":["api","a2","etcd"],"t":"The API server writes the Deployment to <b>etcd</b>. That is the only durable state in the cluster."},
 {"hl":["cm","a3","api"],"t":"The <b>controller manager</b> is watching Deployments. It creates a ReplicaSet, and the ReplicaSet controller creates Pod objects. The pods have no <code>nodeName</code> yet."},
 {"hl":["sched","a4","api"],"t":"The <b>scheduler</b> watches for pods with no node. It filters nodes (resources, taints, affinity), scores the rest, and writes <code>spec.nodeName</code> back through the API server. This is called binding."},
 {"hl":["kubelet","a5","api"],"t":"The <b>kubelet</b> on that node watches for pods bound to it and sees the new one."},
 {"hl":["kubelet","a6","cri"],"t":"kubelet asks the container runtime (containerd or CRI-O) over CRI to create the <b>pod sandbox</b>: the pause container that holds the pod&apos;s network namespace."},
 {"hl":["cri","a7","cni"],"t":"The runtime calls the <b>CNI plugin</b> with ADD. The plugin creates the pod&apos;s interface, assigns an IP (IPAM), sets routes. This is the moment the pod gets on the network."},
 {"hl":["kubelet","a5","api"],"t":"Then the app containers start inside that sandbox. kubelet reports status and the pod IP back to the API server. Now Services can find it through EndpointSlices."}
]'>
<figure>
<svg viewBox="0 0 760 330">
  <rect data-id="kubectl" class="bx gray" x="20" y="30" width="110" height="44"/><text x="75" y="57" text-anchor="middle">kubectl</text>
  <rect class="ghost" x="170" y="10" width="570" height="140" rx="10"/><text x="185" y="28" class="t-sm">control plane</text>
  <rect data-id="api" class="bx blue" x="330" y="40" width="140" height="50"/><text x="400" y="70" text-anchor="middle" class="t-b">kube-apiserver</text>
  <rect data-id="etcd" class="bx purple" x="590" y="40" width="120" height="50"/><text x="650" y="70" text-anchor="middle">etcd</text>
  <rect data-id="sched" class="bx yellow" x="190" y="100" width="130" height="38"/><text x="255" y="124" text-anchor="middle">scheduler</text>
  <rect data-id="cm" class="bx yellow" x="480" y="100" width="170" height="38"/><text x="565" y="124" text-anchor="middle">controller-manager</text>
  <path data-id="a1" class="ln" d="M130 52 H330"/>
  <path data-id="a2" class="ln" d="M470 65 H590"/>
  <path data-id="a3" class="ln" d="M520 100 L450 90"/>
  <path data-id="a4" class="ln" d="M300 100 L360 90"/>
  <rect class="ghost" x="170" y="175" width="570" height="140" rx="10"/><text x="185" y="193" class="t-sm">worker node</text>
  <rect data-id="kubelet" class="bx green" x="330" y="200" width="140" height="44"/><text x="400" y="227" text-anchor="middle" class="t-b">kubelet</text>
  <rect data-id="cri" class="bx green" x="200" y="260" width="200" height="40"/><text x="300" y="285" text-anchor="middle">containerd / CRI-O</text>
  <rect data-id="cni" class="bx red" x="470" y="260" width="140" height="40"/><text x="540" y="285" text-anchor="middle">CNI plugin</text>
  <rect class="bx gray" x="620" y="200" width="100" height="44"/><text x="670" y="227" text-anchor="middle" class="t-sm">kube-proxy*</text>
  <path data-id="a5" class="ln" d="M400 200 V90"/>
  <path data-id="a6" class="ln" d="M370 244 L320 260"/>
  <path data-id="a7" class="ln" d="M400 280 H470"/>
</svg>
<figcaption>*kube-proxy is optional when the CNI (Cilium) does service load balancing itself.</figcaption>
</figure>
</div>
<h3>Things people get wrong</h3>
<ul>
<li><b>The scheduler doesn't start pods.</b> It only writes a node name. The kubelet starts them.</li>
<li><b>The API server doesn't push.</b> Components open long-lived <i>watch</i> connections and react to changes. If the API server is down, running pods keep running; nothing new happens.</li>
<li><b>The kubelet is not a pod.</b> It's a systemd service on the node. Same for the container runtime. On kubeadm clusters the control plane components <i>are</i> static pods that the kubelet runs from <code>/etc/kubernetes/manifests</code>.</li>
<li><b>CNI is called by the runtime, not by Kubernetes directly.</b> The kubelet tells the runtime to make a sandbox; the runtime reads <code>/etc/cni/net.d/</code> and executes the plugin binary from <code>/opt/cni/bin/</code>.</li>
</ul>
<table><tr><th>Component</th><th>Runs where</th><th>If it dies</th></tr>
<tr><td>kube-apiserver</td><td>control plane</td><td>No changes possible; existing pods keep running</td></tr>
<tr><td>etcd</td><td>control plane (or external)</td><td>API server can't read/write; lose quorum and the cluster is frozen</td></tr>
<tr><td>scheduler</td><td>control plane</td><td>New pods stay Pending</td></tr>
<tr><td>controller-manager</td><td>control plane</td><td>No self-healing: dead pods aren't replaced, endpoints stop updating</td></tr>
<tr><td>kubelet</td><td>every node</td><td>Node goes NotReady after ~40s; pods evicted after the toleration timeout (default 5 min)</td></tr>
<tr><td>CNI agent (e.g. cilium DaemonSet)</td><td>every node</td><td>Existing pods usually keep forwarding (eBPF programs stay loaded); new pods can't get networking</td></tr>
</table>`,
      lab: {
        intro: "<p>Look at the control plane of your kind cluster.</p>",
        steps: [
          { task: "List all pods in <code>kube-system</code> with the node they run on.", answer: "kubectl -n kube-system get pods -o wide",
            accept: ["kubectl (-n kube-system|--namespace[ =]kube-system) get (pods|pod|po) -o wide", "kubectl get (pods|pod|po) (-n kube-system|--namespace[ =]kube-system) -o wide", "kubectl get (pods|pod|po) -o wide (-n kube-system|--namespace[ =]kube-system)"],
            output: "NAME                                        READY   STATUS    IP           NODE\ncilium-2xk8d                                1/1     Running   172.18.0.3   lab-worker\ncilium-9qnzv                                1/1     Running   172.18.0.2   lab-control-plane\ncilium-tm4lp                                1/1     Running   172.18.0.4   lab-worker2\ncilium-operator-6d9b5c8f7-wl2rn             1/1     Running   172.18.0.3   lab-worker\ncoredns-7c65d6cfc9-4xk2p                    1/1     Running   10.244.1.87  lab-worker\ncoredns-7c65d6cfc9-qz8wd                    1/1     Running   10.244.2.14  lab-worker2\netcd-lab-control-plane                      1/1     Running   172.18.0.2   lab-control-plane\nkube-apiserver-lab-control-plane            1/1     Running   172.18.0.2   lab-control-plane\nkube-controller-manager-lab-control-plane   1/1     Running   172.18.0.2   lab-control-plane\nkube-scheduler-lab-control-plane            1/1     Running   172.18.0.2   lab-control-plane",
            note: "Control plane and cilium pods use the NODE IP (hostNetwork). CoreDNS gets a pod IP from 10.244.x." },
          { task: "On the control-plane node, list the static pod manifests. (You're already shelled into it: list <code>/etc/kubernetes/manifests</code>.)", answer: "ls /etc/kubernetes/manifests",
            accept: ["ls( -l| -la| -al)? /etc/kubernetes/manifests/?"],
            output: "etcd.yaml  kube-apiserver.yaml  kube-controller-manager.yaml  kube-scheduler.yaml", note: "The kubelet runs these directly. Edit a file and the kubelet restarts that component." },
          { task: "See which CNI config the runtime will use: list <code>/etc/cni/net.d</code>.", answer: "ls /etc/cni/net.d",
            accept: ["ls( -l| -la| -al)? /etc/cni/net.d/?"], output: "05-cilium.conflist", note: "The runtime uses the first file in lexical order. Leftover configs from an old CNI here cause weird bugs." },
          { task: "Print it.", answer: "cat /etc/cni/net.d/05-cilium.conflist", accept: ["cat /etc/cni/net.d/05-cilium\\.conflist"],
            output: '{\n  "cniVersion": "0.3.1",\n  "name": "cilium",\n  "plugins": [\n    {\n       "type": "cilium-cni",\n       "enable-debug": false,\n       "log-file": "/var/run/cilium/cilium-cni.log"\n    }\n  ]\n}',
            note: "type: cilium-cni means the runtime will exec /opt/cni/bin/cilium-cni." },
          { task: "Check the kubelet is running as a systemd service.", answer: "systemctl status kubelet", accept: ["(sudo )?systemctl status kubelet(\\.service)?( --no-pager)?"],
            output: "● kubelet.service - kubelet: The Kubernetes Node Agent\n     Loaded: loaded (/etc/systemd/system/kubelet.service; enabled)\n     Active: active (running) since Tue 2026-12-15 20:11:04 UTC; 22min ago\n   Main PID: 211 (kubelet)" }
        ]
      },
      quiz: [
        { q: "Which component writes <code>spec.nodeName</code> on a new pod?", o: ["kubelet", "kube-scheduler", "kube-controller-manager", "kube-apiserver on its own"], a: 1, why: "The scheduler picks a node and binds the pod by writing nodeName through the API server. The kubelet on that node then notices and starts it." },
        { q: "The API server is down for 10 minutes. What happens to running pods?", o: ["They are evicted after 5 minutes", "They keep running and serving traffic", "They restart in a loop", "Only pods with PodDisruptionBudgets survive"], a: 1, why: "The data plane doesn't depend on the API server minute to minute. kubelets keep containers running; existing routes and eBPF/iptables rules keep forwarding. You just can't change anything." },
        { q: "Who actually executes the CNI plugin binary?", o: ["The kubelet, directly", "The container runtime (containerd/CRI-O)", "The CNI DaemonSet pod", "kube-proxy"], a: 1, why: "The kubelet asks the runtime over CRI to create a sandbox. The runtime reads /etc/cni/net.d and runs the plugin from /opt/cni/bin. The DaemonSet agent (e.g. cilium-agent) is what the plugin binary talks to." },
        { q: "Which component is the only one that talks to etcd?", o: ["kube-scheduler", "kube-controller-manager", "kube-apiserver", "kubelet"], a: 2, why: "Everything else goes through the API server. That's what makes RBAC, admission and validation apply uniformly." },
        { q: "A node's kubelet stops. Roughly what happens?", o: ["Pods move immediately", "Node goes NotReady in under a minute; pods get evicted after the default 5-minute toleration", "Nothing until someone cordons the node", "etcd deletes the node object"], a: 1, why: "Node lease stops renewing, node controller marks NotReady (~40s), then the not-ready/unreachable taints trigger eviction after tolerationSeconds (300 by default)." },
        { q: "What is the 'pause' container for?", o: ["It pauses the pod during upgrades", "It holds the pod's Linux namespaces (network, IPC) so app containers can join and restart without losing the IP", "It runs health checks", "It's the CNI plugin"], a: 1, why: "The sandbox container owns the network namespace. App containers join it. If an app container crashes and restarts, the pod keeps its IP because the namespace is still held by pause." }
      ]
    },
    {
      id: "workloads", title: "1.2 Workloads, labels and selectors",
      blurb: "Pods, ReplicaSets, Deployments, DaemonSets. Labels are how everything finds everything, including Services.",
      learn: `
<p>A <b>Pod</b> is one or more containers sharing a network namespace (one IP, one port space, <code>localhost</code> between them) and optionally volumes. You almost never create pods directly; you create a controller that keeps the right number alive.</p>
<table><tr><th>Controller</th><th>What it guarantees</th><th>Networking relevance</th></tr>
<tr><td>Deployment → ReplicaSet</td><td>N identical pods, rolling updates</td><td>Pods are cattle: new pod, new IP. Never hardcode pod IPs.</td></tr>
<tr><td>StatefulSet</td><td>Stable names (<code>db-0</code>, <code>db-1</code>), ordered start, stable storage</td><td>Gets stable DNS names via a headless Service: <code>db-0.db.ns.svc.cluster.local</code></td></tr>
<tr><td>DaemonSet</td><td>One pod per (matching) node</td><td>How CNI agents, kube-proxy and node exporters run</td></tr>
<tr><td>Job / CronJob</td><td>Run to completion</td><td>-</td></tr></table>
<h3>Labels and selectors</h3>
<p>Labels are key/value pairs on any object. Selectors pick objects by label. This one mechanism ties the whole system together:</p>
<figure>
<svg viewBox="0 0 760 210">
  <rect class="bx blue" x="20" y="20" width="200" height="60"/><text x="120" y="45" text-anchor="middle" class="t-b">Deployment web</text><text x="120" y="64" text-anchor="middle" class="t-mono">selector: app=web</text>
  <rect class="bx yellow" x="20" y="130" width="200" height="60"/><text x="120" y="155" text-anchor="middle" class="t-b">Service web</text><text x="120" y="174" text-anchor="middle" class="t-mono">selector: app=web</text>
  <rect class="bx red" x="540" y="130" width="200" height="60"/><text x="640" y="155" text-anchor="middle" class="t-b">NetworkPolicy</text><text x="640" y="174" text-anchor="middle" class="t-mono">podSelector: app=web</text>
  <rect class="bx green" x="300" y="20" width="160" height="40"/><text x="380" y="45" text-anchor="middle" class="t-mono">pod app=web</text>
  <rect class="bx green" x="300" y="75" width="160" height="40"/><text x="380" y="100" text-anchor="middle" class="t-mono">pod app=web</text>
  <rect class="bx gray" x="300" y="150" width="160" height="40"/><text x="380" y="175" text-anchor="middle" class="t-mono">pod app=db</text>
  <path class="ln-a" d="M220 50 L300 40 M220 50 L300 95 M220 160 L300 40 M220 160 L300 95 M540 160 L460 40 M540 160 L460 95"/>
</svg>
<figcaption>Deployment, Service and NetworkPolicy each select pods independently, by label. Nothing links them except matching labels.</figcaption>
</figure>
<div class="warn"><b>Classic bug</b>A Service with a typo in its selector (<code>app: wev</code>) is perfectly valid. It just selects zero pods, has no endpoints, and connections to it time out or get refused. First thing to check on any "service doesn't work" ticket: <code>kubectl get endpointslices -l kubernetes.io/service-name=web</code>.</div>
<h3>Readiness gates traffic</h3>
<p>A pod only shows up as a <i>ready</i> endpoint of a Service once its <b>readinessProbe</b> passes. Liveness failures restart the container; readiness failures just pull it out of load balancing. A pod that's Running but 0/1 Ready gets no Service traffic, which is usually what you want during startup.</p>`,
      lab: {
        intro: "<p>Create a small deployment and see how labels connect things.</p>",
        steps: [
          { task: "Create a deployment named <code>web</code> with image <code>nginx:1.27</code> and 3 replicas.", answer: "kubectl create deployment web --image=nginx:1.27 --replicas=3",
            accept: ["kubectl create (deployment|deploy) web (--image[ =]nginx:1\\.27 --replicas[ =]3|--replicas[ =]3 --image[ =]nginx:1\\.27)"], output: "deployment.apps/web created" },
          { task: "Show the pods with their labels.", answer: "kubectl get pods --show-labels", accept: ["kubectl get (pods|pod|po) --show-labels( -o wide)?", "kubectl get (pods|pod|po) -o wide --show-labels"],
            output: "NAME                   READY   STATUS    RESTARTS   AGE   LABELS\nweb-6d4cf56db6-5kq2m   1/1     Running   0          20s   app=web,pod-template-hash=6d4cf56db6\nweb-6d4cf56db6-gt7xw   1/1     Running   0          20s   app=web,pod-template-hash=6d4cf56db6\nweb-6d4cf56db6-r9vlc   1/1     Running   0          20s   app=web,pod-template-hash=6d4cf56db6",
            note: "kubectl create deployment adds app=web. pod-template-hash ties pods to their ReplicaSet." },
          { task: "Show the pods with IPs and nodes.", answer: "kubectl get pods -o wide", accept: ["kubectl get (pods|pod|po) -o wide", "kubectl get (pods|pod|po) -l app=web -o wide"],
            output: "NAME                   READY   STATUS    IP            NODE\nweb-6d4cf56db6-5kq2m   1/1     Running   10.244.1.12   lab-worker\nweb-6d4cf56db6-gt7xw   1/1     Running   10.244.2.31   lab-worker2\nweb-6d4cf56db6-r9vlc   1/1     Running   10.244.1.40   lab-worker",
            note: "Pods on lab-worker are in 10.244.1.0/24, lab-worker2 in 10.244.2.0/24: each node got its own podCIDR." },
          { task: "Delete one pod by name (<code>web-6d4cf56db6-5kq2m</code>) and watch the ReplicaSet replace it.", answer: "kubectl delete pod web-6d4cf56db6-5kq2m", accept: ["kubectl delete (pod|pods|po) web-6d4cf56db6-5kq2m"],
            output: "pod \"web-6d4cf56db6-5kq2m\" deleted" },
          { task: "List pods with IPs again.", answer: "kubectl get pods -o wide", accept: ["kubectl get (pods|pod|po) -o wide", "kubectl get (pods|pod|po) -l app=web -o wide"],
            output: "NAME                   READY   STATUS    IP            NODE\nweb-6d4cf56db6-gt7xw   1/1     Running   10.244.2.31   lab-worker2\nweb-6d4cf56db6-r9vlc   1/1     Running   10.244.1.40   lab-worker\nweb-6d4cf56db6-xb8n4   1/1     Running   10.244.2.77   lab-worker2",
            note: "New name, new IP, possibly a different node. This is why Services exist." },
          { task: "Select only pods with label <code>app=web</code> using a selector, output just names.", answer: "kubectl get pods -l app=web -o name", accept: ["kubectl get (pods|pod|po) (-l|--selector)[ =]app=web -o name"],
            output: "pod/web-6d4cf56db6-gt7xw\npod/web-6d4cf56db6-r9vlc\npod/web-6d4cf56db6-xb8n4" }
        ]
      },
      quiz: [
        { q: "A Deployment's pod gets deleted and recreated. What changes?", o: ["Nothing; it keeps its name and IP", "It gets a new name and usually a new IP", "It keeps its IP but gets a new name", "It keeps its name but gets a new IP"], a: 1, why: "ReplicaSet pods are interchangeable: new random suffix, new IP from the node's pool. StatefulSets are the controller that gives stable names." },
        { q: "Two containers in the same pod need to talk. What address do they use?", o: ["The pod's ClusterIP", "localhost", "The node IP", "Each container's own IP"], a: 1, why: "Containers in a pod share one network namespace, so one IP and one loopback. They must not both bind the same port." },
        { q: "A Service has zero endpoints, but pods are Running. Most likely cause?", o: ["kube-proxy is down", "Selector labels don't match the pod labels, or pods aren't Ready", "The CNI is broken", "The Service type is wrong"], a: 1, why: "Endpoints come from the selector matching Ready pods. Check labels with --show-labels and readiness with the READY column." },
        { q: "Which controller is the normal way to run a CNI agent on every node?", o: ["Deployment with replicas = node count", "StatefulSet", "DaemonSet", "Static pod on the control plane"], a: 2, why: "DaemonSets put exactly one pod on each matching node, including nodes added later." },
        { q: "A readiness probe starts failing on one pod. What happens?", o: ["Container restarts", "Pod is removed from Service endpoints but keeps running", "Pod is deleted", "Node is cordoned"], a: 1, why: "Readiness controls traffic; liveness controls restarts. Mixing them up is a common outage cause (liveness probes that check a dependency, restart-looping the whole fleet)." }
      ]
    },
    {
      id: "kubectl", title: "1.3 kubectl you'll actually use",
      blurb: "describe, logs, exec, jsonpath, events, debug. The read-only investigation toolkit.",
      learn: `
<p>Ninety percent of investigation is five commands. Learn their flags and you'll move fast.</p>
<table><tr><th>Need</th><th>Command</th></tr>
<tr><td>What's wrong with this object?</td><td><code>kubectl describe pod/x</code> (read the Events at the bottom first)</td></tr>
<tr><td>What did the app say?</td><td><code>kubectl logs x -c container --previous</code> (<code>--previous</code> = the crashed run)</td></tr>
<tr><td>Run something inside</td><td><code>kubectl exec -it x -- sh</code></td></tr>
<tr><td>Image has no shell or tools</td><td><code>kubectl debug -it x --image=nicolaka/netshoot --target=app</code></td></tr>
<tr><td>Recent cluster events</td><td><code>kubectl get events -A --sort-by=.lastTimestamp</code></td></tr>
<tr><td>One field, scriptable</td><td><code>kubectl get pod x -o jsonpath='{.status.podIP}'</code></td></tr>
</table>
<h3>jsonpath in two minutes</h3>
<pre><code># every pod IP
kubectl get pods -o jsonpath='{.items[*].status.podIP}'
# name and IP per line
kubectl get pods -o jsonpath='{range .items[*]}{.metadata.name}{"\\t"}{.status.podIP}{"\\n"}{end}'
# each node's podCIDR
kubectl get nodes -o custom-columns=NODE:.metadata.name,CIDR:.spec.podCIDR</code></pre>
<div class="tip"><b>Ephemeral debug containers</b><code>kubectl debug --target</code> adds a container to a running pod that shares its process and network namespace. You get tcpdump, dig, curl, ss inside the pod's network without rebuilding the image. On hardened clusters this may be blocked by policy; then use <code>nsenter</code> from the node (module 9).</div>`,
      lab: {
        intro: "<p>Pull specific facts out of the cluster.</p>",
        steps: [
          { task: "Print each node's name and podCIDR using custom-columns (<code>NODE:.metadata.name,CIDR:.spec.podCIDR</code>).", answer: "kubectl get nodes -o custom-columns=NODE:.metadata.name,CIDR:.spec.podCIDR",
            accept: ["kubectl get (nodes|node|no) -o custom-columns=NODE:\\.metadata\\.name,CIDR:\\.spec\\.podCIDR"],
            output: "NODE                CIDR\nlab-control-plane   10.244.0.0/24\nlab-worker          10.244.1.0/24\nlab-worker2         10.244.2.0/24",
            note: "With Cilium's default cluster-pool IPAM, Cilium allocates its own per-node CIDRs (shown in CiliumNode objects); with kubernetes IPAM mode it uses these." },
          { task: "Get just the pod IP of <code>web-6d4cf56db6-gt7xw</code> with jsonpath.", answer: "kubectl get pod web-6d4cf56db6-gt7xw -o jsonpath='{.status.podIP}'",
            accept: ["kubectl get (pod|pods|po) web-6d4cf56db6-gt7xw -o (jsonpath|jsonpath=)['\"]?(=)?\\{\\.status\\.podIP\\}['\"]?", "kubectl get (pod|pods|po) web-6d4cf56db6-gt7xw -o jsonpath=['\"]?\\{\\.status\\.podIP\\}['\"]?"],
            output: "10.244.2.31" },
          { task: "Attach a netshoot debug container to that pod, targeting container <code>nginx</code>.", answer: "kubectl debug -it web-6d4cf56db6-gt7xw --image=nicolaka/netshoot --target=nginx",
            accept: ["kubectl debug (-it|-ti|-i -t|-t -i) (pod/)?web-6d4cf56db6-gt7xw (--image[ =]nicolaka/netshoot --target[ =]nginx|--target[ =]nginx --image[ =]nicolaka/netshoot)", "kubectl debug (pod/)?web-6d4cf56db6-gt7xw (-it|-ti) (--image[ =]nicolaka/netshoot --target[ =]nginx|--target[ =]nginx --image[ =]nicolaka/netshoot)"],
            output: "Targeting container \"nginx\". If you don't see processes from this container it may be because the container runtime doesn't support this feature.\nDefaulting debug container name to debugger-v7q2k.\nIf you don't see a command prompt, try pressing enter.\nweb-6d4cf56db6-gt7xw:~#" },
          { task: "Inside the debug container, show the interfaces briefly.", answer: "ip -br addr", accept: ["ip -br (addr|a|address)( show)?", "ip -brief (addr|a|address)( show)?"],
            output: "lo               UNKNOWN        127.0.0.1/8 ::1/128\neth0@if14        UP             10.244.2.31/32 fe80::a8c1:abff:fe3e:12c4/64",
            note: "eth0@if14: this is one end of a veth pair; the other end is ifindex 14 on the node. /32 is a Cilium thing (module 5)." },
          { task: "Show which ports are listening.", answer: "ss -tlnp", accept: ["ss -(tlnp|tlpn|lntp|ltnp|tnlp|ntlp|plnt|tln|ltn|nlt)"],
            output: "State   Recv-Q  Send-Q   Local Address:Port   Peer Address:Port  Process\nLISTEN  0       511            0.0.0.0:80          0.0.0.0:*\nLISTEN  0       511               [::]:80             [::]:*",
            note: "nginx's socket shows up because you share its network namespace, even though nginx is a different container." }
        ]
      },
      quiz: [
        { q: "A pod is in CrashLoopBackOff. Which command shows the logs from the run that crashed?", o: ["kubectl logs pod", "kubectl logs pod --previous", "kubectl describe pod", "kubectl get events"], a: 1, why: "Plain logs shows the current (just restarted, maybe empty) container. --previous shows the last terminated one." },
        { q: "Your app image is distroless (no shell). Best way to run tcpdump in its network namespace?", o: ["kubectl exec -it pod -- tcpdump", "kubectl debug -it pod --image=nicolaka/netshoot --target=app", "Rebuild the image with tcpdump", "kubectl port-forward"], a: 1, why: "An ephemeral debug container joins the pod's namespaces with whatever image you choose." },
        { q: "Where do you look first when a pod is stuck Pending?", o: ["kubectl logs", "Events at the bottom of kubectl describe pod", "The CNI logs", "etcd"], a: 1, why: "Pending means not scheduled or not started. The scheduler writes the reason (Insufficient cpu, taints, unbound PVC) as an event. There are no logs yet because no container ran." },
        { q: "What does <code>eth0@if14</code> inside a pod tell you?", o: ["eth0 is VLAN 14", "eth0 is a veth whose peer is interface index 14 in another namespace (the node)", "eth0 has 14 IPs", "It's the 14th pod on the node"], a: 1, why: "The @ifN suffix is the peer's ifindex. On the node, ip link | grep '^14:' finds the host side." }
      ]
    }
  ]
});
