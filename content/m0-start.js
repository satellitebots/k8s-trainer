K8S.add({
  id: "start", num: 0, short: "Start here", title: "Start here", noMock: true,
  blurb: "How the trainer works, the mental model for the whole course, and how to build a real lab cluster with Cilium on your own machine.",
  sections: [
    {
      id: "how", title: "How this trainer works",
      blurb: "Learn, terminal, quiz. What 'done' means and how the review list works.",
      learn: `
<p>Each section has up to three tabs:</p>
<ul>
<li><b>Learn</b>: the idea, with diagrams. Diagrams with a <b>Start walk</b> button are packet walks: step through them and the part of the picture that's active lights up while the caption explains what's happening.</li>
<li><b>Terminal</b>: a guided lab in a simulated shell. Each step expects a real command. It accepts the common spellings (short flags, long flags, <code>k</code> for <code>kubectl</code> is not accepted on purpose, so you build the habit of typing the real thing). Type <code>hint</code> or <code>answer</code> if stuck. Output shown is realistic but canned.</li>
<li><b>Quiz</b>: multiple choice with an explanation for every answer. 80% marks the quiz part of a section done.</li>
</ul>
<p>A section's dot fills half when you've started it and fully when both the lab and quiz are done. Progress is saved in your browser only.</p>
<div class="tip"><b>Use a real cluster too</b>The simulated terminal teaches the commands and what their output means. Run the same commands on a real cluster afterward (next section shows how to build one in five minutes). Reading output on a live system is where it actually sticks.</div>
<h3>The one mental model for the whole course</h3>
<p>Almost every Kubernetes networking question comes down to four questions about a packet:</p>
<ol>
<li><b>Who gave this pod its IP, and how does the node know where it lives?</b> (CNI plugin, IPAM, routes)</li>
<li><b>How does a packet leave the pod and reach another node?</b> (veth, bridge or eBPF, overlay or native routing)</li>
<li><b>How does a Service IP turn into a real pod IP?</b> (kube-proxy iptables/IPVS, or Cilium eBPF load balancing)</li>
<li><b>Is anything allowed to drop it?</b> (NetworkPolicy, host firewall, MTU, conntrack)</li>
</ol>
<figure>
<svg viewBox="0 0 760 170" role="img" aria-label="Four layers of the packet path">
  <rect class="bx blue" x="10" y="40" width="170" height="80"/><text x="95" y="72" text-anchor="middle" class="t-b">1. Addressing</text><text x="95" y="92" text-anchor="middle" class="t-sm">CNI · IPAM · routes</text>
  <rect class="bx green" x="200" y="40" width="170" height="80"/><text x="285" y="72" text-anchor="middle" class="t-b">2. Forwarding</text><text x="285" y="92" text-anchor="middle" class="t-sm">veth · bridge/eBPF · overlay</text>
  <rect class="bx yellow" x="390" y="40" width="170" height="80"/><text x="475" y="72" text-anchor="middle" class="t-b">3. Services</text><text x="475" y="92" text-anchor="middle" class="t-sm">ClusterIP → pod IP</text>
  <rect class="bx red" x="580" y="40" width="170" height="80"/><text x="665" y="72" text-anchor="middle" class="t-b">4. Filtering</text><text x="665" y="92" text-anchor="middle" class="t-sm">policy · firewall · MTU</text>
  <path class="ln" d="M180 80 H200 M370 80 H390 M560 80 H580"/>
  <text x="380" y="150" text-anchor="middle" class="t-sm">When something breaks, find which of the four layers it broke in first.</text>
</svg>
</figure>`
    },
    {
      id: "lab-setup", title: "Build a lab cluster with Cilium",
      blurb: "kind cluster with no default CNI, then Cilium with kube-proxy replacement. The same commands work on any Linux box or WSL2.",
      learn: `
<p>You want a cluster where you control the CNI. <a href="https://kind.sigs.k8s.io/">kind</a> (Kubernetes in Docker) runs each node as a container, so a three-node cluster fits on a laptop. By default kind installs its own simple CNI (kindnet); we turn that off and install Cilium ourselves.</p>
<h3>What you need</h3>
<ul><li>Docker (or Podman) on Linux, macOS or WSL2</li><li><code>kind</code>, <code>kubectl</code>, <code>helm</code>, and the <code>cilium</code> CLI</li></ul>
<h3>kind config</h3>
<p>Create it with <code>kind create cluster --name lab --config kind-cilium.yaml</code>. The control-plane node is then called <code>lab-control-plane</code>.</p>
<pre><code># kind-cilium.yaml
kind: Cluster
apiVersion: kind.x-k8s.io/v1alpha4
nodes:
- role: control-plane
- role: worker
- role: worker
networking:
  disableDefaultCNI: true     # no kindnet, we bring Cilium
  kubeProxyMode: none         # Cilium replaces kube-proxy
  podSubnet: 10.244.0.0/16
  serviceSubnet: 10.96.0.0/12</code></pre>
<p>Until a CNI is installed, nodes show <code>NotReady</code> and CoreDNS pods sit in <code>Pending</code>. That's expected and a good thing to see once: it proves the kubelet won't mark a node ready without a working pod network.</p>
<h3>Install Cilium</h3>
<pre><code>cilium install --set kubeProxyReplacement=true \\
  --set k8sServiceHost=lab-control-plane --set k8sServicePort=6443
cilium status --wait
cilium connectivity test   # optional, takes a few minutes</code></pre>
<div class="note"><b>Why k8sServiceHost?</b>With kube-proxy gone, nothing is translating the <code>kubernetes</code> Service IP for the Cilium agent itself when it starts. So the agent has to be told the real API server address directly. Chicken and egg.</div>
<p>Add Hubble for flow visibility: <code>cilium hubble enable --ui</code>, then <code>cilium hubble port-forward &amp;</code> and <code>hubble observe</code>.</p>`,
      lab: {
        intro: "<p>Build the cluster from the config above and get Cilium running. The config file <code>kind-cilium.yaml</code> is already in your home directory.</p>",
        steps: [
          { task: "Create the cluster named <code>lab</code> using <code>kind-cilium.yaml</code>.", answer: "kind create cluster --name lab --config kind-cilium.yaml",
            accept: ["kind create cluster (--name[ =]lab (--config|--config=) ?kind-cilium\\.yaml|(--config|--config=) ?kind-cilium\\.yaml --name[ =]lab)"],
            hint: "kind create cluster, with --name and --config", output: "Creating cluster \"lab\" ...\n ✓ Ensuring node image (kindest/node:v1.34.0)\n ✓ Preparing nodes 📦 📦 📦\n ✓ Writing configuration 📜\n ✓ Starting control-plane 🕹️\n ✓ Installing StorageClass 💾\n ✓ Joining worker nodes 🚜\nSet kubectl context to \"kind-lab\"" },
          { task: "List the nodes. Notice their status.", answer: "kubectl get nodes", accept: ["kubectl get (nodes|node|no)( -o wide)?"],
            output: "NAME                STATUS     ROLES           AGE   VERSION\nlab-control-plane   NotReady   control-plane   45s   v1.34.0\nlab-worker          NotReady   <none>          25s   v1.34.0\nlab-worker2         NotReady   <none>          25s   v1.34.0", note: "NotReady: no CNI yet, so the kubelet reports NetworkReady=false." },
          { task: "Check the CoreDNS pods in kube-system (use the label <code>k8s-app=kube-dns</code>).", answer: "kubectl -n kube-system get pods -l k8s-app=kube-dns",
            accept: ["kubectl (-n kube-system|--namespace[ =]kube-system) get (pods|pod|po) (-l|--selector)[ =]k8s-app=kube-dns", "kubectl get (pods|pod|po) (-n kube-system|--namespace[ =]kube-system) (-l|--selector)[ =]k8s-app=kube-dns", "kubectl get (pods|pod|po) (-l|--selector)[ =]k8s-app=kube-dns (-n kube-system|--namespace[ =]kube-system)"],
            output: "NAME                       READY   STATUS    RESTARTS   AGE\ncoredns-7c65d6cfc9-4xk2p   0/1     Pending   0          50s\ncoredns-7c65d6cfc9-qz8wd   0/1     Pending   0          50s", note: "Pending: the scheduler won't place them on NotReady nodes." },
          { task: "Install Cilium with kube-proxy replacement, pointing it at <code>lab-control-plane</code> port 6443.", answer: "cilium install --set kubeProxyReplacement=true --set k8sServiceHost=lab-control-plane --set k8sServicePort=6443",
            accept: ["cilium install( --set [a-zA-Z0-9.]+=[^ ]+)+"], hint: "cilium install --set kubeProxyReplacement=true --set k8sServiceHost=... --set k8sServicePort=...",
            output: "🔮 Auto-detected Kubernetes kind: kind\nℹ️  Using Cilium version 1.20.5\n🔮 Auto-detected cluster name: kind-lab\n🔮 Auto-detected kube-proxy has not been installed\nℹ️  Cilium will fully replace all functionalities of kube-proxy" },
          { task: "Wait for Cilium to report healthy.", answer: "cilium status --wait", accept: ["cilium status --wait"],
            output: "    /¯¯\\\n /¯¯\\__/¯¯\\    Cilium:             OK\n \\__/¯¯\\__/    Operator:           OK\n /¯¯\\__/¯¯\\    Envoy DaemonSet:    OK\n \\__/¯¯\\__/    Hubble Relay:       disabled\n    \\__/       ClusterMesh:        disabled\n\nDaemonSet              cilium             Desired: 3, Ready: 3/3, Available: 3/3\nDeployment             cilium-operator    Desired: 1, Ready: 1/1, Available: 1/1" },
          { task: "List the nodes again.", answer: "kubectl get nodes", accept: ["kubectl get (nodes|node|no)( -o wide)?"],
            output: "NAME                STATUS   ROLES           AGE     VERSION\nlab-control-plane   Ready    control-plane   4m10s   v1.34.0\nlab-worker          Ready    <none>          3m50s   v1.34.0\nlab-worker2         Ready    <none>          3m50s   v1.34.0", note: "Ready. The CNI config landed in /etc/cni/net.d and the kubelet picked it up." }
        ],
        outro: "Your cluster is up. Every later lab assumes this cluster."
      }
    }
  ]
});

K8S.cheatsheet = `
<h1>Cheatsheet</h1>
<p class="lede">The commands that come up again and again, grouped by the question you're trying to answer.</p>
<h2>Where is it running, what IP did it get?</h2>
<pre><code>kubectl get pods -o wide                      # pod IP + node
kubectl get pods -A -o wide --field-selector spec.nodeName=&lt;node&gt;
kubectl get nodes -o wide                     # node InternalIP
kubectl get node &lt;n&gt; -o jsonpath='{.spec.podCIDR}'</code></pre>
<h2>Services and endpoints</h2>
<pre><code>kubectl get svc,endpointslices -n &lt;ns&gt;
kubectl describe svc &lt;svc&gt;                     # Endpoints line empty = selector matches nothing
kubectl get endpointslices -l kubernetes.io/service-name=&lt;svc&gt;
kubectl run tmp --rm -it --image=nicolaka/netshoot -- bash   # debug pod with every net tool</code></pre>
<h2>DNS</h2>
<pre><code>kubectl exec -it &lt;pod&gt; -- cat /etc/resolv.conf
kubectl exec -it &lt;pod&gt; -- nslookup kubernetes.default
kubectl -n kube-system logs -l k8s-app=kube-dns</code></pre>
<h2>Inside a pod's network namespace (from the node)</h2>
<pre><code>crictl ps | grep &lt;name&gt;; crictl inspect &lt;id&gt; | grep -i pid
nsenter -t &lt;pid&gt; -n ip addr
nsenter -t &lt;pid&gt; -n ip route
nsenter -t &lt;pid&gt; -n tcpdump -ni eth0
kubectl debug -it &lt;pod&gt; --image=nicolaka/netshoot --target=&lt;container&gt;</code></pre>
<h2>Linux plumbing</h2>
<pre><code>ip -br link; ip -br addr; ip route; ip neigh
ip -d link show &lt;dev&gt;                         # vxlan id, mtu, gso sizes
bridge fdb show dev &lt;vxlan&gt;
iptables-save | grep KUBE-SVC                  # kube-proxy iptables mode
ipvsadm -Ln                                    # kube-proxy ipvs mode
conntrack -L | grep &lt;ip&gt;
ss -tnp</code></pre>
<h2>Cilium</h2>
<pre><code>cilium status --verbose
cilium config view | grep -i -E 'routing|tunnel|kube-proxy|masq'
kubectl -n kube-system exec ds/cilium -- cilium-dbg service list
kubectl -n kube-system exec ds/cilium -- cilium-dbg endpoint list
kubectl -n kube-system exec ds/cilium -- cilium-dbg bpf lb list
kubectl -n kube-system exec ds/cilium -- cilium-dbg monitor --type drop
hubble observe --pod &lt;ns&gt;/&lt;pod&gt; --verdict DROPPED
cilium connectivity test</code></pre>
<h2>Policy</h2>
<pre><code>kubectl get netpol,cnp,ccnp -A
kubectl -n kube-system exec ds/cilium -- cilium-dbg policy get
hubble observe --verdict DROPPED --type policy-verdict</code></pre>
`;
