/* Days 8, 9, 11 (built from the reference library plus a live lab each) and the deep-dive side quest. */
(function () {
  const brief = (id, title, domain, blurb, html) => ({ id, title, tag: "core", domain, blurb, brief: true, learn: '<div class="note"><b>Study brief</b>The full mission (simulator, live lab, quiz) for this section ships in the next build. Use this brief and the linked docs today.</div>' + html });

  K8S.add({
    id: "d8", kind: "day", short: "Networking I", title: "Day 8 · Networking I: pods, Services, DNS, CNI",
    blurb: "The pod network model, CNI, Service types and endpoints, kube-proxy vs Cilium, and CoreDNS. Mostly from the deep-dive library.",
    sections: [
      { ref: "podnet/model", tag: "core", domain: "net", title: "8.1 Pod network model" },
      { ref: "podnet/cni", tag: "core", domain: "net", title: "8.2 CNI: ADD, DEL, conflists" },
      { ref: "services/types", tag: "core", domain: "net", title: "8.3 Service types and EndpointSlices" },
      { ref: "services/kubeproxy", tag: "core", domain: "net", title: "8.4 kube-proxy and traffic policy" },
      { ref: "services/dns", tag: "core", domain: "net", title: "8.5 CoreDNS" },
      { ref: "cilium/kpr", tag: "optional", domain: "net", title: "8.6 Cilium kube-proxy replacement" },
      { id: "live8", title: "8.7 Live: Services and DNS on your cluster", tag: "core", domain: "net",
        blurb: "ClusterIP, NodePort with Local traffic policy, headless, and DNS lookups from a pod.",
        learn: "<p>Everything from 8.3 to 8.5 on your own cluster. The grader checks the Services exist with the right settings, that they actually route, and that your DNS answers match the cluster.</p><pre><code>k -n cka-d8 expose deploy backend --port=80\nk -n cka-d8 expose deploy backend --name=backend-np --type=NodePort --port=80 $do  # add nodePort + externalTrafficPolicy\nk -n cka-d8 exec toolbox -- nslookup backend.cka-d8.svc.cluster.local</code></pre>",
        live: { id: "day8-svc", scope: "ns", timebox: 15,
          tasks: [
            "Deployment <code>backend</code> (3 replicas, port 80) and a <code>toolbox</code> pod exist in <code>cka-d8</code>.",
            "ClusterIP Service <code>backend</code> on port 80.",
            "NodePort Service <code>backend-np</code>: port 80, targetPort 80, nodePort 30880, externalTrafficPolicy Local.",
            "Headless Service <code>backend-hl</code> (clusterIP None) on port 80.",
            "From toolbox, resolve <code>backend.cka-d8.svc.cluster.local</code>; write the IP to <code>~/cka-answers/d8-ip.txt</code>.",
            "Write the cluster DNS Service IP to <code>~/cka-answers/d8-dns.txt</code> and the number of A records for <code>backend-hl.cka-d8</code> to <code>~/cka-answers/d8-hl.txt</code>."
          ],
          rke2: "On RKE2 the DNS Service is <code>rke2-coredns-rke2-coredns</code> in kube-system (label <code>k8s-app=kube-dns</code>). On kubeadm it's <code>kube-dns</code>." } }
    ]
  });

  K8S.add({
    id: "d9", kind: "day", short: "Networking II", title: "Day 9 · Networking II: NetworkPolicy, Ingress, Gateway API",
    blurb: "Lock traffic down with NetworkPolicy, then bring it in with Ingress and the Gateway API.",
    sections: [
      { ref: "policy/netpol", tag: "core", domain: "net", title: "9.1 NetworkPolicy" },
      { ref: "edge/ingress", tag: "core", domain: "net", title: "9.2 Ingress and Gateway API" },
      { ref: "policy/cnp", tag: "optional", domain: "net", title: "9.3 CiliumNetworkPolicy (L7, FQDN)" },
      { ref: "edge/egress", tag: "optional", domain: "net", title: "9.4 Egress and egress gateways" },
      { id: "live9", title: "9.5 Live: lock down a three-tier app", tag: "hard", domain: "net",
        blurb: "Default deny, DNS, and a frontend to api to db allow chain, graded by real connection attempts.",
        learn: "<p>The grader opens real connections between pods (wget with a 3-second timeout) and checks each one is allowed or blocked as required. Cilium enforces standard NetworkPolicy, so this is exactly the exam skill.</p><div class=\"tip\"><b>Order of work</b>Write the default deny first, confirm everything breaks (including DNS), then add allows one arrow at a time and test each with <code>k exec</code>.</div>",
        live: { id: "day9-netpol", scope: "ns", timebox: 20,
          tasks: [
            "Namespace <code>cka-d9</code> has pods frontend, api and db (api and db serve HTTP on port 80, with Services). <code>cka-d9-other</code> has pod intruder.",
            "Default-deny all ingress and egress for every pod in cka-d9.",
            "Allow DNS (UDP and TCP 53) egress to kube-system.",
            "Allow frontend to api on TCP 80, and api to db on TCP 80. Nothing else.",
            "Result: frontend reaches api but not db; api reaches db; db can't reach api; intruder can't reach api; frontend can't reach the internet."
          ] } }
    ]
  });

  K8S.add({
    id: "d11", kind: "day", short: "Troubleshooting I", title: "Day 11 · Troubleshooting I: apps, Services, networking",
    blurb: "30% of the exam. The method, the node tools, and an incident drill.",
    sections: [
      { ref: "debug/method", tag: "core", domain: "trouble", title: "11.1 The method: read the error, walk the layers" },
      { ref: "debug/tools", tag: "core", domain: "trouble", title: "11.2 Node-level tools" },
      { ref: "debug/drills", tag: "core", domain: "trouble", title: "11.3 Incident drill: the Service that times out" },
      { id: "live11", title: "11.4 Live: five things broken at once", tag: "hard", domain: "trouble",
        blurb: "A namespace with a wrong selector, a bad image, a missing ConfigMap, a wrong probe port, a wrong targetPort, and a crash-looping pod.",
        learn: "<p>A realistic incident on your own cluster. Don't read the setup script first. Use the method from 11.1: get pods, describe, events, endpoints, logs.</p><pre><code>k -n cka-d11 get all\nk -n cka-d11 get events --sort-by=.lastTimestamp | tail -20\nk -n cka-d11 get endpointslices\nk -n cka-d11 logs crasher --previous</code></pre>",
        live: { id: "day11-broken", scope: "ns", timebox: 25,
          tasks: [
            "Service <code>web</code> has no endpoints. Make it route to the web pods.",
            "Deployment <code>api</code> never becomes ready. Get both replicas running.",
            "Pod <code>cfg-app</code> is stuck. It expects ConfigMap <code>app-settings</code> with MODE=prod.",
            "Deployment <code>worker</code> is Running with 0 pods Ready. Fix it.",
            "<code>wget -qO- http://api.cka-d11</code> from toolbox must return the nginx page.",
            "Pod <code>crasher</code> keeps restarting. Write the exact error line it prints to <code>~/cka-answers/d11-crash.txt</code>.",
            "Don't delete the Deployments or Services. Recreating a bare pod is fine."
          ] } }
    ]
  });

  // ---------- side quests ----------
  K8S.add({
    id: "deep", kind: "side", short: "Cilium & Linux deep dive", title: "Side quest · Cilium, eBPF and Linux networking deep dive",
    blurb: "Beyond the exam: the eBPF datapath, identities, performance features and Hubble, plus the Linux plumbing under every CNI.",
    sections: [
      { ref: "linuxnet/netns", tag: "optional" }, { ref: "linuxnet/bridge", tag: "optional" }, { ref: "linuxnet/netfilter", tag: "optional" }, { ref: "linuxnet/vxlan", tag: "optional" },
      { ref: "cilium/ebpf", tag: "optional" }, { ref: "cilium/arch", tag: "optional" }, { ref: "cilium/perf", tag: "optional" }, { ref: "cilium/hubble", tag: "optional" }
    ]
  });
})();
