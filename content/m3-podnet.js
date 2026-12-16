K8S.add({
  id: "podnet", num: 3, short: "Pod network & CNI", title: "The pod network model and CNI",
  blurb: "The three rules of Kubernetes networking, how a packet crosses nodes, the CNI spec (ADD/DEL, conflists, chaining) and IP address management.",
  sections: [
    {
      id: "model", title: "3.1 The Kubernetes network model",
      blurb: "Every pod gets an IP, every pod can reach every pod without NAT. How that's actually delivered across nodes.",
      learn: `
<p>Kubernetes doesn't implement pod networking. It sets rules and leaves the implementation to a CNI plugin:</p>
<ol>
<li><b>Every pod gets its own IP address.</b> Containers in a pod share it.</li>
<li><b>Pods can reach all other pods on any node without NAT.</b> The source IP a pod sees is the real IP of the pod that sent it.</li>
<li><b>Agents on a node (kubelet, system daemons) can reach all pods on that node.</b></li>
</ol>
<p>NetworkPolicy can then restrict this, but the default is a flat, fully connected network. Services, Ingress and DNS are layered on top.</p>
<h3>Cross-node, native routing</h3>
<div class="walk" data-steps='[
 {"hl":["pa"],"t":"Pod A (10.244.1.12 on node1) sends a packet to Pod B (10.244.2.31 on node2). Its default route points to the host end of its veth."},
 {"hl":["pa","h1"],"t":"The packet lands in node1&apos;s root namespace. The host routing table has <code>10.244.2.0/24 via 192.168.1.11</code>: node2&apos;s pod CIDR is reached through node2."},
 {"hl":["h1","wire","h2"],"t":"node1 forwards it out eth0 to node2&apos;s MAC. Source and destination are still the pod IPs: no NAT, no encapsulation. The network between nodes must accept and carry pod-IP packets (L2 adjacency, or routers that learned the routes via BGP)."},
 {"hl":["h2","pb"],"t":"node2 receives it, sees 10.244.2.31 is local (route to its bridge or veth), and delivers it to Pod B. Pod B sees source 10.244.1.12, exactly as rule 2 says."},
 {"hl":["pb","h2","wire","h1","pa"],"t":"Replies take the reverse path. With an overlay instead, steps 2 and 3 would wrap the packet in a VXLAN header between node IPs; the pods would never notice the difference except for MTU."}
]'>
<figure>
<svg viewBox="0 0 760 220">
  <rect class="ghost" x="15" y="15" width="320" height="190" rx="10"/><text x="30" y="34" class="t-sm">node1 · 192.168.1.10 · podCIDR 10.244.1.0/24</text>
  <rect class="ghost" x="425" y="15" width="320" height="190" rx="10"/><text x="440" y="34" class="t-sm">node2 · 192.168.1.11 · podCIDR 10.244.2.0/24</text>
  <rect data-id="pa" class="bx green" x="40" y="55" width="130" height="50"/><text x="105" y="77" text-anchor="middle" class="t-b">Pod A</text><text x="105" y="94" text-anchor="middle" class="t-sm">10.244.1.12</text>
  <rect data-id="h1" class="bx blue" x="160" y="135" width="160" height="52"/><text x="240" y="155" text-anchor="middle" class="t-b">node1 routing</text><text x="240" y="172" text-anchor="middle" class="t-mono">10.244.2.0/24 via .11</text>
  <rect data-id="pb" class="bx green" x="590" y="55" width="130" height="50"/><text x="655" y="77" text-anchor="middle" class="t-b">Pod B</text><text x="655" y="94" text-anchor="middle" class="t-sm">10.244.2.31</text>
  <rect data-id="h2" class="bx blue" x="440" y="135" width="160" height="52"/><text x="520" y="155" text-anchor="middle" class="t-b">node2 routing</text><text x="520" y="172" text-anchor="middle" class="t-mono">10.244.2.31 local</text>
  <path data-id="wire" class="ln" d="M320 161 H440"/><text x="380" y="153" text-anchor="middle" class="t-sm">underlay</text>
  <path class="ln" d="M105 105 L180 135 M600 150 L640 105"/>
</svg>
</figure>
</div>
<h3>Three ways CNIs deliver rule 2 across nodes</h3>
<table><tr><th>Approach</th><th>Examples</th><th>Needs from the network</th><th>Trade-off</th></tr>
<tr><td>Overlay (VXLAN/Geneve/IPIP)</td><td>Flannel VXLAN, Cilium default, Calico IPIP/VXLAN</td><td>Only node-to-node IP reachability + the UDP port open</td><td>Works anywhere; costs MTU and some CPU</td></tr>
<tr><td>Native routing, L2</td><td>Flannel host-gw, Cilium autoDirectNodeRoutes</td><td>All nodes on one L2 segment</td><td>Fast and simple; doesn't span subnets</td></tr>
<tr><td>Native routing, BGP</td><td>Calico BGP, Cilium BGP control plane</td><td>Routers that peer with nodes</td><td>Fast, pod IPs routable from outside; needs network team buy-in</td></tr>
<tr><td>Cloud-native IPAM</td><td>AWS VPC CNI, Azure CNI, Cilium ENI mode</td><td>Pod IPs come from the VPC itself</td><td>No overlay at all; limited by per-instance IP quotas</td></tr></table>`,
      quiz: [
        { q: "Pod A on node1 connects to Pod B on node2 with no NetworkPolicy. What source IP does Pod B see?", o: ["node1's IP", "Pod A's IP", "The Service IP", "The gateway IP"], a: 1, why: "Rule 2: no NAT between pods. If you see node IPs as source for pod-to-pod traffic, something is masquerading when it shouldn't (often a misconfigured native-routing CIDR)." },
        { q: "Which approach lets the underlay know nothing about pod IPs?", o: ["Native routing over L2", "BGP", "Overlay (VXLAN/Geneve)", "Cloud VPC IPAM"], a: 2, why: "Encapsulation means the wire only carries node-to-node packets." },
        { q: "Native routing with autoDirectNodeRoutes works when:", o: ["Nodes are in different subnets", "All nodes share an L2 segment", "There's a NAT gateway", "Only in the cloud"], a: 1, why: "It installs routes with the other node as next hop, which only works if that next hop is directly reachable on the local link." },
        { q: "Kubernetes itself (kubelet/API server) is responsible for:", o: ["Assigning pod IPs", "Creating veth pairs", "Defining the network model and calling the runtime, which calls the CNI", "Routing between nodes"], a: 2, why: "The CNI plugin does the actual plumbing. Kubernetes defines the contract." }
      ]
    },
    {
      id: "cni", title: "3.2 The CNI spec: ADD, DEL, conflists and chaining",
      blurb: "CNI is just 'run a binary with env vars and JSON on stdin'. Once you see that, plugin behavior stops being magic.",
      learn: `
<p>The <b>Container Network Interface</b> spec is tiny. A CNI plugin is an executable. The runtime runs it with:</p>
<ul>
<li>Environment variables: <code>CNI_COMMAND</code> (ADD, DEL, CHECK, VERSION, GC, STATUS), <code>CNI_CONTAINERID</code>, <code>CNI_NETNS</code> (path to the namespace), <code>CNI_IFNAME</code> (usually eth0), <code>CNI_PATH</code>.</li>
<li>The network config JSON on stdin.</li>
</ul>
<p>On ADD, the plugin sets up the interface in that namespace and prints a JSON result (IPs, routes, DNS) to stdout. On DEL, it tears down and releases the IP. That's the whole contract.</p>
<div class="walk" data-steps='[
 {"hl":["kl","c1","rt"],"t":"kubelet calls <code>RunPodSandbox</code> on the runtime over CRI."},
 {"hl":["rt","ns"],"t":"The runtime creates the pause container and its network namespace, e.g. <code>/var/run/netns/cni-1a2b...</code>."},
 {"hl":["rt","conf"],"t":"It reads the first config in <code>/etc/cni/net.d/</code> (lexical order). A <code>.conflist</code> can list several plugins to run in order."},
 {"hl":["rt","c2","bin"],"t":"For each plugin in the list, it execs <code>/opt/cni/bin/&amp;lt;type&amp;gt;</code> with <code>CNI_COMMAND=ADD</code> and the config on stdin. Later plugins get the previous result as <code>prevResult</code>; that&apos;s chaining (e.g. main plugin + portmap + bandwidth)."},
 {"hl":["bin","c3","ipam"],"t":"The main plugin calls an <b>IPAM</b> plugin (or its own agent) to get an address. host-local reads a range from the config and stores leases in files; Cilium asks the local cilium-agent, which allocates from the node&apos;s CIDR."},
 {"hl":["bin","ns"],"t":"The plugin creates the veth, moves one end into the namespace, sets IP and routes, and prints the result JSON. The runtime hands the IP back to the kubelet, which reports it as <code>status.podIP</code>."}
]'>
<figure>
<svg viewBox="0 0 760 250">
  <rect data-id="kl" class="bx green" x="20" y="30" width="120" height="44"/><text x="80" y="57" text-anchor="middle" class="t-b">kubelet</text>
  <rect data-id="rt" class="bx green" x="200" y="30" width="170" height="44"/><text x="285" y="57" text-anchor="middle" class="t-b">containerd / CRI-O</text>
  <path data-id="c1" class="ln" d="M140 52 H200"/><text x="170" y="45" class="t-sm" text-anchor="middle">CRI</text>
  <rect data-id="conf" class="bx yellow" x="430" y="20" width="200" height="40"/><text x="530" y="45" text-anchor="middle" class="t-mono">/etc/cni/net.d/*.conflist</text>
  <rect data-id="ns" class="bx gray" x="200" y="160" width="170" height="60"/><text x="285" y="185" text-anchor="middle" class="t-b">pod netns</text><text x="285" y="203" text-anchor="middle" class="t-sm">eth0 10.244.1.12</text>
  <rect data-id="bin" class="bx red" x="430" y="100" width="200" height="44"/><text x="530" y="127" text-anchor="middle" class="t-mono">/opt/cni/bin/&lt;plugin&gt;</text>
  <path data-id="c2" class="ln" d="M370 62 L430 115"/><text x="395" y="100" class="t-sm" text-anchor="middle">exec</text>
  <rect data-id="ipam" class="bx purple" x="430" y="180" width="200" height="44"/><text x="530" y="200" text-anchor="middle" class="t-b">IPAM</text><text x="530" y="215" text-anchor="middle" class="t-sm">host-local · agent · cloud API</text>
  <path data-id="c3" class="ln" d="M530 144 V180"/>
  <path class="ln dash" d="M430 130 L370 180 M370 45 H430"/>
</svg>
</figure>
</div>
<h3>A typical conflist</h3>
<pre><code>{
  "cniVersion": "1.0.0",
  "name": "k8s-pod-network",
  "plugins": [
    { "type": "calico", "ipam": { "type": "calico-ipam" } },
    { "type": "bandwidth", "capabilities": { "bandwidth": true } },
    { "type": "portmap",   "capabilities": { "portMappings": true } }
  ]
}</code></pre>
<h3>IPAM styles</h3>
<table><tr><th>Style</th><th>How it works</th><th>Watch out for</th></tr>
<tr><td>host-local + node podCIDR</td><td>Controller-manager gives each node a <code>spec.podCIDR</code>; plugin allocates from it, leases in <code>/var/lib/cni/networks</code></td><td>Leaked leases after crashes ("no IP addresses available")</td></tr>
<tr><td>Cilium cluster-pool (default)</td><td>cilium-operator carves per-node CIDRs into <code>CiliumNode</code> objects; agent allocates</td><td>Pool exhaustion if node count × CIDR size exceeds the pool</td></tr>
<tr><td>Calico IPAM</td><td>Small blocks (/26) assigned to nodes on demand, borrowed when full</td><td>Routes per block, more of them</td></tr>
<tr><td>Cloud (ENI, Azure)</td><td>IPs from the VPC subnet attached to the instance</td><td>Max pods limited by ENI/IP quotas per instance type</td></tr></table>
<div class="warn"><b>Leftover configs</b>Switching CNIs and leaving the old file in <code>/etc/cni/net.d</code> is a top cause of "half the pods have wrong IPs" incidents. The runtime uses the first file alphabetically. Cilium can be told to rename foreign configs (<code>cni.exclusive=true</code>, default on).</div>`,
      lab: {
        intro: "<p>Look at the CNI moving parts on a Cilium node.</p>", prompt: "root@lab-worker:~#",
        steps: [
          { task: "List the CNI plugin binaries.", answer: "ls /opt/cni/bin", accept: ["ls( -l| -la| -al)? /opt/cni/bin/?"],
            output: "bandwidth  bridge  cilium-cni  dhcp  firewall  host-device  host-local  ipvlan  loopback  macvlan  portmap  ptp  sbr  static  tuning  vlan  vrf",
            note: "Standard reference plugins plus cilium-cni. Only the one named in the active config gets used." },
          { task: "Tail the Cilium CNI log file for the last few ADD calls (<code>tail /var/run/cilium/cilium-cni.log</code>).", answer: "tail /var/run/cilium/cilium-cni.log",
            accept: ["tail( -n ?\\d+)? /var/run/cilium/cilium-cni\\.log"],
            output: "level=info msg=\"Processing CNI ADD request\" containerID=8f3a1c... netns=/var/run/netns/cni-6b2e... ifName=eth0 k8sPodName=default/web-6d4cf56db6-r9vlc\nlevel=info msg=\"Created veth pair\" vethPair=\"[lxc8c21f0e3 eth0]\"\nlevel=info msg=\"Allocated IP\" ipv4=10.244.1.40\nlevel=info msg=\"Endpoint successfully created\" endpointID=1734",
            note: "Host-side veths on Cilium are named lxc<hash>." },
          { task: "Back on your workstation: show the CiliumNode object for <code>lab-worker</code> to see its allocated pod CIDR (use <code>kubectl get ciliumnode lab-worker -o yaml</code>).", answer: "kubectl get ciliumnode lab-worker -o yaml",
            accept: ["kubectl get (ciliumnode|ciliumnodes|cn) lab-worker -o (yaml|json)"],
            output: "apiVersion: cilium.io/v2\nkind: CiliumNode\nmetadata:\n  name: lab-worker\nspec:\n  addresses:\n  - ip: 172.18.0.3\n    type: InternalIP\n  ipam:\n    podCIDRs:\n    - 10.244.1.0/24\nstatus:\n  ipam:\n    operator-status: {}\n    used:\n      10.244.1.12: {owner: default/web-6d4cf56db6-..., resource: ...}\n      10.244.1.40: {owner: default/web-6d4cf56db6-r9vlc}\n      10.244.1.87: {owner: kube-system/coredns-7c65d6cfc9-4xk2p}" }
        ]
      },
      quiz: [
        { q: "How does the runtime pass the network namespace to a CNI plugin?", o: ["As a gRPC call", "In the CNI_NETNS environment variable (a path)", "In the JSON config", "Through the kubelet API"], a: 1, why: "CNI_NETNS holds a path like /var/run/netns/cni-xxx. Config comes on stdin, the result goes to stdout." },
        { q: "Two files exist: <code>05-cilium.conflist</code> and <code>10-flannel.conflist</code>. Which does the runtime use?", o: ["Both", "05-cilium.conflist (first in lexical order)", "10-flannel.conflist (highest number)", "Whichever is newer"], a: 1, why: "The runtime picks the first config file by name. That's why CNIs use low numeric prefixes." },
        { q: "In a conflist with [calico, bandwidth, portmap], what does 'chaining' mean?", o: ["All three run in parallel", "They run in order on ADD, each getting the previous result", "Only the first runs unless it fails", "They run on different nodes"], a: 1, why: "Chained plugins add features (rate limiting, hostPort) on top of the main plugin's result. DEL runs them in reverse." },
        { q: "Pods fail with 'failed to allocate for range 0: no IP addresses available' using host-local IPAM. Likely cause?", o: ["DNS outage", "Exhausted or leaked IP leases in the node's range", "Wrong Service CIDR", "NetworkPolicy"], a: 1, why: "host-local keeps lease files; if DEL never ran (crashes, forced cleanup), IPs leak. A /24 also caps a node at ~254 pods." },
        { q: "With Cilium's default IPAM, where is a node's pod CIDR recorded?", o: ["/etc/cni/net.d", "The CiliumNode custom resource", "kube-proxy's config", "CoreDNS"], a: 1, why: "cilium-operator assigns per-node CIDRs in CiliumNode.spec.ipam.podCIDRs (cluster-pool mode)." }
      ]
    }
  ]
});
