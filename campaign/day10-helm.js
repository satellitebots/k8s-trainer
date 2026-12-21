K8S.add({
  id: "d10", kind: "day", short: "Helm, Kustomize, CRDs", title: "Day 10 · Helm, Kustomize, CRDs and operators",
  blurb: "Install and manage cluster components with Helm and Kustomize, and work with custom resources and the operators behind them.",
  objectives: [
    "Install, upgrade, inspect and roll back a Helm release with values",
    "Write a Kustomize overlay with a namespace, name prefix, labels, replicas and image changes",
    "Find, inspect and create custom resources, and explain what an operator does",
    "Know how RKE2 uses HelmChart and HelmChartConfig for its own add-ons"
  ],
  sections: [
    {
      id: "helm", title: "10.1 Helm", tag: "core", domain: "arch",
      blurb: "Charts, releases, values and revisions. The commands the exam expects.",
      learn: `
<p>A <b>chart</b> is a package of templated manifests. A <b>release</b> is one install of a chart in a namespace. Each install, upgrade or rollback is a numbered <b>revision</b>, stored as a Secret in the release's namespace.</p>
<pre><code>helm repo add bitnami https://charts.bitnami.com/bitnami && helm repo update
helm search repo nginx --versions | head
helm show values bitnami/nginx &gt; values.yaml           # see what you can set
helm install web bitnami/nginx -n web --create-namespace --set replicaCount=2 --set service.type=NodePort
helm install web ./mychart -n web -f values.yaml        # local chart dir or .tgz
helm list -A                                            # releases everywhere
helm get values web -n web                              # what you set
helm get values web -n web -a                           # everything, defaults included
helm upgrade web bitnami/nginx -n web --reuse-values --set image.tag=1.28
helm history web -n web
helm rollback web 1 -n web
helm template web bitnami/nginx -f values.yaml | less   # render without installing
helm uninstall web -n web</code></pre>
<div class="warn"><b>--reuse-values vs --reset-values</b>A plain <code>helm upgrade --set x=y</code> resets everything else you set at install back to the chart defaults. Pass <code>--reuse-values</code> (or <code>-f</code> the same values file again) to keep earlier settings. On the exam, check with <code>helm get values</code> afterward.</div>
<h3>Helm on RKE2</h3>
<p>RKE2 installs its own add-ons (Cilium, CoreDNS, ingress-nginx, metrics-server) as <code>HelmChart</code> objects from <code>/var/lib/rancher/rke2/server/manifests/</code>, run by a built-in helm controller. To change their values, create a <code>HelmChartConfig</code> with the same name in kube-system:</p>
<pre><code>apiVersion: helm.cattle.io/v1
kind: HelmChartConfig
metadata: { name: rke2-cilium, namespace: kube-system }
spec:
  valuesContent: |-
    kubeProxyReplacement: true
    hubble: { enabled: true, relay: { enabled: true } }</code></pre>
<p>These releases don't show up the same way in <code>helm list</code> run as you. Manage them through HelmChartConfig, not <code>helm upgrade</code>.</p>`,
      lab: {
        intro: "<p>Repo <code>bitnami</code> is added. Namespace <code>web</code>.</p>",
        steps: [
          { task: "Install release <code>web</code> from bitnami/nginx into namespace web (create it) with replicaCount=2.", answer: "helm install web bitnami/nginx -n web --create-namespace --set replicaCount=2",
            accept: ["helm install web bitnami/nginx( -n web| --namespace[ =]web| --create-namespace| --set replicaCount=2)+"], output: "NAME: web\nLAST DEPLOYED: Mon Dec 21 00:20:11 2026\nNAMESPACE: web\nSTATUS: deployed\nREVISION: 1" },
          { task: "Show the values you set on it.", answer: "helm get values web -n web", accept: ["helm get values web( -n web| --namespace[ =]web)( -a| --all)?( -o \\S+)?"], output: "USER-SUPPLIED VALUES:\nreplicaCount: 2" },
          { task: "Upgrade it to image.tag=1.28 while keeping the earlier values.", answer: "helm upgrade web bitnami/nginx -n web --reuse-values --set image.tag=1.28",
            accept: ["helm upgrade web bitnami/nginx( -n web| --namespace[ =]web| --reuse-values| --set image\\.tag=1\\.28)+"],
            wrong: [["helm upgrade(?!.*reuse-values)", "That upgrade would reset replicaCount to the chart default. Keep earlier values with --reuse-values."]],
            output: "Release \"web\" has been upgraded. Happy Helming!\nREVISION: 2" },
          { task: "Show the release history.", answer: "helm history web -n web", accept: ["helm history web( -n web| --namespace[ =]web)"],
            output: "REVISION  UPDATED                   STATUS      CHART         APP VERSION  DESCRIPTION\n1         Mon Dec 21 00:20:11 2026  superseded  nginx-21.1.3  1.29.3       Install complete\n2         Mon Dec 21 00:22:40 2026  deployed    nginx-21.1.3  1.29.3       Upgrade complete" },
          { task: "Roll back to revision 1.", answer: "helm rollback web 1 -n web", accept: ["helm rollback web 1( -n web| --namespace[ =]web)"], output: "Rollback was a success! Happy Helming!" },
          { task: "List releases in all namespaces.", answer: "helm list -A", accept: ["helm (list|ls) (-A|--all-namespaces)"],
            output: "NAME   NAMESPACE   REVISION   UPDATED                   STATUS     CHART         APP VERSION\nweb    web         3          Mon Dec 21 00:23:05 2026  deployed   nginx-21.1.3  1.29.3" }
        ]
      },
      quiz: [
        { q: "After <code>helm upgrade web chart --set image.tag=1.28</code> (no other flags), replicaCount you set at install is:", o: ["Kept", "Reset to the chart default", "Doubled", "An error"], a: 1, why: "Without --reuse-values or -f, earlier --set values are not carried over." },
        { q: "You roll back from revision 3 to revision 1. New revision number?", o: ["1", "3", "4", "2"], a: 2, why: "Like Deployments, a rollback is a new revision." },
        { q: "Where does Helm 3 store release state?", o: ["Tiller", "Secrets in the release's namespace", "etcd directly", "~/.helm"], a: 1, why: "Secrets named sh.helm.release.v1.<name>.v<rev>." },
        { q: "On RKE2, how do you change values for the bundled Cilium?", o: ["helm upgrade rke2-cilium", "A HelmChartConfig named rke2-cilium in kube-system", "Edit the DaemonSet", "rke2 config set"], a: 1, why: "The RKE2 helm controller merges valuesContent into the bundled chart." }
      ]
    },
    {
      id: "kustomize", title: "10.2 Kustomize", tag: "core", domain: "arch",
      blurb: "Plain YAML plus overlays. Built into kubectl.",
      learn: `
<p>Kustomize layers changes over plain YAML without templates. A <b>base</b> holds the common manifests; an <b>overlay</b> points at the base and changes things for one environment.</p>
<pre><code>kust/
  base/
    kustomization.yaml     # resources: [deploy.yaml, svc.yaml]
    deploy.yaml
    svc.yaml
  prod/
    kustomization.yaml</code></pre>
<pre><code># prod/kustomization.yaml
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
resources: [../base]
namespace: prod
namePrefix: prod-
labels:
- pairs: { env: prod }
  includeSelectors: false
replicas:
- { name: api, count: 3 }
images:
- { name: nginx, newTag: "1.28" }
patches:
- path: memory.yaml          # strategic-merge patch, or inline with target:
configMapGenerator:
- { name: api-cfg, literals: [MODE=prod] }   # hashed name; references are rewritten</code></pre>
<pre><code>kubectl kustomize kust/prod | less     # render
kubectl apply -k kust/prod             # apply
kubectl delete -k kust/prod</code></pre>
<p><code>commonLabels</code> still works but also changes selectors, which breaks existing Deployments if you add it later. The newer <code>labels</code> field with <code>includeSelectors: false</code> avoids that.</p>`,
      lab: {
        intro: "<p>Base in <code>kust/base</code> (deployment and service named api). Overlay in <code>kust/prod</code>.</p>",
        steps: [
          { task: "Render the prod overlay to check it.", answer: "kubectl kustomize kust/prod", accept: ["(kubectl|k) kustomize kust/prod/?( \\| \\S+.*)?", "kustomize build kust/prod/?( \\| \\S+.*)?"],
            output: "apiVersion: v1\nkind: Service\nmetadata:\n  labels:\n    env: prod\n  name: prod-api\n  namespace: prod\n...\napiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: prod-api\n  namespace: prod\nspec:\n  replicas: 3" },
          { task: "Apply it.", answer: "kubectl apply -k kust/prod", accept: ["(kubectl|k) apply -k kust/prod/?"], output: "service/prod-api created\ndeployment.apps/prod-api created" },
          { task: "Check the result in namespace prod.", answer: "kubectl -n prod get deploy,svc", accept: ["(kubectl|k) (-n prod |--namespace[ =]prod )?get (deploy,svc|svc,deploy|all|deploy|deployments)( -n prod| --namespace[ =]prod)?"],
            output: "NAME                       READY   UP-TO-DATE   AVAILABLE\ndeployment.apps/prod-api   3/3     3            3\n\nNAME               TYPE        CLUSTER-IP     PORT(S)\nservice/prod-api   ClusterIP   10.43.18.201   80/TCP" }
        ]
      },
      quiz: [
        { q: "Overlay has <code>namePrefix: prod-</code>. The base Deployment is api. The applied name is:", o: ["api", "prod-api", "api-prod", "prod/api"], a: 1, why: "References (e.g. a Service's name used elsewhere) are updated too." },
        { q: "Command to apply a kustomization directory?", o: ["kubectl apply -f dir", "kubectl apply -k dir", "kubectl kustomize apply", "helm install"], a: 1, why: "-k runs kustomize first. kubectl kustomize dir only renders." },
        { q: "Why prefer <code>labels</code> with includeSelectors: false over <code>commonLabels</code> on an existing app?", o: ["Faster", "commonLabels also changes selectors, which are immutable on Deployments", "commonLabels is removed", "No difference"], a: 1, why: "Changing a Deployment's selector fails on apply." }
      ]
    },
    {
      id: "crd", title: "10.3 CRDs and operators", tag: "core", domain: "arch",
      blurb: "Extending the API with new resource types, and the controllers that act on them.",
      learn: `
<p>A <b>CustomResourceDefinition</b> adds a new resource type to the API server: a group, a kind, names and a schema. Once it's applied, <code>kubectl get &lt;kind&gt;</code> works like for any built-in. On its own a CRD only stores data. An <b>operator</b> is a controller (usually a Deployment) that watches those custom resources and makes reality match: cert-manager issues certificates for <code>Certificate</code> objects, the Cilium operator manages <code>CiliumNode</code> IPAM, and so on.</p>
<pre><code>k get crd | grep -i cilium
k api-resources --api-group=cilium.io                 # kinds, short names, namespaced?
k explain ciliumnetworkpolicies.spec | head -30
k get crd backups.cka.example.com -o jsonpath='{.spec.names}'
k get backups -A                                       # or the short name: k get bk -A</code></pre>
<h3>A minimal custom resource</h3>
<pre><code>apiVersion: cka.example.com/v1
kind: Backup
metadata: { name: nightly, namespace: cka-d10 }
spec:
  schedule: "0 2 * * *"
  target: db</code></pre>
<p>Exam-style tasks: install an operator from a manifest or chart, list the CRDs it added, create a custom resource from the docs, or answer a question about a CRD's fields with <code>kubectl explain</code>.</p>`,
      lab: {
        intro: "<p>cert-manager is installed.</p>",
        steps: [
          { task: "List the CRDs that cert-manager added (grep cert-manager in the CRD list).", answer: "kubectl get crd | grep cert-manager", accept: ["(kubectl|k) get (crd|crds|customresourcedefinitions)( -o name)? \\| grep( -i)? cert-manager"],
            output: "certificaterequests.cert-manager.io   2026-12-20T18:02:11Z\ncertificates.cert-manager.io          2026-12-20T18:02:11Z\nchallenges.acme.cert-manager.io       2026-12-20T18:02:11Z\nclusterissuers.cert-manager.io        2026-12-20T18:02:11Z\nissuers.cert-manager.io               2026-12-20T18:02:11Z\norders.acme.cert-manager.io           2026-12-20T18:02:11Z" },
          { task: "Show the kinds and short names in API group cert-manager.io.", answer: "kubectl api-resources --api-group=cert-manager.io", accept: ["(kubectl|k) api-resources --api-group[ =]cert-manager\\.io"],
            output: "NAME                  SHORTNAMES   APIVERSION           NAMESPACED   KIND\ncertificaterequests   cr,crs       cert-manager.io/v1   true         CertificateRequest\ncertificates          cert,certs   cert-manager.io/v1   true         Certificate\nclusterissuers                     cert-manager.io/v1   false        ClusterIssuer\nissuers                            cert-manager.io/v1   true         Issuer" },
          { task: "Document the <code>spec</code> fields of Certificate with explain.", answer: "kubectl explain certificate.spec", accept: ["(kubectl|k) explain (certificate|certificates|cert)\\.spec( --recursive)?"],
            output: "GROUP:      cert-manager.io\nKIND:       Certificate\nVERSION:    v1\n\nFIELD: spec <Object>\n...\n  dnsNames\t<[]string>\n  issuerRef\t<Object> -required-\n  secretName\t<string> -required-" },
          { task: "List Certificates in all namespaces using the short name.", answer: "kubectl get cert -A", accept: ["(kubectl|k) get (cert|certs|certificates|certificate) (-A|--all-namespaces)"],
            output: "NAMESPACE   NAME       READY   SECRET     AGE\nshop        shop-tls   True    shop-tls   3d" }
        ]
      },
      live: {
        id: "day10-helm", scope: "ns", timebox: 20,
        intro: "<p>Needs <code>helm</code> on the machine you run it from. Setup builds a local chart with <code>helm create</code>, so no chart repo or internet access is needed (the image still has to be pullable; set <code>CKA_IMG</code> for a private registry).</p>",
        tasks: [
          "Install release <code>web</code> from the local chart <code>~/cka-lab/day10/webchart</code> into <code>cka-d10</code> with replicaCount=2 and service.type=NodePort.",
          "Upgrade <code>web</code> with image.tag=1.28, keeping the other values.",
          "Roll <code>web</code> back to revision 1.",
          "Write a Kustomize overlay at <code>~/cka-lab/day10/kust/prod</code> using <code>../base</code>: namespace <code>cka-d10k</code>, namePrefix <code>prod-</code>, 3 replicas, label <code>env=prod</code>. Apply it with <code>kubectl apply -k</code>.",
          "Create a <code>Backup</code> named <code>nightly</code> in cka-d10 with schedule <code>0 2 * * *</code> and target <code>db</code>.",
          "Write the Backup CRD's short name to <code>~/cka-answers/d10-short.txt</code>."
        ],
        solution: `<pre><code>cd ~/cka-lab/day10
helm install web ./webchart -n cka-d10 --set replicaCount=2 --set service.type=NodePort
helm upgrade web ./webchart -n cka-d10 --reuse-values --set image.tag=1.28
helm rollback web 1 -n cka-d10
cat &gt; kust/prod/kustomization.yaml &lt;&lt;EOF
resources: [../base]
namespace: cka-d10k
namePrefix: prod-
labels: [{ pairs: { env: prod } }]
replicas: [{ name: api, count: 3 }]
EOF
k apply -k kust/prod
k api-resources --api-group=cka.example.com          # SHORTNAMES column
echo bk &gt; ~/cka-answers/d10-short.txt</code></pre>`
      },
      quiz: [
        { q: "You apply a CRD but nothing happens when you create its custom resources. Why?", o: ["CRD broken", "A CRD only stores objects; you need the operator/controller that acts on them", "RBAC", "Wrong namespace"], a: 1, why: "The controller is a separate deployment." },
        { q: "Fastest way to find a custom resource's short name and whether it's namespaced?", o: ["kubectl describe crd", "kubectl api-resources --api-group=<group>", "kubectl get all", "helm list"], a: 1, why: "Columns: NAME, SHORTNAMES, APIVERSION, NAMESPACED, KIND." },
        { q: "Which is an operator?", o: ["A CRD", "The controller that reconciles a CRD's resources (e.g. cert-manager)", "A Helm chart", "A namespace"], a: 1, why: "Operator = custom resources + a controller with domain logic." }
      ]
    }
  ],
  debrief: "<p>Helm and Kustomize are new to the exam since 2025 and are mostly a handful of commands. Tomorrow: troubleshooting, the biggest domain.</p>"
});
