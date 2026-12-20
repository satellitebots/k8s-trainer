/* Days 5-14 and side quests. Sections marked "brief" are study briefs that get expanded into full
   missions (simulator + live lab + quiz) in the next build. Library refs are already complete. */
(function () {
  const brief = (id, title, domain, blurb, html) => ({ id, title, tag: "core", domain, blurb, brief: true, learn: '<div class="note"><b>Study brief</b>The full mission (simulator, live lab, quiz) for this section ships in the next build. Use this brief and the linked docs today.</div>' + html });

  K8S.add({
    id: "d5", kind: "day", short: "Workloads", title: "Day 5 · Workloads: deployments, config, autoscaling",
    blurb: "Rolling updates and rollbacks, ConfigMaps and Secrets in env and volumes, HPA, and the self-healing primitives.",
    objectives: ["Roll out, pause, undo and check history of a Deployment", "Inject ConfigMaps and Secrets as env vars and files", "Create an HPA and explain why it shows &lt;unknown&gt;", "Pick the right controller: Deployment, StatefulSet, DaemonSet, Job"],
    sections: [
      { ref: "core/workloads", tag: "core", domain: "work", title: "5.1 Workloads, labels and selectors" },
      brief("rollout", "5.2 Rolling updates and rollbacks", "work", "set image, rollout status/history/undo, maxSurge and maxUnavailable.", `
<pre><code>k set image deploy/api nginx=nginx:1.28 --record=false
k rollout status deploy/api
k rollout history deploy/api
k rollout undo deploy/api --to-revision=2
k rollout pause deploy/api; k rollout resume deploy/api
k annotate deploy/api kubernetes.io/change-cause="bump to 1.28"</code></pre>
<p><code>strategy.rollingUpdate.maxSurge</code> / <code>maxUnavailable</code> control the pace. <code>Recreate</code> kills everything first. Docs: "Deployments".</p>`),
      brief("config", "5.3 ConfigMaps and Secrets", "work", "envFrom, valueFrom, volume mounts, and how updates propagate.", `
<pre><code>k create cm app --from-literal=MODE=prod --from-file=app.properties
k create secret generic db --from-literal=user=app --from-literal=pw=s3cret
# in the pod spec:
envFrom: [{ configMapRef: { name: app } }]
env: [{ name: DB_PW, valueFrom: { secretKeyRef: { name: db, key: pw } } }]
volumes: [{ name: cfg, configMap: { name: app } }]   # files update in place (not with subPath)</code></pre>
<p>Env vars don't update in a running pod; mounted files do (after a minute or so). Secrets are base64, not encrypted, unless encryption at rest is configured.</p>`),
      brief("hpa", "5.4 Autoscaling and self-healing", "work", "HPA, metrics-server, requests, and probes.", `
<pre><code>k autoscale deploy api --min=2 --max=10 --cpu-percent=70
k get hpa          # TARGETS &lt;unknown&gt; = no metrics-server or no CPU requests set
k top pods</code></pre>
<p>HPA needs metrics-server (RKE2 ships it) and <b>CPU requests</b> on the containers. Self-healing primitives: ReplicaSets replace pods, liveness probes restart containers, readiness gates traffic, startupProbe protects slow starters.</p>`)
    ]
  });

  K8S.add({
    id: "d6", kind: "day", short: "Scheduling", title: "Day 6 · Scheduling and pod admission",
    blurb: "Requests and limits, LimitRange and ResourceQuota, nodeSelector, affinity, taints and tolerations, PriorityClasses, DaemonSets.",
    objectives: ["Explain why a pod is Pending from the scheduler's event", "Place pods with nodeSelector, node affinity and pod anti-affinity", "Keep pods off nodes with taints and let some back with tolerations", "Cap a namespace with ResourceQuota and default limits with LimitRange"],
    sections: [
      brief("resources", "6.1 Requests, limits, quotas", "work", "QoS classes, OOMKilled, LimitRange defaults, ResourceQuota.", `
<pre><code>k set resources deploy/api --requests=cpu=100m,memory=128Mi --limits=memory=256Mi
k create quota team --hard=pods=20,requests.cpu=4,limits.memory=8Gi -n dev
k describe quota -n dev</code></pre>
<p>QoS: Guaranteed (requests = limits on every container), Burstable, BestEffort. Memory over limit = OOMKilled; CPU over limit = throttled. With a quota on CPU/memory, pods without requests are rejected (use a LimitRange for defaults).</p>`),
      brief("placement", "6.2 nodeSelector, affinity, taints, tolerations", "work", "Every way to attract or repel pods.", `
<pre><code>k label node node01 disk=ssd
k taint node node01 dedicated=gpu:NoSchedule
k taint node node01 dedicated=gpu:NoSchedule-     # remove
# pod spec
nodeSelector: { disk: ssd }
tolerations: [{ key: dedicated, operator: Equal, value: gpu, effect: NoSchedule }]
affinity:
  nodeAffinity: { requiredDuringSchedulingIgnoredDuringExecution: { nodeSelectorTerms: [{ matchExpressions: [{ key: disk, operator: In, values: [ssd] }] }] } }
  podAntiAffinity: { requiredDuringSchedulingIgnoredDuringExecution: [{ labelSelector: { matchLabels: { app: api } }, topologyKey: kubernetes.io/hostname }] }</code></pre>
<p>A toleration <i>allows</i> a pod onto a tainted node but doesn't <i>send</i> it there; combine with affinity for dedicated nodes. Control plane nodes carry <code>node-role.kubernetes.io/control-plane:NoSchedule</code>.</p>`),
      brief("priority", "6.3 DaemonSets, static pods, PriorityClass, manual scheduling", "work", "The other ways pods land on nodes.", `
<p>Set <code>spec.nodeName</code> to bypass the scheduler entirely. A PriorityClass lets important pods preempt (evict) lower ones when the cluster is full. DaemonSets run one pod per matching node and tolerate node taints listed in their spec.</p>
<pre><code>k create priorityclass high --value=100000 --description="critical apps"
k get pods -o wide --field-selector spec.nodeName=node01</code></pre>`)
    ]
  });

  K8S.add({
    id: "d7", kind: "day", short: "Storage", title: "Day 7 · Storage",
    blurb: "PV, PVC, StorageClass, access modes, reclaim policies, dynamic provisioning and volume expansion.",
    objectives: ["Create a PV and PVC by hand and bind them", "Use a StorageClass for dynamic provisioning", "Explain RWO/ROX/RWX/RWOP and Retain vs Delete", "Mount a PVC into a pod and expand it"],
    sections: [
      brief("pvpvc", "7.1 PersistentVolumes and claims", "store", "Static provisioning, binding rules, access modes and reclaim policies.", `
<pre><code>apiVersion: v1
kind: PersistentVolume
metadata: { name: pv1 }
spec: { capacity: { storage: 1Gi }, accessModes: [ReadWriteOnce], persistentVolumeReclaimPolicy: Retain,
        storageClassName: manual, hostPath: { path: /mnt/data } }
---
apiVersion: v1
kind: PersistentVolumeClaim
metadata: { name: pvc1 }
spec: { accessModes: [ReadWriteOnce], resources: { requests: { storage: 500Mi } }, storageClassName: manual }</code></pre>
<p>A PVC binds to a PV with matching storageClassName, access mode and enough capacity. Pending PVC = no match (check <code>k describe pvc</code>). Retain keeps the PV (status Released) after the claim is deleted; it won't rebind until you clear <code>spec.claimRef</code>.</p>`),
      brief("sc", "7.2 StorageClasses and dynamic provisioning", "store", "Default class, volumeBindingMode, allowVolumeExpansion.", `
<pre><code>k get sc                                    # (default) marks the default class
k patch sc local-path -p '{"metadata":{"annotations":{"storageclass.kubernetes.io/is-default-class":"true"}}}'
k patch pvc data -p '{"spec":{"resources":{"requests":{"storage":"2Gi"}}}}'   # needs allowVolumeExpansion</code></pre>
<p><code>volumeBindingMode: WaitForFirstConsumer</code> delays provisioning until a pod is scheduled, so the volume lands in the right zone or node. RKE2 has no default StorageClass; install local-path-provisioner or Longhorn for labs.</p>`)
    ]
  });

  K8S.add({
    id: "d8", kind: "day", short: "Networking I", title: "Day 8 · Networking I: pods, Services, DNS, CNI",
    blurb: "The pod network model, CNI, Service types and endpoints, kube-proxy vs Cilium, and CoreDNS. Mostly from the deep-dive library.",
    sections: [
      { ref: "podnet/model", tag: "core", domain: "net", title: "8.1 Pod network model" },
      { ref: "podnet/cni", tag: "core", domain: "net", title: "8.2 CNI: ADD, DEL, conflists" },
      { ref: "services/types", tag: "core", domain: "net", title: "8.3 Service types and EndpointSlices" },
      { ref: "services/kubeproxy", tag: "core", domain: "net", title: "8.4 kube-proxy and traffic policy" },
      { ref: "services/dns", tag: "core", domain: "net", title: "8.5 CoreDNS" },
      { ref: "cilium/kpr", tag: "optional", domain: "net", title: "8.6 Cilium kube-proxy replacement" }
    ]
  });

  K8S.add({
    id: "d9", kind: "day", short: "Networking II", title: "Day 9 · Networking II: NetworkPolicy, Ingress, Gateway API",
    blurb: "Lock traffic down with NetworkPolicy, then bring it in with Ingress and the Gateway API.",
    sections: [
      { ref: "policy/netpol", tag: "core", domain: "net", title: "9.1 NetworkPolicy" },
      { ref: "edge/ingress", tag: "core", domain: "net", title: "9.2 Ingress and Gateway API" },
      { ref: "policy/cnp", tag: "optional", domain: "net", title: "9.3 CiliumNetworkPolicy (L7, FQDN)" },
      { ref: "edge/egress", tag: "optional", domain: "net", title: "9.4 Egress and egress gateways" }
    ]
  });

  K8S.add({
    id: "d10", kind: "day", short: "Helm, Kustomize, CRDs", title: "Day 10 · Helm, Kustomize, CRDs and operators",
    blurb: "Install cluster components with Helm and Kustomize, and work with custom resources.",
    sections: [
      brief("helm", "10.1 Helm", "arch", "repo, install, upgrade, values, rollback, template.", `
<pre><code>helm repo add cilium https://helm.cilium.io && helm repo update
helm search repo cilium --versions | head
helm install argocd argo/argo-cd -n argocd --create-namespace --set server.service.type=NodePort
helm upgrade argocd argo/argo-cd -n argocd -f values.yaml
helm list -A; helm history argocd -n argocd; helm rollback argocd 1 -n argocd
helm show values argo/argo-cd &gt; v.yaml; helm template x argo/argo-cd -f v.yaml | less</code></pre>
<p>RKE2 bundles charts as <code>HelmChart</code> CRs and overrides them with <code>HelmChartConfig</code> in kube-system.</p>`),
      brief("kustomize", "10.2 Kustomize", "arch", "Bases, overlays, patches, kubectl apply -k.", `
<pre><code># overlays/prod/kustomization.yaml
resources: [../../base]
namespace: prod
images: [{ name: nginx, newTag: "1.28" }]
patches: [{ path: replicas.yaml }]
# apply
k kustomize overlays/prod | less
k apply -k overlays/prod</code></pre>`),
      brief("crd", "10.3 CRDs and operators", "arch", "What a CRD is, listing and inspecting custom resources, how operators reconcile.", `
<pre><code>k get crd | grep cilium
k explain ciliumnetworkpolicies.spec --recursive | head -40
k get ciliumnodes
k api-resources --api-group=cilium.io</code></pre>
<p>A CRD adds a new resource type to the API. An operator is a controller that watches those resources and reconciles real state to match (cert-manager, Cilium operator, Prometheus operator). Exam tasks: install a CRD or operator from a manifest or chart, then create or query custom resources.</p>`)
    ]
  });

  K8S.add({
    id: "d11", kind: "day", short: "Troubleshooting I", title: "Day 11 · Troubleshooting I: apps, Services, networking",
    blurb: "30% of the exam. The method, the node tools, and an incident drill.",
    sections: [
      { ref: "debug/method", tag: "core", domain: "trouble", title: "11.1 The method: read the error, walk the layers" },
      { ref: "debug/tools", tag: "core", domain: "trouble", title: "11.2 Node-level tools" },
      { ref: "debug/drills", tag: "core", domain: "trouble", title: "11.3 Incident drill: the Service that times out" }
    ]
  });

  K8S.add({
    id: "d12", kind: "day", short: "Troubleshooting II", title: "Day 12 · Troubleshooting II: nodes, kubelet, control plane",
    blurb: "NotReady nodes, a broken kubelet, a broken control plane manifest, expired certs, logs and metrics.",
    sections: [
      brief("nodes", "12.1 Broken nodes and kubelets", "trouble", "NotReady, kubelet down, wrong config, runtime down.", `
<pre><code>k describe node node01 | sed -n '/Conditions/,/Addresses/p'
ssh node01
  systemctl status kubelet          # rke2: systemctl status rke2-agent
  journalctl -u kubelet -n 50 --no-pager
  cat /var/lib/kubelet/config.yaml   # wrong staticPodPath, wrong CA path, typos
  systemctl status containerd; crictl ps</code></pre>
<p>Common exam breakages: kubelet stopped or disabled, wrong binary path in the systemd drop-in, bad kubeconfig or CA path, the runtime down.</p>`),
      brief("cp", "12.2 Broken control plane", "trouble", "API server, scheduler, controller-manager static pods.", `
<pre><code>crictl ps -a | grep -E 'apiserver|scheduler|controller|etcd'
crictl logs &lt;id&gt;
ls -l /etc/kubernetes/manifests; vim /etc/kubernetes/manifests/kube-scheduler.yaml
k -n kube-system get pods; k get events -A --sort-by=.lastTimestamp | tail</code></pre>
<p>Scheduler down = new pods Pending with no events. Controller-manager down = deployments don't create pods, endpoints don't update.</p>`),
      brief("monitor", "12.3 Logs, events and resource usage", "trouble", "logs -p, events, top, container output streams.", `
<pre><code>k logs pod -c container --previous --tail=50
k logs -l app=api --all-containers --prefix
k get events -n dev --field-selector type=Warning
k top nodes; k top pods -A --sort-by=cpu | head</code></pre>`)
    ]
  });

  K8S.add({
    id: "d13", kind: "day", short: "Mock exam 1", boss: true, title: "Day 13 · Boss fight: mock exam 1",
    blurb: "A timed, graded mock exam on your own cluster, plus the knowledge boss. Review every miss.",
    sections: [
      brief("mock1", "13.1 Mock exam 1", "trouble", "15 graded tasks, 2 hours, on your cluster.", `
<p>The mock exam grader (<code>./labs/cka mock1 setup</code>) ships in the next build. Today, until then: take the <a href="#/mock">knowledge boss</a>, and use one of your two killer.sh sessions (they last 36 hours, so you can repeat tasks).</p>`)
    ]
  });

  K8S.add({
    id: "d14", kind: "day", short: "Mock 2 & exam day", boss: true, title: "Day 14 · Boss fight: mock exam 2 and exam-day checklist",
    blurb: "Second mock with different tasks, then the exam-day routine.",
    sections: [
      brief("mock2", "14.1 Mock exam 2 and exam-day checklist", "trouble", "Final mock and the routine for exam day.", `
<ul><li>Room cleared, ID ready, system check done the day before.</li>
<li>First minute: aliases, <code>export do</code>, vimrc.</li>
<li>Two passes. Flag anything over 7 minutes.</li>
<li>Switch context on every task. Exit SSH sessions.</li>
<li>Last 10 minutes: revisit flagged tasks for partial credit.</li></ul>`)
    ]
  });

  // ---------- side quests ----------
  K8S.add({
    id: "gov", kind: "side", short: "Gov & hardening", title: "Side quest · Government Kubernetes: STIG, FIPS, air-gap",
    blurb: "RKE2 CIS profile, the DISA STIGs, FIPS 140, air-gapped installs, Iron Bank images, and producing evidence for an assessor. Not on the CKA; very much on govcon work.",
    sections: [
      { id: "stig", title: "G.1 RKE2 hardening and the STIG", tag: "optional", brief: true, blurb: "What profile: cis does, what it leaves to you, and how the STIG maps onto it.", learn: `
<div class="note"><b>Study brief</b>Full side quest with live labs ships in a later build.</div>
<ul><li><code>profile: cis</code> in RKE2's config enforces PSA restricted, applies network policies to system namespaces, and checks host settings. You still create the etcd user and install the CIS sysctl file.</li>
<li>The DISA <b>Rancher Government Solutions RKE2 STIG</b> and the generic <b>Kubernetes STIG</b> are on public.cyber.mil. Run them with a SCAP or checklist tool and keep the results as evidence.</li>
<li>FIPS: RKE2 is built with FIPS-validated BoringCrypto. The host OS must also run in FIPS mode (<code>fips-mode-setup --enable</code> on RHEL).</li>
<li>Air-gap: the RKE2 image tarballs plus a private registry (<code>registries.yaml</code>). Pull images from Iron Bank where required.</li></ul>` }
    ]
  });

  K8S.add({
    id: "deep", kind: "side", short: "Cilium & Linux deep dive", title: "Side quest · Cilium, eBPF and Linux networking deep dive",
    blurb: "Beyond the exam: the eBPF datapath, identities, performance features and Hubble, plus the Linux plumbing under every CNI.",
    sections: [
      { ref: "linuxnet/netns", tag: "optional" }, { ref: "linuxnet/bridge", tag: "optional" }, { ref: "linuxnet/netfilter", tag: "optional" }, { ref: "linuxnet/vxlan", tag: "optional" },
      { ref: "cilium/ebpf", tag: "optional" }, { ref: "cilium/arch", tag: "optional" }, { ref: "cilium/perf", tag: "optional" }, { ref: "cilium/hubble", tag: "optional" }
    ]
  });
})();
