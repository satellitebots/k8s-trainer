K8S.lib({
  id: "debug", num: 9, short: "Troubleshooting", title: "Troubleshooting Kubernetes networking",
  blurb: "A layer-by-layer method, what each error actually tells you, node-level tools (nsenter, tcpdump, cilium-dbg monitor), and two incident drills.",
  sections: [
    {
      id: "method", title: "9.1 Method: read the error, then walk the layers",
      blurb: "Timeout, refused, NXDOMAIN and 503 each point at a different layer. Start there.",
      learn: `
<p>Most time lost in network incidents goes to checking the wrong layer. The error message usually tells you which layer to start at.</p>
<table><tr><th>Symptom</th><th>What it means</th><th>Look at</th></tr>
<tr><td><code>Could not resolve host</code> / NXDOMAIN</td><td>DNS never answered or said no</td><td>resolv.conf, CoreDNS pods, egress policy to port 53, the name itself (namespace?)</td></tr>
<tr><td><code>Connection refused</code> (fast)</td><td>Something answered with a TCP RST: reached a host/pod, nothing listening on that port</td><td>targetPort vs containerPort, app bound to 127.0.0.1 instead of 0.0.0.0, Service with no endpoints (kube-proxy rejects)</td></tr>
<tr><td>Timeout (slow, no answer)</td><td>Packets dropped silently somewhere</td><td>NetworkPolicy, host firewall, routing between nodes, MTU (if only big transfers), security groups</td></tr>
<tr><td><code>No route to host</code></td><td>ICMP unreachable came back, or ARP failed</td><td>Pod gone (stale IP), routes, a firewall REJECT rule</td></tr>
<tr><td>HTTP 503 from ingress/gateway</td><td>Proxy reached, but had no healthy backend</td><td>Endpoints, readiness probes, Route backendRefs / port names</td></tr>
<tr><td>HTTP 403 "Access denied"</td><td>L7 policy (Cilium/Envoy) or app auth</td><td>Hubble L7 flows</td></tr>
<tr><td>Works from some pods/nodes only</td><td>Node-specific</td><td>Which nodes? CNI agent health on those nodes, MTU, conntrack table, routes</td></tr></table>
<h3>The walk</h3>
<div class="walk" data-steps='[
 {"hl":["s1"],"t":"<b>Is the target alive and listening?</b> <code>kubectl get pods -o wide</code>, Ready column, then exec into it (or a debug container) and <code>ss -tlnp</code>. Is it bound to 0.0.0.0 or only 127.0.0.1?"},
 {"hl":["s2"],"t":"<b>Pod IP direct.</b> From a client pod, curl the target pod IP and containerPort. Works = the pod network is fine; the problem is above it (Service, DNS, ingress). Fails = stay low."},
 {"hl":["s3"],"t":"<b>Service.</b> <code>kubectl get endpointslices -l kubernetes.io/service-name=X</code>. Empty = selector or readiness. Then curl the ClusterIP:port. Check port vs targetPort."},
 {"hl":["s4"],"t":"<b>DNS.</b> nslookup the Service name from the client. Wrong namespace, NXDOMAIN, or timeout (policy blocking 53)?"},
 {"hl":["s5"],"t":"<b>Policy.</b> <code>hubble observe --verdict DROPPED --pod ns/client</code> or <code>cilium-dbg monitor --type drop</code>. Any NetworkPolicy selecting client (egress) or target (ingress)?"},
 {"hl":["s6"],"t":"<b>Node and wire.</b> Same node or cross node? tcpdump on both ends. Check MTU with ping -M do, CNI agent health, routes, conntrack -S."}
]'>
<figure>
<svg viewBox="0 0 760 120">
  <rect data-id="s1" class="bx green" x="10" y="35" width="110" height="50"/><text x="65" y="57" text-anchor="middle" class="t-b">1. Target</text><text x="65" y="74" text-anchor="middle" class="t-sm">alive, listening</text>
  <rect data-id="s2" class="bx green" x="135" y="35" width="110" height="50"/><text x="190" y="57" text-anchor="middle" class="t-b">2. Pod IP</text><text x="190" y="74" text-anchor="middle" class="t-sm">direct curl</text>
  <rect data-id="s3" class="bx yellow" x="260" y="35" width="110" height="50"/><text x="315" y="57" text-anchor="middle" class="t-b">3. Service</text><text x="315" y="74" text-anchor="middle" class="t-sm">endpoints, ports</text>
  <rect data-id="s4" class="bx blue" x="385" y="35" width="110" height="50"/><text x="440" y="57" text-anchor="middle" class="t-b">4. DNS</text><text x="440" y="74" text-anchor="middle" class="t-sm">name → IP</text>
  <rect data-id="s5" class="bx red" x="510" y="35" width="110" height="50"/><text x="565" y="57" text-anchor="middle" class="t-b">5. Policy</text><text x="565" y="74" text-anchor="middle" class="t-sm">drops</text>
  <rect data-id="s6" class="bx gray" x="635" y="35" width="115" height="50"/><text x="692" y="57" text-anchor="middle" class="t-b">6. Node/wire</text><text x="692" y="74" text-anchor="middle" class="t-sm">MTU, routes, CT</text>
  <path class="ln" d="M120 60 H135 M245 60 H260 M370 60 H385 M495 60 H510 M620 60 H635"/>
</svg>
</figure>
</div>
<div class="tip"><b>Split the problem in half</b>Step 2 is the most useful single test: pod IP to pod IP, bypassing Services and DNS. It tells you immediately whether to look up the stack or down.</div>`,
      quiz: [
        { q: "curl to a Service returns 'Connection refused' instantly. Least likely cause?", o: ["Service has no endpoints", "targetPort doesn't match the port the app listens on", "NetworkPolicy silently dropping packets", "App listening on 127.0.0.1 only"], a: 2, why: "Policy drops cause timeouts, not refusals. A refusal means something actively sent a RST." },
        { q: "Pod-IP-to-pod-IP curl works, but curl to the Service name fails. Where next?", o: ["CNI routing", "Service endpoints/ports and DNS", "MTU", "The node kernel"], a: 1, why: "The pod network is proven good. The problem is in the layers above it." },
        { q: "Ingress returns 503 for one app. Most likely?", o: ["DNS", "No ready endpoints behind the backend Service (readiness failing or selector wrong)", "MTU", "TLS cert expired"], a: 1, why: "503 from a proxy means it couldn't find a healthy upstream. Expired certs fail at the TLS handshake instead." },
        { q: "Only pods on node3 can't reach anything off-node; other nodes are fine. Good first checks?", o: ["CoreDNS config", "Cilium/CNI agent health on node3, its routes, and conntrack/MTU on node3", "The Service CIDR", "RBAC"], a: 1, why: "Node-scoped symptoms point at node-scoped components." },
        { q: "An app container logs 'listening on 127.0.0.1:8080'. Effect?", o: ["Works normally", "Other pods get connection refused; only containers in the same pod can reach it", "Only IPv6 works", "Timeout from other pods"], a: 1, why: "Loopback-only binds are reachable only within the pod's namespace. Packets to the pod IP:8080 get a RST." }
      ]
    },
    {
      id: "tools", title: "9.2 Node-level tools",
      blurb: "Get into a pod's network namespace from the node, capture packets on both sides of a veth, and read Cilium's drop monitor.",
      learn: `
<h3>Into a pod's namespace from the node</h3>
<pre><code>crictl ps --name web                       # find the container id
crictl inspect &lt;id&gt; | grep -m1 '"pid"'     # get its PID
nsenter -t &lt;pid&gt; -n ip addr                # run node tools in the pod's netns
nsenter -t &lt;pid&gt; -n ss -tnp
nsenter -t &lt;pid&gt; -n tcpdump -ni eth0 port 80</code></pre>
<p>This works with distroless images and when <code>kubectl debug</code> is blocked, because the tools come from the node.</p>
<h3>Capture on both ends</h3>
<p>Packet seen leaving the client's <code>eth0</code> but never on the target's? The drop is between them. Capturing at the host-side veth (<code>lxc...</code>), the node NIC, and the tunnel device narrows it down hop by hop.</p>
<pre><code># on the client's node: find the host-side veth for a pod (Cilium)
kubectl -n kube-system exec ds/cilium -- cilium-dbg endpoint list | grep 10.244.1.12
ip -br link | grep lxc
tcpdump -ni lxc8c21f0e3 host 10.244.2.31
tcpdump -ni eth0 udp port 8472           # VXLAN between nodes (Cilium default port)</code></pre>
<div class="note"><b>tcpdump and eBPF</b>With eBPF host routing, packets redirected with <code>bpf_redirect_peer</code> skip some places tcpdump normally sees them. If a capture on the host shows nothing for traffic you know works, that's why. Use <code>cilium-dbg monitor</code> or Hubble, which see it from inside the datapath, or <code>pwru</code> to trace a packet through kernel functions.</div>
<h3>Cilium monitor</h3>
<pre><code>kubectl -n kube-system exec ds/cilium -- cilium-dbg monitor --type drop
kubectl -n kube-system exec ds/cilium -- cilium-dbg monitor --related-to &lt;endpointID&gt;
kubectl -n kube-system exec ds/cilium -- cilium-dbg bpf ct list global | grep 10.244.2.31</code></pre>
<p><code>monitor</code> output is per node: run it in the agent on the node where the drop happens (the destination's node for ingress policy, the source's for egress).</p>`,
      lab: {
        intro: "<p>A client pod <code>10.244.1.12</code> on lab-worker can't reach <code>10.244.2.31:80</code> on lab-worker2. Track it down. Shell: root on lab-worker2.</p>", prompt: "root@lab-worker2:~#",
        steps: [
          { task: "Find the container ID of the target pod's container (named <code>nginx</code>) with crictl.", answer: "crictl ps --name nginx", accept: ["crictl ps( -a)? --name[ =]nginx", "crictl ps( -a)? \\| grep nginx"],
            output: "CONTAINER      IMAGE          CREATED        STATE    NAME    ATTEMPT  POD ID         POD\n4be1c09e7a2f3  nginx:1.27     2 hours ago    Running  nginx   0        9d81f02c5c11a  web-6d4cf56db6-gt7xw" },
          { task: "Get its PID (<code>crictl inspect 4be1c09e7a2f3 | grep -m1 pid</code>).", answer: "crictl inspect 4be1c09e7a2f3 | grep -m1 pid",
            accept: ["crictl inspect 4be1c09e7a2f3 \\| grep( -m ?1)?( -i)? ['\"]?\\\"?pid\\\"?['\"]?( -m ?1)?", "crictl inspect --output go-template --template ['\"]?\\{\\{\\.info\\.pid\\}\\}['\"]? 4be1c09e7a2f3"],
            output: "    \"pid\": 48122," },
          { task: "Capture TCP port 80 inside the pod's namespace (<code>nsenter -t 48122 -n tcpdump -ni eth0 port 80</code>).", answer: "nsenter -t 48122 -n tcpdump -ni eth0 port 80",
            accept: ["nsenter -t 48122 -n tcpdump -n?i ?eth0( tcp)? port 80", "nsenter -t 48122 -n tcpdump -i eth0 -n( tcp)? port 80", "nsenter --target 48122 --net tcpdump -n?i ?eth0( tcp)? port 80"],
            output: "tcpdump: verbose output suppressed, use -v[v]... for full protocol decode\nlistening on eth0, link-type EN10MB (Ethernet), snapshot length 262144 bytes\n^C\n0 packets captured\n0 packets received by filter",
            note: "Nothing reaches the pod. So it's dropped before delivery: on this node's datapath, the wire, or the source node." },
          { task: "Check for drops in the Cilium agent on this node: <code>kubectl -n kube-system exec ds/cilium -- cilium-dbg monitor --type drop</code> (you have kubectl here).", answer: "kubectl -n kube-system exec ds/cilium -- cilium-dbg monitor --type drop",
            accept: ["kubectl (-n kube-system|--namespace[ =]kube-system) exec (ds/cilium|daemonset/cilium|cilium-[a-z0-9]+)( -c cilium-agent)? -- cilium(-dbg)? monitor --type[ =]drop"],
            output: "Listening for events on 8 CPUs with 64x4096 of shared memory\nPress Ctrl-C to quit\nxx drop (Policy denied) flow 0x7a2c1b0 to endpoint 2208, ifindex 15, file bpf_lxc.c:2106, identity 61022->48211: 10.244.1.12:51544 -> 10.244.2.31:80 tcp SYN\nxx drop (Policy denied) flow 0x7a2c1b0 to endpoint 2208, ifindex 15, file bpf_lxc.c:2106, identity 61022->48211: 10.244.1.12:51544 -> 10.244.2.31:80 tcp SYN",
            note: "Ingress policy on the target (identity 48211) doesn't allow identity 61022. Find the policy selecting app=web." },
          { task: "List NetworkPolicies and CiliumNetworkPolicies in default (<code>kubectl get netpol,cnp -n default</code>).", answer: "kubectl get netpol,cnp -n default",
            accept: ["kubectl get (netpol|networkpolicy|networkpolicies),(cnp|ciliumnetworkpolicy|ciliumnetworkpolicies)( (-n|--namespace)[ =]default)?", "kubectl get (cnp|ciliumnetworkpolicy),(netpol|networkpolicy)( (-n|--namespace)[ =]default)?"],
            output: "NAME                                               POD-SELECTOR   AGE\nnetworkpolicy.networking.k8s.io/web-from-ingress   app=web        3d",
            note: "web-from-ingress allows only the ingress controller. The client pod needs to be added, or it should go through the ingress. Found it." }
        ]
      },
      quiz: [
        { q: "The app image is distroless and kubectl debug is disabled by policy. How do you run tcpdump in its namespace?", o: ["You can't", "From the node: find the PID with crictl inspect, then nsenter -t PID -n tcpdump", "kubectl port-forward", "Restart the pod with privileged: true"], a: 1, why: "nsenter uses the node's binaries inside the pod's network namespace." },
        { q: "A Cilium drop with reason 'Policy denied' and 'to endpoint 2208' tells you:", o: ["Egress policy on the source denied it", "Ingress policy on endpoint 2208 (the destination) denied it", "DNS failed", "MTU exceeded"], a: 1, why: "'to endpoint' plus bpf_lxc ingress path = destination's ingress policy. Egress denials show up on the source node." },
        { q: "With eBPF host routing, tcpdump on the node shows no packets for a flow that works. Why?", o: ["tcpdump is broken", "Redirects like bpf_redirect_peer skip the points tcpdump attaches to; use Hubble/cilium monitor/pwru", "The flow is encrypted", "Pods use IPv6"], a: 1, why: "The datapath moves packets device to device without the usual stack traversal." },
        { q: "To see drops caused by the destination's ingress policy, run cilium-dbg monitor on:", o: ["The control plane node", "The source pod's node", "The destination pod's node", "Any node"], a: 2, why: "Ingress enforcement happens on the node hosting the destination endpoint." }
      ]
    },
    {
      id: "drills", title: "9.3 Incident drill: the Service that times out",
      blurb: "A full incident in the terminal. Symptom first, then narrow it down.",
      learn: `
<p>Ticket: <i>"checkout can't reach the inventory service since this morning's deploy. Requests to http://inventory.shop:8080 hang and time out."</i></p>
<p>Run the drill in the Terminal tab. Use the method from 9.1. Read each output before moving on; the lab won't tell you the answer until the end.</p>
<div class="tip"><b>Habit</b>Write down what each step ruled out. In a real incident channel, "pod IP works, ClusterIP doesn't, endpoints empty" is a status update that lets everyone else stop guessing.</div>`,
      lab: {
        intro: "<p>Namespace <code>shop</code>. Workstation shell with kubectl.</p>",
        steps: [
          { task: "Check the inventory pods: status, Ready, IPs (<code>kubectl -n shop get pods -l app=inventory -o wide</code>).", answer: "kubectl -n shop get pods -l app=inventory -o wide",
            accept: ["kubectl (-n shop|--namespace[ =]shop) get (pods|pod|po) (-l|--selector)[ =]app=inventory -o wide", "kubectl get (pods|pod|po) (-n shop|--namespace[ =]shop) (-l|--selector)[ =]app=inventory -o wide", "kubectl (-n shop|--namespace[ =]shop) get (pods|pod|po) -o wide (-l|--selector)[ =]app=inventory"],
            output: "NAME                         READY   STATUS    RESTARTS   AGE   IP            NODE\ninventory-v2-7b5f9c6d8-2kq4z   1/1     Running   0          4h    10.244.1.91   lab-worker\ninventory-v2-7b5f9c6d8-wz8mn   1/1     Running   0          4h    10.244.2.18   lab-worker2",
            note: "Pods are Running and Ready. Rule out 'app is down'." },
          { task: "Curl a pod IP directly from checkout: <code>kubectl -n shop exec deploy/checkout -- curl -s -m 3 10.244.1.91:8080/health</code>.", answer: "kubectl -n shop exec deploy/checkout -- curl -s -m 3 10.244.1.91:8080/health",
            accept: ["kubectl (-n shop|--namespace[ =]shop) exec (deploy/|deployment/)checkout -- curl( -s)? (-m ?3|--max-time ?3)( -s)? (http://)?10\\.244\\.1\\.91:8080/health"],
            output: "{\"status\":\"ok\"}", note: "Pod network and policy are fine for this path. The problem is above: Service or DNS." },
          { task: "Check the Service's EndpointSlices (<code>kubectl -n shop get endpointslices -l kubernetes.io/service-name=inventory</code>).", answer: "kubectl -n shop get endpointslices -l kubernetes.io/service-name=inventory",
            accept: ["kubectl (-n shop|--namespace[ =]shop) get (endpointslices|endpointslice) (-l|--selector)[ =]kubernetes\\.io/service-name=inventory( -o wide)?", "kubectl get (endpointslices|endpointslice) (-n shop|--namespace[ =]shop) (-l|--selector)[ =]kubernetes\\.io/service-name=inventory( -o wide)?"],
            output: "NAME              ADDRESSTYPE   PORTS     ENDPOINTS   AGE\ninventory-x8d2k   IPv4          <unset>   <unset>     41d", note: "No endpoints. The Service selects nothing." },
          { task: "Show the Service's selector (<code>kubectl -n shop get svc inventory -o jsonpath='{.spec.selector}'</code>).", answer: "kubectl -n shop get svc inventory -o jsonpath='{.spec.selector}'",
            accept: ["kubectl (-n shop|--namespace[ =]shop) get (svc|service) inventory -o (jsonpath=)?['\"]?(jsonpath=)?\\{\\.spec\\.selector\\}['\"]?", "kubectl (-n shop|--namespace[ =]shop) get (svc|service) inventory -o (yaml|wide)", "kubectl (-n shop|--namespace[ =]shop) describe (svc|service) inventory"],
            output: "{\"app\":\"inventory\",\"version\":\"v1\"}" },
          { task: "Show the inventory pods' labels.", answer: "kubectl -n shop get pods -l app=inventory --show-labels",
            accept: ["kubectl (-n shop|--namespace[ =]shop) get (pods|pod|po)( (-l|--selector)[ =]app=inventory)? --show-labels", "kubectl get (pods|pod|po) (-n shop|--namespace[ =]shop)( (-l|--selector)[ =]app=inventory)? --show-labels"],
            output: "NAME                           READY   STATUS    LABELS\ninventory-v2-7b5f9c6d8-2kq4z   1/1     Running   app=inventory,pod-template-hash=7b5f9c6d8,version=v2\ninventory-v2-7b5f9c6d8-wz8mn   1/1     Running   app=inventory,pod-template-hash=7b5f9c6d8,version=v2",
            note: "The deploy rolled out version=v2 pods and deleted v1. The Service still selects version=v1." },
          { task: "Fix it: remove <code>version</code> from the Service selector with a JSON patch: <code>kubectl -n shop patch svc inventory --type=json -p '[{\"op\":\"remove\",\"path\":\"/spec/selector/version\"}]'</code>.", answer: "kubectl -n shop patch svc inventory --type=json -p '[{\"op\":\"remove\",\"path\":\"/spec/selector/version\"}]'",
            accept: ["kubectl (-n shop|--namespace[ =]shop) patch (svc|service) inventory --type[ =]json (-p|--patch)[ =]'\\[\\{\"op\": ?\"remove\", ?\"path\": ?\"/spec/selector/version\"\\}\\]'", "kubectl (-n shop|--namespace[ =]shop) edit (svc|service) inventory"],
            output: "service/inventory patched" },
          { task: "Check the EndpointSlices again.", answer: "kubectl -n shop get endpointslices -l kubernetes.io/service-name=inventory",
            accept: ["kubectl (-n shop|--namespace[ =]shop) get (endpointslices|endpointslice) (-l|--selector)[ =]kubernetes\\.io/service-name=inventory( -o wide)?", "kubectl get (endpointslices|endpointslice) (-n shop|--namespace[ =]shop) (-l|--selector)[ =]kubernetes\\.io/service-name=inventory( -o wide)?"],
            output: "NAME              ADDRESSTYPE   PORTS   ENDPOINTS                 AGE\ninventory-x8d2k   IPv4          8080    10.244.1.91,10.244.2.18   41d" }
        ],
        outro: "Root cause: Service selector pinned to version=v1; the deploy replaced v1 with v2. Why it hung instead of refusing: with no backends, the dataplane either rejects or drops traffic to the Service depending on its settings; this cluster drops. Follow-up: don't put version labels in Service selectors unless you mean to."
      },
      quiz: [
        { q: "In the drill, which single test proved the pod network and policy were fine?", o: ["kubectl get pods", "Curl to the pod IP directly from the client", "nslookup", "kubectl describe svc"], a: 1, why: "Direct pod-IP success from the real client rules out routing, CNI and policy on that path." },
        { q: "Why is putting <code>version</code> in a Service selector risky?", o: ["Labels can't contain 'version'", "A rollout that changes the version label leaves the Service with no endpoints until someone updates it", "It slows kube-proxy", "It breaks DNS"], a: 1, why: "Selectors should match what's stable across versions. Use separate Services or Gateway routes for version-specific traffic." },
        { q: "EndpointSlice shows <code>&lt;unset&gt;</code> endpoints but pods are Ready. Two possible causes?", o: ["MTU or DNS", "Selector doesn't match pod labels, or the pods are in a different namespace", "Policy or CNI", "Node pressure"], a: 1, why: "Selectors only match pods in the Service's own namespace, with all selector labels present." }
      ]
    }
  ]
});
