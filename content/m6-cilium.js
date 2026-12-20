K8S.lib({
  id: "cilium", num: 6, short: "Cilium & eBPF", title: "Cilium and eBPF deep dive",
  blurb: "eBPF hooks and maps, Cilium's agent and datapath, identities, kube-proxy replacement, routing modes and the performance features (host routing, BIG TCP, netkit), and Hubble.",
  intro: `<p class="lede">Cilium replaces most of what modules 2 to 4 built out of iptables and routing tables with eBPF programs and maps. Same packet journey, different machinery. This is the module to go slow on.</p>`,
  sections: [
    {
      id: "ebpf", title: "6.1 eBPF in one sitting",
      blurb: "Programs, hook points, maps, the verifier. Just enough to read Cilium's datapath.",
      learn: `
<p><b>eBPF</b> lets you load small programs into the kernel that run when an event happens: a packet arrives, a socket connects, a syscall fires. Before loading, the <b>verifier</b> proves the program terminates and only touches memory it's allowed to. Then it's <b>JIT-compiled</b> to native code. Programs keep state and share data with user space through <b>maps</b> (hash tables, arrays, LRU caches, ring buffers).</p>
<h3>Where networking programs attach</h3>
<div class="walk" data-steps='[
 {"hl":["nic","xdp"],"t":"<b>XDP</b> runs in the NIC driver, before the kernel allocates a socket buffer (skb). Fastest possible hook: can drop, pass, bounce back out (XDP_TX) or redirect. Cilium uses it for NodePort/LB acceleration and DDoS-style prefilters. Needs driver support for native mode."},
 {"hl":["xdp","tci"],"t":"<b>tc ingress</b> (now <b>tcx</b> on 6.6+ kernels) runs after the skb exists, on any device including veths. This is Cilium&apos;s workhorse: policy, Service LB for external traffic, routing, NAT, on the node NICs and on each pod&apos;s host-side veth."},
 {"hl":["tci","stack"],"t":"If the program returns OK, the packet continues into the normal kernel stack: netfilter, routing, sockets. Cilium&apos;s goal is to skip as much of this as possible with redirects."},
 {"hl":["sock","stack"],"t":"<b>cgroup/socket hooks</b> fire on syscalls like <code>connect()</code>, <code>sendmsg()</code>, <code>bind()</code>. Cilium rewrites the destination at connect time for Service IPs: the app connects to the ClusterIP, the socket is really created to a pod IP, and no per-packet NAT is needed at all."},
 {"hl":["stack","tce","nic2"],"t":"<b>tc egress</b> runs as packets leave a device. Cilium handles masquerading and encapsulation here on the node NIC."},
 {"hl":["redir"],"t":"The key trick: <code>bpf_redirect_peer()</code> and <code>bpf_redirect_neigh()</code> move a packet from one device straight to another (e.g. NIC → pod veth peer), skipping the host stack. That&apos;s what “eBPF host routing” means."}
]'>
<figure>
<svg viewBox="0 0 760 250">
  <rect data-id="nic" class="bx gray" x="10" y="100" width="80" height="44"/><text x="50" y="127" text-anchor="middle">NIC rx</text>
  <rect data-id="xdp" class="bx red" x="110" y="100" width="90" height="44"/><text x="155" y="120" text-anchor="middle" class="t-b">XDP</text><text x="155" y="136" text-anchor="middle" class="t-sm">driver</text>
  <rect data-id="tci" class="bx red" x="220" y="100" width="110" height="44"/><text x="275" y="120" text-anchor="middle" class="t-b">tc/tcx ingress</text><text x="275" y="136" text-anchor="middle" class="t-sm">skb</text>
  <rect data-id="stack" class="bx blue" x="350" y="90" width="170" height="64"/><text x="435" y="114" text-anchor="middle" class="t-b">kernel stack</text><text x="435" y="132" text-anchor="middle" class="t-sm">netfilter · routing · TCP</text>
  <rect data-id="sock" class="bx purple" x="350" y="10" width="170" height="50"/><text x="435" y="31" text-anchor="middle" class="t-b">cgroup / socket hooks</text><text x="435" y="48" text-anchor="middle" class="t-sm">connect() · sendmsg()</text>
  <rect data-id="tce" class="bx red" x="540" y="100" width="110" height="44"/><text x="595" y="120" text-anchor="middle" class="t-b">tc/tcx egress</text>
  <rect data-id="nic2" class="bx gray" x="670" y="100" width="80" height="44"/><text x="710" y="127" text-anchor="middle">NIC tx</text>
  <path class="ln" d="M90 122 H110 M200 122 H220 M330 122 H350 M520 122 H540 M650 122 H670 M435 60 V90"/>
  <path data-id="redir" class="ln-a dash" d="M275 144 V200 H595 V144"/><text x="435" y="218" text-anchor="middle" class="t-sm">bpf_redirect: skip the host stack</text>
  <rect class="bx yellow" x="20" y="185" width="150" height="50"/><text x="95" y="206" text-anchor="middle" class="t-b">BPF maps</text><text x="95" y="223" text-anchor="middle" class="t-sm">ct · lb · ipcache · policy</text>
</svg>
</figure>
</div>
<h3>Maps Cilium relies on</h3>
<table><tr><th>Map</th><th>Holds</th></tr>
<tr><td><code>cilium_ipcache</code></td><td>IP/CIDR → security identity (+ tunnel endpoint)</td></tr>
<tr><td><code>cilium_lxc</code></td><td>Local endpoints: pod IP → ifindex, MAC, endpoint ID</td></tr>
<tr><td><code>cilium_policy_*</code></td><td>Per-endpoint allowed (identity, port, proto) tuples</td></tr>
<tr><td><code>cilium_lb4_services_v2</code>, <code>_backends</code></td><td>Service frontends and their backends</td></tr>
<tr><td><code>cilium_ct4_global</code>, <code>cilium_snat_v4_external</code></td><td>Cilium's own connection tracking and NAT tables (not netfilter's)</td></tr></table>
<div class="note"><b>Kernel version matters</b>Each eBPF feature arrived in a specific kernel. Distribution kernels (RHEL especially) backport features, so <code>uname -r</code> lies in both directions. Cilium probes for features at startup; trust <code>cilium status --verbose</code> over version tables.</div>`,
      quiz: [
        { q: "Which hook runs earliest on packet receive?", o: ["tc ingress", "XDP", "cgroup connect", "netfilter PREROUTING"], a: 1, why: "XDP runs in the driver before an skb is allocated. That's why it's the fastest place to drop or redirect." },
        { q: "What does the eBPF verifier guarantee?", o: ["The program is fast", "The program terminates and only accesses memory safely", "The program is signed", "The program has no bugs"], a: 1, why: "Safety, not correctness. A verified program can still implement the wrong logic." },
        { q: "How does Cilium's socket-level load balancing avoid per-packet NAT for ClusterIP traffic from pods?", o: ["It uses IPVS", "It rewrites the destination in the connect() syscall hook, so the socket connects to the backend pod directly", "It uses DNS", "It uses XDP"], a: 1, why: "The app thinks it connected to the ClusterIP; the kernel socket is actually to the pod IP. getpeername() is translated back." },
        { q: "Where does Cilium store connection tracking state when kube-proxy replacement is on?", o: ["netfilter conntrack", "Its own BPF CT maps (cilium_ct4_global etc.)", "etcd", "The kubelet"], a: 1, why: "That's why the netfilter 'table full' and DNS insert race problems largely go away, and why conntrack -L shows little for pod traffic." },
        { q: "bpf_redirect_peer() is used to:", o: ["Send a packet to user space", "Move a packet directly into a veth's peer (the pod side) without going through the host stack", "Drop a packet", "Duplicate a packet"], a: 1, why: "It's one of the helpers behind eBPF host routing: NIC ingress → pod, skipping netfilter and the routing layer." }
      ]
    },
    {
      id: "arch", title: "6.2 Cilium architecture, endpoints and identities",
      blurb: "Agent, operator, CNI plugin, Envoy, Hubble. The cilium_host device, lxc veths, and identity-based policy.",
      learn: `
<table><tr><th>Component</th><th>Runs as</th><th>Does</th></tr>
<tr><td>cilium-agent</td><td>DaemonSet, hostNetwork</td><td>Watches K8s, compiles and loads eBPF programs, manages maps, allocates IPs, runs policy and the Hubble server</td></tr>
<tr><td>cilium-operator</td><td>Deployment</td><td>Cluster-wide tasks: IPAM CIDR allocation, garbage-collecting identities, CRD management</td></tr>
<tr><td>cilium-cni</td><td>Binary in /opt/cni/bin</td><td>Called by the runtime on ADD/DEL; asks the local agent to set up the endpoint</td></tr>
<tr><td>cilium-envoy</td><td>DaemonSet (default since 1.16)</td><td>L7 proxy for HTTP/gRPC/Kafka policy, Ingress and Gateway API</td></tr>
<tr><td>Hubble relay / UI</td><td>Deployment</td><td>Aggregates flows from all agents</td></tr></table>
<h3>Devices on a Cilium node</h3>
<ul>
<li><code>lxcXXXX</code>: host side of each pod's veth. eBPF programs on its tc ingress see every packet the pod sends.</li>
<li><code>cilium_host</code> / <code>cilium_net</code>: a veth pair in the host namespace. <code>cilium_host</code> carries the node's router IP that pods use as their gateway.</li>
<li><code>cilium_vxlan</code> or <code>cilium_geneve</code>: tunnel device in overlay mode.</li>
<li>The physical NIC gets tc programs for NodePort, masquerade and host firewall.</li></ul>
<h3>Same-node pod to pod</h3>
<div class="walk" data-steps='[
 {"hl":["pa"],"t":"Pod A (10.244.1.12) sends to Pod B (10.244.1.40). Pod A has IP 10.244.1.12/32 and a default route via the node&apos;s cilium_host IP, so every packet goes to the host side of its veth. There&apos;s no shared L2 between pods."},
 {"hl":["la","prog"],"t":"The packet appears on <code>lxcA</code>&apos;s tc ingress, where Cilium&apos;s <code>cil_from_container</code> program runs."},
 {"hl":["prog","maps"],"t":"The program looks up the destination in <code>cilium_lxc</code>: it&apos;s a local endpoint. It looks up the source and destination identities in <code>cilium_ipcache</code>, checks Pod B&apos;s policy map for (srcIdentity, port, proto), and creates or updates the CT entry."},
 {"hl":["prog","lb","pb"],"t":"Allowed: <code>bpf_redirect_peer</code> sends the packet straight into Pod B&apos;s namespace. No bridge, no iptables, no host routing table lookup."},
 {"hl":["prog","drop"],"t":"Denied: the program drops it and emits a drop event with reason “Policy denied”. That&apos;s what you see in <code>hubble observe --verdict DROPPED</code>."}
]'>
<figure>
<svg viewBox="0 0 760 240">
  <rect class="ghost" x="15" y="15" width="730" height="210" rx="10"/><text x="30" y="34" class="t-sm">node · cilium_host 10.244.1.1</text>
  <rect data-id="pa" class="bx green" x="40" y="50" width="130" height="50"/><text x="105" y="72" text-anchor="middle" class="t-b">Pod A</text><text x="105" y="89" text-anchor="middle" class="t-sm">10.244.1.12/32</text>
  <rect data-id="pb" class="bx green" x="590" y="50" width="130" height="50"/><text x="655" y="72" text-anchor="middle" class="t-b">Pod B</text><text x="655" y="89" text-anchor="middle" class="t-sm">10.244.1.40/32</text>
  <rect data-id="la" class="bx blue" x="40" y="140" width="130" height="40"/><text x="105" y="165" text-anchor="middle" class="t-mono">lxcA (tc ingress)</text>
  <rect data-id="lb" class="bx blue" x="590" y="140" width="130" height="40"/><text x="655" y="165" text-anchor="middle" class="t-mono">lxcB</text>
  <rect data-id="prog" class="bx red" x="250" y="135" width="200" height="50"/><text x="350" y="156" text-anchor="middle" class="t-b">cil_from_container</text><text x="350" y="173" text-anchor="middle" class="t-sm">lookup · policy · CT</text>
  <rect data-id="maps" class="bx yellow" x="250" y="55" width="200" height="45"/><text x="350" y="75" text-anchor="middle" class="t-b">BPF maps</text><text x="350" y="91" text-anchor="middle" class="t-sm">lxc · ipcache · policy · ct</text>
  <rect data-id="drop" class="bx gray" x="470" y="190" width="100" height="28"/><text x="520" y="209" text-anchor="middle" class="t-sm">drop + event</text>
  <path class="ln" d="M105 100 V140 M170 160 H250 M350 135 V100 M450 160 H590 M655 140 V100 M450 180 L470 200"/>
</svg>
</figure>
</div>
<h3>Identities</h3>
<p>Cilium hashes a pod's security-relevant labels (namespace, service account, app labels) into a numeric <b>identity</b>. All pods with the same labels share it, cluster-wide. Policy maps store identities, so scaling a Deployment from 3 to 300 pods changes nothing in the policy maps on other nodes, only the ipcache entries that map new IPs to the existing identity. Reserved identities: <code>1</code> host, <code>2</code> world, <code>4</code> health, <code>6</code> remote-node, <code>7</code> kube-apiserver.</p>`,
      lab: {
        intro: "<p>Inspect the agent on <code>lab-worker</code>. Commands run in the cilium pod there via <code>kubectl -n kube-system exec ds/cilium --</code>, but to save typing, this shell is already inside it.</p>", prompt: "root@lab-worker:/home/cilium#",
        steps: [
          { task: "Show agent status, brief.", answer: "cilium-dbg status", accept: ["cilium(-dbg)? status( --brief)?"],
            output: "KVStore:                 Disabled\nKubernetes:              Ok   1.34 (v1.34.0) [linux/amd64]\nKubeProxyReplacement:    True   [eth0  172.18.0.3 fc00:c111::3 (Direct Routing)]\nHost firewall:           Disabled\nCNI Chaining:            none\nCilium:                  Ok   1.20.5\nNodeMonitor:             Listening for events on 8 CPUs with 64x4096 of shared memory\nIPAM:                    IPv4: 6/254 allocated from 10.244.1.0/24\nRouting:                 Network: Tunnel [vxlan]   Host: BPF\nMasquerading:            BPF   [eth0]   10.244.0.0/16 [IPv4: Enabled, IPv6: Disabled]\nController Status:       42/42 healthy\nProxy Status:            OK\nCluster health:          3/3 reachable",
            note: "Routing: Tunnel [vxlan], Host: BPF. Host routing is eBPF because KPR and BPF masquerading are both on." },
          { task: "List local endpoints.", answer: "cilium-dbg endpoint list", accept: ["cilium(-dbg)? (endpoint|ep) (list|ls)"],
            output: "ENDPOINT   POLICY (ingress)   POLICY (egress)   IDENTITY   LABELS (source:key[=value])                     IPv4          STATUS\n           ENFORCEMENT        ENFORCEMENT\n412        Disabled           Disabled          1          reserved:host                                                  ready\n1734       Disabled           Disabled          48211      k8s:app=web k8s:io.kubernetes.pod.namespace=default   10.244.1.40   ready\n2208       Disabled           Disabled          48211      k8s:app=web k8s:io.kubernetes.pod.namespace=default   10.244.1.12   ready\n3301       Disabled           Disabled          29871      k8s:k8s-app=kube-dns k8s:io.kubernetes.pod...         10.244.1.87   ready",
            note: "Both web pods share identity 48211. Policy enforcement is Disabled because no policy selects them yet." },
          { task: "Get details of identity <code>48211</code>.", answer: "cilium-dbg identity get 48211", accept: ["cilium(-dbg)? identity get 48211"],
            output: "ID      LABELS\n48211   k8s:app=web\n        k8s:io.cilium.k8s.namespace.labels.kubernetes.io/metadata.name=default\n        k8s:io.cilium.k8s.policy.cluster=default\n        k8s:io.cilium.k8s.policy.serviceaccount=default\n        k8s:io.kubernetes.pod.namespace=default" },
          { task: "Show the host-side devices Cilium created (<code>ip -br link</code>).", answer: "ip -br link", accept: ["ip -br (link|l)( show)?", "ip -brief (link|l)( show)?"],
            output: "lo               UNKNOWN  00:00:00:00:00:00\neth0@if9         UP       02:42:ac:12:00:03\ncilium_net@cilium_host UP 3a:f1:20:b7:4c:1e\ncilium_host@cilium_net UP 9e:22:0a:51:c8:7d\ncilium_vxlan     UNKNOWN  d2:14:9f:80:2a:66\nlxc_health@if11  UP       6e:aa:31:0f:92:c4\nlxc8c21f0e3@if13 UP       a2:5b:6d:13:e0:44\nlxc1f0a9b2c@if15 UP       0e:8d:41:77:b9:12" },
          { task: "Look up which identity the ipcache holds for <code>10.244.2.31</code> (a pod on another node): <code>cilium-dbg ip get 10.244.2.31</code>.", answer: "cilium-dbg ip get 10.244.2.31", accept: ["cilium(-dbg)? ip get 10\\.244\\.2\\.31(/32)?"],
            output: "IP                LABELS                                          SOURCE\n10.244.2.31/32    k8s:app=web k8s:io.kubernetes.pod.namespace=default   custom-resource\n                  identity=48211 tunnelendpoint=172.18.0.4",
            note: "Same identity as local web pods, plus the node to tunnel to. This one entry is all the remote node info policy and routing need." }
        ]
      },
      quiz: [
        { q: "Why does a Cilium pod get a /32 address?", o: ["To save IPs", "So every packet, even to same-node pods, goes to the host-side veth where eBPF programs run", "IPv6 compatibility", "It's required by CNI"], a: 1, why: "No shared subnet means no direct L2 between pods. Everything passes through lxc tc ingress, where Cilium enforces policy and routes." },
        { q: "A Deployment scales from 3 to 300 pods. What happens to policy maps on other nodes?", o: ["Every node adds 297 entries per policy rule", "Nothing; the pods share one identity. Only ipcache gets new IP → identity entries", "Policies must be reapplied", "The operator rewrites all CNPs"], a: 1, why: "Identity-based enforcement decouples policy size from pod count." },
        { q: "Which component allocates per-node pod CIDRs in cluster-pool IPAM mode?", o: ["cilium-agent", "cilium-operator", "kube-controller-manager", "cilium-cni"], a: 1, why: "The operator writes CIDRs into CiliumNode objects; each agent allocates individual IPs from its node's CIDR." },
        { q: "What is reserved identity 2?", o: ["host", "world (anything outside the cluster)", "health", "kube-apiserver"], a: 1, why: "1 host, 2 world, 3 unmanaged, 4 health, 5 init, 6 remote-node, 7 kube-apiserver, 8 ingress." },
        { q: "The cilium agent pod on a node restarts. What happens to running pods' traffic?", o: ["Everything drops until it's back", "Existing eBPF programs and maps stay loaded, so forwarding continues; new pods and policy changes wait", "Pods restart", "Traffic falls back to iptables"], a: 1, why: "Programs are attached to devices and maps are pinned in /sys/fs/bpf. The agent restores state on start." }
      ]
    },
    {
      id: "kpr", title: "6.3 Kube-proxy replacement and Service load balancing",
      blurb: "Socket LB for in-cluster clients, tc/XDP LB for external traffic, Maglev and DSR.",
      learn: `
<p>With <code>kubeProxyReplacement=true</code>, Cilium implements ClusterIP, NodePort, LoadBalancer, externalIPs and hostPort in eBPF. kube-proxy and its iptables rules go away entirely.</p>
<h3>Two paths</h3>
<div class="two">
<div><h4>From a pod (east-west)</h4><p><b>Socket LB</b> at the cgroup <code>connect()</code> hook picks a backend once and connects the socket straight to it. Per-packet cost: zero. Works for TCP and connected UDP. The backend sees the client pod's real IP.</p></div>
<div><h4>From outside (north-south)</h4><p><b>tc (or XDP) LB</b> on the node NIC matches NodePort/LB traffic, picks a backend, DNATs, and if the backend is on another node forwards it there. Optional <b>DSR</b> (direct server return) lets the backend reply straight to the client instead of back through the first node.</p></div>
</div>
<div class="walk" data-steps='[
 {"hl":["cl","n1"],"t":"An external client hits node1:31847 (a NodePort). Cilium&apos;s program on node1&apos;s eth0 (tc ingress, or XDP if acceleration is on) looks up the frontend in <code>cilium_lb4_services_v2</code>."},
 {"hl":["n1","mag"],"t":"It picks a backend. Default is random; with <code>loadBalancer.algorithm=maglev</code> it uses consistent hashing so every node picks the same backend for a given flow, which keeps connections stable if traffic shifts between nodes."},
 {"hl":["n1","w","n2","pb"],"t":"The backend is on node2. In SNAT mode (default), node1 rewrites the source to its own IP and forwards to node2. The reply must come back through node1 to be un-NATed."},
 {"hl":["pb","n2","dsr","cl"],"t":"In <b>DSR</b> mode, node1 forwards without SNAT and passes the original service address along (IP option, Geneve option or IPIP). node2&apos;s backend replies straight to the client. Saves a hop and keeps the client IP. Needs an underlay that won&apos;t drop asymmetric traffic."}
]'>
<figure>
<svg viewBox="0 0 760 220">
  <rect data-id="cl" class="bx gray" x="20" y="85" width="110" height="46"/><text x="75" y="112" text-anchor="middle">client</text>
  <rect data-id="n1" class="bx blue" x="200" y="40" width="160" height="60"/><text x="280" y="63" text-anchor="middle" class="t-b">node1 eth0</text><text x="280" y="82" text-anchor="middle" class="t-sm">tc / XDP LB</text>
  <rect data-id="mag" class="bx yellow" x="200" y="140" width="160" height="40"/><text x="280" y="165" text-anchor="middle" class="t-sm">lb map · Maglev table</text>
  <rect data-id="n2" class="bx blue" x="460" y="40" width="140" height="60"/><text x="530" y="75" text-anchor="middle" class="t-b">node2</text>
  <rect data-id="pb" class="bx green" x="630" y="45" width="110" height="50"/><text x="685" y="75" text-anchor="middle">backend pod</text>
  <path class="ln" d="M130 100 L200 75 M280 100 V140 M600 70 H630"/>
  <path data-id="w" class="ln" d="M360 70 H460"/>
  <path data-id="dsr" class="ln-a dash" d="M685 95 V200 H75 V131"/><text x="380" y="195" text-anchor="middle" class="t-sm">DSR reply path</text>
</svg>
</figure>
</div>
<h3>Useful commands</h3>
<pre><code>kubectl -n kube-system exec ds/cilium -- cilium-dbg service list
kubectl -n kube-system exec ds/cilium -- cilium-dbg bpf lb list
kubectl -n kube-system exec ds/cilium -- cilium-dbg status --verbose | grep -A20 KubeProxyReplacement</code></pre>
<div class="warn"><b>Things that break when you remove kube-proxy</b>Anything that assumed iptables Service rules exist: some service meshes, host processes that read <code>iptables-save</code>, or NodeLocal DNSCache configs that hook iptables. Also, Cilium needs <code>k8sServiceHost</code>/<code>k8sServicePort</code> to reach the API server before it can program the kubernetes Service.</div>`,
      lab: {
        intro: "<p>Inspect Cilium's Service tables. Shell is inside the cilium agent on lab-worker.</p>", prompt: "root@lab-worker:/home/cilium#",
        steps: [
          { task: "List services Cilium has programmed.", answer: "cilium-dbg service list", accept: ["cilium(-dbg)? (service|svc) (list|ls)"],
            output: "ID   Frontend               Service Type   Backend\n1    10.96.0.1:443/TCP      ClusterIP      1 => 172.18.0.2:6443/TCP (active)\n2    10.96.0.10:53/UDP      ClusterIP      1 => 10.244.1.87:53/UDP (active)\n                                           2 => 10.244.2.14:53/UDP (active)\n7    10.96.44.10:80/TCP     ClusterIP      1 => 10.244.1.40:80/TCP (active)\n                                           2 => 10.244.2.31:80/TCP (active)\n                                           3 => 10.244.2.77:80/TCP (active)\n8    172.18.0.3:31847/TCP   NodePort       1 => 10.244.1.40:80/TCP (active)\n                                           2 => 10.244.2.31:80/TCP (active)\n                                           3 => 10.244.2.77:80/TCP (active)\n9    0.0.0.0:31847/TCP      NodePort       (same backends)" },
          { task: "Dump the raw BPF LB map.", answer: "cilium-dbg bpf lb list", accept: ["cilium(-dbg)? bpf lb (list|ls)"],
            output: "SERVICE ADDRESS        BACKEND ADDRESS (REVNAT_ID) (SLOT)\n10.96.44.10:80/TCP     0.0.0.0:0 (7) (0) [ClusterIP, non-routable]\n10.96.44.10:80/TCP     10.244.1.40:80/TCP (7) (1)\n10.96.44.10:80/TCP     10.244.2.31:80/TCP (7) (2)\n10.96.44.10:80/TCP     10.244.2.77:80/TCP (7) (3)",
            note: "Slot 0 is the service entry itself; slots 1..N are backends. REVNAT_ID is used to translate replies back." },
          { task: "Confirm there are no kube-proxy iptables rules on the node (count lines matching KUBE-SVC in iptables-save).", answer: "iptables-save | grep -c KUBE-SVC",
            accept: ["iptables-save( -t nat)? \\| grep -c KUBE-SVC", "iptables-save( -t nat)? \\| grep KUBE-SVC \\| wc -l"], output: "0" }
        ]
      },
      quiz: [
        { q: "With Cilium KPR, a pod connects to a ClusterIP. Where is the backend chosen?", o: ["In iptables PREROUTING", "At the connect() syscall via a cgroup eBPF hook (socket LB)", "In CoreDNS", "In the NIC"], a: 1, why: "Socket LB picks once per connection, so packets carry the pod IP from the start." },
        { q: "What does DSR change?", o: ["Backends reply directly to the client instead of via the ingress node", "DNS resolution", "Encryption", "The Service port"], a: 0, why: "Direct server return removes the return hop and preserves client IP without externalTrafficPolicy: Local." },
        { q: "Why use Maglev consistent hashing for NodePort/LB traffic?", o: ["It encrypts traffic", "All nodes pick the same backend for a flow, so connections survive the upstream LB shifting traffic between nodes", "It's required for IPv6", "It's faster than random"], a: 1, why: "With random selection, a flow that arrives on a different node mid-connection may land on another backend and break." },
        { q: "After enabling KPR and removing kube-proxy, what must still be cleaned up?", o: ["Nothing", "Leftover KUBE-* iptables rules from kube-proxy", "CoreDNS", "The CNI config"], a: 1, why: "kube-proxy doesn't remove its rules when the DaemonSet is deleted. Stale rules can intercept traffic. Run kube-proxy --cleanup or reboot nodes." }
      ]
    },
    {
      id: "perf", title: "6.4 Routing modes and performance features",
      blurb: "Tunnel vs native, legacy vs eBPF host routing, BPF masquerade, Bandwidth Manager, BIG TCP and netkit, and which kernel each needs.",
      learn: `
<p>Cilium's throughput story is about removing work from each packet's path. Each feature below removes some, and most need a minimum kernel.</p>
<h3>Legacy vs eBPF host routing</h3>
<div class="walk" data-steps='[
 {"hl":["nic","tc"],"t":"A packet for a local pod arrives on the node NIC. Cilium&apos;s tc program runs either way."},
 {"hl":["tc","ns","ipt","rt","lx"],"t":"<b>Legacy host routing</b>: the program passes the packet up the host stack. It goes through netfilter (iptables), the routing table, then down to the pod&apos;s lxc veth, and crosses into the pod namespace. Every layer costs CPU."},
 {"hl":["tc","fast","pod"],"t":"<b>eBPF host routing</b>: the program does the route lookup itself (bpf_fib_lookup) and calls <code>bpf_redirect_peer()</code> to put the packet straight into the pod. netfilter and the host routing layer are skipped. Requires kernel 5.10+, KPR and BPF masquerade. <code>cilium status</code> shows “Host Routing: BPF”."},
 {"hl":["pod","nk"],"t":"<b>netkit</b> (kernel 6.8+) replaces the veth pair itself with a device whose BPF program runs inside the pod-side device on egress, so pod → host doesn&apos;t even need the extra veth hop and per-CPU backlog queue. Goal: pod throughput equal to host throughput."}
]'>
<figure>
<svg viewBox="0 0 760 230">
  <rect data-id="nic" class="bx gray" x="15" y="95" width="80" height="44"/><text x="55" y="122" text-anchor="middle">NIC</text>
  <rect data-id="tc" class="bx red" x="115" y="95" width="100" height="44"/><text x="165" y="122" text-anchor="middle" class="t-b">tc (cilium)</text>
  <rect data-id="ns" class="bx ghost" x="240" y="20" width="330" height="70" rx="8"/><text x="255" y="37" class="t-sm">host stack (legacy path)</text>
  <rect data-id="ipt" class="bx yellow" x="255" y="45" width="130" height="36"/><text x="320" y="68" text-anchor="middle">netfilter</text>
  <rect data-id="rt" class="bx yellow" x="400" y="45" width="150" height="36"/><text x="475" y="68" text-anchor="middle">routing table</text>
  <rect data-id="lx" class="bx blue" x="590" y="45" width="80" height="36"/><text x="630" y="68" text-anchor="middle" class="t-mono">lxc</text>
  <rect data-id="pod" class="bx green" x="680" y="95" width="70" height="44"/><text x="715" y="122" text-anchor="middle">pod</text>
  <path class="ln" d="M95 117 H115 M215 105 L255 63 M385 63 H400 M550 63 H590 M670 63 L700 95"/>
  <path data-id="fast" class="ln-a" d="M215 125 H680"/><text x="450" y="118" text-anchor="middle" class="t-sm">bpf_redirect_peer (eBPF host routing)</text>
  <rect data-id="nk" class="bx purple" x="560" y="165" width="190" height="46"/><text x="655" y="185" text-anchor="middle" class="t-b">netkit device</text><text x="655" y="202" text-anchor="middle" class="t-sm">BPF inside the pod-side device</text>
</svg>
</figure>
</div>
<h3>Feature and kernel table</h3>
<table><tr><th>Feature</th><th>Helm</th><th>Min upstream kernel</th><th>Removes</th></tr>
<tr><td>Native routing</td><td><code>routingMode=native</code>, <code>autoDirectNodeRoutes=true</code></td><td>any</td><td>VXLAN encap/decap and 50 B per packet</td></tr>
<tr><td>Kube-proxy replacement</td><td><code>kubeProxyReplacement=true</code></td><td>5.10 (Cilium baseline)</td><td>iptables Service chains, netfilter conntrack</td></tr>
<tr><td>BPF masquerade</td><td><code>bpf.masquerade=true</code></td><td>5.10</td><td>iptables MASQUERADE</td></tr>
<tr><td>eBPF host routing</td><td>automatic with the two above</td><td>5.10</td><td>Host stack traversal for pod traffic</td></tr>
<tr><td>Bandwidth Manager (EDT + fq)</td><td><code>bandwidthManager.enabled=true</code></td><td>5.1+</td><td>Bufferbloat; enables pod egress rate limits</td></tr>
<tr><td>BBR for pods</td><td><code>bandwidthManager.bbr=true</code></td><td>5.18</td><td>CUBIC's loss-sensitivity on long/lossy paths</td></tr>
<tr><td>IPv6 / IPv4 BIG TCP</td><td><code>enableIPv6BIGTCP</code>, <code>enableIPv4BIGTCP</code></td><td>5.19 / 6.3</td><td>Per-packet stack overhead (GSO/GRO up to ~192 KB)</td></tr>
<tr><td>netkit</td><td><code>bpf.datapathMode=netkit</code> (or <code>auto</code> in 1.20)</td><td>6.8</td><td>veth hop and backlog queue</td></tr>
<tr><td>XDP acceleration</td><td><code>loadBalancer.acceleration=native</code></td><td>4.19.57+/5.2, driver support</td><td>Stack cost for NodePort/LB from outside</td></tr></table>
<div class="note"><b>Distribution kernels</b>RHEL 9 says 5.14 but backports BPF heavily (9.6 aligns BPF with upstream 6.12). netkit isn't in any RHEL 9 kernel. Check what's real with <code>cilium status --verbose</code> on the node, not the version table. I keep a separate write-up on RHEL 9.2 tuning for Cilium.</div>`,
      lab: {
        intro: "<p>Check which performance features are actually active on a node.</p>",
        steps: [
          { task: "From your workstation, run verbose status in the agent and grep for <code>Routing</code> (<code>kubectl -n kube-system exec ds/cilium -- cilium-dbg status --verbose | grep -i routing</code>).", answer: "kubectl -n kube-system exec ds/cilium -- cilium-dbg status --verbose | grep -i routing",
            accept: ["kubectl (-n kube-system|--namespace[ =]kube-system) exec (ds/cilium|daemonset/cilium)( -c cilium-agent)? -- cilium(-dbg)? status --verbose \\| grep( -i| -E)* ['\"]?routing['\"]?"],
            output: "Routing:                 Network: Tunnel [vxlan]   Host: BPF" },
          { task: "Check the device mode and BIG TCP status (grep for <code>Device Mode</code> and <code>BIG TCP</code> with <code>grep -E 'Device Mode|BIG TCP'</code>).", answer: "kubectl -n kube-system exec ds/cilium -- cilium-dbg status --verbose | grep -E 'Device Mode|BIG TCP'",
            accept: ["kubectl (-n kube-system|--namespace[ =]kube-system) exec (ds/cilium|daemonset/cilium)( -c cilium-agent)? -- cilium(-dbg)? status --verbose \\| grep -E ['\"]Device Mode\\|BIG TCP['\"]"],
            output: "Device Mode:             veth\nBIG TCP:                 Disabled",
            note: "veth because netkit wasn't requested (and kind nodes share the host kernel, so it depends on your laptop's kernel)." },
          { task: "Check the node kernel version reported by Kubernetes (custom-columns <code>NODE:.metadata.name,KERNEL:.status.nodeInfo.kernelVersion</code>).", answer: "kubectl get nodes -o custom-columns=NODE:.metadata.name,KERNEL:.status.nodeInfo.kernelVersion",
            accept: ["kubectl get (nodes|node|no) -o custom-columns=NODE:\\.metadata\\.name,KERNEL:\\.status\\.nodeInfo\\.kernelVersion"],
            output: "NODE                KERNEL\nlab-control-plane   6.11.0-1015-azure\nlab-worker          6.11.0-1015-azure\nlab-worker2         6.11.0-1015-azure" },
          { task: "Upgrade Cilium to native routing with netkit using helm: <code>helm upgrade cilium cilium/cilium -n kube-system --reuse-values --set routingMode=native --set autoDirectNodeRoutes=true --set ipv4NativeRoutingCIDR=10.244.0.0/16 --set bpf.datapathMode=netkit</code>.", answer: "helm upgrade cilium cilium/cilium -n kube-system --reuse-values --set routingMode=native --set autoDirectNodeRoutes=true --set ipv4NativeRoutingCIDR=10.244.0.0/16 --set bpf.datapathMode=netkit",
            accept: ["helm upgrade cilium cilium/cilium (-n kube-system|--namespace[ =]kube-system) --reuse-values( --set [a-zA-Z0-9.]+=[^ ]+)+"],
            output: "Release \"cilium\" has been upgraded. Happy Helming!\nNAME: cilium\nNAMESPACE: kube-system\nSTATUS: deployed\nREVISION: 2",
            note: "Datapath mode changes need pods recreated to get netkit devices. Do this on new nodes or in a window, not live in prod." }
        ]
      },
      quiz: [
        { q: "cilium status shows <code>Host: Legacy</code>. Which pair of settings most likely needs enabling?", o: ["hubble and envoy", "kubeProxyReplacement and bpf.masquerade", "BIG TCP and netkit", "encryption and WireGuard"], a: 1, why: "eBPF host routing turns on automatically when KPR and BPF masquerading are both on and the kernel supports it." },
        { q: "Which feature needs kernel 6.8 or newer?", o: ["eBPF host routing", "IPv6 BIG TCP", "netkit device mode", "Bandwidth Manager"], a: 2, why: "netkit landed in 6.7; Cilium requires 6.8. Host routing needs 5.10, IPv6 BIG TCP 5.19, IPv4 BIG TCP 6.3." },
        { q: "BIG TCP can't be used with:", o: ["Native routing", "Tunneling (VXLAN) or encryption, in Cilium's supported configs", "KPR", "IPv6"], a: 1, why: "Cilium's docs require native routing, KPR, BPF masquerade, no tunnel and no encryption for BIG TCP." },
        { q: "What does Bandwidth Manager do besides pod rate limiting?", o: ["Encrypts traffic", "Installs fq with EDT-based pacing on the NIC for better queueing and enables BBR if requested", "Replaces CoreDNS", "Compresses packets"], a: 1, why: "Earliest Departure Time pacing in BPF + fq reduces bufferbloat; it's the base for BBR in pods." },
        { q: "A RHEL 9 node reports kernel 5.14. Can it run eBPF host routing?", o: ["No, needs 5.10 and 5.14 > 5.10 is the only check", "Yes; 5.14 is above 5.10 and RHEL backports BPF further still", "Only with netkit", "Only on RHEL 10"], a: 1, why: "Host routing needs 5.10-era features, which RHEL 9 has. netkit is the one that's missing entirely on RHEL 9." }
      ]
    },
    {
      id: "hubble", title: "6.5 Hubble: seeing every flow",
      blurb: "Flow logs from the eBPF datapath: who talked to whom, what was dropped and why, with L7 detail when policy proxies it.",
      learn: `
<p>Every Cilium agent records flow events from its eBPF programs into a ring buffer: source and destination identity, IPs, ports, verdict (FORWARDED, DROPPED, AUDIT), drop reason, and for L7-proxied traffic, HTTP method/path/status or DNS query/answer. <b>Hubble</b> exposes that per node; <b>Hubble Relay</b> aggregates the cluster; the <b>CLI</b> and <b>UI</b> query it.</p>
<pre><code>cilium hubble enable --ui
cilium hubble port-forward &amp;
hubble status
hubble observe --namespace default --follow
hubble observe --verdict DROPPED
hubble observe --pod default/web-6d4cf56db6-gt7xw --protocol http
hubble observe --to-fqdn "*.github.com"</code></pre>
<table><tr><th>Drop reason</th><th>Usually means</th></tr>
<tr><td>Policy denied</td><td>NetworkPolicy doesn't allow it. Look at the direction (ingress/egress) and identities in the flow.</td></tr>
<tr><td>Stale or unroutable IP</td><td>Destination pod gone, ipcache not updated yet, or a client using an old IP</td></tr>
<tr><td>CT map insertion failed / NAT failed</td><td>BPF CT or NAT map full: raise <code>bpf.mapDynamicSizeRatio</code> or map sizes</td></tr>
<tr><td>Invalid source IP</td><td>Spoofed or misrouted traffic hitting a pod veth</td></tr>
<tr><td>FIB lookup failed</td><td>No route for the destination in eBPF host routing</td></tr></table>
<div class="tip"><b>Cost</b>Hubble adds roughly 1 to 15% overhead depending on load. For throughput benchmarking, test with it off to find your ceiling, then tune <code>bpf.events.monitorInterval</code> and disable trace events rather than turning Hubble off in production.</div>`,
      lab: {
        intro: "<p>Hubble is enabled and port-forwarded. Your workstation shell.</p>",
        steps: [
          { task: "Check Hubble is healthy.", answer: "hubble status", accept: ["hubble status"],
            output: "Healthcheck (via localhost:4245): Ok\nCurrent/Max Flows: 12,288/12,288 (100.00%)\nFlows/s: 41.3\nConnected Nodes: 3/3" },
          { task: "Show the last flows in namespace default.", answer: "hubble observe --namespace default", accept: ["hubble observe (--namespace|-n)[ =]default( --last \\d+)?"],
            output: "Dec 16 01:31:02.114: default/tmp (ID:61022) -> default/web-6d4cf56db6-r9vlc:80 (ID:48211) to-endpoint FORWARDED (TCP Flags: SYN)\nDec 16 01:31:02.115: default/tmp (ID:61022) <- default/web-6d4cf56db6-r9vlc:80 (ID:48211) to-endpoint FORWARDED (TCP Flags: SYN, ACK)\nDec 16 01:31:02.116: default/tmp:43120 (ID:61022) -> kube-system/coredns-7c65d6cfc9-4xk2p:53 (ID:29871) to-endpoint FORWARDED (UDP)" },
          { task: "Show only dropped flows.", answer: "hubble observe --verdict DROPPED", accept: ["hubble observe --verdict[ =]DROPPED( (--namespace|-n)[ =]\\S+)?( --last \\d+)?"],
            output: "Dec 16 01:33:47.902: default/tmp:51544 (ID:61022) <> default/db-0:5432 (ID:30440) Policy denied DROPPED (TCP Flags: SYN)\nDec 16 01:33:48.910: default/tmp:51544 (ID:61022) <> default/db-0:5432 (ID:30440) Policy denied DROPPED (TCP Flags: SYN)",
            note: "Retransmitted SYNs being dropped: the client will hang until timeout. Next module covers why." }
        ]
      },
      quiz: [
        { q: "Hubble data comes from:", o: ["Packet capture on every NIC", "Events emitted by Cilium's eBPF programs (and its L7 proxy)", "kube-proxy logs", "CoreDNS logs"], a: 1, why: "The datapath already knows identities, verdicts and drop reasons; Hubble just surfaces them." },
        { q: "A flow shows <code>Policy denied DROPPED</code> with TCP SYN repeated. What does the client experience?", o: ["Connection refused immediately", "A hang until connect timeout", "HTTP 403", "DNS failure"], a: 1, why: "Silent drops cause retransmits and timeouts. A refused connection would be a RST." },
        { q: "To see HTTP paths and status codes in Hubble, you need:", o: ["Nothing extra", "An L7 policy (or visibility annotation) so traffic goes through Envoy", "Hubble UI", "IPv6"], a: 1, why: "L3/L4 flows come from eBPF; HTTP detail needs the proxy in the path." }
      ]
    }
  ]
});
