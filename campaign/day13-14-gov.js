K8S.add({
  id: "d13", kind: "day", short: "Mock exam 1", boss: true, title: "Day 13 · Boss fight: mock exam 1",
  blurb: "A full, timed, graded exam on your own cluster. 17 tasks across every domain, weighted like the real thing, pass at 66%.",
  objectives: ["Finish mock 1 inside 120 minutes", "Score 66% or better", "Write down every task you flagged or failed, and redo those sections tonight"],
  sections: [
    {
      id: "rules", title: "13.1 Exam rules for the mocks", tag: "core",
      blurb: "Run it like the real exam, or it doesn't tell you anything.",
      learn: `
<ol>
<li>Timer on for 120 minutes. Close everything except a terminal and one tab of kubernetes.io/docs.</li>
<li>No hints, no solutions, no going back to the lessons. If you don't know it, flag it and move on.</li>
<li>Two passes: everything quick first, flagged tasks second, highest points first.</li>
<li>Verify each task with one cheap <code>kubectl get</code>, then move on.</li>
<li>When time's up, stop and run the grader, even if you aren't finished. Partial scores are the honest ones.</li>
</ol>
<p>Afterward: for every FAIL, find the day that covers it and redo that section's simulator and live lab. Then take the <a href="#/mock">knowledge boss</a> once.</p>
<div class="tip"><b>Also use killer.sh</b>Your exam registration includes two killer.sh sessions, each open for 36 hours. Do one after mock 1 and one after mock 2. They're harder than the real exam; 50 to 60% there is a good sign.</div>`
    },
    {
      id: "mock1", title: "13.2 Mock exam 1 (live)", tag: "hard", domain: "trouble",
      blurb: "Every domain, 17 tasks, 90 points, scored as a percentage.",
      learn: `<p>Setup builds the starting state in namespace <code>cka-m1</code> (some objects are deliberately broken). The task list prints when setup finishes; <code>./labs/cka mock1 info</code> shows it again. All cluster-scoped objects you create are prefixed <code>cka-m1</code> so reset can clean them up.</p>
<table><tr><th>Domain</th><th>Tasks</th></tr>
<tr><td>Workloads &amp; scheduling</td><td>Pod with requests, deployment + service, scale, rollout, ConfigMap volume, HPA, Job, CronJob, PriorityClass, control-plane placement</td></tr>
<tr><td>Cluster architecture</td><td>ServiceAccount RBAC</td></tr>
<tr><td>Networking</td><td>NetworkPolicy (tested with real connections), Service fix</td></tr>
<tr><td>Storage</td><td>PV + PVC binding, sidecar with emptyDir</td></tr>
<tr><td>Troubleshooting</td><td>Broken deployment, Service with no endpoints, node info to a file</td></tr></table>`,
      live: {
        id: "mock1", scope: "ns", timebox: 120,
        intro: "<p>Start the clock when setup prints \"ready\". Don't read the setup script; it gives the answers away.</p>",
        tasks: [
          "Run <code>./labs/cka mock1 setup</code> and work through the 17 printed tasks.",
          "At 120 minutes (or when done), run <code>./labs/cka mock1 check</code>. It prints a per-task PASS/FAIL, the score, and a completion code if you scored 66% or better."
        ]
      }
    }
  ],
  debrief: "<p>Below 66%? That's what this day is for. Redo the weak sections and retake the mock tomorrow before mock 2. Above 80%? Book the exam if you haven't.</p>"
});

K8S.add({
  id: "d14", kind: "day", short: "Mock 2 & exam day", boss: true, title: "Day 14 · Boss fight: mock exam 2 and exam-day checklist",
  blurb: "A second mock with a different mix of tasks, then the exam-day routine.",
  objectives: ["Score 66%+ on mock 2 inside 120 minutes", "Have your first-minute setup memorized", "Know your exam-day checklist cold"],
  sections: [
    {
      id: "mock2", title: "14.1 Mock exam 2 (live)", tag: "hard", domain: "trouble",
      blurb: "16 tasks: init containers, StatefulSets, egress policy, Ingress, quotas, three troubleshooting fixes, DaemonSets and more.",
      learn: `<p>Namespace <code>cka-m2</code>. Same rules as mock 1. This one leans harder on troubleshooting and on things people skip: init containers, StatefulSet DNS, egress policies, DaemonSets on tainted control plane nodes, and service account token automount.</p>`,
      live: {
        id: "mock2", scope: "ns", timebox: 120,
        tasks: [
          "Run <code>./labs/cka mock2 setup</code> and work through the 16 printed tasks.",
          "At 120 minutes, run <code>./labs/cka mock2 check</code> for the score and, at 66% or better, the completion code."
        ]
      }
    },
    {
      id: "examday", title: "14.2 Exam-day checklist", tag: "core",
      blurb: "Everything that isn't Kubernetes but can still fail you.",
      learn: `
<h3>The day before</h3>
<ul><li>Run the PSI system check on the exact computer, network and webcam you'll use.</li>
<li>Clear the desk and walls in camera view. No second monitor plugged in.</li>
<li>ID ready (government photo ID, name matching your registration).</li>
<li>Sleep. Seriously.</li></ul>
<h3>First minute of the exam</h3>
<pre><code>alias k=kubectl                                   # usually set already
export do="--dry-run=client -o yaml"
export now="--force --grace-period=0"
echo 'set expandtab tabstop=2 shiftwidth=2 autoindent' &gt;&gt; ~/.vimrc</code></pre>
<h3>Every task</h3>
<ol><li>Copy and run the <code>kubectl config use-context</code> line.</li>
<li>Note the namespace in the task. Use <code>-n</code> on every command.</li>
<li>Generate YAML, don't type it.</li>
<li>Verify with one <code>get</code>. Move on.</li>
<li>If you SSH'd somewhere, <code>exit</code> before the next task.</li></ol>
<h3>Clock</h3>
<p>About 6 minutes per task. Anything at 10 minutes and not close gets flagged. Save the last 10 minutes for flagged tasks; partial credit counts.</p>
<h3>Results</h3>
<p>Results arrive by email within about 24 hours. If you don't pass, your registration includes one free retake, and you now know exactly what the exam looks like.</p>`,
      quiz: [
        { q: "First thing you do on every task?", o: ["Read all tasks", "Run its kubectl config use-context command", "Open the docs", "Set aliases"], a: 1, why: "Every task names a context. Wrong cluster = zero points." },
        { q: "A task is at 10 minutes and you're stuck. Move?", o: ["Keep going", "Flag it, move on, come back with remaining time", "Skip forever", "Start the exam over"], a: 1, why: "Bank the easy points first." },
        { q: "You SSH'd to a node for a task. Before the next task:", o: ["Reboot", "exit back to the base terminal", "Nothing", "Restart kubelet"], a: 1, why: "Otherwise your kubectl runs on the node, possibly with a different config." }
      ]
    }
  ],
  debrief: "<p>That's the campaign. If both mocks are at 66% or better and the readiness bar on the dashboard is green, you're ready. Go take it.</p>"
});

// ---------- side quest: government Kubernetes ----------
K8S.add({
  id: "gov", kind: "side", short: "Gov & hardening", title: "Side quest · Government Kubernetes: STIG, FIPS, air-gap",
  blurb: "RKE2's CIS profile and Pod Security, the DISA STIGs and how to produce evidence, FIPS 140, and air-gapped installs with private registries and Iron Bank images. Not on the CKA; central to cleared and govcon work.",
  intro: `<p class="lede">None of this is on the CKA. All of it comes up on government programs. The goal here is to know what each control is, what RKE2 does for you, what it leaves to you, and how to show an assessor it's done.</p>`,
  sections: [
    {
      id: "cis", title: "G.1 RKE2 profile: cis", tag: "optional",
      blurb: "What one line in config.yaml turns on, and what it still leaves to you.",
      learn: `
<pre><code># /etc/rancher/rke2/config.yaml
profile: cis            # older releases: cis-1.23 / cis-1.6
selinux: true
secrets-encryption: true   # default on in current RKE2</code></pre>
<table><tr><th>With <code>profile: cis</code>, RKE2...</th><th>You still have to...</th></tr>
<tr><td>Sets API server, controller-manager, scheduler and kubelet flags to the CIS benchmark values</td><td>Create the <code>etcd</code> user and group (<code>useradd -r -c "etcd user" -s /sbin/nologin -M etcd -U</code>) before starting</td></tr>
<tr><td>Runs etcd as the etcd user</td><td>Copy RKE2's CIS sysctl file into <code>/etc/sysctl.d/</code> and apply it</td></tr>
<tr><td>Enforces Pod Security <b>restricted</b> cluster-wide, with a few system namespaces exempted</td><td>Make your workloads restricted-compliant, or label specific namespaces down and document why</td></tr>
<tr><td>Applies default NetworkPolicies to system namespaces</td><td>Write NetworkPolicies for your own namespaces</td></tr>
<tr><td>Refuses to start if host prerequisites are missing</td><td>Fix the host, not the profile</td></tr></table>
<pre><code>cp -f /usr/share/rke2/rke2-cis-sysctl.conf /etc/sysctl.d/60-rke2-cis.conf   # RPM install path
systemctl restart systemd-sysctl
# scan it
kubectl apply -f https://raw.githubusercontent.com/aquasecurity/kube-bench/main/job.yaml   # or run kube-bench --benchmark rke2-cis-1.x
</code></pre>`,
      quiz: [
        { q: "RKE2 with profile: cis refuses to start. Most common reason on a fresh host?", o: ["Wrong CNI", "Host prerequisites missing, like the etcd user or CIS sysctls", "No internet", "SELinux off"], a: 1, why: "The profile checks host settings it can't safely change itself." },
        { q: "Which Pod Security level does the CIS profile enforce by default?", o: ["privileged", "baseline", "restricted", "none"], a: 2, why: "That's why plain nginx images get rejected." }
      ]
    },
    {
      id: "psa", title: "G.2 Living with Pod Security restricted", tag: "optional",
      blurb: "Writing pod specs that pass restricted, and handling the exceptions honestly.",
      learn: `
<p>Restricted requires, for every container: <code>runAsNonRoot: true</code>, <code>allowPrivilegeEscalation: false</code>, <code>capabilities.drop: [ALL]</code> (only NET_BIND_SERVICE may be added back), <code>seccompProfile.type: RuntimeDefault</code> (or Localhost), no hostPath/hostNetwork/hostPID, no privileged.</p>
<pre><code>spec:
  securityContext:
    runAsNonRoot: true
    runAsUser: 101
    seccompProfile: { type: RuntimeDefault }
  containers:
  - name: web
    image: nginxinc/nginx-unprivileged:1.27     # listens on 8080, runs as uid 101
    ports: [{ containerPort: 8080 }]
    securityContext:
      allowPrivilegeEscalation: false
      capabilities: { drop: [ALL] }</code></pre>
<p>Test a spec before applying: <code>kubectl label --dry-run=server --overwrite ns shop pod-security.kubernetes.io/enforce=restricted</code> lists the pods that would violate. Rejection messages name every failing field, so read them.</p>
<div class="note"><b>Exceptions</b>Agents like CNI, CSI node plugins and log shippers need host access. Put them in their own namespace, label it <code>privileged</code> (or add it to the PSA exemptions in RKE2's PSA config file), and record it in the system security plan with the reason.</div>`,
      live: {
        id: "gov-psa", scope: "ns", timebox: 15,
        intro: "<p>A namespace that enforces restricted, like every namespace on a CIS-profile RKE2 cluster. Get workloads admitted without loosening it.</p>",
        tasks: [
          "Namespace <code>cka-gov</code> enforces restricted. Try <code>kubectl -n cka-gov run test --image=nginx:1.27</code> and read the rejection.",
          "Deployment <code>secure-web</code> (2 replicas) using <code>nginxinc/nginx-unprivileged:1.27</code>, admitted and Ready.",
          "Pod <code>secure-sh</code> (busybox, sleep 3600) admitted and Running. It must drop ALL capabilities.",
          "Write the PSA level enforced on kube-system (the label value, or <code>none</code>) to <code>~/cka-answers/gov-ks.txt</code>."
        ],
        solution: `<pre><code>k -n cka-gov create deploy secure-web --image=nginxinc/nginx-unprivileged:1.27 --replicas=2 $do &gt; sw.yaml
# add the pod and container securityContext from G.2, then apply
k -n cka-gov run secure-sh --image=busybox:1.36 $do -- sleep 3600 &gt; ss.yaml
# add securityContext: runAsNonRoot true, runAsUser 1000, seccomp RuntimeDefault, drop ALL, no escalation
k get ns kube-system -o jsonpath='{.metadata.labels.pod-security\\.kubernetes\\.io/enforce}'</code></pre>`
      },
      quiz: [
        { q: "Which is NOT required by the restricted level?", o: ["runAsNonRoot", "Drop ALL capabilities", "Read-only root filesystem", "seccomp RuntimeDefault"], a: 2, why: "readOnlyRootFilesystem is good practice and a STIG item, but PSA restricted doesn't require it." },
        { q: "How do you preview which running pods would break if you enforced restricted on a namespace?", o: ["You can't", "Apply the enforce label with --dry-run=server; the API lists violators", "kube-bench", "Delete them"], a: 1, why: "Server-side dry run of the label change returns warnings per pod." }
      ]
    },
    {
      id: "stig", title: "G.3 The STIGs and producing evidence", tag: "optional",
      blurb: "Which STIGs apply, how to run them, and what an assessor wants to see.",
      learn: `
<p>Two DISA STIGs usually apply to an RKE2 cluster, plus the host OS STIG:</p>
<table><tr><th>STIG</th><th>Covers</th></tr>
<tr><td>Rancher Government Solutions RKE2 STIG</td><td>RKE2-specific settings: TLS, FIPS crypto, audit logging, file permissions, admission, secrets</td></tr>
<tr><td>Kubernetes STIG</td><td>Generic Kubernetes controls (API server flags, kubelet, RBAC, etcd)</td></tr>
<tr><td>RHEL 9 STIG</td><td>The nodes themselves (SCAP-scannable with OpenSCAP)</td></tr></table>
<h3>How a check-and-evidence loop looks</h3>
<ol><li>Download the STIG from public.cyber.mil and open it in STIG Viewer (or a checklist tool your program uses).</li>
<li>For each finding, run the check text's command and record the output. Many are file checks: <code>grep</code> a flag in a manifest or config, <code>stat</code> a file's permissions.</li>
<li>Mark Not a Finding, Open, or Not Applicable, with the evidence pasted in. Open findings get a fix or a POA&amp;M entry.</li>
<li>Script the checks you run more than once. That turns a quarterly scramble into a report you regenerate.</li></ol>
<pre><code># typical evidence commands
grep -E 'tls-min-version|audit-log' /var/lib/rancher/rke2/agent/pod-manifests/kube-apiserver.yaml
stat -c '%a %U:%G %n' /etc/rancher/rke2/config.yaml /var/lib/rancher/rke2/server/tls/*.key
rke2 secrets-encrypt status
oscap xccdf eval --profile stig --results rhel9.xml /usr/share/xml/scap/ssg/content/ssg-rhel9-ds.xml</code></pre>`,
      quiz: [
        { q: "Which tool scans a RHEL 9 node against the OS STIG automatically?", o: ["kube-bench", "OpenSCAP (oscap) with the SSG RHEL 9 content", "trivy", "helm"], a: 1, why: "kube-bench covers CIS Kubernetes; OpenSCAP covers the OS STIG." },
        { q: "A finding can't be fixed this quarter. What's the usual record?", o: ["Mark it Not a Finding", "A POA&M entry with a plan and date", "Delete the check", "Ignore it"], a: 1, why: "Plan of Action and Milestones tracks accepted open findings." }
      ]
    },
    {
      id: "fips", title: "G.4 FIPS 140", tag: "optional",
      blurb: "FIPS-validated crypto from the kernel up through RKE2.",
      learn: `
<ul><li><b>Host:</b> on RHEL, <code>fips-mode-setup --enable</code> and reboot; <code>fips-mode-setup --check</code> confirms. Do it before installing RKE2: switching later regenerates keys.</li>
<li><b>RKE2:</b> its Go binaries are built with FIPS-validated BoringCrypto, so its TLS uses validated modules. The STIG checks that TLS is restricted to approved versions and ciphers.</li>
<li><b>Workloads:</b> the cluster being FIPS doesn't make your app FIPS. App images need FIPS-validated crypto libraries (UBI images on a FIPS host, or Iron Bank images built for it).</li>
<li><b>Cilium:</b> its WireGuard encryption uses ChaCha20-Poly1305, which isn't FIPS-approved. Where FIPS is required for in-cluster encryption, use Cilium's IPsec mode with approved algorithms instead.</li></ul>
<pre><code>fips-mode-setup --check
cat /proc/sys/crypto/fips_enabled       # 1
openssl list -providers | grep -i fips</code></pre>`,
      quiz: [
        { q: "Cluster needs FIPS-approved node-to-node encryption with Cilium. Which mode?", o: ["WireGuard", "IPsec with approved algorithms", "None needed", "VXLAN"], a: 1, why: "WireGuard's ChaCha20-Poly1305 isn't FIPS-approved." },
        { q: "When should you enable FIPS mode on a RHEL node?", o: ["After installing RKE2", "Before installing anything that generates keys", "Never", "Only on workers"], a: 1, why: "Keys generated before FIPS mode may not be compliant." }
      ]
    },
    {
      id: "airgap", title: "G.5 Air-gapped RKE2 and private registries", tag: "optional",
      blurb: "Installing and running with no internet: tarballs, registries.yaml, Iron Bank, and how upgrades flow.",
      learn: `
<ol><li>On a connected machine, download the RKE2 release artifacts: <code>rke2.linux-amd64.tar.gz</code>, <code>rke2-images.linux-amd64.tar.zst</code> (plus the Cilium image tarball if you use it), and <code>sha256sum-amd64.txt</code>.</li>
<li>Move them across the boundary through your approved transfer process. Verify checksums on the other side.</li>
<li>Install with <code>INSTALL_RKE2_ARTIFACT_PATH=/root/rke2-artifacts sh install.sh</code>. Image tarballs dropped in <code>/var/lib/rancher/rke2/agent/images/</code> are imported at start.</li>
<li>For everything else, run a private registry inside the boundary (Harbor is common) and point containerd at it.</li></ol>
<pre><code># /etc/rancher/rke2/registries.yaml
mirrors:
  docker.io:
    endpoint: ["https://registry.lab.local"]
  registry1.dso.mil:
    endpoint: ["https://registry.lab.local"]
configs:
  registry.lab.local:
    tls: { ca_file: /etc/pki/ca-trust/source/anchors/lab-ca.crt }
    auth: { username: robot, password: "&lt;from a secret store&gt;" }</code></pre>
<p><b>Iron Bank</b> (registry1.dso.mil) is DoD Platform One's repository of hardened, scanned container images. Many programs require app images to come from it or be built on its bases.</p>
<p><b>Upgrades</b> follow the same path: new tarballs and images across the boundary, then the system-upgrade-controller Plans point at the internal registry. Helm charts get mirrored as OCI artifacts in the same registry.</p>
<div class="tip"><b>Labs on an air-gapped cluster</b>Set <code>CKA_IMG</code>, <code>CKA_IMG2</code> and <code>CKA_BUSYBOX</code> to images in your internal registry before running the trainer's live labs.</div>`,
      quiz: [
        { q: "Where do you configure RKE2's containerd to pull docker.io images from an internal registry?", o: ["/etc/containerd/config.toml", "/etc/rancher/rke2/registries.yaml (mirrors)", "kubectl patch", "The HelmChartConfig"], a: 1, why: "RKE2 renders containerd's config from registries.yaml at start." },
        { q: "What is Iron Bank?", o: ["A Kubernetes distribution", "DoD Platform One's repository of hardened, accredited container images", "A secrets manager", "A STIG"], a: 1, why: "registry1.dso.mil." }
      ]
    }
  ]
});
