K8S.add({
  id: "d6", kind: "day", short: "Scheduling", title: "Day 6 · Scheduling and pod admission",
  blurb: "Requests, limits and QoS, LimitRange and ResourceQuota, nodeSelector and affinity, taints and tolerations, PriorityClasses, DaemonSets and manual scheduling.",
  objectives: [
    "Read a Pending pod's scheduler event and know exactly what to change",
    "Place pods with nodeSelector, node affinity and pod (anti-)affinity",
    "Reserve nodes with taints and let chosen pods in with tolerations",
    "Cap a namespace with a ResourceQuota and give it defaults with a LimitRange"
  ],
  sections: [
    {
      id: "resources", title: "6.1 Requests, limits, QoS, quotas", tag: "core", domain: "work",
      blurb: "What the scheduler reserves, what the kernel enforces, and how namespaces get capped.",
      learn: `
<table><tr><th></th><th>requests</th><th>limits</th></tr>
<tr><td>Used by</td><td>The scheduler: a node must have this much unreserved</td><td>The kernel (cgroups) at runtime</td></tr>
<tr><td>CPU over it</td><td>Fine, if spare CPU exists</td><td>Throttled</td></tr>
<tr><td>Memory over it</td><td>Fine, but first to be evicted under node pressure</td><td><b>OOMKilled</b> (exit code 137)</td></tr></table>
<h3>QoS classes (set automatically)</h3>
<ul><li><b>Guaranteed</b>: every container has CPU and memory requests equal to limits. Evicted last.</li>
<li><b>Burstable</b>: some requests or limits, not all equal.</li>
<li><b>BestEffort</b>: nothing set. Evicted first.</li></ul>
<pre><code>k set resources deploy/api --requests=cpu=100m,memory=128Mi --limits=cpu=100m,memory=128Mi
k get pod x -o jsonpath='{.status.qosClass}'
k describe node node01 | grep -A8 "Allocated resources"</code></pre>
<h3>Namespace guardrails</h3>
<pre><code>k -n dev create quota team --hard=pods=10,requests.cpu=2,limits.memory=4Gi
# LimitRange has no generator; from the docs ("Configure Default Memory Requests and Limits"):
apiVersion: v1
kind: LimitRange
metadata: { name: defaults, namespace: dev }
spec:
  limits:
  - type: Container
    defaultRequest: { cpu: 100m, memory: 64Mi }   # applied when a container sets no request
    default:        { cpu: 500m, memory: 256Mi }  # applied when a container sets no limit
    max:            { memory: 1Gi }</code></pre>
<div class="warn"><b>Quota gotcha</b>Once a quota covers <code>requests.cpu</code> or <code>limits.memory</code>, every new pod in that namespace must specify them or be rejected ("must specify limits.memory"). A LimitRange with defaults fixes that. Existing pods aren't affected; the error shows up on the ReplicaSet's events, not the Deployment's.</div>`,
      lab: {
        intro: "<p>Namespace <code>dev</code>.</p>",
        steps: [
          { task: "Create quota <code>team</code> in dev: pods=10, requests.cpu=2, limits.memory=4Gi.", answer: "kubectl -n dev create quota team --hard=pods=10,requests.cpu=2,limits.memory=4Gi",
            accept: ["(kubectl|k) (-n dev |--namespace[ =]dev )?create (quota|resourcequota) team --hard[ =]\\S+( -n dev| --namespace[ =]dev)?"], output: "resourcequota/team created" },
          { task: "A Deployment scaled up but no new pods appear. Check the events of ReplicaSet <code>api-5d8b</code> in dev.", answer: "kubectl -n dev describe rs api-5d8b",
            accept: ["(kubectl|k) (-n dev |--namespace[ =]dev )?describe (rs|replicaset)[ /]api-5d8b( -n dev| --namespace[ =]dev)?"],
            output: "Events:\n  Warning  FailedCreate  3s (x5 over 12s)  replicaset-controller  Error creating: pods \"api-5d8b-x9k2\" is forbidden: failed quota: team: must specify limits.memory" },
          { task: "Show quota usage in dev.", answer: "kubectl -n dev describe quota team", accept: ["(kubectl|k) (-n dev |--namespace[ =]dev )?describe (quota|resourcequota)( team)?( -n dev| --namespace[ =]dev)?"],
            output: "Name:            team\nNamespace:       dev\nResource         Used   Hard\n--------         ----   ----\nlimits.memory    1Gi    4Gi\npods             4      10\nrequests.cpu     400m   2" },
          { task: "Set requests and limits on deploy/api: cpu 100m and memory 128Mi for both, making it Guaranteed.", answer: "kubectl -n dev set resources deploy/api --requests=cpu=100m,memory=128Mi --limits=cpu=100m,memory=128Mi",
            accept: ["(kubectl|k) (-n dev |--namespace[ =]dev )?set resources (deploy|deployment)[ /]api( --requests[ =]cpu=100m,memory=128Mi| --limits[ =]cpu=100m,memory=128Mi| -n dev| --namespace[ =]dev)+"], output: "deployment.apps/api resource requirements updated" }
        ]
      },
      quiz: [
        { q: "A container exceeds its memory limit. What happens?", o: ["Throttled", "OOMKilled and restarted", "Evicted to another node", "Nothing"], a: 1, why: "Memory isn't compressible. CPU over limit is throttled instead." },
        { q: "Pod with requests cpu=100m, limits cpu=200m (no memory). QoS class?", o: ["Guaranteed", "Burstable", "BestEffort", "Critical"], a: 1, why: "Guaranteed needs requests = limits for both CPU and memory on every container." },
        { q: "After adding a quota on limits.memory, new pods fail to create. Fastest fix without editing every Deployment?", o: ["Delete the quota", "Add a LimitRange with default memory limits", "Restart the scheduler", "Raise the quota"], a: 1, why: "LimitRange defaults are injected at admission, so pods pass the quota check." },
        { q: "What does the scheduler use when deciding if a pod fits a node?", o: ["Limits", "Requests", "Actual usage", "QoS class"], a: 1, why: "Scheduling is based on reserved requests, not live usage." }
      ]
    },
    {
      id: "placement", title: "6.2 nodeSelector, affinity, taints and tolerations", tag: "core", domain: "work",
      blurb: "Attract pods to nodes, keep them apart from each other, and reserve nodes.",
      learn: `
<p>Two different ideas that people mix up:</p>
<div class="two"><div class="panel"><h3>Attraction: the pod chooses</h3><p><b>nodeSelector</b> and <b>node affinity</b> say "only put me on nodes like this". Pod <b>affinity / anti-affinity</b> says "put me near / away from pods like that".</p></div>
<div class="panel"><h3>Repulsion: the node chooses</h3><p>A <b>taint</b> on a node repels every pod that doesn't <b>tolerate</b> it. A toleration only <i>permits</i>; it doesn't attract. For dedicated nodes, use both.</p></div></div>
<pre><code>k label node node01 disk=ssd
k label node node01 disk-                                  # remove
k taint node node01 dedicated=gpu:NoSchedule
k taint node node01 dedicated=gpu:NoSchedule-              # remove
k describe node node01 | grep -i taint</code></pre>
<pre><code>spec:
  nodeSelector: { disk: ssd }                               # simple, exact match
  affinity:
    nodeAffinity:
      requiredDuringSchedulingIgnoredDuringExecution:       # hard rule
        nodeSelectorTerms:
        - matchExpressions: [{ key: disk, operator: In, values: [ssd, nvme] }]
      preferredDuringSchedulingIgnoredDuringExecution:      # soft preference
      - weight: 50
        preference: { matchExpressions: [{ key: zone, operator: In, values: [a] }] }
    podAntiAffinity:                                        # spread replicas across nodes
      requiredDuringSchedulingIgnoredDuringExecution:
      - labelSelector: { matchLabels: { app: api } }
        topologyKey: kubernetes.io/hostname
  tolerations:
  - { key: dedicated, operator: Equal, value: gpu, effect: NoSchedule }</code></pre>
<table><tr><th>Taint effect</th><th>New pods without toleration</th><th>Running pods without toleration</th></tr>
<tr><td>NoSchedule</td><td>Not scheduled</td><td>Stay</td></tr>
<tr><td>PreferNoSchedule</td><td>Avoided if possible</td><td>Stay</td></tr>
<tr><td>NoExecute</td><td>Not scheduled</td><td>Evicted (after tolerationSeconds if set)</td></tr></table>
<div class="note"><b>Reading Pending</b><code>0/3 nodes are available: 1 node(s) had untolerated taint {node-role.kubernetes.io/control-plane: }, 2 node(s) didn't match Pod's node affinity/selector.</code> Every node is accounted for in that one line. Read it before touching anything.</div>`,
      lab: {
        intro: "<p>Three nodes: cp1 (control plane), node01, node02.</p>",
        steps: [
          { task: "Label node01 with disk=ssd.", answer: "kubectl label node node01 disk=ssd", accept: ["(kubectl|k) label (node|nodes|no)[ /]node01 disk=ssd( --overwrite)?"], output: "node/node01 labeled" },
          { task: "Taint node02 with dedicated=batch:NoSchedule.", answer: "kubectl taint node node02 dedicated=batch:NoSchedule", accept: ["(kubectl|k) taint (node|nodes|no)[ /]node02 dedicated=batch:NoSchedule"], output: "node/node02 tainted" },
          { task: "A pod is Pending. Show its events (pod <code>fast-0</code>).", answer: "kubectl describe pod fast-0", accept: ["(kubectl|k) describe (pod|po|pods)[ /]fast-0"],
            output: "Events:\n  Warning  FailedScheduling  5s  default-scheduler  0/3 nodes are available: 1 node(s) had untolerated taint {dedicated: batch}, 1 node(s) had untolerated taint {node-role.kubernetes.io/control-plane: }, 1 node(s) didn't match Pod's node affinity/selector." },
          { task: "List the taints on every node with custom-columns <code>NODE:.metadata.name,TAINTS:.spec.taints</code>.", answer: "kubectl get nodes -o custom-columns=NODE:.metadata.name,TAINTS:.spec.taints",
            accept: ["(kubectl|k) get (nodes|node|no) -o custom-columns=NODE:\\.metadata\\.name,TAINTS:\\.spec\\.taints"],
            output: "NODE     TAINTS\ncp1      [map[effect:NoSchedule key:node-role.kubernetes.io/control-plane]]\nnode01   <none>\nnode02   [map[effect:NoSchedule key:dedicated value:batch]]" },
          { task: "Remove the taint from node02.", answer: "kubectl taint node node02 dedicated=batch:NoSchedule-", accept: ["(kubectl|k) taint (node|nodes|no)[ /]node02 dedicated(=batch)?(:NoSchedule)?-"], output: "node/node02 untainted" }
        ]
      },
      quiz: [
        { q: "Pod tolerates taint dedicated=gpu:NoSchedule but has no nodeSelector. Where can it run?", o: ["Only on the tainted node", "On the tainted node or any untainted node", "Nowhere", "Only on the control plane"], a: 1, why: "Tolerations permit; they don't attract. Add affinity to pin it." },
        { q: "Which effect evicts already-running pods that don't tolerate it?", o: ["NoSchedule", "PreferNoSchedule", "NoExecute", "Evict"], a: 2, why: "NoExecute also blocks new scheduling." },
        { q: "Spread 3 replicas so no two share a node. Use:", o: ["nodeSelector", "podAntiAffinity with topologyKey kubernetes.io/hostname", "taints", "PriorityClass"], a: 1, why: "topologySpreadConstraints also works and is softer." },
        { q: "What does <code>IgnoredDuringExecution</code> mean in requiredDuringSchedulingIgnoredDuringExecution?", o: ["The rule is ignored", "If node labels change later, running pods aren't evicted", "Only for DaemonSets", "Rule is soft"], a: 1, why: "It's only checked at scheduling time." },
        { q: "Why don't normal pods run on kubeadm control plane nodes?", o: ["The scheduler hard-codes it", "They carry the node-role.kubernetes.io/control-plane:NoSchedule taint", "No kubelet there", "Quota"], a: 1, why: "Remove the taint (single-node labs) or add a toleration." }
      ]
    },
    {
      id: "special", title: "6.3 DaemonSets, PriorityClasses and manual scheduling", tag: "core", domain: "work",
      blurb: "The other ways pods land on nodes, and who gets evicted when the cluster is full.",
      learn: `
<ul>
<li><b>DaemonSet</b>: one pod per matching node, scheduled by the default scheduler since 1.12 with automatic tolerations for node conditions. No generator: <code>k create deploy x --image=y $do</code>, change <code>kind</code> to DaemonSet, delete <code>replicas</code> and <code>strategy</code>.</li>
<li><b>nodeName</b>: set <code>spec.nodeName</code> and the scheduler is skipped entirely. The kubelet on that node just runs it, ignoring taints (except NoExecute).</li>
<li><b>Static pods</b>: Day 2.</li>
<li><b>PriorityClass</b>: higher-priority pending pods can <b>preempt</b> (evict) lower-priority ones to make room. <code>system-cluster-critical</code> and <code>system-node-critical</code> are built in.</li></ul>
<pre><code>k create priorityclass high --value=100000 --description="customer-facing"
# pod spec: priorityClassName: high
k get pc
k get ds -A</code></pre>`,
      lab: {
        intro: "<p>Make a DaemonSet the fast way.</p>",
        steps: [
          { task: "Generate a deployment manifest for <code>logger</code> (image busybox) into logger.yaml, to edit into a DaemonSet.", answer: "kubectl create deploy logger --image=busybox --dry-run=client -o yaml > logger.yaml",
            accept: ["(kubectl|k) create (deploy|deployment) logger --image[ =]busybox(:\\S+)?( --dry-run=client -o yaml| \\$do) > logger\\.yaml"], output: "", note: "Now: kind: DaemonSet, delete replicas, strategy and status." },
          { task: "Edit with sed: change <code>kind: Deployment</code> to <code>kind: DaemonSet</code> in logger.yaml.", answer: "sed -i 's/kind: Deployment/kind: DaemonSet/' logger.yaml",
            accept: ["sed -i ['\"]s(.)kind: Deployment\\1kind: DaemonSet\\1g?['\"] logger\\.yaml", "vim? logger\\.yaml"], output: "" },
          { task: "Create PriorityClass <code>high</code> with value 100000.", answer: "kubectl create priorityclass high --value=100000",
            accept: ["(kubectl|k) create (priorityclass|pc) high --value[ =]100000( --description[ =].+)?"], output: "priorityclass.scheduling.k8s.io/high created" }
        ]
      },
      live: {
        id: "day6-sched", scope: "ns", timebox: 20,
        intro: "<p>Setup picks a worker node and asks you to confirm. You'll label and taint it. NoSchedule doesn't evict running pods, and reset removes both.</p>",
        tasks: [
          "Label the target node <code>cka-disk=ssd</code>.",
          "Deployment <code>fast</code> (nginx:1.27, 2 replicas) in <code>cka-d6</code> that may only run on nodes labeled <code>cka-disk=ssd</code>.",
          "Taint the target node <code>cka-dedicated=batch:NoSchedule</code>.",
          "Pod <code>batch</code> (busybox, <code>sleep 3600</code>) that tolerates the taint and lands on the target node.",
          "ResourceQuota <code>cka-quota</code>: pods=10, requests.cpu=2, limits.memory=4Gi. LimitRange <code>cka-limits</code>: default cpu request 100m, default memory limit 256Mi.",
          "Pod <code>gold</code> (nginx:1.27) with QoS class Guaranteed."
        ],
        solution: `<pre><code>N=$(cat ~/.cka-state/day6-sched.node)
k label node $N cka-disk=ssd
k -n cka-d6 create deploy fast --image=nginx:1.27 --replicas=2 $do &gt; fast.yaml   # add nodeSelector: {cka-disk: ssd}
k taint node $N cka-dedicated=batch:NoSchedule
k -n cka-d6 run batch --image=busybox:1.36 $do -- sleep 3600 &gt; batch.yaml       # add toleration + nodeSelector
k -n cka-d6 create quota cka-quota --hard=pods=10,requests.cpu=2,limits.memory=4Gi
# LimitRange from the docs: defaultRequest.cpu 100m, default.memory 256Mi
k -n cka-d6 run gold --image=nginx:1.27 $do &gt; gold.yaml   # resources: requests = limits for cpu 100m and memory 64Mi</code></pre>`
      },
      quiz: [
        { q: "A pod has <code>spec.nodeName: node02</code>. node02 has a NoSchedule taint the pod doesn't tolerate. Does it run?", o: ["No", "Yes; nodeName bypasses the scheduler, and NoSchedule is only checked by the scheduler", "Only after uncordon", "Only with a PriorityClass"], a: 1, why: "NoExecute would still evict it; NoSchedule doesn't." },
        { q: "The cluster is full and a high-priority pod is Pending. What can happen?", o: ["Nothing", "The scheduler preempts lower-priority pods to make room", "The HPA scales nodes", "The pod runs on the control plane"], a: 1, why: "Preemption evicts lower-priority victims gracefully." },
        { q: "Quick way to write a DaemonSet manifest?", o: ["kubectl create ds", "Generate a Deployment with --dry-run, change kind, remove replicas/strategy", "kubectl run --ds", "helm"], a: 1, why: "There's no create daemonset generator." }
      ]
    }
  ],
  debrief: "<p>Scheduling questions are mostly reading: the FailedScheduling event tells you what's wrong. Tomorrow: storage.</p>"
});
