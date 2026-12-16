K8S.add({
  id: "review", num: 10, short: "Cumulative review", title: "Cumulative review",
  blurb: "Mixed scenario questions that cross modules, a command speed drill, and then the timed mock exam.",
  sections: [
    {
      id: "scenarios", title: "10.1 Mixed scenarios",
      blurb: "Each question needs two or more modules to answer.",
      learn: `
<p>These questions describe a situation and ask what's going on or what to do. Most need you to combine layers: a DNS symptom caused by policy, a Service symptom caused by MTU, a performance question that's really about the kernel.</p>
<p>When you're done, take the <a href="#/mock">mock exam</a>: 30 random questions from every module, 40 minutes.</p>`,
      quiz: [
        { q: "After switching from kube-proxy to Cilium KPR, intermittent 5-second DNS delays disappear. Why?", o: ["CoreDNS got faster", "Service NAT for DNS no longer goes through netfilter conntrack, so the parallel A/AAAA insert race is gone", "ndots changed", "MTU increased"], a: 1, why: "The race lived in netfilter conntrack DNAT. Socket LB and Cilium's own CT avoid it." },
        { q: "Cross-node pod traffic works for small requests; big gRPC responses hang. Cluster uses VXLAN, nodes have MTU 1500, pods report MTU 1500. Fix?", o: ["Increase CoreDNS replicas", "Set the CNI/pod MTU to 1450 (or enable jumbo frames on the underlay)", "Switch to IPVS", "Add a NetworkPolicy"], a: 1, why: "Pods can't send 1500-byte packets that then grow by 50 bytes of encapsulation." },
        { q: "A namespace gets default-deny ingress and egress. Pods can still talk to the internet by IP, but not to anything by name. Which allow is missing, and which one is surprisingly present?", o: ["Missing DNS egress; present: an egress allow to 0.0.0.0/0 (ipBlock)", "Missing ingress; present: DNS", "Missing hostNetwork", "Missing Service"], a: 0, why: "IP egress working means some policy allows it (likely a broad ipBlock). Name resolution failing means port 53 to kube-dns isn't allowed." },
        { q: "You enable externalTrafficPolicy: Local on a LoadBalancer Service with 3 pods on 2 of 10 nodes. The cloud LB still sends traffic to all 10 nodes. Result?", o: ["Works normally", "Requests landing on the 8 nodes without pods are dropped unless the LB health-checks healthCheckNodePort", "All traffic is SNATed", "DNS fails"], a: 1, why: "Local means no forwarding. The LB must use the health check port so it only targets nodes with local endpoints." },
        { q: "Throughput between pods on RHEL 9 nodes is half of host-to-host. cilium status shows Routing: Tunnel [vxlan], Host: Legacy, KPR False. Highest-value first change?", o: ["Upgrade to netkit", "Enable kubeProxyReplacement and bpf.masquerade (gets eBPF host routing), then consider native routing", "Enable BIG TCP over VXLAN", "Disable Hubble"], a: 1, why: "netkit isn't available on RHEL 9 kernels, and BIG TCP needs native routing. Host routing via KPR + BPF masq works on 5.10-class kernels and is usually the biggest win." },
        { q: "Hubble shows <code>to-stack FORWARDED</code> from a pod to 169.254.169.254 (cloud metadata). Security wants it blocked cluster-wide regardless of other allows. Best tool?", o: ["A NetworkPolicy in each namespace", "A CiliumClusterwideNetworkPolicy with egressDeny to 169.254.169.254/32", "Delete the route", "CoreDNS rewrite"], a: 1, why: "Deny rules override allows, and a clusterwide policy covers every namespace at once." },
        { q: "Pods on a new node get IPs from 10.244.7.0/24 but pods elsewhere can't reach them. Native routing with autoDirectNodeRoutes; the new node is in a different subnet. Cause?", o: ["DNS", "autoDirectNodeRoutes needs L2 adjacency; nodes in another subnet need BGP or a tunnel", "IPAM exhausted", "The node is cordoned"], a: 1, why: "A direct route via a next hop that isn't on the local link can't be installed or used." },
        { q: "Your Gateway returns 503 for /api after you renamed the backend Service's port from 'http' to 'web'. Most likely?", o: ["TLS", "The HTTPRoute backendRef or the Service targetPort referenced the old port name/number, so no valid backend", "MTU", "Gateway class"], a: 1, why: "Port name/number mismatches are a classic source of 'no healthy upstream'." }
      ]
    },
    {
      id: "drill", title: "10.2 Command speed drill",
      blurb: "Ten commands you should be able to type without thinking.",
      learn: `<p>Go through the Terminal tab without hints. If you need one, that command goes on your flashcards.</p>`,
      lab: {
        intro: "<p>Mixed commands. Each step is one command.</p>",
        steps: [
          { task: "All pods in all namespaces with IPs and nodes.", answer: "kubectl get pods -A -o wide", accept: ["kubectl get (pods|pod|po) (-A|--all-namespaces) -o wide", "kubectl get (pods|pod|po) -o wide (-A|--all-namespaces)"], output: "(42 pods listed)" },
          { task: "EndpointSlices for Service <code>api</code> in namespace <code>shop</code>.", answer: "kubectl -n shop get endpointslices -l kubernetes.io/service-name=api",
            accept: ["kubectl (-n shop|--namespace[ =]shop) get (endpointslices|endpointslice) (-l|--selector)[ =]kubernetes\\.io/service-name=api( -o wide)?", "kubectl get (endpointslices|endpointslice) (-n shop|--namespace[ =]shop) (-l|--selector)[ =]kubernetes\\.io/service-name=api( -o wide)?"], output: "api-4kd8z   IPv4   8080   10.244.1.33,10.244.2.40" },
          { task: "Inside a pod: resolver configuration.", answer: "cat /etc/resolv.conf", accept: ["cat /etc/resolv\\.conf"], output: "nameserver 10.96.0.10\nsearch shop.svc.cluster.local svc.cluster.local cluster.local\noptions ndots:5" },
          { task: "On a node: the routing table.", answer: "ip route", accept: ["ip (route|r|ro)( show)?"], output: "default via 192.168.1.1 dev eth0\n10.244.2.0/24 via 192.168.1.11 dev eth0" },
          { task: "On a node: conntrack stats.", answer: "conntrack -S", accept: ["conntrack -S"], output: "cpu=0 found=0 invalid=40 insert=0 insert_failed=0 drop=0" },
          { task: "Cilium agent status, from your workstation (exec into ds/cilium in kube-system).", answer: "kubectl -n kube-system exec ds/cilium -- cilium-dbg status",
            accept: ["kubectl (-n kube-system|--namespace[ =]kube-system) exec (ds/cilium|daemonset/cilium)( -c cilium-agent)? -- cilium(-dbg)? status( --brief| --verbose)?"], output: "Cilium: Ok   1.20.5 ..." },
          { task: "Hubble: dropped flows in namespace shop.", answer: "hubble observe -n shop --verdict DROPPED",
            accept: ["hubble observe ((-n|--namespace)[ =]shop --verdict[ =]DROPPED|--verdict[ =]DROPPED (-n|--namespace)[ =]shop)( --last \\d+)?"], output: "(no drops)" },
          { task: "Path MTU test from a pod to 10.244.2.40: 1422-byte payload, DF set, one packet.", answer: "ping -c1 -s 1422 -M do 10.244.2.40",
            accept: ["ping (-c ?1 )?(-s 1422 -M do|-M do -s 1422)( -c ?1)? 10\\.244\\.2\\.40", "ping (-s 1422 -M do|-M do -s 1422) -c ?1 10\\.244\\.2\\.40"], output: "1430 bytes from 10.244.2.40: icmp_seq=1 ttl=63 time=0.39 ms" },
          { task: "Network policies of both kinds in all namespaces.", answer: "kubectl get netpol,cnp -A",
            accept: ["kubectl get (netpol|networkpolicy|networkpolicies),(cnp|ciliumnetworkpolicy|ciliumnetworkpolicies) (-A|--all-namespaces)", "kubectl get (cnp|ciliumnetworkpolicy),(netpol|networkpolicy) (-A|--all-namespaces)"], output: "(6 policies listed)" },
          { task: "Debug container with netshoot attached to pod <code>api-0</code> in shop, targeting container <code>api</code>.", answer: "kubectl -n shop debug -it api-0 --image=nicolaka/netshoot --target=api",
            accept: ["kubectl (-n shop |--namespace[ =]shop )?debug( (-n shop|--namespace[ =]shop))? (-it|-ti) (pod/)?api-0 (--image[ =]nicolaka/netshoot --target[ =]api|--target[ =]api --image[ =]nicolaka/netshoot)( (-n shop|--namespace[ =]shop))?"], output: "Defaulting debug container name to debugger-k2l9x.\napi-0:~#" }
        ],
        outro: "Done. Now take the mock exam."
      }
    }
  ]
});
