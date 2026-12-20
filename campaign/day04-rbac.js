K8S.add({
  id: "d4", kind: "day", short: "RBAC & access", title: "Day 4 · RBAC, users, service accounts and kubeconfig",
  blurb: "Who can do what. Roles and bindings, testing permissions with auth can-i, creating a user through the CSR API, kubeconfig contexts, and service account tokens.",
  objectives: [
    "Write Roles, ClusterRoles and bindings imperatively and test them with <code>kubectl auth can-i --as</code>",
    "Create a user certificate through the CertificateSigningRequest API and build a kubeconfig for it",
    "Switch and edit kubeconfig contexts without breaking your own access",
    "Give a pod a service account with exactly the permissions it needs"
  ],
  sections: [
    {
      id: "rbac", title: "4.1 Roles, ClusterRoles and bindings", tag: "core", domain: "arch",
      blurb: "The four RBAC objects, how they combine, and the auth can-i habit.",
      learn: `
<p>RBAC is allow-only. A subject (user, group or service account) gets permissions from the roles bound to it, and anything not granted is denied.</p>
<table><tr><th></th><th>Namespaced</th><th>Cluster-wide</th></tr>
<tr><td>What you can do</td><td><b>Role</b>: verbs on resources in one namespace</td><td><b>ClusterRole</b>: verbs on resources everywhere, or on cluster-scoped things (nodes, PVs, namespaces)</td></tr>
<tr><td>Who gets it</td><td><b>RoleBinding</b>: grants a Role <i>or a ClusterRole</i> in one namespace</td><td><b>ClusterRoleBinding</b>: grants a ClusterRole in every namespace</td></tr></table>
<div class="tip"><b>The useful combination</b>A RoleBinding that points at a ClusterRole grants that ClusterRole's rules only in the binding's namespace. That's how you reuse built-in roles like <code>view</code>, <code>edit</code> and <code>admin</code> per namespace.</div>
<h3>Imperative, every time</h3>
<pre><code>k -n dev create sa deployer
k -n dev create role deploy-mgr --verb=get,list,watch,create,update,patch,delete --resource=deployments
k -n dev create rolebinding deploy-mgr --role=deploy-mgr --serviceaccount=dev:deployer
k create clusterrole node-reader --verb=get,list --resource=nodes
k create clusterrolebinding deployer-nodes --clusterrole=node-reader --serviceaccount=dev:deployer
# user and group subjects
k -n dev create rolebinding jane-view --clusterrole=view --user=jane
k create clusterrolebinding ops-admin --clusterrole=cluster-admin --group=ops</code></pre>
<h3>Test, don't guess</h3>
<pre><code>k auth can-i create deployments -n dev --as=system:serviceaccount:dev:deployer   # yes
k auth can-i delete pods -n dev --as=system:serviceaccount:dev:deployer          # no
k auth can-i --list -n dev --as=jane
k auth can-i get nodes --as=system:serviceaccount:dev:deployer</code></pre>
<p>Subresources are separate resources: <code>pods/log</code>, <code>pods/exec</code>, <code>deployments/scale</code>. Granting <code>pods</code> doesn't grant <code>pods/exec</code>.</p>`,
      lab: {
        intro: "<p>Set up a deployer service account in namespace <code>dev</code>.</p>",
        steps: [
          { task: "Create service account <code>deployer</code> in <code>dev</code>.", answer: "kubectl -n dev create sa deployer",
            accept: ["(kubectl|k) (-n dev |--namespace[ =]dev )?create (sa|serviceaccount) deployer( -n dev| --namespace[ =]dev)?"], output: "serviceaccount/deployer created" },
          { task: "Create role <code>deploy-mgr</code> in dev with verbs get,list,create,update,delete on deployments.", answer: "kubectl -n dev create role deploy-mgr --verb=get,list,create,update,delete --resource=deployments",
            accept: ["(kubectl|k) (-n dev |--namespace[ =]dev )?create role deploy-mgr( --verb[ =]\\S+| --resource[ =](deployments|deploy|deployments\\.apps)| -n dev| --namespace[ =]dev)+"], output: "role.rbac.authorization.k8s.io/deploy-mgr created" },
          { task: "Bind it to the service account with rolebinding <code>deploy-mgr</code>.", answer: "kubectl -n dev create rolebinding deploy-mgr --role=deploy-mgr --serviceaccount=dev:deployer",
            accept: ["(kubectl|k) (-n dev |--namespace[ =]dev )?create rolebinding deploy-mgr( --role[ =]deploy-mgr| --serviceaccount[ =]dev:deployer| -n dev| --namespace[ =]dev)+"], output: "rolebinding.rbac.authorization.k8s.io/deploy-mgr created" },
          { task: "Check whether that service account can create deployments in dev.", answer: "kubectl auth can-i create deployments -n dev --as=system:serviceaccount:dev:deployer",
            accept: ["(kubectl|k) auth can-i create (deployments|deploy|deployments\\.apps)( -n dev| --namespace[ =]dev| --as[ =]system:serviceaccount:dev:deployer)+"], output: "yes" },
          { task: "And whether it can delete pods in dev.", answer: "kubectl auth can-i delete pods -n dev --as=system:serviceaccount:dev:deployer",
            accept: ["(kubectl|k) auth can-i delete (pods|pod|po)( -n dev| --namespace[ =]dev| --as[ =]system:serviceaccount:dev:deployer)+"], output: "no" },
          { task: "Grant user <code>jane</code> the built-in <code>view</code> ClusterRole only in dev (rolebinding <code>jane-view</code>).", answer: "kubectl -n dev create rolebinding jane-view --clusterrole=view --user=jane",
            accept: ["(kubectl|k) (-n dev |--namespace[ =]dev )?create rolebinding jane-view( --clusterrole[ =]view| --user[ =]jane| -n dev| --namespace[ =]dev)+"], output: "rolebinding.rbac.authorization.k8s.io/jane-view created" }
        ]
      },
      live: {
        id: "day4-rbac", scope: "ns", timebox: 10,
        intro: "<p>Exam-style RBAC on your cluster. The grader tests permissions with <code>auth can-i</code>, so it checks behavior, not how you wrote it.</p>",
        tasks: [
          "In <code>cka-d4</code>, create service account <code>deployer</code>.",
          "Allow it to get, list, watch, create, update, patch and delete <b>deployments</b> in <code>cka-d4</code>, and to get and list <b>pods</b> and <b>pods/log</b>. Nothing else in the namespace.",
          "Allow it to get and list <b>nodes</b> cluster-wide using a ClusterRole named <code>cka-node-reader</code>.",
          "It must NOT be able to delete pods, read secrets, or create deployments in any other namespace."
        ],
        solution: `<pre><code>k -n cka-d4 create sa deployer
k -n cka-d4 create role deployer --verb=get,list,watch,create,update,patch,delete --resource=deployments
k -n cka-d4 create role pod-reader --verb=get,list --resource=pods,pods/log
k -n cka-d4 create rolebinding deployer --role=deployer --serviceaccount=cka-d4:deployer
k -n cka-d4 create rolebinding pod-reader --role=pod-reader --serviceaccount=cka-d4:deployer
k create clusterrole cka-node-reader --verb=get,list --resource=nodes
k create clusterrolebinding cka-node-reader --clusterrole=cka-node-reader --serviceaccount=cka-d4:deployer</code></pre>`
      },
      quiz: [
        { q: "You bind ClusterRole <code>edit</code> with a <b>RoleBinding</b> in namespace dev. Where does it apply?", o: ["All namespaces", "Only dev", "Nowhere; invalid", "Only cluster-scoped resources"], a: 1, why: "A RoleBinding always scopes permissions to its own namespace, whatever role it points at." },
        { q: "Granting <code>get</code> on <code>pods</code>: can the subject run <code>kubectl logs</code>?", o: ["Yes", "No, logs need get on pods/log", "Only with exec", "Only cluster-admins"], a: 1, why: "Subresources are separate. Same for pods/exec and deployments/scale." },
        { q: "How do you refer to service account <code>sa1</code> in namespace <code>ops</code> with --as?", o: ["--as=sa1", "--as=ops/sa1", "--as=system:serviceaccount:ops:sa1", "--as=serviceaccount:sa1"], a: 2, why: "That's the full username the API server sees for a service account." },
        { q: "Which needs a ClusterRole (a Role won't work)?", o: ["Reading pods in one namespace", "Listing nodes", "Creating configmaps", "Reading secrets in one namespace"], a: 1, why: "Nodes are cluster-scoped, as are PVs, namespaces and StorageClasses." },
        { q: "Can RBAC deny an action that another binding allows?", o: ["Yes, with a deny rule", "No; RBAC is additive allow-only", "Only for ClusterRoles", "Only for users"], a: 1, why: "Remove the binding instead. Admission policies can deny, but RBAC can't." }
      ]
    },
    {
      id: "users", title: "4.2 Users, certificates and kubeconfig", tag: "hard", domain: "arch",
      blurb: "Kubernetes has no user objects. A user is a name in a client certificate. Make one through the CSR API and wire up a kubeconfig.",
      learn: `
<p>Kubernetes doesn't store users. With certificate auth, the <b>CN</b> of a client certificate signed by the cluster CA is the username and each <b>O</b> is a group. In production you'd usually use OIDC instead, but the exam tests the certificate flow.</p>
<h3>The CSR flow (docs page: "Certificates and Certificate Signing Requests", section "Normal user")</h3>
<pre><code>openssl genrsa -out jane.key 2048
openssl req -new -key jane.key -out jane.csr -subj "/CN=jane/O=dev-team"
cat &lt;&lt;EOF | k apply -f -
apiVersion: certificates.k8s.io/v1
kind: CertificateSigningRequest
metadata: { name: jane }
spec:
  request: $(base64 -w0 &lt; jane.csr)
  signerName: kubernetes.io/kube-apiserver-client
  expirationSeconds: 86400
  usages: [client auth]
EOF
k certificate approve jane
k get csr jane -o jsonpath='{.status.certificate}' | base64 -d &gt; jane.crt</code></pre>
<h3>kubeconfig</h3>
<pre><code>k config set-credentials jane --client-key=jane.key --client-certificate=jane.crt --embed-certs=true
k config set-context jane@lab --cluster=$(k config view --minify -o jsonpath='{.clusters[0].name}') --user=jane --namespace=dev
k config use-context jane@lab          # test it...
k config use-context &lt;your-admin-context&gt;  # ...and switch back!
k config get-contexts</code></pre>
<p>To write a standalone kubeconfig file instead of editing yours, add <code>--kubeconfig=jane.kubeconfig</code> to each <code>k config</code> command. Copy the cluster entry in first with <code>set-cluster</code>.</p>
<h3>Cluster certificates</h3>
<div class="vs"><div><h4>kubeadm</h4><pre><code>kubeadm certs check-expiration
kubeadm certs renew all     # then restart control plane pods
# certs live in /etc/kubernetes/pki</code></pre></div>
<div><h4>RKE2</h4><pre><code># certs in /var/lib/rancher/rke2/server/tls
# auto-renewed on restart if within 90 days of expiry
rke2 certificate rotate     # with rke2-server stopped
rke2 certificate check      # newer releases</code></pre></div></div>`,
      lab: {
        intro: "<p>Create user <code>jane</code> in group <code>dev-team</code>.</p>",
        steps: [
          { task: "Generate a 2048-bit private key <code>jane.key</code>.", answer: "openssl genrsa -out jane.key 2048", accept: ["openssl genrsa -out jane\\.key( 2048)?", "openssl genrsa 2048 -out jane\\.key"], output: "" },
          { task: "Create a CSR <code>jane.csr</code> with CN=jane and O=dev-team.", answer: "openssl req -new -key jane.key -out jane.csr -subj \"/CN=jane/O=dev-team\"",
            accept: ["openssl req -new( -key jane\\.key| -out jane\\.csr| -subj ['\"]/CN=jane/O=dev-team['\"])+"], output: "" },
          { task: "(You applied the CertificateSigningRequest object named jane.) Approve it.", answer: "kubectl certificate approve jane", accept: ["(kubectl|k) certificate approve jane"], output: "certificatesigningrequest.certificates.k8s.io/jane approved" },
          { task: "Extract the issued cert into <code>jane.crt</code>.", answer: "kubectl get csr jane -o jsonpath='{.status.certificate}' | base64 -d > jane.crt",
            accept: ["(kubectl|k) get csr jane -o jsonpath=['\"]?\\{\\.status\\.certificate\\}['\"]? \\| base64 (-d|--decode) > jane\\.crt"], output: "" },
          { task: "Add jane's credentials to your kubeconfig, embedding the certs.", answer: "kubectl config set-credentials jane --client-key=jane.key --client-certificate=jane.crt --embed-certs=true",
            accept: ["(kubectl|k) config set-credentials jane( --client-key[ =]jane\\.key| --client-certificate[ =]jane\\.crt| --embed-certs(=true)?)+"], output: "User \"jane\" set." },
          { task: "Test as jane without switching context: can jane list pods in dev? (<code>--as=jane</code>)", answer: "kubectl auth can-i list pods -n dev --as=jane",
            accept: ["(kubectl|k) auth can-i list (pods|pod|po)( -n dev| --namespace[ =]dev| --as[ =]jane)+"], output: "yes" }
        ]
      },
      live: {
        id: "day4-user", scope: "ns", timebox: 15,
        intro: "<p>Create a real user on your cluster through the CSR API and give it a standalone kubeconfig. Run on a machine with <code>openssl</code>.</p>",
        tasks: [
          "Create a key and CSR for user <code>cka-jane</code> in group <code>cka-devs</code>, submit a CertificateSigningRequest named <code>cka-jane</code> (signer <code>kubernetes.io/kube-apiserver-client</code>), and approve it.",
          "Build a standalone kubeconfig at <code>~/cka-answers/jane.kubeconfig</code> with the cluster, the user (certs embedded) and a context that defaults to namespace <code>cka-d4u</code>. Make it the current context in that file.",
          "Give <b>group</b> <code>cka-devs</code> the built-in <code>edit</code> ClusterRole in <code>cka-d4u</code> only.",
          "Check: with that kubeconfig, jane can create a deployment in cka-d4u but can't list nodes."
        ],
        solution: `<pre><code>openssl genrsa -out jane.key 2048
openssl req -new -key jane.key -out jane.csr -subj "/CN=cka-jane/O=cka-devs"
cat &lt;&lt;EOF | k apply -f -
apiVersion: certificates.k8s.io/v1
kind: CertificateSigningRequest
metadata: { name: cka-jane }
spec: { request: $(base64 -w0 &lt; jane.csr), signerName: kubernetes.io/kube-apiserver-client, usages: [client auth] }
EOF
k certificate approve cka-jane
k get csr cka-jane -o jsonpath='{.status.certificate}' | base64 -d &gt; jane.crt
F=~/cka-answers/jane.kubeconfig
CL=$(k config view --minify -o jsonpath='{.clusters[0].name}')
k config view --minify --raw -o jsonpath='{.clusters[0].cluster.certificate-authority-data}' | base64 -d &gt; ca.crt
k config --kubeconfig=$F set-cluster $CL --server=$(k config view --minify -o jsonpath='{.clusters[0].cluster.server}') --certificate-authority=ca.crt --embed-certs
k config --kubeconfig=$F set-credentials cka-jane --client-key=jane.key --client-certificate=jane.crt --embed-certs
k config --kubeconfig=$F set-context jane --cluster=$CL --user=cka-jane --namespace=cka-d4u
k config --kubeconfig=$F use-context jane
k -n cka-d4u create rolebinding cka-devs-edit --clusterrole=edit --group=cka-devs</code></pre>`
      },
      quiz: [
        { q: "Where does Kubernetes get a certificate user's username and groups?", o: ["A User object", "CN = username, O fields = groups, in the client cert", "The kubeconfig context name", "etcd"], a: 1, why: "No user objects exist. The cert is the identity." },
        { q: "Which signerName issues client certs for API server auth?", o: ["kubernetes.io/kubelet-serving", "kubernetes.io/kube-apiserver-client", "kubernetes.io/legacy-unknown", "cluster-ca"], a: 1, why: "kubelet-serving is for kubelet serving certs. Normal users use kube-apiserver-client." },
        { q: "You switched to jane's context to test and now kubectl says forbidden for everything. Fix?", o: ["Recreate the cluster", "kubectl config use-context back to your admin context", "Delete jane", "Restart API server"], a: 1, why: "Always know your admin context name before switching (kubectl config get-contexts)." },
        { q: "kubeadm command to see when cluster certs expire?", o: ["kubeadm certs check-expiration", "openssl expiry", "kubectl get certs", "kubeadm token list"], a: 0, why: "kubeadm certs renew all renews them; then restart the static pods." }
      ]
    },
    {
      id: "sa", title: "4.3 Service accounts and tokens", tag: "core", domain: "arch",
      blurb: "Identity for pods: which account a pod runs as, how its token is mounted, and when to turn that off.",
      learn: `
<ul>
<li>Every namespace gets a <code>default</code> service account. Pods without <code>serviceAccountName</code> use it.</li>
<li>Since 1.24 tokens are short-lived and <b>projected</b> into the pod at <code>/var/run/secrets/kubernetes.io/serviceaccount/token</code>, rotated by the kubelet. No long-lived Secret is created automatically.</li>
<li><code>kubectl create token &lt;sa&gt;</code> mints a token on demand, for testing or for an external system.</li>
<li><code>automountServiceAccountToken: false</code> on the pod or the SA stops the token being mounted. Use it for pods that never call the API.</li></ul>
<pre><code>k -n dev create sa reporter
k -n dev set serviceaccount deploy/report reporter   # or set spec.template.spec.serviceAccountName
k -n dev create token reporter --duration=1h
k -n dev get pod report-xyz -o jsonpath='{.spec.serviceAccountName}'</code></pre>
<div class="note"><b>serviceAccountName is immutable on a pod</b>Changing it on a bare pod means delete and recreate. On a Deployment, editing the template rolls new pods.</div>`,
      lab: {
        intro: "<p>Namespace <code>dev</code>.</p>",
        steps: [
          { task: "Create service account <code>reporter</code>.", answer: "kubectl -n dev create sa reporter", accept: ["(kubectl|k) (-n dev |--namespace[ =]dev )?create (sa|serviceaccount) reporter( -n dev| --namespace[ =]dev)?"], output: "serviceaccount/reporter created" },
          { task: "Make deployment <code>report</code> use it with <code>kubectl set serviceaccount</code>.", answer: "kubectl -n dev set serviceaccount deploy/report reporter",
            accept: ["(kubectl|k) (-n dev |--namespace[ =]dev )?set (serviceaccount|sa) (deploy|deployment|deployments)[ /]report reporter( -n dev| --namespace[ =]dev)?"], output: "deployment.apps/report serviceaccount updated" },
          { task: "Mint a 1-hour token for it.", answer: "kubectl -n dev create token reporter --duration=1h",
            accept: ["(kubectl|k) (-n dev |--namespace[ =]dev )?create token reporter( --duration[ =]1h| -n dev| --namespace[ =]dev)*"], output: "eyJhbGciOiJSUzI1NiIsImtpZCI6Ik..." }
        ]
      },
      quiz: [
        { q: "A pod spec has no serviceAccountName. Which account does it run as?", o: ["None", "default in its namespace", "kube-system:default", "cluster-admin"], a: 1, why: "Every namespace's default SA, with whatever RBAC is bound to it (usually nothing)." },
        { q: "Best practice for a pod that never talks to the Kubernetes API?", o: ["Use cluster-admin", "automountServiceAccountToken: false", "Delete the default SA", "Use hostNetwork"], a: 1, why: "No token in the pod means nothing to steal." },
        { q: "Since Kubernetes 1.24, creating a service account automatically creates:", o: ["A long-lived token Secret", "Nothing extra; pods get projected, expiring tokens", "A ClusterRoleBinding", "A kubeconfig"], a: 1, why: "Use kubectl create token for on-demand tokens." }
      ]
    },
    {
      id: "psa", title: "4.4 Pod Security Admission (RKE2 CIS profile)", tag: "optional",
      blurb: "Not a CKA objective, but RKE2's CIS profile turns it on cluster-wide, so you'll hit it on your clusters.",
      learn: `
<p>Pod Security Admission enforces one of three Pod Security Standards per namespace through labels:</p>
<table><tr><th>Level</th><th>Allows</th></tr><tr><td>privileged</td><td>Anything</td></tr><tr><td>baseline</td><td>Blocks hostNetwork, hostPID, privileged containers, most hostPath</td></tr><tr><td>restricted</td><td>Also requires runAsNonRoot, dropping all capabilities, seccomp RuntimeDefault, no privilege escalation</td></tr></table>
<pre><code>k label ns dev pod-security.kubernetes.io/enforce=baseline pod-security.kubernetes.io/warn=restricted</code></pre>
<p>With <code>profile: cis</code>, RKE2 enforces <b>restricted</b> in every namespace except a few system ones. That's why a plain <code>kubectl run nginx</code> can be rejected on a hardened RKE2 cluster ("violates PodSecurity restricted"). For lab namespaces, label them <code>privileged</code> or <code>baseline</code>, or write compliant pod specs. The side quests cover this in depth.</p>`,
      quiz: [
        { q: "On RKE2 with profile: cis, <code>kubectl run web --image=nginx</code> is rejected. Why?", o: ["Image blocked", "PSA enforces the restricted standard; the pod doesn't set runAsNonRoot, seccomp, capabilities drop", "RBAC", "Quota"], a: 1, why: "Label the namespace less strictly for labs, or write a restricted-compliant spec." },
        { q: "Which label sets enforcement for a namespace?", o: ["pod-security.kubernetes.io/enforce=<level>", "psp.enforce=<level>", "security.k8s.io/level", "rke2.io/pss"], a: 0, why: "warn and audit labels exist too, for rolling out changes without blocking." }
      ]
    }
  ],
  debrief: "<p>That's the end of the core cluster-admin block. Days 5 to 14 cover workloads, scheduling, storage, networking, Helm/Kustomize/CRDs, troubleshooting, and two full mock exams on your cluster.</p>"
});
