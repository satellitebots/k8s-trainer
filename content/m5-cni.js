K8S.lib({
  id: "cni", num: 5, short: "CNI plugins", title: "CNI plugins compared",
  blurb: "Flannel, Calico, Cilium and the cloud CNIs side by side. Calico's BGP model, and Multus for pods that need more than one interface.",
  sections: [
    {
      id: "landscape", title: "5.1 The CNI landscape",
      blurb: "What each major plugin actually does differently, and how to pick.",
      learn: `
<p>Every CNI solves the same three problems (addresses, forwarding, policy) with different building blocks. The table is the short version.</p>
<table><tr><th></th><th>Flannel</th><th>Calico</th><th>Cilium</th><th>AWS VPC CNI</th></tr>
<tr><td>Dataplane</td><td>Linux bridge + routes</td><td>Routes per pod (no bridge) + iptables, or eBPF dataplane</td><td>eBPF on veth/netkit, tc and XDP hooks</td><td>Routes + ENI secondary IPs</td></tr>
<tr><td>Cross-node</td><td>VXLAN (default), host-gw</td><td>BGP native, IPIP or VXLAN</td><td>VXLAN/Geneve (default) or native routing, BGP control plane</td><td>VPC routing, no overlay</td></tr>
<tr><td>NetworkPolicy</td><td>None (pair with Calico = "Canal")</td><td>Yes, plus Calico GlobalNetworkPolicy</td><td>Yes, plus L7 (HTTP/gRPC/Kafka/DNS) CiliumNetworkPolicy</td><td>Yes (newer versions, eBPF based)</td></tr>
<tr><td>Replaces kube-proxy</td><td>No</td><td>With eBPF dataplane</td><td>Yes (KPR)</td><td>No</td></tr>
<tr><td>Observability</td><td>-</td><td>Flow logs (enterprise)</td><td>Hubble flows, L7 visibility</td><td>VPC flow logs</td></tr>
<tr><td>Encryption</td><td>-</td><td>WireGuard</td><td>WireGuard, IPsec</td><td>-</td></tr>
<tr><td>Good fit</td><td>Simple labs and small clusters</td><td>On-prem with BGP-capable network, mixed policy needs</td><td>Performance, L7 policy, observability, kube-proxy-free</td><td>EKS, pod IPs routable in the VPC</td></tr></table>
<h3>Calico's model: routes, not bridges</h3>
<p>Calico gives each pod a /32 and a host route (<code>10.244.1.12 dev cali1a2b scope link</code>). There's no bridge: the host routes to each veth individually and uses proxy ARP so pods can send to a fake gateway (169.254.1.1). <b>BIRD</b> (a BGP daemon in calico-node) advertises each node's pod blocks to other nodes or top-of-rack routers. <b>Felix</b> programs routes and iptables (or eBPF) for policy.</p>
<figure>
<svg viewBox="0 0 760 200">
  <rect class="bx gray" x="300" y="15" width="160" height="40"/><text x="380" y="40" text-anchor="middle" class="t-b">ToR router</text>
  <rect class="ghost" x="30" y="80" width="300" height="105" rx="10"/><text x="45" y="98" class="t-sm">node1 · block 10.244.1.0/26</text>
  <rect class="ghost" x="430" y="80" width="300" height="105" rx="10"/><text x="445" y="98" class="t-sm">node2 · block 10.244.2.0/26</text>
  <rect class="bx blue" x="50" y="115" width="110" height="50"/><text x="105" y="137" text-anchor="middle" class="t-b">BIRD</text><text x="105" y="154" text-anchor="middle" class="t-sm">BGP speaker</text>
  <rect class="bx yellow" x="190" y="115" width="120" height="50"/><text x="250" y="137" text-anchor="middle" class="t-b">Felix</text><text x="250" y="154" text-anchor="middle" class="t-sm">routes + policy</text>
  <rect class="bx blue" x="450" y="115" width="110" height="50"/><text x="505" y="137" text-anchor="middle" class="t-b">BIRD</text><text x="505" y="154" text-anchor="middle" class="t-sm">BGP speaker</text>
  <rect class="bx yellow" x="590" y="115" width="120" height="50"/><text x="650" y="137" text-anchor="middle" class="t-b">Felix</text><text x="650" y="154" text-anchor="middle" class="t-sm">routes + policy</text>
  <path class="ln-a dash" d="M105 115 L330 55 M505 115 L430 55 M160 140 H450"/>
  <text x="305" y="133" class="t-sm" text-anchor="middle">iBGP full mesh or via route reflector / ToR</text>
</svg>
</figure>
<h3>Cilium's model, briefly</h3>
<p>Cilium attaches eBPF programs to the host side of each pod's veth (and to the node's NICs). Those programs do routing decisions, Service load balancing, policy enforcement and NAT using BPF maps instead of iptables and the kernel routing table. Each pod is a Cilium <b>endpoint</b> with a numeric <b>security identity</b> derived from its labels; policy is enforced on identities, not IPs. Module 6 goes deep.</p>
<div class="tip"><b>How to tell what CNI a cluster runs</b><code>ls /etc/cni/net.d/</code> on a node, or <code>kubectl get ds -n kube-system</code> (look for cilium, calico-node, kube-flannel-ds, aws-node). The pod-side gateway is a tell too: Calico pods route via 169.254.1.1; Cilium pods via the node's <code>cilium_host</code> IP.</div>`,
      quiz: [
        { q: "Flannel on its own provides which of these?", o: ["NetworkPolicy", "Pod-to-pod connectivity across nodes", "kube-proxy replacement", "L7 policy"], a: 1, why: "Flannel is connectivity only. For policy it's commonly paired with Calico (Canal)." },
        { q: "In Calico's BGP mode, how do other nodes learn node1's pod addresses?", o: ["VXLAN FDB entries", "BIRD advertises node1's pod blocks over BGP", "kube-proxy", "etcd watches only"], a: 1, why: "Each node runs a BGP speaker that announces its IPAM blocks, so routes point straight at the right node, no encapsulation." },
        { q: "A pod's default route is <code>via 169.254.1.1</code>. Which CNI is this most likely?", o: ["Flannel", "Calico", "Cilium", "kindnet"], a: 1, why: "Calico uses a link-local fake gateway with proxy ARP on the host-side veth." },
        { q: "Cilium enforces NetworkPolicy primarily based on:", o: ["Pod IP addresses in iptables", "Numeric security identities derived from labels, in BPF maps", "MAC addresses", "Service names"], a: 1, why: "Identity-based policy survives IP churn; the ipcache map translates IP → identity at enforcement time." },
        { q: "Which CNI gives pods IPs directly from the cloud VPC subnet?", o: ["Flannel", "Calico BGP", "AWS VPC CNI (or Cilium in ENI mode)", "Weave"], a: 2, why: "Pod IPs are real VPC addresses on secondary ENI IPs, so no overlay. Pod density is limited by per-instance IP quotas." }
      ]
    },
    {
      id: "calico", title: "5.2 Calico hands-on",
      blurb: "Read BGP status, per-pod routes, and IP pools on a Calico node.",
      learn: `
<p>Calico's key objects: <b>IPPool</b> (CIDR, encapsulation mode, NAT outgoing), <b>BGPConfiguration</b> (AS number, mesh on/off), <b>BGPPeer</b> (external routers), <b>NetworkPolicy</b> / <b>GlobalNetworkPolicy</b>.</p>
<pre><code>apiVersion: projectcalico.org/v3
kind: IPPool
metadata: { name: default-ipv4-ippool }
spec:
  cidr: 10.244.0.0/16
  blockSize: 26
  ipipMode: CrossSubnet      # encapsulate only between subnets
  vxlanMode: Never
  natOutgoing: true</code></pre>
<p><code>CrossSubnet</code> is a nice middle ground: native routing between nodes on the same L2, IPIP only when crossing a router. It keeps MTU penalties to the traffic that needs them.</p>`,
      lab: {
        intro: "<p>On a Calico node (calico-node running, calicoctl installed).</p>", prompt: "root@node1:~#",
        steps: [
          { task: "Check BGP peer status.", answer: "calicoctl node status", accept: ["(sudo )?calicoctl node status"],
            output: "Calico process is running.\n\nIPv4 BGP status\n+---------------+-------------------+-------+----------+-------------+\n| PEER ADDRESS  |     PEER TYPE     | STATE |  SINCE   |    INFO     |\n+---------------+-------------------+-------+----------+-------------+\n| 192.168.1.11  | node-to-node mesh | up    | 01:02:11 | Established |\n| 192.168.1.12  | node-to-node mesh | up    | 01:02:13 | Established |\n+---------------+-------------------+-------+----------+-------------+",
            note: "Anything other than Established (Active, Connect, OpenSent) means routes from that peer are missing: check TCP 179 between nodes." },
          { task: "Show routes learned via BIRD (filter <code>ip route</code> for <code>bird</code>).", answer: "ip route | grep bird", accept: ["ip (route|r|ro)( show)? \\| grep bird", "ip (route|r|ro) show proto bird"],
            output: "10.244.2.0/26 via 192.168.1.11 dev eth0 proto bird\n10.244.3.64/26 via 192.168.1.12 dev eth0 proto bird\nblackhole 10.244.1.0/26 proto bird",
            note: "The blackhole is this node's own block: drop traffic to unallocated IPs in it instead of sending it back out." },
          { task: "Show this node's per-pod routes (filter for <code>cali</code> interfaces).", answer: "ip route | grep cali", accept: ["ip (route|r|ro)( show)? \\| grep cali"],
            output: "10.244.1.5 dev cali4f1b2c3d4e5 scope link\n10.244.1.6 dev cali9a8b7c6d5e4 scope link",
            note: "One /32 route per pod, straight to its veth. No bridge." },
          { task: "List IP pools.", answer: "calicoctl get ippool -o wide", accept: ["calicoctl get (ippool|ippools|ipp)( -o wide)?", "kubectl get (ippools|ippool)(\\.crd\\.projectcalico\\.org)?( -o wide)?"],
            output: "NAME                  CIDR            NAT    IPIPMODE      VXLANMODE   DISABLED\ndefault-ipv4-ippool   10.244.0.0/16   true   CrossSubnet   Never       false" }
        ]
      },
      quiz: [
        { q: "calicoctl node status shows a peer in state <code>Active</code>, not <code>Established</code>. First check?", o: ["DNS", "TCP port 179 reachability between the nodes (firewall)", "Pod MTU", "kube-proxy mode"], a: 1, why: "Active means BIRD is trying to connect and failing. BGP runs on TCP 179." },
        { q: "ipipMode: CrossSubnet means:", o: ["Always encapsulate", "Encapsulate only when the destination node is in a different subnet", "Never encapsulate", "Use VXLAN across subnets"], a: 1, why: "Same-subnet traffic is natively routed; only routed hops pay the IPIP overhead." },
        { q: "Why does a Calico node have a blackhole route for its own block?", o: ["To block attacks", "So packets to unassigned IPs in its block are dropped instead of following the default route out", "It's a bug", "For IPv6"], a: 1, why: "Without it, traffic to a free IP in the local block would hit the default route and potentially loop." }
      ]
    },
    {
      id: "multus", title: "5.3 Multus and secondary networks",
      blurb: "When a pod needs a second (or third) interface: SR-IOV, macvlan, storage and data-plane networks.",
      learn: `
<p>Kubernetes gives a pod exactly one network interface from one CNI. Some workloads need more: a telco function with separate signaling and data networks, a database on a dedicated storage VLAN, or a pod that needs near line-rate on an SR-IOV virtual function.</p>
<p><b>Multus</b> is a meta-plugin. It's configured as the cluster's CNI, always calls the default CNI (Cilium, Calico...) for <code>eth0</code>, and then calls additional plugins for extra interfaces named by pod annotations.</p>
<pre><code>apiVersion: k8s.cni.cncf.io/v1
kind: NetworkAttachmentDefinition
metadata: { name: storage-net }
spec:
  config: '{ "cniVersion": "0.3.1", "type": "macvlan", "master": "ens2f1",
             "mode": "bridge", "ipam": { "type": "whereabouts", "range": "10.50.0.0/24" } }'
---
# on the pod
metadata:
  annotations:
    k8s.v1.cni.cncf.io/networks: storage-net</code></pre>
<figure>
<svg viewBox="0 0 760 150">
  <rect class="bx green" x="290" y="20" width="180" height="110"/><text x="380" y="42" text-anchor="middle" class="t-b">pod</text>
  <rect class="bx blue" x="305" y="55" width="70" height="30"/><text x="340" y="75" text-anchor="middle" class="t-mono">eth0</text>
  <rect class="bx purple" x="385" y="55" width="70" height="30"/><text x="420" y="75" text-anchor="middle" class="t-mono">net1</text>
  <rect class="bx blue" x="40" y="60" width="170" height="40"/><text x="125" y="85" text-anchor="middle">default CNI (Cilium)</text>
  <rect class="bx purple" x="550" y="60" width="180" height="40"/><text x="640" y="85" text-anchor="middle">macvlan on ens2f1</text>
  <path class="ln" d="M210 80 H305 M455 70 L550 80"/>
  <text x="380" y="118" text-anchor="middle" class="t-sm">Services, policy, DNS: eth0 only</text>
</svg>
</figure>
<div class="warn"><b>Secondary interfaces are outside Kubernetes</b>Services, NetworkPolicy, kube-proxy and Hubble generally only know about <code>eth0</code>. Traffic on <code>net1</code> isn't load-balanced or policed by the cluster. Treat it like a VM NIC on that VLAN, with the network team's controls.</div>
<p>Related plugins: <b>macvlan</b> / <b>ipvlan</b> (sub-interfaces of a host NIC), <b>SR-IOV CNI</b> + device plugin (hand a VF to the pod), <b>whereabouts</b> (cluster-wide IPAM for secondary networks), <b>host-device</b> (move a whole NIC into the pod).</p>`,
      quiz: [
        { q: "With Multus, which interface do Kubernetes Services and NetworkPolicy apply to?", o: ["All interfaces", "Only the default network interface (eth0)", "Only net1", "Whichever has the default route"], a: 1, why: "The cluster's Service and policy machinery is tied to the primary CNI. Secondary networks are on their own." },
        { q: "A pod needs near line-rate packet I/O on a dedicated NIC function. Common choice?", o: ["VXLAN overlay", "SR-IOV VF via Multus + SR-IOV CNI", "NodePort", "hostPort"], a: 1, why: "SR-IOV gives the pod a hardware virtual function, bypassing the host's software switching." },
        { q: "What does Multus itself do?", o: ["It's an IPAM plugin", "It's a meta-plugin that calls the default CNI plus extra CNIs per pod annotations", "It replaces kube-proxy", "It provides BGP"], a: 1, why: "Multus delegates. It doesn't create interfaces itself." }
      ]
    }
  ]
});
