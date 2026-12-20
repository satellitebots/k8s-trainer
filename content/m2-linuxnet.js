K8S.lib({
  id: "linuxnet", num: 2, short: "Linux networking", title: "Linux networking foundations",
  blurb: "Network namespaces, veth pairs, bridges, routing, ARP, netfilter/iptables, conntrack and VXLAN. Every CNI plugin is built out of these parts.",
  intro: `<p class="lede">Kubernetes doesn't have its own network stack. Every CNI plugin, kube-proxy and even Cilium's eBPF datapath is built on top of plain Linux primitives. If you can build a pod network by hand with <code>ip</code> commands, you can debug any CNI.</p>`,
  sections: [
    {
      id: "netns", title: "2.1 Network namespaces and veth pairs",
      blurb: "What a pod's network actually is: a namespace with one end of a virtual cable in it.",
      learn: `
<p>A <b>network namespace</b> is a separate copy of the network stack: its own interfaces, IPs, routing table, iptables rules, sockets and <code>/proc/sys/net</code>. A new namespace has only a loopback interface, and it's down.</p>
<p>A <b>veth pair</b> is a virtual Ethernet cable: two interfaces, and anything sent into one comes out the other. Put one end in the pod namespace (renamed <code>eth0</code>) and leave the other end on the host. That's the core of almost every pod network.</p>
<figure>
<svg viewBox="0 0 760 230">
  <rect class="ghost" x="20" y="20" width="720" height="195" rx="10"/><text x="35" y="40" class="t-sm">host (root) network namespace</text>
  <rect class="bx green" x="60" y="60" width="210" height="130"/><text x="165" y="82" text-anchor="middle" class="t-b">netns: pod-a</text>
  <rect class="bx blue" x="90" y="130" width="150" height="40"/><text x="165" y="148" text-anchor="middle" class="t-mono">eth0</text><text x="165" y="163" text-anchor="middle" class="t-sm">10.0.0.2/24</text>
  <rect class="bx gray" x="90" y="95" width="150" height="26"/><text x="165" y="113" text-anchor="middle" class="t-mono">lo</text>
  <rect class="bx blue" x="350" y="130" width="150" height="40"/><text x="425" y="148" text-anchor="middle" class="t-mono">veth-a (host end)</text><text x="425" y="163" text-anchor="middle" class="t-sm">10.0.0.1/24</text>
  <path class="ln-a" d="M240 150 H350"/><text x="295" y="142" text-anchor="middle" class="t-sm">veth pair</text>
  <rect class="bx yellow" x="560" y="130" width="150" height="40"/><text x="635" y="155" text-anchor="middle" class="t-mono">eth0 (physical)</text>
  <text x="530" y="105" text-anchor="middle" class="t-sm">host routing table decides</text>
  <path class="ln dash" d="M500 150 H560"/>
</svg>
<figcaption>One namespace, one veth pair. The host end needs an IP or a route pointing at it so the host can reach the pod.</figcaption>
</figure>
<h3>Build it by hand</h3>
<pre><code>ip netns add pod-a
ip link add veth-a type veth peer name eth0 netns pod-a
ip addr add 10.0.0.1/24 dev veth-a && ip link set veth-a up
ip -n pod-a addr add 10.0.0.2/24 dev eth0
ip -n pod-a link set eth0 up && ip -n pod-a link set lo up
ip -n pod-a route add default via 10.0.0.1
ping -c1 10.0.0.2</code></pre>
<p><code>ip -n &lt;ns&gt;</code> is shorthand for <code>ip netns exec &lt;ns&gt; ip</code>. Container runtimes don't register their namespaces under <code>/var/run/netns</code>, so on a real node you find a pod's namespace through its PID and use <code>nsenter -t &lt;pid&gt; -n</code> instead.</p>
<div class="note"><b>Where Kubernetes fits</b>The pause container creates the namespace. The CNI plugin does exactly the steps above (create veth, move one end in, assign IP, add default route) and then wires the host end into whatever the plugin uses: a bridge (Flannel, kindnet), host routes (Calico), or eBPF programs (Cilium).</div>`,
      lab: {
        intro: "<p>Build a 'pod' by hand on a plain Linux box (you're root).</p>", prompt: "root@node1:~#",
        steps: [
          { task: "Create a network namespace called <code>pod-a</code>.", answer: "ip netns add pod-a", accept: ["ip netns add pod-a"], output: "" },
          { task: "Create a veth pair: host end <code>veth-a</code>, peer named <code>eth0</code> placed straight into <code>pod-a</code>.", answer: "ip link add veth-a type veth peer name eth0 netns pod-a",
            accept: ["ip link add (name )?veth-a type veth peer (name )?eth0 netns pod-a"], output: "" },
          { task: "Give the host end <code>10.0.0.1/24</code> and bring it up (two commands joined with <code>&amp;&amp;</code>, or just the addr add; we'll accept either).", answer: "ip addr add 10.0.0.1/24 dev veth-a && ip link set veth-a up",
            accept: ["ip (addr|a|address) add 10\\.0\\.0\\.1/24 dev veth-a( && ip link set (dev )?veth-a up)?"], output: "" },
          { task: "Inside <code>pod-a</code>, give eth0 <code>10.0.0.2/24</code>.", answer: "ip -n pod-a addr add 10.0.0.2/24 dev eth0",
            accept: ["ip -n pod-a (addr|a|address) add 10\\.0\\.0\\.2/24 dev eth0", "ip netns exec pod-a ip (addr|a|address) add 10\\.0\\.0\\.2/24 dev eth0"], output: "" },
          { task: "Bring eth0 up inside the namespace.", answer: "ip -n pod-a link set eth0 up", accept: ["ip -n pod-a link set (dev )?eth0 up", "ip netns exec pod-a ip link set (dev )?eth0 up"], output: "" },
          { task: "Ping the pod from the host, one packet.", answer: "ping -c1 10.0.0.2", accept: ["ping -c ?1 10\\.0\\.0\\.2"],
            output: "PING 10.0.0.2 (10.0.0.2) 56(84) bytes of data.\n64 bytes from 10.0.0.2: icmp_seq=1 ttl=64 time=0.051 ms\n\n--- 10.0.0.2 ping statistics ---\n1 packets transmitted, 1 received, 0% packet loss",
            note: "Works because 10.0.0.0/24 is a connected route on veth-a." },
          { task: "Show the routing table inside <code>pod-a</code>.", answer: "ip -n pod-a route", accept: ["ip -n pod-a (route|r|ro)( show)?", "ip netns exec pod-a ip (route|r|ro)( show)?"],
            output: "10.0.0.0/24 dev eth0 proto kernel scope link src 10.0.0.2",
            note: "No default route, so the pod can reach 10.0.0.0/24 only. Next step fixes that." },
          { task: "Add a default route in <code>pod-a</code> via <code>10.0.0.1</code>.", answer: "ip -n pod-a route add default via 10.0.0.1",
            accept: ["ip -n pod-a (route|r|ro) add default via 10\\.0\\.0\\.1( dev eth0)?", "ip netns exec pod-a ip (route|r|ro) add default via 10\\.0\\.0\\.1( dev eth0)?"], output: "",
            note: "Every CNI does this. Cilium uses a fake gateway IP and a /32 address so all traffic goes to the host end regardless." }
        ]
      },
      quiz: [
        { q: "What does a brand-new network namespace contain?", o: ["A copy of the host's interfaces", "Only a loopback interface, down", "Nothing at all, not even lo", "eth0 with a DHCP address"], a: 1, why: "A fresh netns has lo in DOWN state and an empty routing table. You (or the CNI) add everything else." },
        { q: "Why do pods keep their IP when an app container restarts?", o: ["The CNI caches it", "The network namespace is held by the pause/sandbox container, which didn't restart", "kubelet reassigns the same IP", "IPs are tied to pod names"], a: 1, why: "The namespace lives as long as the sandbox. Only if the whole sandbox is recreated does CNI ADD run again." },
        { q: "On a Kubernetes node, why does <code>ip netns list</code> often show nothing even with pods running?", o: ["Pods don't use namespaces", "Runtimes create namespaces without bind-mounting them into /var/run/netns", "You need root", "Cilium hides them"], a: 1, why: "ip netns only lists namespaces mounted under /var/run/netns. Use crictl inspect to get a PID and nsenter -t PID -n." },
        { q: "A veth pair is best described as:", o: ["A bridge with two ports", "A virtual cable: packets into one end come out the other", "A tunnel between nodes", "A VLAN"], a: 1, why: "It's point-to-point. Connecting many pods needs something else on the host side: a bridge, routes, or eBPF redirects." },
        { q: "Inside a pod, <code>ip route</code> shows only a connected route and no default. Symptom?", o: ["Can reach everything", "Can reach only its own subnet; anything else fails with 'Network unreachable'", "DNS works but HTTP doesn't", "Only IPv6 works"], a: 1, why: "No route to other destinations means the kernel rejects the send immediately with ENETUNREACH." }
      ]
    },
    {
      id: "bridge", title: "2.2 Bridges, routing, ARP and NAT",
      blurb: "Connecting many pods on one node, getting off the node, and why outbound traffic gets masqueraded.",
      learn: `
<p>One veth pair per pod gets each pod to the host. To let pods talk to each other on the same node, the simplest answer is a <b>Linux bridge</b>: a virtual L2 switch. Plug every host-side veth into it and give the bridge the gateway IP.</p>
<div class="walk" data-steps='[
 {"hl":["pa","va"],"t":"Pod A (10.244.1.2) wants to reach Pod B (10.244.1.3). Same /24, so A ARPs for B&apos;s MAC directly, out its eth0."},
 {"hl":["va","br"],"t":"The ARP broadcast comes out the host end of A&apos;s veth, which is a port on <code>cni0</code>. The bridge floods it to all ports."},
 {"hl":["br","vb","pb"],"t":"B answers. The bridge learns which port each MAC is on (its FDB), and from now on frames go straight from A&apos;s port to B&apos;s port. Pure L2; no routing, no iptables (unless br_netfilter is on, which Kubernetes needs for kube-proxy)."},
 {"hl":["pa","va","br","rt"],"t":"Now A sends to 8.8.8.8. Not in its subnet, so it sends to its default gateway 10.244.1.1, which is the IP on <code>cni0</code>. The packet enters the host routing stack."},
 {"hl":["rt","nat","eth"],"t":"The host routes it out <code>eth0</code>. On the way out, an iptables MASQUERADE rule rewrites the source from 10.244.1.2 to the node IP 192.168.1.10, because the outside network has no route back to pod IPs. Conntrack remembers the mapping to undo it on the reply."}
]'>
<figure>
<svg viewBox="0 0 760 260">
  <rect class="ghost" x="20" y="15" width="720" height="230" rx="10"/><text x="35" y="34" class="t-sm">node 192.168.1.10</text>
  <rect data-id="pa" class="bx green" x="50" y="50" width="150" height="50"/><text x="125" y="72" text-anchor="middle" class="t-b">Pod A</text><text x="125" y="89" text-anchor="middle" class="t-sm">10.244.1.2</text>
  <rect data-id="pb" class="bx green" x="50" y="170" width="150" height="50"/><text x="125" y="192" text-anchor="middle" class="t-b">Pod B</text><text x="125" y="209" text-anchor="middle" class="t-sm">10.244.1.3</text>
  <path data-id="va" class="ln" d="M200 75 H290 V120"/><text x="245" y="68" class="t-sm" text-anchor="middle">veth</text>
  <path data-id="vb" class="ln" d="M200 195 H290 V160"/><text x="245" y="212" class="t-sm" text-anchor="middle">veth</text>
  <rect data-id="br" class="bx blue" x="240" y="120" width="130" height="40"/><text x="305" y="138" text-anchor="middle" class="t-mono">cni0 bridge</text><text x="305" y="153" text-anchor="middle" class="t-sm">10.244.1.1</text>
  <rect data-id="rt" class="bx yellow" x="420" y="115" width="130" height="50"/><text x="485" y="137" text-anchor="middle" class="t-b">routing</text><text x="485" y="154" text-anchor="middle" class="t-sm">ip route</text>
  <rect data-id="nat" class="bx red" x="420" y="190" width="130" height="40"/><text x="485" y="214" text-anchor="middle" class="t-sm">iptables MASQUERADE</text>
  <rect data-id="eth" class="bx gray" x="600" y="115" width="120" height="50"/><text x="660" y="137" text-anchor="middle" class="t-mono">eth0</text><text x="660" y="154" text-anchor="middle" class="t-sm">192.168.1.10</text>
  <path class="ln" d="M370 140 H420 M550 140 H600 M485 165 V190"/>
</svg>
</figure>
</div>
<h3>Reading the routing table</h3>
<pre><code>$ ip route
default via 192.168.1.1 dev eth0
10.244.1.0/24 dev cni0 proto kernel scope link src 10.244.1.1   # my pods, on the bridge
10.244.2.0/24 via 192.168.1.11 dev eth0                          # node2's pods: send to node2
192.168.1.0/24 dev eth0 proto kernel scope link src 192.168.1.10</code></pre>
<p>That third line is the whole trick of <b>native (direct) routing</b>: every node has a route for every other node's pod CIDR, pointing at that node's IP. It only works if the nodes share an L2 segment or the network routers also know those routes (via BGP). If not, you need an overlay (2.4).</p>
<h3>Two sysctls that matter</h3>
<ul><li><code>net.ipv4.ip_forward=1</code>: lets the host route packets between interfaces. Off = pods can't leave the node.</li>
<li><code>net.bridge.bridge-nf-call-iptables=1</code> (module <code>br_netfilter</code>): makes bridged traffic pass through iptables. kube-proxy needs it, otherwise pod-to-Service traffic on the same bridge skips the DNAT rules.</li></ul>`,
      lab: {
        intro: "<p>Inspect a node using a bridge-based CNI (Flannel). Shell is on <code>node1</code>.</p>", prompt: "root@node1:~#",
        steps: [
          { task: "Show interfaces in brief form.", answer: "ip -br link", accept: ["ip -br (link|l)( show)?", "ip -brief (link|l)( show)?"],
            output: "lo               UNKNOWN  00:00:00:00:00:00\neth0             UP       52:54:00:ab:10:01\nflannel.1        UNKNOWN  2e:71:5f:0c:9a:44\ncni0             UP       9a:3c:11:f2:00:01\nveth1a2b3c4d@if2 UP       e6:20:9f:aa:01:02\nveth5e6f7a8b@if2 UP       1e:aa:73:03:bb:9c" },
          { task: "Show which interfaces are ports of the bridge.", answer: "bridge link", accept: ["bridge link( show)?", "ip link show master cni0", "brctl show( cni0)?"],
            output: "5: veth1a2b3c4d@eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1450 master cni0 state forwarding\n6: veth5e6f7a8b@eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1450 master cni0 state forwarding",
            note: "MTU 1450, not 1500: Flannel uses VXLAN between nodes and leaves 50 bytes for the encapsulation header." },
          { task: "Show the routing table.", answer: "ip route", accept: ["ip (route|r|ro)( show)?"],
            output: "default via 192.168.1.1 dev eth0\n10.244.0.0/24 via 10.244.0.0 dev flannel.1 onlink\n10.244.1.0/24 dev cni0 proto kernel scope link src 10.244.1.1\n10.244.2.0/24 via 10.244.2.0 dev flannel.1 onlink\n192.168.1.0/24 dev eth0 proto kernel scope link src 192.168.1.10",
            note: "Other nodes' pod CIDRs go via flannel.1 (the VXLAN device), not straight out eth0." },
          { task: "Check IP forwarding is enabled.", answer: "sysctl net.ipv4.ip_forward", accept: ["sysctl net\\.ipv4\\.ip_forward", "cat /proc/sys/net/ipv4/ip_forward"],
            output: "net.ipv4.ip_forward = 1" },
          { task: "Find the masquerade rules in the NAT table (iptables-save, grep MASQUERADE).", answer: "iptables-save -t nat | grep MASQUERADE",
            accept: ["iptables-save( -t nat)? \\| grep( -i)? MASQUERADE", "iptables -t nat -S \\| grep( -i)? MASQUERADE", "iptables -t nat -L( -n)?( -v)? \\| grep( -i)? MASQUERADE"],
            output: "-A FLANNEL-POSTRTG -s 10.244.0.0/16 ! -d 224.0.0.0/4 -m comment --comment \"flanneld masq\" -j MASQUERADE --random-fully\n-A KUBE-POSTROUTING -m comment --comment \"kubernetes service traffic requiring SNAT\" -j MASQUERADE --random-fully",
            note: "Pod traffic leaving 10.244.0.0/16 for anywhere else gets SNATed to the node IP." }
        ]
      },
      quiz: [
        { q: "Two pods on the same node, same bridge, same subnet. Does their traffic go through the host routing table?", o: ["Yes, always", "No, it's switched at L2 by the bridge", "Only for TCP", "Only if kube-proxy is running"], a: 1, why: "Same subnet means ARP and direct L2 delivery through the bridge. Routing only happens when the destination is off-subnet (via the gateway on cni0)." },
        { q: "Why do pods' outbound packets to the internet usually get MASQUERADEd?", o: ["To encrypt them", "External networks have no route back to pod IPs, so the source is rewritten to the node IP", "Because pod IPs are IPv6", "To enforce NetworkPolicy"], a: 1, why: "Pod CIDRs are private and cluster-internal. SNAT to the node IP makes replies come back to the node, where conntrack reverses it." },
        { q: "Route <code>10.244.2.0/24 via 192.168.1.11 dev eth0</code> on node1 means:", o: ["node1 owns 10.244.2.0/24", "Packets for node2's pods are sent straight to node2's IP without encapsulation", "Traffic is tunneled", "It's a blackhole"], a: 1, why: "That's native routing. It needs L2 adjacency between nodes or routers that know the pod CIDRs." },
        { q: "<code>net.ipv4.ip_forward=0</code> on a node. Likely symptom?", o: ["Pods can't resolve DNS but can ping", "Pod traffic can't leave the node; same-node pod-to-pod on a bridge may still work", "Nothing changes", "Node goes NotReady"], a: 1, why: "Forwarding between interfaces (cni0 → eth0) is blocked. Same-bridge L2 traffic doesn't need forwarding." },
        { q: "Why does kube-proxy need <code>br_netfilter</code> with bridge-based CNIs?", o: ["For VXLAN", "So bridged pod-to-pod packets still pass through iptables and get Service DNAT", "To enable IPv6", "To speed up ARP"], a: 1, why: "Without it, a pod hitting a Service IP whose backend is on the same bridge can skip the nat table and break in odd, half-working ways." }
      ]
    },
    {
      id: "netfilter", title: "2.3 netfilter, iptables and conntrack",
      blurb: "The hooks every packet passes through, how DNAT and SNAT work, and why conntrack is central to Services.",
      learn: `
<p><b>netfilter</b> is a set of hooks in the kernel's packet path. <b>iptables</b> (or nftables) attaches rules to those hooks. kube-proxy in iptables mode, most CNIs' masquerading, and every firewall on the node live here.</p>
<div class="walk" data-steps='[
 {"hl":["in","pre"],"t":"A packet arrives on an interface and hits <b>PREROUTING</b> first. The nat table here is where <b>DNAT</b> happens, so kube-proxy rewrites Service IP → pod IP here, before the routing decision."},
 {"hl":["pre","rd"],"t":"The <b>routing decision</b>: is the (possibly rewritten) destination this host, or somewhere else?"},
 {"hl":["rd","inp","proc"],"t":"For this host: <b>INPUT</b> chain (filter table, the host firewall), then up to a local socket."},
 {"hl":["rd","fwd"],"t":"For somewhere else (another pod, another node): <b>FORWARD</b> chain. Pod traffic routed through the host mostly takes this path. A DROP policy on FORWARD breaks pod networking; a common gotcha with host firewalls and Docker."},
 {"hl":["proc","out"],"t":"Locally generated packets (a process on the host, or hostNetwork pods) start at <b>OUTPUT</b>. kube-proxy also DNATs here so the node itself can reach Services."},
 {"hl":["fwd","post","outi"],"t":"Everything leaving goes through <b>POSTROUTING</b>, where <b>SNAT/MASQUERADE</b> happens, then out the interface."}
]'>
<figure>
<svg viewBox="0 0 760 240">
  <rect data-id="in" class="bx gray" x="10" y="90" width="80" height="40"/><text x="50" y="115" text-anchor="middle">in</text>
  <rect data-id="pre" class="bx yellow" x="115" y="85" width="120" height="50"/><text x="175" y="106" text-anchor="middle" class="t-b">PREROUTING</text><text x="175" y="124" text-anchor="middle" class="t-sm">nat: DNAT</text>
  <rect data-id="rd" class="bx blue" x="260" y="85" width="100" height="50"/><text x="310" y="106" text-anchor="middle" class="t-b">routing</text><text x="310" y="124" text-anchor="middle" class="t-sm">decision</text>
  <rect data-id="inp" class="bx yellow" x="385" y="20" width="110" height="46"/><text x="440" y="40" text-anchor="middle" class="t-b">INPUT</text><text x="440" y="57" text-anchor="middle" class="t-sm">filter</text>
  <rect data-id="proc" class="bx green" x="530" y="20" width="110" height="46"/><text x="585" y="48" text-anchor="middle">local process</text>
  <rect data-id="fwd" class="bx yellow" x="385" y="90" width="110" height="46"/><text x="440" y="110" text-anchor="middle" class="t-b">FORWARD</text><text x="440" y="127" text-anchor="middle" class="t-sm">filter</text>
  <rect data-id="out" class="bx yellow" x="530" y="165" width="110" height="46"/><text x="585" y="185" text-anchor="middle" class="t-b">OUTPUT</text><text x="585" y="202" text-anchor="middle" class="t-sm">nat (DNAT) · filter</text>
  <rect data-id="post" class="bx yellow" x="530" y="90" width="110" height="46"/><text x="585" y="108" text-anchor="middle" class="t-b">POSTROUTING</text><text x="585" y="126" text-anchor="middle" class="t-sm">nat (SNAT)</text>
  <rect data-id="outi" class="bx gray" x="670" y="90" width="80" height="46"/><text x="710" y="117" text-anchor="middle">out</text>
  <path class="ln" d="M90 110 H115 M235 110 H260 M360 100 L385 50 M360 112 H385 M495 43 H530 M495 113 H530 M640 113 H670 M585 66 V90 M585 165 V136"/>
</svg>
<figcaption>Conntrack hooks in at PREROUTING and OUTPUT, so NAT decisions are made on the first packet of a flow and replayed for the rest.</figcaption>
</figure>
</div>
<h3>Conntrack</h3>
<p>The connection tracker records every flow (5-tuple plus NAT translations). Only the <b>first packet</b> of a connection traverses the nat table rules; later packets and replies are translated straight from the conntrack entry. That's why:</p>
<ul>
<li>Changing a Service's endpoints doesn't break existing connections; they stick to the pod they were DNATed to.</li>
<li>A full conntrack table (<code>nf_conntrack: table full, dropping packet</code> in dmesg) drops new connections node-wide. Watch <code>nf_conntrack_count</code> vs <code>nf_conntrack_max</code>.</li>
<li>UDP has no connection close, so stale entries can send DNS to a deleted CoreDNS pod until they time out. kube-proxy flushes UDP entries for removed endpoints for this reason.</li>
</ul>
<pre><code>conntrack -L -d 10.96.0.10            # flows to the DNS Service IP
conntrack -S                          # per-CPU stats, look at drop / insert_failed
sysctl net.netfilter.nf_conntrack_count net.netfilter.nf_conntrack_max</code></pre>
<div class="note"><b>iptables vs nftables</b>RHEL 9 and most current distros run iptables as a front end to nftables (<code>iptables -V</code> shows "nf_tables"). Kubernetes 1.31+ also has an <code>nftables</code> kube-proxy mode. Mixing legacy iptables and nft backends on one node leads to rules that exist but never match. Cilium with kube-proxy replacement avoids most of this by doing NAT and LB in eBPF with its own conntrack map.</div>`,
      lab: {
        intro: "<p>Poke at conntrack and NAT on a node running kube-proxy in iptables mode.</p>", prompt: "root@node1:~#",
        steps: [
          { task: "Check which iptables backend is in use.", answer: "iptables -V", accept: ["iptables (-V|--version)"], output: "iptables v1.8.10 (nf_tables)" },
          { task: "Show current conntrack entry count and max (sysctl, both keys).", answer: "sysctl net.netfilter.nf_conntrack_count net.netfilter.nf_conntrack_max",
            accept: ["sysctl net\\.netfilter\\.nf_conntrack_count net\\.netfilter\\.nf_conntrack_max", "sysctl net\\.netfilter\\.nf_conntrack_max net\\.netfilter\\.nf_conntrack_count", "sysctl -a \\| grep nf_conntrack_(count|max)"],
            output: "net.netfilter.nf_conntrack_count = 4821\nnet.netfilter.nf_conntrack_max = 262144" },
          { task: "List conntrack entries whose original destination is the DNS Service IP <code>10.96.0.10</code>.", answer: "conntrack -L -d 10.96.0.10",
            accept: ["conntrack -L (-d|--orig-dst) 10\\.96\\.0\\.10( -p udp)?", "conntrack -L -p udp (-d|--orig-dst) 10\\.96\\.0\\.10"],
            output: "udp      17 21 src=10.244.1.12 dst=10.96.0.10 sport=48211 dport=53 src=10.244.2.14 dst=10.244.1.12 sport=53 dport=48211 mark=0 use=1\nudp      17 9 src=10.244.1.40 dst=10.96.0.10 sport=51003 dport=53 src=10.244.1.87 dst=10.244.1.40 sport=53 dport=51003 mark=0 use=1\nconntrack v1.4.7 (conntrack-tools): 2 flow entries have been shown.",
            note: "Each line: original direction, then reply direction. Reply src=10.244.2.14 is the CoreDNS pod the Service IP was DNATed to." },
          { task: "Show conntrack per-CPU statistics to look for drops.", answer: "conntrack -S", accept: ["conntrack -S"],
            output: "cpu=0   found=0 invalid=112 insert=0 insert_failed=0 drop=0 early_drop=0 error=0 search_restart=3\ncpu=1   found=0 invalid=97 insert=0 insert_failed=0 drop=0 early_drop=0 error=0 search_restart=1",
            note: "insert_failed climbing = race on parallel UDP (the classic 5s DNS delay). drop = table full." }
        ]
      },
      quiz: [
        { q: "In which hook does kube-proxy's iptables mode translate a Service IP to a pod IP for traffic from a pod?", o: ["POSTROUTING", "PREROUTING (nat table)", "INPUT", "FORWARD"], a: 1, why: "DNAT must happen before the routing decision so the packet gets routed to the backend pod. Host-originated traffic gets the same DNAT in OUTPUT." },
        { q: "You scale a Deployment down; one backend pod is deleted. What happens to an established TCP connection that was going to a different backend?", o: ["It's reset", "It continues; conntrack keeps it pinned to its pod", "It's moved to another pod", "It pauses until rebalanced"], a: 1, why: "Only the first packet goes through the rules. Existing entries keep translating to the same backend." },
        { q: "dmesg shows <code>nf_conntrack: table full, dropping packet</code>. Impact?", o: ["Only that pod is affected", "New connections across the whole node get dropped", "Existing connections are dropped, new ones fine", "Only UDP affected"], a: 1, why: "The conntrack table is node-wide. Raise nf_conntrack_max, find what's making so many flows, or move to a datapath with its own CT (Cilium)." },
        { q: "Where does SNAT/MASQUERADE happen?", o: ["PREROUTING", "INPUT", "POSTROUTING", "OUTPUT only"], a: 2, why: "Source rewriting happens last, after routing chose the outgoing interface (MASQUERADE needs to know which IP to use)." },
        { q: "<code>iptables -V</code> prints <code>(nf_tables)</code>. What does that mean?", o: ["iptables is disabled", "The iptables command is writing nftables rules under the hood", "Legacy xtables backend", "kube-proxy is in IPVS mode"], a: 1, why: "iptables-nft translates to nftables. Problems arise if some tool on the node still uses iptables-legacy: two separate rule sets." }
      ]
    },
    {
      id: "vxlan", title: "2.4 Overlays: VXLAN and MTU",
      blurb: "How pod packets cross a network that knows nothing about pod IPs, and the 50 bytes that cause half of all weird network bugs.",
      learn: `
<p>When the underlay network won't route pod CIDRs (cloud VPCs without route tables, separate L3 subnets, locked-down datacenter networks), CNIs wrap pod packets inside packets addressed node-to-node. That's an <b>overlay</b>. The common encapsulation is <b>VXLAN</b>: the whole inner Ethernet frame goes inside a UDP packet to port 4789 (Cilium defaults to 8472, the Linux legacy port).</p>
<figure>
<svg viewBox="0 0 760 150">
  <rect class="bx gray" x="10" y="40" width="90" height="50"/><text x="55" y="62" text-anchor="middle" class="t-b">Outer Eth</text><text x="55" y="78" text-anchor="middle" class="t-sm">14 B</text>
  <rect class="bx gray" x="100" y="40" width="120" height="50"/><text x="160" y="62" text-anchor="middle" class="t-b">Outer IP</text><text x="160" y="78" text-anchor="middle" class="t-sm">node1 → node2 · 20 B</text>
  <rect class="bx gray" x="220" y="40" width="90" height="50"/><text x="265" y="62" text-anchor="middle" class="t-b">UDP</text><text x="265" y="78" text-anchor="middle" class="t-sm">dport 8472 · 8 B</text>
  <rect class="bx purple" x="310" y="40" width="90" height="50"/><text x="355" y="62" text-anchor="middle" class="t-b">VXLAN</text><text x="355" y="78" text-anchor="middle" class="t-sm">VNI · 8 B</text>
  <rect class="bx green" x="400" y="40" width="90" height="50"/><text x="445" y="62" text-anchor="middle" class="t-b">Inner Eth</text><text x="445" y="78" text-anchor="middle" class="t-sm">14 B</text>
  <rect class="bx green" x="490" y="40" width="120" height="50"/><text x="550" y="62" text-anchor="middle" class="t-b">Inner IP</text><text x="550" y="78" text-anchor="middle" class="t-sm">podA → podB</text>
  <rect class="bx green" x="610" y="40" width="140" height="50"/><text x="680" y="68" text-anchor="middle" class="t-b">TCP + payload</text>
  <path class="ln" d="M100 105 V115 H400 V105"/><text x="250" y="132" text-anchor="middle" class="t-sm">50 bytes of overhead (IPv4) on top of the inner frame's IP packet</text>
  <text x="580" y="28" text-anchor="middle" class="t-sm">what the pod sent</text>
</svg>
</figure>
<h3>The MTU math</h3>
<p>The physical NIC has an MTU, typically 1500. The encapsulated packet must fit in it. So the inner (pod) MTU must be <code>1500 - 50 = 1450</code>. CNIs set this automatically on pod interfaces, but if anything in the path disagrees, you get the classic symptom:</p>
<div class="warn"><b>Small requests work, big ones hang</b><code>curl</code> to a health endpoint returns fine, but a large API response or a TLS handshake with a big certificate chain stalls. Ping works; <code>ping -s 1472 -M do</code> fails. That's MTU. Packets over the limit get dropped, and if ICMP "fragmentation needed" messages are filtered somewhere, TCP never learns to send smaller segments (a PMTU black hole).</div>
<table><tr><th>Encapsulation</th><th>Overhead (IPv4 underlay)</th><th>Pod MTU on 1500</th><th>Pod MTU on 9000</th></tr>
<tr><td>None (native routing)</td><td>0</td><td>1500</td><td>9000</td></tr>
<tr><td>VXLAN / Geneve (no options)</td><td>50</td><td>1450</td><td>8950</td></tr>
<tr><td>IP-in-IP (Calico IPIP)</td><td>20</td><td>1480</td><td>8980</td></tr>
<tr><td>WireGuard</td><td>~60 (IPv4) / 80 (IPv6)</td><td>~1420</td><td>~8920</td></tr>
<tr><td>VXLAN + WireGuard</td><td>both</td><td>~1370</td><td>~8870</td></tr></table>
<h3>How the node knows where to send it</h3>
<p>For VXLAN, the kernel needs to map "inner destination" to "which node IP to encapsulate toward". Flannel fills the VXLAN device's forwarding database (<code>bridge fdb show dev flannel.1</code>) and ARP table. Cilium instead keeps a BPF map (the tunnel map / ipcache) and sets the tunnel destination per packet from eBPF, so there's no FDB to inspect; use <code>cilium-dbg bpf tunnel list</code> or <code>cilium-dbg map get cilium_ipcache</code>.</p>`,
      lab: {
        intro: "<p>Diagnose an MTU problem between two pods on different nodes. You're in a netshoot pod on node1 (10.244.1.50). Target pod: 10.244.2.31.</p>", prompt: "netshoot:~#",
        steps: [
          { task: "Check this pod's interface MTU (ip link show eth0).", answer: "ip link show eth0", accept: ["ip (link|l)( show)? (dev )?eth0", "ip -d (link|l)( show)? (dev )?eth0"],
            output: "2: eth0@if21: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc noqueue state UP mode DEFAULT\n    link/ether 7e:21:9a:0c:44:10 brd ff:ff:ff:ff:ff:ff link-netnsid 0",
            note: "1500 inside a pod on a VXLAN cluster. Suspicious: should be 1450 unless the underlay has jumbo frames." },
          { task: "Ping the target with a 1472-byte payload and the don't-fragment bit set, one packet.", answer: "ping -c1 -s 1472 -M do 10.244.2.31",
            accept: ["ping (-c ?1 )?(-s 1472 -M do|-M do -s 1472)( -c ?1)? 10\\.244\\.2\\.31", "ping (-s 1472 -M do|-M do -s 1472) -c ?1 10\\.244\\.2\\.31"],
            output: "PING 10.244.2.31 (10.244.2.31) 1472(1500) bytes of data.\n\n--- 10.244.2.31 ping statistics ---\n1 packets transmitted, 0 received, 100% packet loss",
            note: "1472 + 8 ICMP + 20 IP = 1500. With 50 bytes of VXLAN on top it's 1550 on the wire, over the NIC's 1500. Silently dropped." },
          { task: "Try again at 1422 bytes (1422 + 28 = 1450).", answer: "ping -c1 -s 1422 -M do 10.244.2.31",
            accept: ["ping (-c ?1 )?(-s 1422 -M do|-M do -s 1422)( -c ?1)? 10\\.244\\.2\\.31", "ping (-s 1422 -M do|-M do -s 1422) -c ?1 10\\.244\\.2\\.31"],
            output: "PING 10.244.2.31 (10.244.2.31) 1422(1450) bytes of data.\n1430 bytes from 10.244.2.31: icmp_seq=1 ttl=63 time=0.412 ms\n\n--- 10.244.2.31 ping statistics ---\n1 packets transmitted, 1 received, 0% packet loss",
            note: "Confirmed: the path fits 1450-byte inner packets. Fix the CNI MTU setting (or enable jumbo frames on the underlay)." }
        ]
      },
      quiz: [
        { q: "Node NICs have MTU 1500 and the CNI uses VXLAN over IPv4. What should the pod MTU be?", o: ["1500", "1480", "1450", "1400"], a: 2, why: "VXLAN adds 50 bytes: outer Ethernet 14 + outer IP 20 + UDP 8 + VXLAN 8." },
        { q: "Health checks pass but large responses hang between pods on different nodes. First suspect?", o: ["NetworkPolicy", "DNS", "MTU mismatch / PMTU black hole", "CPU throttling"], a: 2, why: "Small packets fit, big ones don't, and the sender never hears about it. Test with ping -M do -s." },
        { q: "Why do CNIs use an overlay at all?", o: ["It's faster", "The underlay network doesn't know how to route pod IPs", "Kubernetes requires it", "For NetworkPolicy"], a: 1, why: "Encapsulating in node-to-node packets means the network only needs to route node IPs. Native routing is faster when the network can carry pod routes." },
        { q: "Which of these has the lowest per-packet overhead?", o: ["VXLAN", "Geneve", "IP-in-IP", "Native routing"], a: 3, why: "Native routing adds nothing. IP-in-IP adds 20 bytes, VXLAN/Geneve 50+." },
        { q: "Cilium in VXLAN mode: where does it look up which node to send an inner packet to?", o: ["The VXLAN device's FDB", "A BPF map (ipcache/tunnel map) consulted by its eBPF program", "ARP", "kube-proxy"], a: 1, why: "Cilium sets the tunnel key from eBPF using its own maps. bridge fdb on cilium_vxlan is mostly empty." }
      ]
    }
  ]
});
