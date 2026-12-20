K8S.lib({
  id: "policy", num: 7, short: "Network policy", title: "NetworkPolicy and Cilium policy",
  blurb: "Kubernetes NetworkPolicy semantics and the selector gotchas, default deny, DNS exceptions, then CiliumNetworkPolicy: entities, FQDN rules and L7 HTTP policy.",
  sections: [
    {
      id: "netpol", title: "7.1 Kubernetes NetworkPolicy",
      blurb: "Allow-list semantics, default deny, and the one YAML indentation that flips AND into OR.",
      learn: `
<p>By default every pod accepts traffic from everywhere. A <b>NetworkPolicy</b> selects pods with <code>podSelector</code> and, for the directions listed in <code>policyTypes</code>, switches those pods to <b>deny everything except what some policy allows</b>. Policies are additive: there's no "deny" rule in the core API, only unions of allows.</p>
<h3>Rules to remember</h3>
<ol>
<li>A pod not selected by any policy: everything allowed.</li>
<li>A pod selected by any policy with Ingress in policyTypes: only ingress that some policy allows. Same for Egress.</li>
<li>Policies are namespaced. <code>podSelector: {}</code> means every pod in that namespace.</li>
<li>Allowed connections are allowed both ways: replies to an allowed connection always get through (stateful).</li>
<li>The CNI enforces it. Flannel alone ignores NetworkPolicy silently.</li></ol>
<h3>Default deny + allow pattern</h3>
<pre><code>apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: { name: default-deny, namespace: shop }
spec:
  podSelector: {}
  policyTypes: [Ingress, Egress]
---
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: { name: allow-dns, namespace: shop }
spec:
  podSelector: {}
  policyTypes: [Egress]
  egress:
  - to:
    - namespaceSelector: { matchLabels: { kubernetes.io/metadata.name: kube-system } }
      podSelector: { matchLabels: { k8s-app: kube-dns } }
    ports: [{ port: 53, protocol: UDP }, { port: 53, protocol: TCP }]</code></pre>
<h3>The AND vs OR trap</h3>
<div class="two">
<div><h4>AND (one list item)</h4><pre><code>ingress:
- from:
  - namespaceSelector:
      matchLabels: {team: a}
    podSelector:
      matchLabels: {app: api}</code></pre><p>Pods labeled <code>app=api</code> <b>in</b> namespaces labeled <code>team=a</code>.</p></div>
<div><h4>OR (two list items)</h4><pre><code>ingress:
- from:
  - namespaceSelector:
      matchLabels: {team: a}
  - podSelector:
      matchLabels: {app: api}</code></pre><p><b>Any</b> pod in a <code>team=a</code> namespace, <b>or</b> <code>app=api</code> pods in <i>this</i> namespace. One dash wider than you meant.</p></div>
</div>
<div class="warn"><b>ipBlock and NAT</b><code>ipBlock</code> matches IPs as the pod sees them. Traffic from outside that came through a NodePort with SNAT shows up from a node IP, not the client's. And ipBlock shouldn't be used for pod IPs; they change. Use selectors.</div>
<figure>
<svg viewBox="0 0 760 170">
  <rect class="bx green" x="30" y="60" width="120" height="44"/><text x="90" y="87" text-anchor="middle">frontend</text>
  <rect class="bx green" x="320" y="60" width="120" height="44"/><text x="380" y="87" text-anchor="middle">api</text>
  <rect class="bx green" x="610" y="60" width="120" height="44"/><text x="670" y="87" text-anchor="middle">db</text>
  <rect class="bx gray" x="320" y="130" width="120" height="30"/><text x="380" y="150" text-anchor="middle" class="t-sm">kube-dns :53</text>
  <path class="ln-a" d="M150 82 H320 M440 82 H610"/><text x="235" y="74" text-anchor="middle" class="t-sm">allow :8080</text><text x="525" y="74" text-anchor="middle" class="t-sm">allow :5432</text>
  <path class="ln dash" d="M90 104 Q200 160 320 145 M670 104 Q560 160 440 145"/>
  <path class="ln" d="M150 30 Q400 -10 610 50" stroke-dasharray="3 3"/><text x="380" y="22" text-anchor="middle" class="t-sm">frontend → db: denied (no rule)</text>
</svg>
<figcaption>Typical three-tier lockdown: default deny, then one allow per arrow, plus DNS egress for everyone.</figcaption>
</figure>`,
      lab: {
        intro: "<p>Namespace <code>shop</code> has pods <code>frontend</code>, <code>api</code> (port 8080) and <code>db</code> (5432). Lock it down. Policy files are already written in your working directory.</p>",
        steps: [
          { task: "Apply <code>default-deny.yaml</code> in namespace shop.", answer: "kubectl apply -f default-deny.yaml -n shop",
            accept: ["kubectl apply -f default-deny\\.yaml( (-n|--namespace)[ =]shop)?", "kubectl (-n|--namespace)[ =]shop apply -f default-deny\\.yaml"],
            output: "networkpolicy.networking.k8s.io/default-deny created" },
          { task: "From the frontend pod, try to reach the api Service with a 3s timeout: <code>kubectl -n shop exec deploy/frontend -- curl -s -m 3 api:8080/health</code>.", answer: "kubectl -n shop exec deploy/frontend -- curl -s -m 3 api:8080/health",
            accept: ["kubectl (-n shop|--namespace[ =]shop) exec (deploy/|deployment/)frontend -- curl( -s)? (-m ?3|--max-time ?3)( -s)? (http://)?api(\\.shop)?:8080/health"],
            output: "command terminated with exit code 6", note: "Exit 6 = couldn't resolve host. DNS egress is denied too, so it fails before even trying the connection." },
          { task: "Apply <code>allow-dns.yaml</code>.", answer: "kubectl apply -f allow-dns.yaml -n shop",
            accept: ["kubectl apply -f allow-dns\\.yaml( (-n|--namespace)[ =]shop)?", "kubectl (-n|--namespace)[ =]shop apply -f allow-dns\\.yaml"], output: "networkpolicy.networking.k8s.io/allow-dns created" },
          { task: "Retry the same curl.", answer: "kubectl -n shop exec deploy/frontend -- curl -s -m 3 api:8080/health",
            accept: ["kubectl (-n shop|--namespace[ =]shop) exec (deploy/|deployment/)frontend -- curl( -s)? (-m ?3|--max-time ?3)( -s)? (http://)?api(\\.shop)?:8080/health"],
            output: "command terminated with exit code 28", note: "Exit 28 = timeout. DNS works now; the TCP connection is silently dropped (frontend egress and api ingress both denied)." },
          { task: "Apply <code>frontend-to-api.yaml</code> (allows frontend egress to api:8080 and api ingress from frontend).", answer: "kubectl apply -f frontend-to-api.yaml -n shop",
            accept: ["kubectl apply -f frontend-to-api\\.yaml( (-n|--namespace)[ =]shop)?", "kubectl (-n|--namespace)[ =]shop apply -f frontend-to-api\\.yaml"], output: "networkpolicy.networking.k8s.io/frontend-egress-api created\nnetworkpolicy.networking.k8s.io/api-ingress-frontend created" },
          { task: "Retry the curl.", answer: "kubectl -n shop exec deploy/frontend -- curl -s -m 3 api:8080/health",
            accept: ["kubectl (-n shop|--namespace[ =]shop) exec (deploy/|deployment/)frontend -- curl( -s)? (-m ?3|--max-time ?3)( -s)? (http://)?api(\\.shop)?:8080/health"], output: "{\"status\":\"ok\"}" },
          { task: "List the policies in shop.", answer: "kubectl get networkpolicy -n shop", accept: ["kubectl get (networkpolicy|networkpolicies|netpol)( (-n|--namespace)[ =]shop)?", "kubectl (-n|--namespace)[ =]shop get (networkpolicy|networkpolicies|netpol)"],
            output: "NAME                   POD-SELECTOR   AGE\napi-ingress-frontend   app=api        20s\nallow-dns              <none>         1m\ndefault-deny           <none>         2m\nfrontend-egress-api    app=frontend   20s" }
        ]
      },
      quiz: [
        { q: "Pod X is selected by a policy with policyTypes: [Ingress] and an empty ingress list. What can reach X?", o: ["Everything", "Nothing (ingress); its egress is unaffected", "Only pods in the same namespace", "Only the node"], a: 1, why: "Selected for Ingress with no allow rules means deny all ingress. Egress isn't in policyTypes, so it stays open." },
        { q: "Policy A allows ingress from app=web, policy B (selecting the same pod) allows from app=batch. Result?", o: ["B overrides A", "A overrides B", "Both are allowed (union)", "Conflict: neither"], a: 2, why: "NetworkPolicies are additive allow lists. There's no ordering or override in the core API." },
        { q: "<code>from: [ {namespaceSelector: {team: a}}, {podSelector: {app: api}} ]</code> (two items) allows:", o: ["app=api pods in team=a namespaces only", "All pods in team=a namespaces, or app=api pods in the policy's own namespace", "Nothing", "All pods cluster-wide"], a: 1, why: "Separate list items are ORed. Put both selectors in one item to AND them." },
        { q: "You applied default-deny egress. Curl by name fails with 'could not resolve host'. Missing piece?", o: ["Ingress rule on the target", "Egress allow to kube-dns on UDP and TCP 53", "A Service", "hostNetwork"], a: 1, why: "DNS is egress traffic like anything else." },
        { q: "A connection from A to B is allowed by policy. B's replies to A: are they also subject to A's ingress policy?", o: ["Yes, they need an explicit allow", "No, NetworkPolicy is stateful; replies to allowed connections pass", "Only for UDP", "Only across namespaces"], a: 1, why: "Enforcement is connection-based. Only new connections are evaluated." },
        { q: "The cluster uses Flannel only. You apply a default-deny policy. What happens?", o: ["All traffic blocked", "Nothing; Flannel doesn't enforce NetworkPolicy and the API accepts the object anyway", "The API rejects it", "Only egress is blocked"], a: 1, why: "The API server stores policies regardless. Enforcement is entirely up to the CNI." }
      ]
    },
    {
      id: "cnp", title: "7.2 CiliumNetworkPolicy: entities, FQDNs and L7",
      blurb: "Policies that understand 'the internet', 'the API server', DNS names and HTTP paths.",
      learn: `
<p>Cilium enforces standard NetworkPolicy and adds <b>CiliumNetworkPolicy</b> (namespaced) and <b>CiliumClusterwideNetworkPolicy</b>. The big additions:</p>
<table><tr><th>Feature</th><th>Example</th><th>Why it matters</th></tr>
<tr><td>Entities</td><td><code>toEntities: [kube-apiserver]</code>, <code>world</code>, <code>host</code>, <code>remote-node</code>, <code>cluster</code></td><td>"Allow the API server" without hardcoding IPs that change</td></tr>
<tr><td>FQDN egress</td><td><code>toFQDNs: [{matchPattern: "*.s3.amazonaws.com"}]</code></td><td>Allow by DNS name. Cilium's DNS proxy sees the answers and allows the returned IPs.</td></tr>
<tr><td>L7 HTTP</td><td><code>rules: {http: [{method: GET, path: "/api/v1/.*"}]}</code></td><td>Allow GET but not DELETE on the same port</td></tr>
<tr><td>Explicit deny</td><td><code>ingressDeny</code>, <code>egressDeny</code></td><td>Deny rules take precedence over allows</td></tr>
<tr><td>Node / host policy</td><td><code>nodeSelector</code> in a CCNP + host firewall</td><td>Protect the nodes themselves</td></tr></table>
<pre><code>apiVersion: cilium.io/v2
kind: CiliumNetworkPolicy
metadata: { name: api-l7, namespace: shop }
spec:
  endpointSelector: { matchLabels: { app: api } }
  ingress:
  - fromEndpoints: [{ matchLabels: { app: frontend } }]
    toPorts:
    - ports: [{ port: "8080", protocol: TCP }]
      rules:
        http:
        - { method: GET,  path: "/api/v1/products.*" }
        - { method: POST, path: "/api/v1/cart" }
---
apiVersion: cilium.io/v2
kind: CiliumNetworkPolicy
metadata: { name: api-egress, namespace: shop }
spec:
  endpointSelector: { matchLabels: { app: api } }
  egress:
  - toEndpoints:
    - matchLabels: { k8s:io.kubernetes.pod.namespace: kube-system, k8s-app: kube-dns }
    toPorts:
    - ports: [{ port: "53", protocol: ANY }]
      rules: { dns: [{ matchPattern: "*" }] }     # needed for toFQDNs to learn IPs
  - toFQDNs: [{ matchName: "payments.example.com" }]
    toPorts: [{ ports: [{ port: "443", protocol: TCP }] }]</code></pre>
<div class="walk" data-steps='[
 {"hl":["fe","l3"],"t":"frontend sends <code>DELETE /api/v1/cart</code> to api:8080. eBPF on the api endpoint checks L3/L4 first: identity frontend → port 8080 is allowed, but the port has L7 rules."},
 {"hl":["l3","env"],"t":"Because L7 rules exist on that port, eBPF redirects the connection to the node&apos;s <b>Envoy</b> proxy (transparent; the app doesn&apos;t know)."},
 {"hl":["env","deny"],"t":"Envoy parses HTTP. DELETE isn&apos;t in the allowed list, so it returns <b>403 Access denied</b> itself. The api pod never sees the request. Hubble logs an L7 flow with verdict DROPPED."},
 {"hl":["env","api"],"t":"A <code>GET /api/v1/products/42</code> matches a rule and is forwarded to the api pod. Hubble shows method, path and response code."}
]'>
<figure>
<svg viewBox="0 0 760 180">
  <rect data-id="fe" class="bx green" x="20" y="60" width="120" height="46"/><text x="80" y="87" text-anchor="middle">frontend</text>
  <rect data-id="l3" class="bx red" x="190" y="60" width="140" height="46"/><text x="260" y="80" text-anchor="middle" class="t-b">eBPF L3/L4</text><text x="260" y="97" text-anchor="middle" class="t-sm">identity + port</text>
  <rect data-id="env" class="bx purple" x="380" y="60" width="140" height="46"/><text x="450" y="80" text-anchor="middle" class="t-b">Envoy (node)</text><text x="450" y="97" text-anchor="middle" class="t-sm">HTTP rules</text>
  <rect data-id="api" class="bx green" x="600" y="30" width="130" height="46"/><text x="665" y="57" text-anchor="middle">api pod</text>
  <rect data-id="deny" class="bx gray" x="600" y="110" width="130" height="46"/><text x="665" y="137" text-anchor="middle" class="t-sm">403 to client</text>
  <path class="ln" d="M140 83 H190 M330 83 H380 M520 83 L600 53 M520 83 L600 133"/>
</svg>
</figure>
</div>
<h3>Enforcement modes and audit</h3>
<ul><li><code>policyEnforcementMode: default</code>: standard behavior (open until selected).</li>
<li><code>always</code>: every endpoint is default-deny even with no policy. Good for locked-down clusters; break-glass hard.</li>
<li><b>Policy audit mode</b> (<code>policyAuditMode=true</code>, or per-endpoint): violations are logged as <code>AUDIT</code> in Hubble but not dropped. Roll out a default-deny in audit, watch for AUDIT verdicts for a week, write the allows, then enforce.</li></ul>`,
      lab: {
        intro: "<p>Apply the L7 policy above and test it. Workstation shell.</p>",
        steps: [
          { task: "Apply <code>api-l7.yaml</code>.", answer: "kubectl apply -f api-l7.yaml", accept: ["kubectl apply -f api-l7\\.yaml( (-n|--namespace)[ =]shop)?", "kubectl (-n|--namespace)[ =]shop apply -f api-l7\\.yaml"],
            output: "ciliumnetworkpolicy.cilium.io/api-l7 created" },
          { task: "List Cilium policies in shop (short name <code>cnp</code>).", answer: "kubectl get cnp -n shop",
            accept: ["kubectl get (cnp|ciliumnetworkpolicy|ciliumnetworkpolicies)( (-n|--namespace)[ =]shop)?", "kubectl (-n|--namespace)[ =]shop get (cnp|ciliumnetworkpolicy|ciliumnetworkpolicies)"],
            output: "NAME     AGE   VALID\napi-l7   12s   True" },
          { task: "From frontend, send a DELETE: <code>kubectl -n shop exec deploy/frontend -- curl -s -X DELETE api:8080/api/v1/cart</code>.", answer: "kubectl -n shop exec deploy/frontend -- curl -s -X DELETE api:8080/api/v1/cart",
            accept: ["kubectl (-n shop|--namespace[ =]shop) exec (deploy/|deployment/)frontend -- curl( -s)? -X ?DELETE( -s)? (http://)?api(\\.shop)?:8080/api/v1/cart"], output: "Access denied", note: "Envoy answered with 403 and body 'Access denied'. The api pod never saw it." },
          { task: "Watch L7 flows for the api pods: <code>hubble observe -n shop --protocol http</code>.", answer: "hubble observe -n shop --protocol http",
            accept: ["hubble observe ((-n|--namespace)[ =]shop --protocol[ =]http|--protocol[ =]http (-n|--namespace)[ =]shop)( --last \\d+)?"],
            output: "Dec 16 01:52:10.331: shop/frontend-7f9c... (ID:22014) -> shop/api-5d8b... (ID:40117) http-request DROPPED (HTTP/1.1 DELETE http://api:8080/api/v1/cart)\nDec 16 01:52:14.020: shop/frontend-7f9c... (ID:22014) -> shop/api-5d8b... (ID:40117) http-request FORWARDED (HTTP/1.1 GET http://api:8080/api/v1/products/42)\nDec 16 01:52:14.026: shop/frontend-7f9c... (ID:22014) <- shop/api-5d8b... (ID:40117) http-response FORWARDED (HTTP/1.1 200 6ms (GET http://api:8080/api/v1/products/42))" }
        ]
      },
      quiz: [
        { q: "You want pods to reach the Kubernetes API server without hardcoding its IPs. Cilium way?", o: ["ipBlock with the control plane CIDR", "toEntities: [kube-apiserver]", "toFQDNs: kubernetes.default", "toServices only"], a: 1, why: "The kube-apiserver entity tracks the actual API server endpoints, including when they're host-network IPs outside the pod CIDR." },
        { q: "toFQDNs rules don't seem to allow anything. Most common cause?", o: ["Wrong Envoy version", "No DNS rule (rules.dns) on the egress to kube-dns, so Cilium's DNS proxy never sees the answers", "IPv6", "Hubble disabled"], a: 1, why: "FQDN policy learns IPs from DNS responses passing through Cilium's DNS proxy. Without the dns L7 rule on port 53, it learns nothing." },
        { q: "With an L7 HTTP rule, who sends the 403 for a denied request?", o: ["The app", "Envoy proxy on the node", "kube-proxy", "The eBPF program as a TCP RST"], a: 1, why: "Denied L7 requests are answered by the proxy. L3/L4 denials are silent drops." },
        { q: "What does policy audit mode do?", o: ["Blocks and logs", "Logs would-be drops as AUDIT verdicts but lets traffic through", "Disables Hubble", "Only checks L7"], a: 1, why: "It's how you roll out default-deny safely: see what would break before it breaks." },
        { q: "Which takes precedence in Cilium: an egressDeny rule or an egress allow that matches the same traffic?", o: ["The allow", "The deny", "Whichever was created first", "Neither; it's an error"], a: 1, why: "Deny rules win over allows. Use them for hard guardrails (e.g. never reach the metadata IP 169.254.169.254)." }
      ]
    }
  ]
});
