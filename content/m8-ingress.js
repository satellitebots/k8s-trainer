K8S.add({
  id: "edge", num: 8, short: "Ingress, LB & egress", title: "Ingress, Gateway API, load balancers and egress",
  blurb: "Getting traffic into the cluster (Ingress, Gateway API, LoadBalancer IPs on bare metal with L2 announcements or BGP) and controlling how it leaves (masquerade, egress gateway).",
  sections: [
    {
      id: "ingress", title: "8.1 Ingress and Gateway API",
      blurb: "L7 routing at the edge: hostnames, paths, TLS. Why Gateway API is replacing Ingress.",
      learn: `
<p>A LoadBalancer Service gives you one IP per Service at L4. To put many HTTP services behind one IP with hostnames, paths and TLS, you run an L7 proxy at the edge. Kubernetes has two APIs for configuring it:</p>
<table><tr><th></th><th>Ingress</th><th>Gateway API</th></tr>
<tr><td>Status</td><td>Stable, frozen (no new features)</td><td>GA (v1), where new work happens</td></tr>
<tr><td>Objects</td><td>Ingress + IngressClass</td><td>GatewayClass (infra provider) → Gateway (listeners, owned by platform team) → HTTPRoute/GRPCRoute/TLSRoute (owned by app teams)</td></tr>
<tr><td>Features</td><td>Host/path routing, TLS. Everything else via controller-specific annotations</td><td>Header matching, traffic splitting/weights, redirects, rewrites, mirroring, cross-namespace routing with ReferenceGrant, all in the spec</td></tr>
<tr><td>Roles</td><td>One object does everything</td><td>Split by persona: infra / cluster operator / app developer</td></tr></table>
<div class="walk" data-steps='[
 {"hl":["cl","lb"],"t":"A client resolves <code>shop.example.com</code> to the Gateway&apos;s external IP. That IP comes from a LoadBalancer Service (cloud LB, MetalLB, or Cilium LB IPAM)."},
 {"hl":["lb","gw"],"t":"Traffic reaches the Gateway&apos;s proxy (Envoy for Cilium, Envoy Gateway, Istio; nginx for ingress-nginx). The <b>Gateway</b> object defined a listener on 443 with a TLS cert from a Secret, so TLS terminates here."},
 {"hl":["gw","rt"],"t":"The proxy matches the request against <b>HTTPRoutes</b> attached to that listener: host <code>shop.example.com</code>, path <code>/api</code> → Service api, 90% to v1 and 10% to v2."},
 {"hl":["rt","s1","s2"],"t":"It picks a backend pod from the Service&apos;s endpoints directly (most controllers skip the ClusterIP and use EndpointSlices) and opens a connection to the pod IP."}
]'>
<figure>
<svg viewBox="0 0 760 200">
  <rect data-id="cl" class="bx gray" x="10" y="80" width="90" height="44"/><text x="55" y="107" text-anchor="middle">client</text>
  <rect data-id="lb" class="bx yellow" x="130" y="80" width="130" height="44"/><text x="195" y="100" text-anchor="middle" class="t-b">LB IP</text><text x="195" y="116" text-anchor="middle" class="t-sm">203.0.113.10</text>
  <rect data-id="gw" class="bx purple" x="290" y="70" width="150" height="64"/><text x="365" y="95" text-anchor="middle" class="t-b">Gateway</text><text x="365" y="113" text-anchor="middle" class="t-sm">listener :443 TLS</text>
  <rect data-id="rt" class="bx blue" x="470" y="70" width="130" height="64"/><text x="535" y="95" text-anchor="middle" class="t-b">HTTPRoute</text><text x="535" y="113" text-anchor="middle" class="t-sm">/api 90/10</text>
  <rect data-id="s1" class="bx green" x="630" y="40" width="120" height="40"/><text x="690" y="65" text-anchor="middle">api-v1 pods</text>
  <rect data-id="s2" class="bx green" x="630" y="125" width="120" height="40"/><text x="690" y="150" text-anchor="middle">api-v2 pods</text>
  <path class="ln" d="M100 102 H130 M260 102 H290 M440 102 H470 M600 95 L630 60 M600 110 L630 145"/>
</svg>
</figure>
</div>
<pre><code>apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata: { name: edge, namespace: infra }
spec:
  gatewayClassName: cilium
  listeners:
  - name: https
    protocol: HTTPS
    port: 443
    hostname: "*.example.com"
    tls: { certificateRefs: [{ name: wildcard-tls }] }
    allowedRoutes: { namespaces: { from: All } }
---
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata: { name: shop, namespace: shop }
spec:
  parentRefs: [{ name: edge, namespace: infra }]
  hostnames: ["shop.example.com"]
  rules:
  - matches: [{ path: { type: PathPrefix, value: /api } }]
    backendRefs:
    - { name: api-v1, port: 8080, weight: 90 }
    - { name: api-v2, port: 8080, weight: 10 }</code></pre>
<h3>LoadBalancer IPs on bare metal</h3>
<p>Without a cloud, something has to hand out external IPs and make the network deliver them to nodes:</p>
<ul><li><b>Cilium LB IPAM</b>: a <code>CiliumLoadBalancerIPPool</code> assigns IPs to LoadBalancer Services.</li>
<li><b>L2 announcements</b> (Cilium or MetalLB L2 mode): one node answers ARP for the IP on the local segment. Simple; one node takes all traffic for that IP; failover takes seconds.</li>
<li><b>BGP</b> (Cilium BGP control plane or MetalLB BGP): nodes advertise the IP to routers; ECMP spreads traffic across nodes. Needs the network team to peer with the cluster.</li></ul>`,
      lab: {
        intro: "<p>Cilium is installed with <code>gatewayAPI.enabled=true</code> and an LB IP pool. Workstation shell.</p>",
        steps: [
          { task: "List GatewayClasses.", answer: "kubectl get gatewayclass", accept: ["kubectl get (gatewayclass|gatewayclasses|gc)"],
            output: "NAME     CONTROLLER                     ACCEPTED   AGE\ncilium   io.cilium/gateway-controller   True       3h" },
          { task: "Apply <code>gateway.yaml</code> (the Gateway and HTTPRoute above).", answer: "kubectl apply -f gateway.yaml", accept: ["kubectl apply -f gateway\\.yaml"],
            output: "gateway.gateway.networking.k8s.io/edge created\nhttproute.gateway.networking.k8s.io/shop created" },
          { task: "Check the Gateway got an address (namespace infra).", answer: "kubectl get gateway -n infra", accept: ["kubectl get (gateway|gateways|gtw)( (-n|--namespace)[ =]infra)?", "kubectl (-n|--namespace)[ =]infra get (gateway|gateways|gtw)"],
            output: "NAME   CLASS    ADDRESS        PROGRAMMED   AGE\nedge   cilium   203.0.113.10   True         15s" },
          { task: "Find the LoadBalancer Service Cilium created for it (<code>kubectl get svc -n infra</code>).", answer: "kubectl get svc -n infra", accept: ["kubectl get (svc|service|services)( (-n|--namespace)[ =]infra)?", "kubectl (-n|--namespace)[ =]infra get (svc|service|services)"],
            output: "NAME                  TYPE           CLUSTER-IP     EXTERNAL-IP    PORT(S)         AGE\ncilium-gateway-edge   LoadBalancer   10.96.201.33   203.0.113.10   443:30712/TCP   16s" },
          { task: "Test it with curl, resolving the hostname to the IP: <code>curl -k --resolve shop.example.com:443:203.0.113.10 https://shop.example.com/api/health</code>.", answer: "curl -k --resolve shop.example.com:443:203.0.113.10 https://shop.example.com/api/health",
            accept: ["curl( -s)? -k( -s)? --resolve shop\\.example\\.com:443:203\\.0\\.113\\.10 https://shop\\.example\\.com/api/health", "curl( -s)? --resolve shop\\.example\\.com:443:203\\.0\\.113\\.10 -k( -s)? https://shop\\.example\\.com/api/health"], output: "{\"status\":\"ok\",\"version\":\"v1\"}" }
        ]
      },
      quiz: [
        { q: "In Gateway API, which object do application teams usually own?", o: ["GatewayClass", "Gateway", "HTTPRoute", "IngressClass"], a: 2, why: "GatewayClass is the infra provider, Gateway is the platform team's listener config, Routes are per-app." },
        { q: "You need 10% canary traffic by weight without vendor annotations. Use:", o: ["Ingress", "HTTPRoute backendRefs with weights", "Two Services with the same selector", "NodePort"], a: 1, why: "Weighted backends are core Gateway API; with Ingress it's controller-specific annotations." },
        { q: "Bare-metal cluster, L2 announcement mode for LB IPs. Characteristic?", o: ["Traffic spread across all nodes by ECMP", "One node answers ARP for each IP and receives its traffic; failover moves it", "Needs BGP routers", "IPs are pod IPs"], a: 1, why: "L2 mode is simple but single-node per IP. BGP + ECMP spreads load." },
        { q: "Where does TLS usually terminate with a Gateway listener of protocol HTTPS?", o: ["In the app pod", "At the Gateway's proxy, using the referenced Secret", "At kube-proxy", "At CoreDNS"], a: 1, why: "HTTPS listeners terminate TLS; for passthrough use protocol TLS with mode Passthrough and a TLSRoute." }
      ]
    },
    {
      id: "egress", title: "8.2 Egress: masquerade, egress gateways, hostNetwork",
      blurb: "What source IP the outside world sees, and how to pin it when a firewall needs to know.",
      learn: `
<p>By default, pod traffic leaving the cluster is masqueraded to the IP of whichever node the pod runs on. That's a problem when an external firewall, database allowlist or partner API needs a fixed source IP: pods move between nodes, and nodes get replaced.</p>
<table><tr><th>Option</th><th>Source IP seen outside</th><th>Notes</th></tr>
<tr><td>Default masquerade</td><td>Node IP of the pod's node</td><td>Allowlist every node IP; brittle with autoscaling</td></tr>
<tr><td>No masquerade (native routing, pod CIDR routable)</td><td>Pod IP</td><td>Outside network must route pod CIDRs back; set <code>ipv4NativeRoutingCIDR</code> / <code>nonMasqueradeCIDRs</code></td></tr>
<tr><td><b>Cilium Egress Gateway</b></td><td>A chosen IP on designated gateway nodes</td><td><code>CiliumEgressGatewayPolicy</code> selects pods and destinations; their traffic is tunneled to the gateway node and SNATed there</td></tr>
<tr><td>hostNetwork pod</td><td>Node IP, and the pod shares the node's ports</td><td>Bypasses pod networking and most policy. Use sparingly (CNI agents, node exporters).</td></tr>
<tr><td>Cloud NAT gateway</td><td>NAT gateway's IP</td><td>Done outside the cluster</td></tr></table>
<pre><code>apiVersion: cilium.io/v2
kind: CiliumEgressGatewayPolicy
metadata: { name: payments-egress }
spec:
  selectors:
  - podSelector: { matchLabels: { app: billing, io.kubernetes.pod.namespace: shop } }
  destinationCIDRs: ["198.51.100.0/24"]      # the partner's network
  egressGateway:
    nodeSelector: { matchLabels: { egress-gw: "true" } }
    egressIP: 192.168.1.250</code></pre>
<div class="walk" data-steps='[
 {"hl":["p","n1"],"t":"A billing pod on node1 connects to 198.51.100.20. Cilium&apos;s egress program on node1 matches the policy (pod labels + destination CIDR)."},
 {"hl":["n1","tun","gw"],"t":"Instead of masquerading locally, node1 sends the packet to the gateway node over the cluster tunnel (or native routing)."},
 {"hl":["gw","ext"],"t":"The gateway node SNATs the source to 192.168.1.250 and sends it out. The partner firewall only ever sees that one IP, no matter where billing pods run."}
]'>
<figure>
<svg viewBox="0 0 760 170">
  <rect class="ghost" x="15" y="20" width="230" height="130" rx="10"/><text x="30" y="38" class="t-sm">node1</text>
  <rect data-id="p" class="bx green" x="35" y="55" width="110" height="40"/><text x="90" y="80" text-anchor="middle">billing pod</text>
  <rect data-id="n1" class="bx red" x="35" y="105" width="190" height="34"/><text x="130" y="127" text-anchor="middle" class="t-sm">eBPF egress policy match</text>
  <rect data-id="gw" class="bx blue" x="330" y="60" width="180" height="60"/><text x="420" y="84" text-anchor="middle" class="t-b">gateway node</text><text x="420" y="102" text-anchor="middle" class="t-sm">SNAT → 192.168.1.250</text>
  <rect data-id="ext" class="bx gray" x="590" y="60" width="150" height="60"/><text x="665" y="84" text-anchor="middle" class="t-b">partner</text><text x="665" y="102" text-anchor="middle" class="t-sm">198.51.100.20</text>
  <path data-id="tun" class="ln dash" d="M225 122 L330 95"/>
  <path class="ln" d="M90 95 V105 M510 90 H590"/>
</svg>
</figure>
</div>`,
      quiz: [
        { q: "Pods reach an external DB whose firewall allowlists source IPs. Pods move between 40 autoscaled nodes. Cleanest fix?", o: ["Allowlist all node IPs", "Egress gateway with a fixed egress IP", "hostNetwork pods", "externalTrafficPolicy: Local"], a: 1, why: "An egress gateway pins the source IP independent of pod placement." },
        { q: "Default source IP the internet sees for pod traffic in most clusters:", o: ["Pod IP", "Node IP of the pod's node (masquerade)", "ClusterIP", "The API server IP"], a: 1, why: "Pod CIDRs aren't routable outside, so traffic is SNATed at the node." },
        { q: "Main risk of hostNetwork: true for an app pod?", o: ["It can't resolve DNS", "It shares the node's network namespace: port conflicts, and it sidesteps most pod network policy", "It loses its IP", "It can't use Services"], a: 1, why: "It behaves like a process on the node. Fine for node agents; usually wrong for apps." },
        { q: "externalTrafficPolicy affects:", o: ["Egress source IP", "Inbound NodePort/LB traffic handling and client IP preservation", "DNS", "Pod MTU"], a: 1, why: "It's about inbound traffic. Egress source IP is controlled by masquerade settings and egress gateways." }
      ]
    }
  ]
});
