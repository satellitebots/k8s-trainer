K8S.lib({
  id: "services", num: 4, short: "Services & DNS", title: "Services, kube-proxy and DNS",
  blurb: "ClusterIP, NodePort, LoadBalancer and headless Services, EndpointSlices, how kube-proxy implements them in iptables/IPVS, traffic policies, and cluster DNS.",
  sections: [
    {
      id: "types", title: "4.1 Service types and EndpointSlices",
      blurb: "A Service is a stable virtual IP and DNS name in front of a changing set of pods.",
      learn: `
<p>Pods come and go with new IPs. A <b>Service</b> gives a stable virtual IP (the ClusterIP) and DNS name. The endpoints controller watches pods matching the Service's selector and writes their IPs into <b>EndpointSlices</b>. Something on every node (kube-proxy or the CNI) watches those and programs the dataplane.</p>
<figure>
<svg viewBox="0 0 760 200">
  <rect class="bx yellow" x="20" y="70" width="170" height="60"/><text x="105" y="95" text-anchor="middle" class="t-b">Service web</text><text x="105" y="113" text-anchor="middle" class="t-mono">10.96.44.10:80</text>
  <rect class="bx purple" x="250" y="70" width="190" height="60"/><text x="345" y="95" text-anchor="middle" class="t-b">EndpointSlice web-abc</text><text x="345" y="113" text-anchor="middle" class="t-sm">3 ready endpoints :8080</text>
  <rect class="bx green" x="510" y="20" width="130" height="38"/><text x="575" y="44" text-anchor="middle" class="t-mono">10.244.1.40</text>
  <rect class="bx green" x="510" y="80" width="130" height="38"/><text x="575" y="104" text-anchor="middle" class="t-mono">10.244.2.31</text>
  <rect class="bx green" x="510" y="140" width="130" height="38"/><text x="575" y="164" text-anchor="middle" class="t-mono">10.244.2.77</text>
  <path class="ln" d="M190 100 H250 M440 100 L510 39 M440 100 L510 99 M440 100 L510 159"/>
  <text x="675" y="104" class="t-sm">pods app=web</text>
</svg>
<figcaption>port (80) is what clients hit on the ClusterIP; targetPort (8080) is the container port on each pod.</figcaption>
</figure>
<table><tr><th>Type</th><th>Reachable from</th><th>How</th></tr>
<tr><td><b>ClusterIP</b> (default)</td><td>Inside the cluster</td><td>Virtual IP from the service CIDR. Not bound to any interface; it only exists as NAT/LB rules.</td></tr>
<tr><td><b>NodePort</b></td><td>Any node IP : port 30000-32767</td><td>ClusterIP + every node listens on the port and forwards to a backend (maybe on another node).</td></tr>
<tr><td><b>LoadBalancer</b></td><td>External LB IP</td><td>NodePort + a cloud controller or MetalLB/Cilium LB IPAM assigns an external IP and points it at the nodes.</td></tr>
<tr><td><b>ExternalName</b></td><td>-</td><td>Just a DNS CNAME. No proxying.</td></tr>
<tr><td><b>Headless</b> (<code>clusterIP: None</code>)</td><td>Inside</td><td>No virtual IP. DNS returns the pod IPs directly. Used by StatefulSets and clients that do their own balancing.</td></tr></table>
<div class="note"><b>You can't ping a ClusterIP</b>(With kube-proxy iptables mode, anyway.) The rules match TCP/UDP to specific ports. ICMP to the ClusterIP matches nothing and goes nowhere. Use <code>curl</code> or <code>nc -zv</code> to test Services. IPVS mode and Cilium do answer some pings, which confuses people in the other direction.</div>
<h3>EndpointSlices</h3>
<p>Endpoints (the old single object) are deprecated in favor of EndpointSlices: up to 100 endpoints per slice, with per-endpoint <code>ready</code>, <code>serving</code> and <code>terminating</code> conditions and topology (node, zone). Large Services no longer rewrite one giant object on every pod change.</p>
<pre><code>kubectl get endpointslices -l kubernetes.io/service-name=web -o wide</code></pre>`,
      lab: {
        intro: "<p>Expose the <code>web</code> deployment and check what got created.</p>",
        steps: [
          { task: "Expose deployment <code>web</code> on port 80 targeting container port 80.", answer: "kubectl expose deployment web --port=80 --target-port=80",
            accept: ["kubectl expose (deployment|deploy|deployments)/? ?web --port[ =]80( --target-port[ =]80)?( --type[ =]ClusterIP)?", "kubectl expose (deployment|deploy)/web --port[ =]80( --target-port[ =]80)?"], output: "service/web exposed" },
          { task: "Show the Service.", answer: "kubectl get svc web", accept: ["kubectl get (svc|service|services) web( -o wide)?"],
            output: "NAME   TYPE        CLUSTER-IP     EXTERNAL-IP   PORT(S)   AGE\nweb    ClusterIP   10.96.44.10    <none>        80/TCP    5s" },
          { task: "Show its EndpointSlices.", answer: "kubectl get endpointslices -l kubernetes.io/service-name=web",
            accept: ["kubectl get (endpointslices|endpointslice) (-l|--selector)[ =]kubernetes\\.io/service-name=web( -o wide)?"],
            output: "NAME        ADDRESSTYPE   PORTS   ENDPOINTS                             AGE\nweb-7k2xq   IPv4          80      10.244.2.31,10.244.1.40,10.244.2.77   6s" },
          { task: "From a temporary pod, curl the Service by name (<code>kubectl run tmp --rm -it --image=curlimages/curl -- curl -s web</code>).", answer: "kubectl run tmp --rm -it --image=curlimages/curl -- curl -s web",
            accept: ["kubectl run tmp --rm (-it|-ti|-i -t) --image[ =]curlimages/curl( --restart[ =]Never)? -- curl( -s)? (http://)?web(\\.default(\\.svc(\\.cluster\\.local)?)?)?/?"],
            output: "<!DOCTYPE html>\n<html>\n<head>\n<title>Welcome to nginx!</title>\n...\npod \"tmp\" deleted" },
          { task: "Change the Service to type NodePort with <code>kubectl patch</code> (<code>-p '{\"spec\":{\"type\":\"NodePort\"}}'</code>).", answer: "kubectl patch svc web -p '{\"spec\":{\"type\":\"NodePort\"}}'",
            accept: ["kubectl patch (svc|service) web (-p|--patch) '\\{\"spec\": ?\\{\"type\": ?\"NodePort\"\\}\\}'"], output: "service/web patched" },
          { task: "Show the Service again and note the node port.", answer: "kubectl get svc web", accept: ["kubectl get (svc|service|services) web( -o wide)?"],
            output: "NAME   TYPE       CLUSTER-IP    EXTERNAL-IP   PORT(S)        AGE\nweb    NodePort   10.96.44.10   <none>        80:31847/TCP   2m",
            note: "Any node IP on port 31847 now reaches the Service, including nodes running no web pod." }
        ]
      },
      quiz: [
        { q: "Where does a ClusterIP 'live'?", o: ["On a dummy interface on the control plane", "Nowhere as an interface; it's only matched by NAT/LB rules (iptables, IPVS or eBPF) on every node", "On the CoreDNS pod", "On the cloud load balancer"], a: 1, why: "In iptables mode nothing owns the IP. IPVS mode binds it to kube-ipvs0 so the kernel accepts it, but the real work is still the LB rules." },
        { q: "A headless Service (<code>clusterIP: None</code>) DNS query returns:", o: ["A single virtual IP", "The IPs of the ready pods", "NXDOMAIN", "The node IPs"], a: 1, why: "No virtual IP is allocated; DNS gives A records for each ready endpoint. StatefulSets also get per-pod names." },
        { q: "<code>port: 80, targetPort: 8080</code>. A client connects to the ClusterIP on which port?", o: ["8080", "80", "Either", "The NodePort"], a: 1, why: "port is the Service side, targetPort is the container side. The dataplane translates 80 → 8080." },
        { q: "You ping a ClusterIP in a cluster using kube-proxy iptables mode and get no reply. That means:", o: ["The Service is broken", "Nothing; iptables rules only match the Service's TCP/UDP ports, so ICMP isn't handled", "DNS is broken", "NetworkPolicy blocks ICMP"], a: 1, why: "Test with curl or nc. Ping is the wrong tool for virtual IPs." },
        { q: "What's the main reason EndpointSlices replaced Endpoints?", o: ["IPv6 support only", "Scalability: big Services no longer rewrite one huge object on every change", "Security", "They support ExternalName"], a: 1, why: "A 5,000-pod Service meant a multi-MB Endpoints object pushed to every node on each change. Slices cap at 100 endpoints each." }
      ]
    },
    {
      id: "kubeproxy", title: "4.2 kube-proxy: iptables, IPVS and traffic policy",
      blurb: "How a ClusterIP becomes a pod IP, how load balancing is done with random probabilities, and where client source IPs get lost.",
      learn: `
<p>kube-proxy runs on every node, watches Services and EndpointSlices, and writes rules. It doesn't proxy any traffic itself in modern modes. Modes: <b>iptables</b> (default for years), <b>IPVS</b>, and <b>nftables</b> (GA in 1.33). Or none at all, if the CNI replaces it (Cilium).</p>
<h3>iptables mode, step by step</h3>
<div class="walk" data-steps='[
 {"hl":["c","pre"],"t":"A pod sends a TCP SYN to 10.96.44.10:80. It enters PREROUTING (nat), which jumps to <code>KUBE-SERVICES</code>."},
 {"hl":["svcs"],"t":"<code>KUBE-SERVICES</code> has one rule per Service IP:port. It&apos;s a linear list, so with 10,000 Services the first packet of each connection walks thousands of rules. That&apos;s the scaling problem IPVS and eBPF solve."},
 {"hl":["svc"],"t":"The match jumps to <code>KUBE-SVC-XXXX</code> for this Service. It holds one rule per endpoint using <code>-m statistic --mode random --probability</code>: 1/3, then 1/2, then the rest. That gives an even 1/3 each."},
 {"hl":["sep"],"t":"The chosen <code>KUBE-SEP-YYYY</code> (service endpoint) chain does the <b>DNAT</b> to 10.244.2.31:80, and marks for masquerade if the source is outside the cluster CIDR."},
 {"hl":["ct"],"t":"Conntrack records the translation. Every later packet in this connection skips the chain walk and goes to the same pod. Replies get un-DNATed automatically."}
]'>
<figure>
<svg viewBox="0 0 760 190">
  <rect data-id="c" class="bx green" x="10" y="70" width="100" height="44"/><text x="60" y="97" text-anchor="middle">client pod</text>
  <rect data-id="pre" class="bx yellow" x="135" y="70" width="110" height="44"/><text x="190" y="90" text-anchor="middle" class="t-b">PREROUTING</text><text x="190" y="106" text-anchor="middle" class="t-sm">nat</text>
  <rect data-id="svcs" class="bx blue" x="270" y="70" width="130" height="44"/><text x="335" y="97" text-anchor="middle" class="t-mono">KUBE-SERVICES</text>
  <rect data-id="svc" class="bx blue" x="425" y="70" width="130" height="44"/><text x="490" y="90" text-anchor="middle" class="t-mono">KUBE-SVC-web</text><text x="490" y="106" text-anchor="middle" class="t-sm">random 1/3, 1/2, 1</text>
  <rect data-id="sep" class="bx red" x="580" y="20" width="170" height="44"/><text x="665" y="40" text-anchor="middle" class="t-mono">KUBE-SEP-2</text><text x="665" y="56" text-anchor="middle" class="t-sm">DNAT → 10.244.2.31:80</text>
  <rect class="bx gray" x="580" y="72" width="170" height="34"/><text x="665" y="94" text-anchor="middle" class="t-mono">KUBE-SEP-1</text>
  <rect class="bx gray" x="580" y="114" width="170" height="34"/><text x="665" y="136" text-anchor="middle" class="t-mono">KUBE-SEP-3</text>
  <rect data-id="ct" class="bx purple" x="270" y="140" width="130" height="38"/><text x="335" y="164" text-anchor="middle">conntrack</text>
  <path class="ln" d="M110 92 H135 M245 92 H270 M400 92 H425 M555 92 L580 42 M555 92 H580 M555 92 L580 131 M335 114 V140"/>
</svg>
</figure>
</div>
<h3>IPVS and nftables</h3>
<p><b>IPVS</b> is the kernel's L4 load balancer: hash-table lookups instead of rule chains, plus real algorithms (rr, lc, sh). It still uses iptables for masquerade and some filtering. <b>nftables</b> mode uses verdict maps, so lookups are O(1) like IPVS without IPVS's quirks. <b>Cilium KPR</b> does it in eBPF before the packet even reaches netfilter (module 6).</p>
<h3>externalTrafficPolicy: where the client IP goes</h3>
<table><tr><th></th><th><code>Cluster</code> (default)</th><th><code>Local</code></th></tr>
<tr><td>Which nodes accept NodePort/LB traffic</td><td>All</td><td>All, but only nodes with a local ready backend actually serve it; others drop (LB health checks route around them)</td></tr>
<tr><td>Can forward to another node</td><td>Yes</td><td>No</td></tr>
<tr><td>Client source IP at the pod</td><td>Lost: SNATed to the node IP so replies return through the same node</td><td>Preserved</td></tr>
<tr><td>Load spread</td><td>Even across pods</td><td>Even across nodes, so uneven across pods if nodes have different pod counts</td></tr></table>
<p><code>internalTrafficPolicy: Local</code> does the same for in-cluster ClusterIP traffic: only send to backends on the same node (useful for node-local caches and DNS).</p>`,
      lab: {
        intro: "<p>Read kube-proxy's iptables rules for the <code>web</code> Service on a node running kube-proxy in iptables mode.</p>", prompt: "root@node1:~#",
        steps: [
          { task: "Find the KUBE-SERVICES rule for <code>default/web</code> (iptables-save -t nat, grep for the comment <code>default/web</code>).", answer: "iptables-save -t nat | grep default/web",
            accept: ["iptables-save( -t nat)? \\| grep ['\"]?default/web['\"]?", "iptables -t nat -S \\| grep ['\"]?default/web['\"]?"],
            output: "-A KUBE-SERVICES -d 10.96.44.10/32 -p tcp -m comment --comment \"default/web cluster IP\" -m tcp --dport 80 -j KUBE-SVC-LOLE4ISW44XBNF3G\n-A KUBE-SVC-LOLE4ISW44XBNF3G -m comment --comment \"default/web -> 10.244.1.40:80\" -m statistic --mode random --probability 0.33333333349 -j KUBE-SEP-5SJWBZ3L2TQ6J4NO\n-A KUBE-SVC-LOLE4ISW44XBNF3G -m comment --comment \"default/web -> 10.244.2.31:80\" -m statistic --mode random --probability 0.50000000000 -j KUBE-SEP-GQ3NNX7SXFFD5DKQ\n-A KUBE-SVC-LOLE4ISW44XBNF3G -m comment --comment \"default/web -> 10.244.2.77:80\" -j KUBE-SEP-Z6FQJ4XAP5MBQZ27" },
          { task: "Show the DNAT rule in endpoint chain <code>KUBE-SEP-GQ3NNX7SXFFD5DKQ</code>.", answer: "iptables -t nat -S KUBE-SEP-GQ3NNX7SXFFD5DKQ",
            accept: ["iptables -t nat (-S|-L|-nL|-L -n) KUBE-SEP-GQ3NNX7SXFFD5DKQ( -n)?( -v)?", "iptables-save -t nat \\| grep KUBE-SEP-GQ3NNX7SXFFD5DKQ"],
            output: "-N KUBE-SEP-GQ3NNX7SXFFD5DKQ\n-A KUBE-SEP-GQ3NNX7SXFFD5DKQ -s 10.244.2.31/32 -m comment --comment \"default/web\" -j KUBE-MARK-MASQ\n-A KUBE-SEP-GQ3NNX7SXFFD5DKQ -p tcp -m comment --comment \"default/web\" -m tcp -j DNAT --to-destination 10.244.2.31:80",
            note: "The MARK-MASQ line handles hairpin: a pod reaching its own Service and getting load-balanced back to itself." },
          { task: "Count how many rules are in the nat table on this node (pipe iptables-save to <code>wc -l</code>).", answer: "iptables-save -t nat | wc -l",
            accept: ["iptables-save( -t nat)? \\| wc -l", "iptables -t nat -S \\| wc -l"], output: "18423",
            note: "Big clusters get here fast. Every Service and endpoint adds rules, and every change rewrites the set." }
        ]
      },
      quiz: [
        { q: "A Service has 4 endpoints. In kube-proxy iptables mode, what probability is on the FIRST endpoint rule?", o: ["1/4", "1/2", "1", "1/3"], a: 0, why: "Rules are 1/4, then 1/3 of the remainder, then 1/2, then the last catches all. Each endpoint ends up with 1/4 overall." },
        { q: "Your app behind a LoadBalancer Service logs every client as a node IP. Fix?", o: ["Use a headless Service", "Set externalTrafficPolicy: Local", "Switch to IPVS", "Add a NetworkPolicy"], a: 1, why: "Cluster policy SNATs when forwarding to another node. Local keeps the client IP but only serves from nodes with a local backend." },
        { q: "Why does iptables mode get slow with tens of thousands of Services?", o: ["conntrack is disabled", "The first packet of each connection walks a long linear rule list, and rule updates rewrite huge rule sets", "iptables can't do UDP", "It uses userspace proxying"], a: 1, why: "IPVS, nftables mode and eBPF use hash lookups and incremental updates." },
        { q: "externalTrafficPolicy: Local on a node with no local backend pod. A packet arrives on the NodePort. What happens?", o: ["Forwarded to another node", "Dropped (the cloud LB health check should have marked this node unhealthy)", "Sent to the control plane", "Returned with ICMP redirect"], a: 1, why: "Local means no cross-node forwarding. kube-proxy exposes healthCheckNodePort so LBs only send to nodes with backends." },
        { q: "What does kube-proxy in iptables mode actually proxy?", o: ["All Service traffic, in userspace", "Nothing; it only programs kernel rules", "Only NodePort traffic", "Only UDP"], a: 1, why: "The old userspace mode is gone. Today kube-proxy is a controller that writes iptables/IPVS/nftables state." }
      ]
    },
    {
      id: "dns", title: "4.3 Cluster DNS and CoreDNS",
      blurb: "Service names, search domains, ndots:5, and the DNS problems that look like network problems.",
      learn: `
<p>CoreDNS runs as a Deployment behind the <code>kube-dns</code> Service (usually the 10th IP of the service CIDR, e.g. 10.96.0.10). The kubelet writes every pod's <code>/etc/resolv.conf</code> to point at it:</p>
<pre><code>nameserver 10.96.0.10
search default.svc.cluster.local svc.cluster.local cluster.local
options ndots:5</code></pre>
<h3>Names</h3>
<table><tr><th>Record</th><th>Resolves to</th></tr>
<tr><td><code>web.default.svc.cluster.local</code></td><td>ClusterIP of Service web in namespace default</td></tr>
<tr><td><code>web</code> (from a pod in default)</td><td>Same, via the search list</td></tr>
<tr><td><code>web.other</code></td><td>Service web in namespace other (search appends <code>.svc.cluster.local</code>)</td></tr>
<tr><td><code>db-0.db.default.svc.cluster.local</code></td><td>Pod db-0 of StatefulSet behind headless Service db</td></tr>
<tr><td><code>_http._tcp.web.default.svc.cluster.local</code></td><td>SRV record with port numbers</td></tr></table>
<h3>ndots:5 and why your DNS traffic is 5x what you expect</h3>
<p>Any name with fewer than 5 dots is tried with each search domain first. A pod looking up <code>api.example.com</code> (2 dots) sends:</p>
<ol><li><code>api.example.com.default.svc.cluster.local</code> → NXDOMAIN</li><li><code>api.example.com.svc.cluster.local</code> → NXDOMAIN</li><li><code>api.example.com.cluster.local</code> → NXDOMAIN</li><li><code>api.example.com</code> → answer</li></ol>
<p>Times two for A and AAAA. Fixes: use a trailing dot in config (<code>api.example.com.</code>), lower <code>ndots</code> in the pod's <code>dnsConfig</code>, or run NodeLocal DNSCache.</p>
<div class="warn"><b>The 5-second DNS delay</b>Intermittent 5s pauses on lookups are a known conntrack race: glibc sends A and AAAA queries in parallel from the same socket, both get DNATed to the DNS Service, one loses the conntrack insert and is dropped, and the resolver waits 5s to retry. Check <code>conntrack -S</code> for <code>insert_failed</code>. Fixes: <code>options single-request-reopen</code>, NodeLocal DNSCache, or a CNI that handles Service NAT without netfilter conntrack (Cilium KPR).</div>
<h3>Troubleshooting order</h3>
<ol><li><code>cat /etc/resolv.conf</code> in the pod: right nameserver?</li><li><code>nslookup kubernetes.default</code>: does cluster DNS work at all?</li><li><code>nslookup kubernetes.default 10.244.x.y</code> against a CoreDNS pod IP directly: is the Service path the problem, or CoreDNS itself?</li><li>CoreDNS logs and its upstream (<code>forward . /etc/resolv.conf</code> in the Corefile).</li><li>NetworkPolicy: a default-deny egress policy without a DNS exception breaks everything in that namespace.</li></ol>`,
      lab: {
        intro: "<p>You're in a netshoot pod in namespace <code>default</code>.</p>", prompt: "netshoot:~#",
        steps: [
          { task: "Show the resolver config.", answer: "cat /etc/resolv.conf", accept: ["cat /etc/resolv\\.conf"],
            output: "search default.svc.cluster.local svc.cluster.local cluster.local\nnameserver 10.96.0.10\noptions ndots:5" },
          { task: "Look up the Service <code>web</code> by its short name.", answer: "nslookup web", accept: ["nslookup web", "dig( \\+short)? web( \\+search)?", "host web"],
            output: "Server:\t\t10.96.0.10\nAddress:\t10.96.0.10#53\n\nName:\tweb.default.svc.cluster.local\nAddress: 10.96.44.10" },
          { task: "Look up the API server Service in namespace default by FQDN with dig, short output (<code>dig +short kubernetes.default.svc.cluster.local</code>).", answer: "dig +short kubernetes.default.svc.cluster.local",
            accept: ["dig \\+short kubernetes\\.default\\.svc\\.cluster\\.local\\.?", "dig kubernetes\\.default\\.svc\\.cluster\\.local\\.? \\+short"], output: "10.96.0.1" },
          { task: "Query a CoreDNS pod directly (10.244.1.87) for <code>web.default.svc.cluster.local</code>, bypassing the Service.", answer: "dig @10.244.1.87 web.default.svc.cluster.local +short",
            accept: ["dig @10\\.244\\.1\\.87 web\\.default\\.svc\\.cluster\\.local\\.?( \\+short)?", "dig( \\+short)? web\\.default\\.svc\\.cluster\\.local\\.? @10\\.244\\.1\\.87( \\+short)?", "nslookup web\\.default\\.svc\\.cluster\\.local\\.? 10\\.244\\.1\\.87"],
            output: "10.96.44.10", note: "If this works but the Service IP doesn't, the problem is Service load balancing or policy, not CoreDNS." }
        ]
      },
      quiz: [
        { q: "A pod in namespace <code>shop</code> runs <code>curl http://db</code>. Which Service does it hit?", o: ["db in default", "db in shop", "db in kube-system", "It fails"], a: 1, why: "The first search domain is <ns>.svc.cluster.local, so the pod's own namespace wins." },
        { q: "With ndots:5, how many queries (A only) does a lookup of <code>s3.amazonaws.com</code> generate if the real answer is last?", o: ["1", "2", "4", "5"], a: 2, why: "Two dots < 5, so all three search domains are tried first, then the bare name: 4 queries, 8 with AAAA." },
        { q: "Intermittent 5-second delays on DNS lookups, conntrack -S shows insert_failed rising. Cause?", o: ["CoreDNS CPU limits", "Parallel A/AAAA UDP queries racing in conntrack during DNAT", "MTU", "Wrong search domains"], a: 1, why: "Classic race. Mitigate with single-request-reopen, NodeLocal DNSCache, or avoid netfilter conntrack for Service NAT." },
        { q: "You add a default-deny egress NetworkPolicy to a namespace. Suddenly nothing can reach anything, even allowed destinations by IP work but names don't. Why?", o: ["CoreDNS crashed", "DNS (UDP/TCP 53 to kube-dns) isn't allowed in egress", "ndots", "kube-proxy"], a: 1, why: "Every egress lockdown needs an explicit allow to kube-dns pods on port 53, UDP and TCP." },
        { q: "What DNS name reaches pod <code>db-1</code> of a StatefulSet using headless Service <code>db</code> in <code>prod</code>?", o: ["db-1.prod.svc.cluster.local", "db-1.db.prod.svc.cluster.local", "db.prod.db-1.cluster.local", "prod.db-1.svc"], a: 1, why: "<pod>.<service>.<namespace>.svc.<cluster-domain>." }
      ]
    }
  ]
});
