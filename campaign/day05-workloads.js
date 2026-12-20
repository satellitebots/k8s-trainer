K8S.add({
  id: "d5", kind: "day", short: "Workloads", title: "Day 5 · Workloads: rollouts, config and autoscaling",
  blurb: "Rolling updates and rollbacks, ConfigMaps and Secrets as env vars and files, probes, and the HorizontalPodAutoscaler.",
  objectives: [
    "Update, pause, roll back and read the history of a Deployment",
    "Wire ConfigMaps and Secrets into pods as env vars and mounted files, and know which ones update live",
    "Add liveness, readiness and startup probes and explain what each failure does",
    "Create an HPA and fix the classic &lt;unknown&gt; target"
  ],
  sections: [
    { ref: "core/workloads", tag: "core", domain: "work", title: "5.1 Workloads, labels and selectors" },
    {
      id: "rollout", title: "5.2 Rolling updates and rollbacks", tag: "core", domain: "work",
      blurb: "How a Deployment swaps ReplicaSets, how fast, and how to get back.",
      learn: `
<p>A Deployment doesn't update pods in place. Changing its pod template creates a <b>new ReplicaSet</b> and scales it up while the old one scales down. Each template change is a numbered <b>revision</b>. A rollback scales an old ReplicaSet back up.</p>
<div class="walk" data-steps='[
 {"hl":["old"],"t":"Revision 1: ReplicaSet <code>shop-6d4c</code> runs 4 pods on nginx:1.27."},
 {"hl":["old","new"],"t":"<code>kubectl set image deploy/shop nginx=nginx:1.28</code> changes the template, so the controller creates ReplicaSet <code>shop-7f9b</code> (revision 2) with 0 replicas."},
 {"hl":["new","surge"],"t":"With <code>maxSurge: 25%</code> (1 pod here) it creates one new pod above the desired count. With <code>maxUnavailable: 25%</code> it may also take one old pod down. Total never drops below 3 ready."},
 {"hl":["new","old"],"t":"As new pods pass their readiness probe, old ones are removed. A new pod that never gets Ready stalls the rollout: the old pods keep serving. That&apos;s why readiness probes matter for safe deploys."},
 {"hl":["old2"],"t":"<code>kubectl rollout undo</code> scales the previous ReplicaSet back up. The old template becomes the newest revision (e.g. 3), so revision numbers only ever go up."}
]'>
<figure><svg viewBox="0 0 760 150">
  <rect data-id="old" class="bx blue" x="20" y="30" width="220" height="60"/><text x="130" y="55" text-anchor="middle" class="t-b">RS shop-6d4c (rev 1)</text><text x="130" y="73" text-anchor="middle" class="t-sm">nginx:1.27 · 4 → 0</text>
  <rect data-id="new" class="bx green" x="290" y="30" width="220" height="60"/><text x="400" y="55" text-anchor="middle" class="t-b">RS shop-7f9b (rev 2)</text><text x="400" y="73" text-anchor="middle" class="t-sm">nginx:1.28 · 0 → 4</text>
  <rect data-id="surge" class="bx yellow" x="560" y="30" width="180" height="60"/><text x="650" y="55" text-anchor="middle" class="t-b">maxSurge / maxUnavailable</text><text x="650" y="73" text-anchor="middle" class="t-sm">the pace of the swap</text>
  <rect data-id="old2" class="bx purple" x="20" y="105" width="490" height="34"/><text x="265" y="127" text-anchor="middle" class="t-sm">rollout undo → RS shop-6d4c scales back up, becomes rev 3</text>
  <path class="ln" d="M240 60 H290 M510 60 H560"/>
</svg></figure></div>
<h3>Commands</h3>
<pre><code>k set image deploy/shop nginx=nginx:1.28          # container name = image name for create deploy
k annotate deploy/shop kubernetes.io/change-cause="upgrade to 1.28"   # shows in history
k rollout status deploy/shop                       # blocks until done or failed
k rollout history deploy/shop
k rollout history deploy/shop --revision=2         # template of that revision
k rollout undo deploy/shop                         # back one
k rollout undo deploy/shop --to-revision=1
k rollout pause deploy/shop; k rollout resume deploy/shop   # batch several edits into one rollout
k rollout restart deploy/shop                      # new pods, same spec (picks up new Secret values)</code></pre>
<table><tr><th>Strategy</th><th>Behavior</th><th>Use when</th></tr>
<tr><td><code>RollingUpdate</code> (default)</td><td>Old and new run side by side during the swap</td><td>Stateless apps that tolerate mixed versions</td></tr>
<tr><td><code>Recreate</code></td><td>All old pods die, then new ones start: downtime</td><td>Apps that can't run two versions at once (schema locks, single-writer)</td></tr></table>
<div class="warn"><b>The <code>--record</code> flag is gone</b>Old guides use <code>kubectl set image ... --record</code>. It's deprecated. Set the <code>kubernetes.io/change-cause</code> annotation instead.</div>`,
      lab: {
        intro: "<p>Deployment <code>shop</code> runs nginx:1.27. Container name is <code>nginx</code>.</p>",
        steps: [
          { task: "Update the container image to nginx:1.28.", answer: "kubectl set image deploy/shop nginx=nginx:1.28",
            accept: ["(kubectl|k) set image (deploy|deployment|deployments)[ /]shop nginx=nginx:1\\.28"], output: "deployment.apps/shop image updated" },
          { task: "Record why: annotate change-cause \"upgrade to 1.28\".", answer: "kubectl annotate deploy/shop kubernetes.io/change-cause=\"upgrade to 1.28\"",
            accept: ["(kubectl|k) annotate (deploy|deployment)[ /]shop kubernetes\\.io/change-cause=['\"]upgrade to 1\\.28['\"]( --overwrite)?"], output: "deployment.apps/shop annotated" },
          { task: "Watch it finish.", answer: "kubectl rollout status deploy/shop", accept: ["(kubectl|k) rollout status (deploy|deployment)[ /]shop"],
            output: "Waiting for deployment \"shop\" rollout to finish: 2 out of 4 new replicas have been updated...\nWaiting for deployment \"shop\" rollout to finish: 1 old replicas are pending termination...\ndeployment \"shop\" successfully rolled out" },
          { task: "Someone pushed nginx:does-not-exist. Show the rollout history to find the last good revision.", answer: "kubectl rollout history deploy/shop", accept: ["(kubectl|k) rollout history (deploy|deployment)[ /]shop"],
            output: "deployment.apps/shop\nREVISION  CHANGE-CAUSE\n1         initial nginx:1.27\n2         upgrade to 1.28\n3         <none>" },
          { task: "Roll back to revision 2.", answer: "kubectl rollout undo deploy/shop --to-revision=2", accept: ["(kubectl|k) rollout undo (deploy|deployment)[ /]shop( --to-revision[ =]2)?"],
            output: "deployment.apps/shop rolled back", note: "Plain 'undo' would also work here since 2 is the previous revision." },
          { task: "Restart all pods without changing the spec (e.g. to pick up a changed Secret).", answer: "kubectl rollout restart deploy/shop", accept: ["(kubectl|k) rollout restart (deploy|deployment)[ /]shop"], output: "deployment.apps/shop restarted" }
        ]
      },
      quiz: [
        { q: "A rollout to a bad image is stuck with 1 new pod in ImagePullBackOff. Are users affected?", o: ["Yes, all pods are down", "Mostly no: old pods keep serving because the rollout stalls until new pods are Ready", "Only if a PodDisruptionBudget exists", "Only if HPA is on"], a: 1, why: "RollingUpdate keeps the old ReplicaSet up to the maxUnavailable limit. With Recreate you'd be down." },
        { q: "You roll back from revision 3 to revision 2. What's the new revision number?", o: ["2", "3", "4", "1"], a: 2, why: "The restored template becomes the newest revision. Numbers only go up." },
        { q: "Replicas 4, maxSurge 25%, maxUnavailable 25%. Max pods at any moment during a rollout?", o: ["4", "5", "6", "8"], a: 1, why: "25% of 4 = 1 surge pod, so 5 max. Minimum available is 3." },
        { q: "Your app can't have two versions running at once. Strategy?", o: ["RollingUpdate with maxSurge 0", "Recreate", "Blue/green only", "StatefulSet"], a: 1, why: "Recreate kills old pods before starting new ones. Expect downtime." },
        { q: "Which shows the pod template of a specific past revision?", o: ["kubectl describe rs", "kubectl rollout history deploy/x --revision=N", "kubectl get deploy -o yaml", "kubectl rollout status"], a: 1, why: "It prints the template stored in that revision's ReplicaSet." }
      ]
    },
    {
      id: "config", title: "5.3 ConfigMaps and Secrets", tag: "core", domain: "work",
      blurb: "Four ways to get configuration into a container, and which ones see updates.",
      learn: `
<table><tr><th>Method</th><th>Pod spec</th><th>Updates live?</th></tr>
<tr><td>One key as env var</td><td><code>env[].valueFrom.configMapKeyRef</code> / <code>secretKeyRef</code></td><td>No, needs a pod restart</td></tr>
<tr><td>All keys as env vars</td><td><code>envFrom[].configMapRef</code> / <code>secretRef</code></td><td>No</td></tr>
<tr><td>Files in a directory</td><td><code>volumes[].configMap</code> / <code>secret</code> + <code>volumeMounts</code></td><td>Yes, within about a minute</td></tr>
<tr><td>One file via <code>subPath</code></td><td>mount with <code>subPath: key</code></td><td>No, subPath mounts never update</td></tr></table>
<pre><code>k create cm shop-cfg --from-literal=THEME=dark --from-file=nginx.conf
k create secret generic shop-db --from-literal=password=Sup3r
k create secret tls shop-tls --cert=tls.crt --key=tls.key
k set env deploy/shop --from=configmap/shop-cfg          # envFrom, imperatively
k set env deploy/shop THEME- </code></pre>
<pre><code>spec:
  containers:
  - name: nginx
    image: nginx
    env:
    - name: THEME
      valueFrom: { configMapKeyRef: { name: shop-cfg, key: THEME } }
    volumeMounts:
    - { name: db, mountPath: /etc/db, readOnly: true }
  volumes:
  - name: db
    secret: { secretName: shop-db, defaultMode: 0400 }</code></pre>
<div class="note"><b>Secrets aren't encrypted by default</b>They're base64 in etcd. <code>k get secret x -o jsonpath='{.data.password}' | base64 -d</code> reads one. Encryption at rest is an API server setting (<code>--encryption-provider-config</code>); RKE2 turns it on by default (<code>rke2 secrets-encrypt status</code>).</div>
<p>A pod referencing a ConfigMap or Secret that doesn't exist sits in <code>CreateContainerConfigError</code>. Mark the reference <code>optional: true</code> if that's acceptable.</p>`,
      lab: {
        intro: "<p>Deployment <code>shop</code>, container <code>nginx</code>.</p>",
        steps: [
          { task: "Create ConfigMap <code>shop-cfg</code> with THEME=dark.", answer: "kubectl create cm shop-cfg --from-literal=THEME=dark",
            accept: ["(kubectl|k) create (cm|configmap) shop-cfg --from-literal[ =]THEME=dark"], output: "configmap/shop-cfg created" },
          { task: "Create generic Secret <code>shop-db</code> with password=Sup3r.", answer: "kubectl create secret generic shop-db --from-literal=password=Sup3r",
            accept: ["(kubectl|k) create secret generic shop-db --from-literal[ =]password=Sup3r"], output: "secret/shop-db created" },
          { task: "Inject every key of shop-cfg into the deployment as env vars with <code>kubectl set env</code>.", answer: "kubectl set env deploy/shop --from=configmap/shop-cfg",
            accept: ["(kubectl|k) set env (deploy|deployment)[ /]shop --from[ =](configmap|cm)/shop-cfg"], output: "deployment.apps/shop env updated" },
          { task: "Decode the password from the Secret to check it.", answer: "kubectl get secret shop-db -o jsonpath='{.data.password}' | base64 -d",
            accept: ["(kubectl|k) get secret shop-db -o jsonpath=['\"]?\\{\\.data\\.password\\}['\"]? \\| base64 (-d|--decode)"], output: "Sup3r" },
          { task: "A pod is in CreateContainerConfigError. Show its events with describe (pod <code>cfg-app</code>).", answer: "kubectl describe pod cfg-app",
            accept: ["(kubectl|k) describe (pod|po|pods)[ /]cfg-app"], output: "...\nEvents:\n  Warning  Failed  4s (x3 over 20s)  kubelet  Error: configmap \"app-settings\" not found" }
        ]
      },
      quiz: [
        { q: "You update a ConfigMap used via <code>envFrom</code>. When does the app see the new value?", o: ["Within a minute", "After the pod restarts", "Never", "Immediately"], a: 1, why: "Env vars are set at container start. Use a volume mount for live updates, or rollout restart." },
        { q: "A ConfigMap mounted with <code>subPath</code> gets updated. Does the file in the pod change?", o: ["Yes", "No, subPath mounts don't receive updates", "Only for Secrets", "Only after 5 minutes"], a: 1, why: "A known limitation; restart the pod." },
        { q: "Pod status <code>CreateContainerConfigError</code> most likely means:", o: ["Image can't be pulled", "A referenced ConfigMap/Secret or key doesn't exist", "OOMKilled", "Probe failing"], a: 1, why: "describe shows which one in the events." },
        { q: "Are Secrets encrypted in etcd on a default kubeadm cluster?", o: ["Yes, AES", "No, only base64-encoded unless encryption at rest is configured", "Yes, by the CNI", "Only in RKE2"], a: 1, why: "kubeadm doesn't enable it by default. RKE2 does." }
      ]
    },
    {
      id: "hpa", title: "5.4 Probes, self-healing and autoscaling", tag: "core", domain: "work",
      blurb: "Liveness, readiness and startup probes; restart policies; the HPA and metrics-server.",
      learn: `
<table><tr><th>Probe</th><th>On failure</th><th>Use it for</th></tr>
<tr><td><b>readiness</b></td><td>Pod removed from Service endpoints; keeps running</td><td>"Don't send me traffic yet / right now"</td></tr>
<tr><td><b>liveness</b></td><td>Container restarted</td><td>Deadlocks the process can't recover from</td></tr>
<tr><td><b>startup</b></td><td>Container restarted; other probes wait until it passes</td><td>Slow-starting apps, so liveness doesn't kill them during boot</td></tr></table>
<pre><code>readinessProbe:
  httpGet: { path: /healthz, port: 8080 }
  initialDelaySeconds: 3
  periodSeconds: 5
livenessProbe:
  tcpSocket: { port: 8080 }
  failureThreshold: 3
startupProbe:
  exec: { command: [cat, /tmp/ready] }
  failureThreshold: 30
  periodSeconds: 2          # up to 60s to start</code></pre>
<h3>HorizontalPodAutoscaler</h3>
<pre><code>k set resources deploy/shop --requests=cpu=50m      # HPA needs requests to compute %
k autoscale deploy/shop --min=3 --max=6 --cpu-percent=60
k get hpa shop                                       # TARGETS 12%/60%
k describe hpa shop                                  # conditions explain anything odd</code></pre>
<p><code>TARGETS &lt;unknown&gt;/60%</code> means one of: metrics-server isn't installed or healthy (<code>k top pods</code> fails), or the containers have no CPU request. RKE2 installs metrics-server by default; kubeadm doesn't.</p>
<p>For memory or custom metrics, write an <code>autoscaling/v2</code> HPA with a <code>metrics:</code> list. Copy it from the docs page "HorizontalPodAutoscaler Walkthrough".</p>`,
      lab: {
        intro: "<p>Deployment <code>shop</code>.</p>",
        steps: [
          { task: "Set a CPU request of 50m on shop's containers.", answer: "kubectl set resources deploy/shop --requests=cpu=50m",
            accept: ["(kubectl|k) set resources (deploy|deployment)[ /]shop --requests[ =]cpu=50m( --limits[ =]\\S+)?"], output: "deployment.apps/shop resource requirements updated" },
          { task: "Autoscale shop between 3 and 6 replicas at 60% CPU.", answer: "kubectl autoscale deploy/shop --min=3 --max=6 --cpu-percent=60",
            accept: ["(kubectl|k) autoscale (deploy|deployment)[ /]shop( --min[ =]3| --max[ =]6| --cpu-percent[ =]60)+"], output: "horizontalpodautoscaler.autoscaling/shop autoscaled" },
          { task: "Check the HPA.", answer: "kubectl get hpa shop", accept: ["(kubectl|k) get (hpa|horizontalpodautoscaler)( shop)?"],
            output: "NAME   REFERENCE         TARGETS        MINPODS   MAXPODS   REPLICAS   AGE\nshop   Deployment/shop   cpu: 4%/60%    3         6         3          40s" },
          { task: "Check that metrics-server works: top pods in the current namespace.", answer: "kubectl top pods", accept: ["(kubectl|k) top (pods|pod|po)( -A)?( --sort-by[ =]\\S+)?"],
            output: "NAME                    CPU(cores)   MEMORY(bytes)\nshop-7f9b8c6d5-2xkqp    1m           3Mi\nshop-7f9b8c6d5-9dlwz    1m           3Mi\nshop-7f9b8c6d5-mmr4t    2m           3Mi" }
        ]
      },
      live: {
        id: "day5-workloads", scope: "ns", timebox: 20,
        intro: "<p>One deployment, everything from today: rollout, bad deploy, rollback, config, secret, probe, HPA.</p>",
        tasks: [
          "Deployment <code>shop</code> (3 × nginx:1.27) exists in <code>cka-d5</code>. Update it to <code>nginx:1.28</code> with change-cause <code>upgrade to nginx:1.28</code>.",
          "Deploy the bad image <code>nginx:does-not-exist</code>, watch it stall, then roll back so shop runs nginx:1.28 again.",
          "ConfigMap <code>shop-cfg</code> (THEME=dark), exposed to the container as env var <code>THEME</code>.",
          "Secret <code>shop-db</code> (password=Sup3r), mounted read-only at <code>/etc/db</code>.",
          "CPU request 50m and a readinessProbe: HTTP GET / on port 80.",
          "HPA <code>shop</code>: min 3, max 6, 60% CPU. End with 3 ready replicas."
        ],
        solution: `<pre><code>k -n cka-d5 set image deploy/shop nginx=nginx:1.28
k -n cka-d5 annotate deploy/shop kubernetes.io/change-cause="upgrade to nginx:1.28" --overwrite
k -n cka-d5 set image deploy/shop nginx=nginx:does-not-exist
k -n cka-d5 rollout undo deploy/shop
k -n cka-d5 create cm shop-cfg --from-literal=THEME=dark
k -n cka-d5 create secret generic shop-db --from-literal=password=Sup3r
k -n cka-d5 set env deploy/shop --from=configmap/shop-cfg
k -n cka-d5 set resources deploy/shop --requests=cpu=50m
k -n cka-d5 edit deploy/shop     # add the secret volume + readOnly mount + readinessProbe
k -n cka-d5 autoscale deploy/shop --min=3 --max=6 --cpu-percent=60</code></pre>`
      },
      quiz: [
        { q: "An app takes 90 seconds to boot and the liveness probe keeps killing it. Best fix?", o: ["Remove the liveness probe", "Add a startupProbe with enough failureThreshold × period to cover boot", "Increase replicas", "Use a readiness probe only"], a: 1, why: "Liveness and readiness don't run until the startup probe succeeds." },
        { q: "HPA shows <code>&lt;unknown&gt;/60%</code>. Two likely causes?", o: ["Wrong image, wrong port", "No metrics-server, or no CPU requests on the containers", "Too many replicas, RBAC", "Network policy, DNS"], a: 1, why: "Check kubectl top pods and the pod spec's resources.requests.cpu." },
        { q: "A pod is Running, 0/1 Ready, and gets no traffic. Which probe is failing?", o: ["liveness", "readiness", "startup only", "none"], a: 1, why: "Readiness controls endpoints. A failing liveness probe would show restarts." },
        { q: "Default restartPolicy for pods created by a Deployment?", o: ["Never", "OnFailure", "Always", "IfNotPresent"], a: 2, why: "Deployments require Always. Jobs use OnFailure or Never." }
      ]
    }
  ],
  debrief: "<p>Workloads are the bread and butter of the exam: fast, mechanical points. Tomorrow: where pods land and how much they're allowed to use.</p>"
});
