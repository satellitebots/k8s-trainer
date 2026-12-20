K8S.add({
  id: "d3", kind: "day", short: "Upgrades & etcd", title: "Day 3 · Cluster lifecycle: upgrades, etcd and node maintenance",
  blurb: "The three tasks that show up on almost every CKA: upgrade a cluster with kubeadm, back up and restore etcd, and drain a node for maintenance. Plus how RKE2 does each.",
  objectives: [
    "Upgrade a control plane and a worker with kubeadm, one minor version, in the right order",
    "Take an etcd snapshot with the right certificates and restore it to a new data dir",
    "Cordon, drain and uncordon nodes, and explain what PodDisruptionBudgets do to a drain",
    "Do the RKE2 equivalents on your own cluster"
  ],
  sections: [
    {
      id: "upgrade", title: "3.1 Upgrading with kubeadm (and RKE2)", tag: "core", domain: "arch",
      blurb: "Version skew rules, the exact control plane and worker sequence, and the RKE2 way.",
      learn: `
<h3>Rules first</h3>
<ul><li>Upgrade <b>one minor version at a time</b>: 1.36 → 1.37, never 1.35 → 1.37.</li>
<li><b>Control plane first, then workers.</b> The kubelet may be up to 3 minor versions older than the API server, but never newer.</li>
<li>kubectl is supported within one minor version of the API server.</li></ul>
<h3>Control plane node (docs page: "Upgrading kubeadm clusters")</h3>
<pre><code># 0. point the package repo at the new minor (pkgs.k8s.io has one repo per minor)
# 1. upgrade kubeadm itself
apt-mark unhold kubeadm && apt-get update && apt-get install -y kubeadm='1.37.1-*' && apt-mark hold kubeadm
kubeadm version
# 2. see what will happen, then do it
kubeadm upgrade plan
kubeadm upgrade apply v1.37.1          # first control plane only
# kubeadm upgrade node                 # on additional control plane nodes
# 3. kubelet and kubectl, with the node drained
kubectl drain cp1 --ignore-daemonsets
apt-mark unhold kubelet kubectl && apt-get install -y kubelet='1.37.1-*' kubectl='1.37.1-*' && apt-mark hold kubelet kubectl
systemctl daemon-reload && systemctl restart kubelet
kubectl uncordon cp1</code></pre>
<h3>Each worker</h3>
<pre><code>kubectl drain node01 --ignore-daemonsets --delete-emptydir-data   # from the control plane
ssh node01
  apt-mark unhold kubeadm && apt-get install -y kubeadm='1.37.1-*' && apt-mark hold kubeadm
  kubeadm upgrade node                  # updates the kubelet config, not the control plane
  apt-mark unhold kubelet kubectl && apt-get install -y kubelet='1.37.1-*' kubectl='1.37.1-*' && apt-mark hold kubelet kubectl
  systemctl daemon-reload && systemctl restart kubelet
exit
kubectl uncordon node01</code></pre>
<div class="warn"><b>Exam traps</b>Use <code>kubeadm upgrade apply</code> only on the first control plane node. Workers get <code>kubeadm upgrade node</code>. Forgetting <code>systemctl restart kubelet</code> leaves the node showing the old version. On RHEL nodes the package commands become <code>dnf install -y kubeadm-1.37.1 --disableexcludes=kubernetes</code>.</div>
<h3>RKE2</h3>
<div class="vs"><div><h4>Manual</h4><pre><code># servers one at a time, then agents
curl -sfL https://get.rke2.io | INSTALL_RKE2_VERSION=v1.37.1+rke2r1 sh -
systemctl restart rke2-server     # rke2-agent on workers
kubectl get nodes                 # wait for Ready + new version</code></pre></div>
<div><h4>Automated</h4><p>Install the <b>system-upgrade-controller</b> and apply two <code>Plan</code> objects (one for servers, one for agents) with a target version. It cordons, drains and upgrades nodes in order. This is what most RKE2 fleets use, and air-gapped installs feed it a local image.</p></div></div>`,
      lab: {
        intro: "<p>Upgrade kubeadm cluster from v1.36.4 to v1.37.1. You're root on control plane <code>cp1</code>; the package repo already points at v1.37.</p>", prompt: "root@cp1:~#",
        steps: [
          { task: "Install the new kubeadm: <code>apt-get install -y kubeadm='1.37.1-*'</code> (assume it's unheld).", answer: "apt-get install -y kubeadm='1.37.1-*'",
            accept: ["apt(-get)? install -y kubeadm=['\"]?1\\.37\\.1-\\S*['\"]?", "apt(-get)? install kubeadm=['\"]?1\\.37\\.1-\\S*['\"]? -y"], output: "Setting up kubeadm (1.37.1-1.1) ..." },
          { task: "Show the upgrade plan.", answer: "kubeadm upgrade plan", accept: ["kubeadm upgrade plan( v1\\.37\\.1)?"],
            output: "[upgrade/versions] Cluster version: v1.36.4\n[upgrade/versions] kubeadm version: v1.37.1\nComponents that must be upgraded manually after you have upgraded the control plane with 'kubeadm upgrade apply':\nCOMPONENT   NODE     CURRENT   TARGET\nkubelet     cp1      v1.36.4   v1.37.1\nkubelet     node01   v1.36.4   v1.37.1\n\nYou can now apply the upgrade by executing the following command:\n\n\tkubeadm upgrade apply v1.37.1" },
          { task: "Apply the upgrade to v1.37.1.", answer: "kubeadm upgrade apply v1.37.1", accept: ["kubeadm upgrade apply v1\\.37\\.1( -y| --yes)?"],
            output: "[upgrade/apply] Upgrading your Static Pod-hosted control plane to version \"v1.37.1\"...\n...\n[upgrade] SUCCESS! A control plane node of your cluster was upgraded to \"v1.37.1\"." },
          { task: "Drain cp1 (ignore DaemonSets) before touching the kubelet.", answer: "kubectl drain cp1 --ignore-daemonsets",
            accept: ["(kubectl|k) drain cp1 --ignore-daemonsets( --delete-emptydir-data)?", "(kubectl|k) drain cp1 --delete-emptydir-data --ignore-daemonsets"], output: "node/cp1 cordoned\nnode/cp1 drained" },
          { task: "Install kubelet and kubectl 1.37.1 in one apt-get command.", answer: "apt-get install -y kubelet='1.37.1-*' kubectl='1.37.1-*'",
            accept: ["apt(-get)? install -y (kubelet=['\"]?1\\.37\\.1-\\S*['\"]? kubectl=['\"]?1\\.37\\.1-\\S*['\"]?|kubectl=['\"]?1\\.37\\.1-\\S*['\"]? kubelet=['\"]?1\\.37\\.1-\\S*['\"]?)"], output: "Setting up kubelet (1.37.1-1.1) ...\nSetting up kubectl (1.37.1-1.1) ..." },
          { task: "Reload systemd and restart the kubelet (one line with <code>&amp;&amp;</code>).", answer: "systemctl daemon-reload && systemctl restart kubelet",
            accept: ["systemctl daemon-reload && systemctl restart kubelet(\\.service)?"], output: "" },
          { task: "Uncordon cp1.", answer: "kubectl uncordon cp1", accept: ["(kubectl|k) uncordon cp1"], output: "node/cp1 uncordoned" },
          { task: "Now the worker. From cp1, drain <code>node01</code> ignoring DaemonSets and deleting emptyDir data.", answer: "kubectl drain node01 --ignore-daemonsets --delete-emptydir-data",
            accept: ["(kubectl|k) drain node01( --ignore-daemonsets| --delete-emptydir-data| --force)+"], output: "node/node01 cordoned\nevicting pod default/api-7c9f8d6b5-x2kqp\nnode/node01 drained" },
          { task: "SSH'd into node01, after upgrading the kubeadm package: run the worker upgrade step.", answer: "kubeadm upgrade node", accept: ["kubeadm upgrade node"],
            output: "[upgrade] Reading configuration from the cluster...\n[upgrade] The configuration for this node was successfully updated!", note: "Then kubelet + kubectl packages, daemon-reload, restart kubelet, exit, uncordon node01." }
        ]
      },
      quiz: [
        { q: "Cluster is on v1.35. Target v1.37. What do you do?", o: ["kubeadm upgrade apply v1.37.x", "Upgrade to v1.36 first, then v1.37", "Upgrade workers first", "Reinstall"], a: 1, why: "One minor version at a time." },
        { q: "On a worker node, which command updates its configuration during an upgrade?", o: ["kubeadm upgrade apply", "kubeadm upgrade node", "kubeadm init", "kubeadm join"], a: 1, why: "apply is for the first control plane; node is for other control planes and workers." },
        { q: "After upgrading the kubelet package, <code>kubectl get nodes</code> still shows the old version. Missed step?", o: ["kubeadm upgrade plan", "systemctl daemon-reload && systemctl restart kubelet", "uncordon", "Reboot etcd"], a: 1, why: "The running kubelet is still the old binary until restarted." },
        { q: "Allowed version skew for the kubelet relative to the API server?", o: ["Kubelet may be newer by 1", "Kubelet may be up to 3 minors older, never newer", "Must match exactly", "Any"], a: 1, why: "That's why the control plane goes first." },
        { q: "How do most RKE2 fleets automate upgrades?", o: ["kubeadm", "system-upgrade-controller with Plan objects", "Helm", "Ansible only"], a: 1, why: "It cordons, drains and upgrades nodes by plan, including in air-gapped setups." }
      ]
    },
    {
      id: "etcd", title: "3.2 etcd backup and restore", tag: "hard", domain: "arch",
      blurb: "The task everyone dreads. Snapshot with the right certs, restore to a new data dir, point etcd at it.",
      learn: `
<p>etcd holds every object in the cluster. A snapshot is a point-in-time copy of its database. The exam task is nearly always: "save a snapshot to path X", then maybe "restore from snapshot Y".</p>
<h3>Find the certs and endpoint (don't memorize, read them)</h3>
<pre><code>grep -E 'listen-client-urls|cert-file|key-file|trusted-ca-file|data-dir' /etc/kubernetes/manifests/etcd.yaml
# kubeadm defaults:
#  --cacert /etc/kubernetes/pki/etcd/ca.crt
#  --cert   /etc/kubernetes/pki/etcd/server.crt
#  --key    /etc/kubernetes/pki/etcd/server.key
#  data dir /var/lib/etcd</code></pre>
<h3>Save</h3>
<pre><code>ETCDCTL_API=3 etcdctl --endpoints=https://127.0.0.1:2379 \\
  --cacert=/etc/kubernetes/pki/etcd/ca.crt \\
  --cert=/etc/kubernetes/pki/etcd/server.crt \\
  --key=/etc/kubernetes/pki/etcd/server.key \\
  snapshot save /opt/backup/etcd.db
etcdutl snapshot status /opt/backup/etcd.db -w table</code></pre>
<h3>Restore</h3>
<pre><code>etcdutl snapshot restore /opt/backup/etcd.db --data-dir /var/lib/etcd-restored
# point the etcd static pod at the new dir: edit the hostPath of the etcd-data volume
vim /etc/kubernetes/manifests/etcd.yaml
#   volumes:
#   - hostPath: { path: /var/lib/etcd-restored, type: DirectoryOrCreate }
#     name: etcd-data
# the kubelet restarts etcd; the API server reconnects in a minute or two
crictl ps | grep -E 'etcd|apiserver'</code></pre>
<div class="walk" data-steps='[
 {"hl":["snap"],"t":"You have a snapshot file. Restore never touches the live data dir: <code>etcdutl snapshot restore</code> writes a brand-new data directory from the snapshot."},
 {"hl":["snap","new"],"t":"The new dir (e.g. <code>/var/lib/etcd-restored</code>) has a fresh cluster ID, so it can&apos;t accidentally merge with old members."},
 {"hl":["man","new"],"t":"Edit the etcd static pod manifest so the <code>etcd-data</code> hostPath points at the new dir. Only the hostPath needs to change, since the container still sees it at /var/lib/etcd."},
 {"hl":["man","etcd"],"t":"The kubelet notices the changed manifest and recreates the etcd pod on the restored data."},
 {"hl":["etcd","api"],"t":"The API server reconnects. Objects created after the snapshot are gone, and objects deleted after it are back. Check with kubectl get."}
]'>
<figure><svg viewBox="0 0 760 130">
  <rect data-id="snap" class="bx purple" x="10" y="40" width="130" height="50"/><text x="75" y="62" text-anchor="middle" class="t-b">snapshot</text><text x="75" y="79" text-anchor="middle" class="t-sm">/opt/backup/etcd.db</text>
  <rect data-id="new" class="bx green" x="170" y="40" width="150" height="50"/><text x="245" y="62" text-anchor="middle" class="t-b">new data dir</text><text x="245" y="79" text-anchor="middle" class="t-sm">/var/lib/etcd-restored</text>
  <rect data-id="man" class="bx yellow" x="350" y="40" width="140" height="50"/><text x="420" y="62" text-anchor="middle" class="t-b">etcd.yaml</text><text x="420" y="79" text-anchor="middle" class="t-sm">hostPath updated</text>
  <rect data-id="etcd" class="bx blue" x="520" y="40" width="100" height="50"/><text x="570" y="70" text-anchor="middle" class="t-b">etcd</text>
  <rect data-id="api" class="bx blue" x="640" y="40" width="110" height="50"/><text x="695" y="70" text-anchor="middle" class="t-b">apiserver</text>
  <path class="ln" d="M140 65 H170 M320 65 H350 M490 65 H520 M620 65 H640"/>
</svg></figure></div>
<h3>RKE2</h3>
<div class="vs"><div><h4>Snapshots</h4><pre><code>rke2 etcd-snapshot save --name pre-change
rke2 etcd-snapshot list
# scheduled by default: every 12h, keep 5
# /var/lib/rancher/rke2/server/db/snapshots/
# etcdctl also works with these certs:
#  /var/lib/rancher/rke2/server/tls/etcd/server-ca.crt
#  /var/lib/rancher/rke2/server/tls/etcd/server-client.crt
#  /var/lib/rancher/rke2/server/tls/etcd/server-client.key</code></pre></div>
<div><h4>Restore (destructive)</h4><pre><code>systemctl stop rke2-server      # on ALL servers
rke2 server --cluster-reset \\
  --cluster-reset-restore-path=/var/lib/rancher/rke2/server/db/snapshots/&lt;file&gt;
systemctl start rke2-server
# other servers: rm -rf /var/lib/rancher/rke2/server/db, then start to rejoin</code></pre></div></div>
<div class="warn"><b>Practice restore on a throwaway cluster</b>Restoring rolls back every object in the cluster. Do the restore half on a lab cluster you can lose, never on one that runs anything you care about.</div>`,
      lab: {
        intro: "<p>On kubeadm control plane <code>cp1</code>. etcd listens on 127.0.0.1:2379 with the default kubeadm certs.</p>", prompt: "root@cp1:~#",
        steps: [
          { task: "Read the etcd cert flags from its manifest (grep <code>file</code> in <code>/etc/kubernetes/manifests/etcd.yaml</code>).", answer: "grep file /etc/kubernetes/manifests/etcd.yaml",
            accept: ["grep( -E| -i)* ['\"]?\\S*file\\S*['\"]? /etc/kubernetes/manifests/etcd\\.yaml", "cat /etc/kubernetes/manifests/etcd\\.yaml( \\| grep .+)?"],
            output: "    - --cert-file=/etc/kubernetes/pki/etcd/server.crt\n    - --key-file=/etc/kubernetes/pki/etcd/server.key\n    - --peer-cert-file=/etc/kubernetes/pki/etcd/peer.crt\n    - --peer-key-file=/etc/kubernetes/pki/etcd/peer.key\n    - --peer-trusted-ca-file=/etc/kubernetes/pki/etcd/ca.crt\n    - --trusted-ca-file=/etc/kubernetes/pki/etcd/ca.crt" },
          { task: "Save a snapshot to <code>/opt/backup/etcd.db</code> with etcdctl (endpoint https://127.0.0.1:2379, ca.crt, server.crt, server.key).",
            answer: "ETCDCTL_API=3 etcdctl --endpoints=https://127.0.0.1:2379 --cacert=/etc/kubernetes/pki/etcd/ca.crt --cert=/etc/kubernetes/pki/etcd/server.crt --key=/etc/kubernetes/pki/etcd/server.key snapshot save /opt/backup/etcd.db",
            accept: ["(ETCDCTL_API=3 )?etcdctl( --endpoints[ =]https://127\\.0\\.0\\.1:2379| --cacert[ =]/etc/kubernetes/pki/etcd/ca\\.crt| --cert[ =]/etc/kubernetes/pki/etcd/server\\.crt| --key[ =]/etc/kubernetes/pki/etcd/server\\.key)+ snapshot save /opt/backup/etcd\\.db"],
            wrong: [["snapshot save", "Close. Check you passed all of --cacert, --cert and --key with the right files (ca.crt, server.crt, server.key)."]],
            output: "{\"level\":\"info\",\"msg\":\"saved\",\"path\":\"/opt/backup/etcd.db\"}\nSnapshot saved at /opt/backup/etcd.db" },
          { task: "Check the snapshot with etcdutl, table output.", answer: "etcdutl snapshot status /opt/backup/etcd.db -w table",
            accept: ["etcdutl snapshot status /opt/backup/etcd\\.db( (-w|--write-out)[ =]table)?", "(ETCDCTL_API=3 )?etcdctl snapshot status /opt/backup/etcd\\.db( (-w|--write-out)[ =]table)?"],
            output: "+----------+----------+------------+------------+\n|   HASH   | REVISION | TOTAL KEYS | TOTAL SIZE |\n+----------+----------+------------+------------+\n| 4f9c2a1b |   184211 |       1487 |     6.1 MB |\n+----------+----------+------------+------------+" },
          { task: "Restore it into a new data dir <code>/var/lib/etcd-restored</code>.", answer: "etcdutl snapshot restore /opt/backup/etcd.db --data-dir /var/lib/etcd-restored",
            accept: ["etcdutl snapshot restore /opt/backup/etcd\\.db --data-dir[ =]/var/lib/etcd-restored", "(ETCDCTL_API=3 )?etcdctl snapshot restore /opt/backup/etcd\\.db --data-dir[ =]/var/lib/etcd-restored"],
            output: "2026-12-20T21:04:11Z\tinfo\tsnapshot/v3_snapshot.go:265\trestored snapshot\t{\"path\": \"/opt/backup/etcd.db\", \"wal-dir\": \"/var/lib/etcd-restored/member/wal\", \"data-dir\": \"/var/lib/etcd-restored\"}" },
          { task: "Point etcd at it: replace <code>path: /var/lib/etcd</code> with <code>path: /var/lib/etcd-restored</code> in the manifest using sed -i.", answer: "sed -i 's#path: /var/lib/etcd$#path: /var/lib/etcd-restored#' /etc/kubernetes/manifests/etcd.yaml",
            accept: ["sed -i ['\"]s(.)path: /var/lib/etcd\\$?\\1path: /var/lib/etcd-restored\\1g?['\"] /etc/kubernetes/manifests/etcd\\.yaml", "vim? /etc/kubernetes/manifests/etcd\\.yaml"],
            output: "", note: "Careful: only the etcd-data hostPath should change, not the certs path /etc/kubernetes/pki/etcd. The $ anchor keeps sed from touching other lines." },
          { task: "Watch for the etcd and API server containers to come back (crictl ps, grep for etcd).", answer: "crictl ps | grep etcd", accept: ["crictl ps( -a)? \\| grep( -E)? ['\"]?\\S*etcd\\S*['\"]?", "crictl ps( -a)? --name[ =]etcd", "watch crictl ps"],
            output: "9de1f0aa71c2   a9e7e6b294ba   6 seconds ago   Running   etcd   0   5c1d...   etcd-cp1" }
        ]
      },
      live: {
        id: "day3-etcd", scope: "node", timebox: 15,
        intro: "<p>Run as root on an RKE2 <b>server</b> node. This lab only takes snapshots, which is safe on a working cluster. RKE2 doesn't ship <code>etcdctl</code> on the host: install the etcdctl/etcdutl binaries matching your etcd version (<code>kubectl -n kube-system get pod -l component=etcd -o jsonpath='{..image}'</code> shows it) from the etcd GitHub releases, or copy them in if you're offline.</p>",
        tasks: [
          "Using <b>etcdctl</b> and RKE2's etcd certs (find them under <code>/var/lib/rancher/rke2/server/tls/etcd/</code>), save a snapshot to <code>/opt/cka/etcd-snap.db</code>.",
          "Take an RKE2-native snapshot named <code>cka-d3</code>.",
          "Write the snapshot's total key count (from <code>etcdutl snapshot status</code>) to <code>~/cka-answers/d3-keys.txt</code>.",
          "<b>Hard, throwaway cluster only:</b> restore with <code>rke2 server --cluster-reset --cluster-reset-restore-path=...</code> and confirm a namespace you deleted after the snapshot is back. Not graded."
        ],
        solution: `<pre><code>D=/var/lib/rancher/rke2/server/tls/etcd
mkdir -p /opt/cka
etcdctl --endpoints=https://127.0.0.1:2379 --cacert=$D/server-ca.crt --cert=$D/server-client.crt --key=$D/server-client.key \\
  snapshot save /opt/cka/etcd-snap.db
rke2 etcd-snapshot save --name cka-d3
etcdutl snapshot status /opt/cka/etcd-snap.db -w json | grep -o '"totalKey":[0-9]*' | cut -d: -f2 &gt; ~/cka-answers/d3-keys.txt</code></pre>`,
        rke2: "Exam: the certs are <code>/etc/kubernetes/pki/etcd/{ca.crt,server.crt,server.key}</code> and restore means editing the etcd static pod's hostPath. Same etcdctl flags, different paths."
      },
      quiz: [
        { q: "Which three files does etcdctl need for a kubeadm cluster's etcd?", o: ["admin.conf only", "ca.crt, server.crt, server.key under /etc/kubernetes/pki/etcd", "apiserver.crt and apiserver.key", "front-proxy-ca.crt"], a: 1, why: "Read them from the --trusted-ca-file, --cert-file and --key-file flags in etcd.yaml if unsure." },
        { q: "Why restore into a NEW data directory?", o: ["Faster", "Restore creates a fresh member and cluster ID; overwriting the live dir risks corruption, and a new dir lets you roll back", "Required by Kubernetes", "To save disk"], a: 1, why: "Then you repoint the static pod's hostPath." },
        { q: "After restoring, what happens to a Deployment created after the snapshot was taken?", o: ["It survives", "It's gone", "It's duplicated", "It moves to a new namespace"], a: 1, why: "The cluster state returns to the snapshot moment." },
        { q: "In the etcd.yaml manifest, which field do you change to use the restored data?", o: ["--data-dir flag only", "The hostPath of the etcd-data volume", "The image", "--listen-client-urls"], a: 1, why: "The container path stays /var/lib/etcd; only the host directory behind it changes." },
        { q: "RKE2 command for an on-demand snapshot?", o: ["etcdctl backup", "rke2 etcd-snapshot save --name x", "kubeadm etcd backup", "rke2 backup"], a: 1, why: "Snapshots land in /var/lib/rancher/rke2/server/db/snapshots/ (and S3 if configured)." }
      ]
    },
    {
      id: "drain", title: "3.3 Node maintenance: cordon, drain, PDBs", tag: "core", domain: "work",
      blurb: "Taking a node out of service without dropping traffic, and why some drains hang.",
      learn: `
<table><tr><th>Command</th><th>Effect</th></tr>
<tr><td><code>kubectl cordon node01</code></td><td>Mark unschedulable. Existing pods keep running.</td></tr>
<tr><td><code>kubectl drain node01 --ignore-daemonsets --delete-emptydir-data</code></td><td>Cordon, then evict every evictable pod. DaemonSet pods stay (they'd come right back). emptyDir data is lost.</td></tr>
<tr><td><code>kubectl uncordon node01</code></td><td>Schedulable again. Pods don't move back on their own.</td></tr></table>
<h3>Why a drain hangs or refuses</h3>
<ul><li><b>PodDisruptionBudget:</b> <code>minAvailable: 2</code> on a 2-replica Deployment means no pod can ever be evicted voluntarily. The drain keeps retrying.</li>
<li><b>Bare pods</b> (no controller): drain refuses because nothing would recreate them. <code>--force</code> deletes them anyway.</li>
<li><b>Local storage</b> (emptyDir): refused without <code>--delete-emptydir-data</code>.</li></ul>
<pre><code>kubectl get pdb -A
kubectl create pdb api-pdb --selector=app=api --min-available=1</code></pre>`,
      live: {
        id: "day3-drain", scope: "ns", timebox: 10,
        intro: "<p>Setup picks one worker node and asks you to confirm it. <b>Draining it will move your other workloads off it too</b>, so pick a node where that's fine. Reset uncordons it.</p>",
        tasks: [
          "Setup creates deployment <code>web</code> (4 replicas) and a PDB in <code>cka-d3</code>, and prints the target node.",
          "Drain the target node so it's cordoned and holds no <code>cka-d3</code> pods (DaemonSets stay).",
          "Make sure <code>web</code> is back to 4 ready replicas on the other nodes.",
          "Write the number of nodes that are currently schedulable to <code>~/cka-answers/d3-schedulable.txt</code>.",
          "Leave the node cordoned and run the check. (Reset uncordons it.)"
        ],
        solution: `<pre><code>N=$(cat ~/.cka-state/day3-drain.node)
kubectl drain $N --ignore-daemonsets --delete-emptydir-data
kubectl -n cka-d3 get pods -o wide
kubectl get nodes --no-headers | grep -vc SchedulingDisabled &gt; ~/cka-answers/d3-schedulable.txt</code></pre>`
      },
      quiz: [
        { q: "A drain keeps printing 'Cannot evict pod as it would violate the pod's disruption budget'. Cause?", o: ["Node is NotReady", "A PDB doesn't allow any more disruptions (e.g. minAvailable equals replicas)", "DaemonSet", "Kubelet down"], a: 1, why: "Scale up, relax the PDB, or wait for a replacement pod to become ready elsewhere." },
        { q: "What does uncordon do to pods that were evicted earlier?", o: ["Moves them back", "Nothing; it only allows new scheduling", "Deletes them", "Restarts them"], a: 1, why: "The scheduler doesn't rebalance existing pods." },
        { q: "drain fails because of a bare pod (no ReplicaSet). Flag to proceed?", o: ["--ignore-daemonsets", "--force", "--delete-emptydir-data", "--grace-period=0"], a: 1, why: "--force deletes pods with no controller. They won't come back." }
      ]
    }
  ],
  debrief: "<p>Upgrades and etcd are worth many points and are pure procedure. Run the kubeadm simulator labs until you can do them without hints. Tomorrow: who's allowed to do what (RBAC, users, service accounts).</p>"
});
