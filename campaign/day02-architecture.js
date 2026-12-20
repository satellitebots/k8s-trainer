K8S.add({
  id: "d2", kind: "day", short: "Architecture & install", title: "Day 2 · Cluster architecture and building a cluster",
  blurb: "Control plane internals, static pods, building a cluster with kubeadm (the exam way) and RKE2 (your way), the CRI/CNI/CSI extension points, and HA control planes.",
  objectives: [
    "Explain what every control plane component does and what breaks without it",
    "Prepare a node and bootstrap a cluster with kubeadm, then join workers",
    "Create and remove a static pod on a node",
    "Use crictl to see containers when kubectl can't",
    "Describe stacked vs external etcd and what an HA endpoint is"
  ],
  sections: [
    { ref: "core/arch", tag: "core", domain: "arch", title: "2.1 Control plane and the life of a pod" },
    {
      id: "kubeadm", title: "2.2 Building a cluster: kubeadm and RKE2", tag: "core", domain: "arch",
      blurb: "Node prep, kubeadm init, join tokens and the CNI step. Then the same thing in RKE2 terms.",
      learn: `
<p>The exam can ask you to bootstrap or join a node with kubeadm. The steps are mechanical once you've done them twice. The docs page to know: <b>"Creating a cluster with kubeadm"</b> and <b>"Installing kubeadm"</b>.</p>
<h3>1. Prepare every node</h3>
<pre><code>swapoff -a && sed -i '/ swap / s/^/#/' /etc/fstab          # kubelet won't run with swap (by default)
cat &lt;&lt;EOF &gt; /etc/modules-load.d/k8s.conf
overlay
br_netfilter
EOF
modprobe overlay && modprobe br_netfilter
cat &lt;&lt;EOF &gt; /etc/sysctl.d/k8s.conf
net.bridge.bridge-nf-call-iptables  = 1
net.bridge.bridge-nf-call-ip6tables = 1
net.ipv4.ip_forward                 = 1
EOF
sysctl --system
# containerd: generate config and switch to the systemd cgroup driver
containerd config default &gt; /etc/containerd/config.toml
sed -i 's/SystemdCgroup = false/SystemdCgroup = true/' /etc/containerd/config.toml
systemctl restart containerd
# install kubeadm, kubelet, kubectl at a pinned version, then hold them
apt-mark hold kubelet kubeadm kubectl        # or dnf versionlock on RHEL</code></pre>
<h3>2. Init the first control plane node</h3>
<pre><code>kubeadm init --pod-network-cidr=10.244.0.0/16 \\
  --apiserver-advertise-address=192.168.1.10 \\
  --control-plane-endpoint=k8s-api.lab:6443      # needed if you'll ever add more control planes
mkdir -p ~/.kube && cp /etc/kubernetes/admin.conf ~/.kube/config
# install a CNI (nodes stay NotReady until you do)
helm install cilium cilium/cilium -n kube-system   # or kubectl apply -f &lt;calico/flannel manifest&gt;</code></pre>
<h3>3. Join workers</h3>
<pre><code># on the control plane: tokens expire after 24h, so make a fresh one
kubeadm token create --print-join-command
# on the worker:
kubeadm join k8s-api.lab:6443 --token abcdef.0123456789abcdef \\
  --discovery-token-ca-cert-hash sha256:&lt;hash&gt;</code></pre>
<div class="walk" data-steps='[
 {"hl":["pre"],"t":"<code>kubeadm init</code> runs preflight checks first: swap off, ports free, cgroup driver, container runtime reachable. Most failures happen here, and the error tells you exactly which check failed."},
 {"hl":["pki"],"t":"It generates the cluster CA and every certificate under <code>/etc/kubernetes/pki</code>, plus kubeconfig files for admin, controller-manager, scheduler and kubelet."},
 {"hl":["sp"],"t":"It writes static pod manifests for etcd, kube-apiserver, controller-manager and scheduler into <code>/etc/kubernetes/manifests</code>. The kubelet sees them and starts the control plane. kubeadm itself never runs a component."},
 {"hl":["addons"],"t":"Once the API answers, it uploads its config (the <code>kubeadm-config</code> ConfigMap), creates a bootstrap token, and installs CoreDNS and kube-proxy. CoreDNS stays Pending until a CNI exists."},
 {"hl":["join"],"t":"Workers run <code>kubeadm join</code>: TLS bootstrap with the token, verifying the CA by its hash, then the kubelet gets a signed client cert and registers the node."}
]'>
<figure>
<svg viewBox="0 0 760 120">
  <rect data-id="pre" class="bx gray" x="10" y="35" width="130" height="50"/><text x="75" y="57" text-anchor="middle" class="t-b">preflight</text><text x="75" y="74" text-anchor="middle" class="t-sm">swap, ports, CRI</text>
  <rect data-id="pki" class="bx purple" x="160" y="35" width="130" height="50"/><text x="225" y="57" text-anchor="middle" class="t-b">certs</text><text x="225" y="74" text-anchor="middle" class="t-sm">/etc/kubernetes/pki</text>
  <rect data-id="sp" class="bx blue" x="310" y="35" width="140" height="50"/><text x="380" y="57" text-anchor="middle" class="t-b">static pods</text><text x="380" y="74" text-anchor="middle" class="t-sm">etcd, apiserver, ...</text>
  <rect data-id="addons" class="bx yellow" x="470" y="35" width="130" height="50"/><text x="535" y="57" text-anchor="middle" class="t-b">add-ons</text><text x="535" y="74" text-anchor="middle" class="t-sm">CoreDNS, kube-proxy</text>
  <rect data-id="join" class="bx green" x="620" y="35" width="130" height="50"/><text x="685" y="57" text-anchor="middle" class="t-b">join</text><text x="685" y="74" text-anchor="middle" class="t-sm">token + CA hash</text>
  <path class="ln" d="M140 60 H160 M290 60 H310 M450 60 H470 M600 60 H620"/>
</svg>
</figure>
</div>
<h3>Same thing in RKE2</h3>
<div class="vs"><div><h4>Server (control plane)</h4><pre><code># /etc/rancher/rke2/config.yaml
cni: cilium
tls-san: [k8s-api.lab]
profile: cis            # hardening, see side quests
# install and start
curl -sfL https://get.rke2.io | sh -
systemctl enable --now rke2-server
cat /var/lib/rancher/rke2/server/node-token</code></pre></div>
<div><h4>Agent (worker)</h4><pre><code># /etc/rancher/rke2/config.yaml
server: https://k8s-api.lab:9345
token: &lt;node-token&gt;
# install as agent
curl -sfL https://get.rke2.io | INSTALL_RKE2_TYPE=agent sh -
systemctl enable --now rke2-agent</code></pre></div></div>
<p>RKE2 does the node prep, certs, static pods and add-ons for you. That's convenient at work and a trap for the exam: practice the kubeadm steps on two throwaway VMs at least twice before exam day.</p>`,
      lab: {
        intro: "<p>Bootstrap a two-node kubeadm cluster. You're root on <code>cp1</code> (192.168.1.10), swap is already off and containerd is configured.</p>", prompt: "root@cp1:~#",
        steps: [
          { task: "Check that the bridge sysctl is set (<code>sysctl net.bridge.bridge-nf-call-iptables</code>).", answer: "sysctl net.bridge.bridge-nf-call-iptables",
            accept: ["sysctl net\\.bridge\\.bridge-nf-call-iptables"], output: "net.bridge.bridge-nf-call-iptables = 1" },
          { task: "Initialize the control plane with pod CIDR <code>10.244.0.0/16</code> and advertise address <code>192.168.1.10</code>.", answer: "kubeadm init --pod-network-cidr=10.244.0.0/16 --apiserver-advertise-address=192.168.1.10",
            accept: ["kubeadm init( --pod-network-cidr[ =]10\\.244\\.0\\.0/16| --apiserver-advertise-address[ =]192\\.168\\.1\\.10| --control-plane-endpoint[ =]\\S+| --kubernetes-version[ =]\\S+)+"],
            output: "[init] Using Kubernetes version: v1.37.1\n[preflight] Running pre-flight checks\n[certs] Generating \"ca\" certificate and key\n...\n[control-plane] Creating static Pod manifest for \"kube-apiserver\"\n...\nYour Kubernetes control-plane has initialized successfully!\n\nkubeadm join 192.168.1.10:6443 --token 9vr73a.a8uxyaju799qwdjv \\\n\t--discovery-token-ca-cert-hash sha256:7c2e69131a36ae2a042a339b33381c6d0d43887e2de83720eff5359e26aec866" },
          { task: "Set up kubectl for root: make <code>~/.kube</code> and copy the admin kubeconfig into it as <code>config</code> (you can join with <code>&amp;&amp;</code>).", answer: "mkdir -p ~/.kube && cp /etc/kubernetes/admin.conf ~/.kube/config",
            accept: ["mkdir -p ~/\\.kube && (sudo )?cp( -i)? /etc/kubernetes/admin\\.conf ~/\\.kube/config", "(sudo )?cp( -i)? /etc/kubernetes/admin\\.conf ~/\\.kube/config", "export KUBECONFIG=/etc/kubernetes/admin\\.conf"], output: "" },
          { task: "List nodes.", answer: "kubectl get nodes", accept: ["(kubectl|k) get (nodes|node|no)( -o wide)?"],
            output: "NAME   STATUS     ROLES           AGE   VERSION\ncp1    NotReady   control-plane   40s   v1.37.1", note: "NotReady until a CNI is installed." },
          { task: "The join token from init got lost. Print a fresh join command.", answer: "kubeadm token create --print-join-command",
            accept: ["kubeadm token create --print-join-command"],
            output: "kubeadm join 192.168.1.10:6443 --token qy6xm2.0j1rwmb1pa6gz3af --discovery-token-ca-cert-hash sha256:7c2e69131a36ae2a042a339b33381c6d0d43887e2de83720eff5359e26aec866" },
          { task: "Show where the kubelet looks for static pods: grep <code>staticPodPath</code> in <code>/var/lib/kubelet/config.yaml</code>.", answer: "grep staticPodPath /var/lib/kubelet/config.yaml",
            accept: ["grep( -i)? staticPodPath /var/lib/kubelet/config\\.yaml", "cat /var/lib/kubelet/config\\.yaml \\| grep( -i)? staticPodPath"], output: "staticPodPath: /etc/kubernetes/manifests" }
        ]
      },
      quiz: [
        { q: "After <code>kubeadm init</code>, the node shows NotReady and CoreDNS is Pending. Why?", o: ["init failed", "No CNI plugin installed yet", "Swap is on", "Token expired"], a: 1, why: "The kubelet reports NetworkReady=false until a CNI config exists. Install the CNI next." },
        { q: "The join command from yesterday fails with an auth error. Likely cause?", o: ["CA rotated", "Bootstrap tokens expire after 24 hours by default; create a new one", "Firewall", "Wrong kubelet version"], a: 1, why: "kubeadm token create --print-join-command makes a fresh token and prints the full command." },
        { q: "Why set <code>SystemdCgroup = true</code> in containerd's config?", o: ["Speed", "The kubelet and runtime must use the same cgroup driver; systemd is the kubeadm default", "Needed for Cilium", "For IPv6"], a: 1, why: "A cgroup driver mismatch causes kubelet instability and pods getting killed." },
        { q: "What does kubeadm do with etcd, the API server and the scheduler?", o: ["Runs them as systemd services", "Writes static pod manifests that the kubelet starts", "Runs them inside kubeadm", "Installs them as a Deployment"], a: 1, why: "kubeadm only writes files; the kubelet runs the control plane as static pods." },
        { q: "In RKE2, where does an agent get the token to join?", o: ["kubeadm token create", "/var/lib/rancher/rke2/server/node-token on a server, set as token: in the agent's config.yaml", "From etcd directly", "From the cloud provider"], a: 1, why: "RKE2 agents register on port 9345 with the server's node token." }
      ]
    },
    {
      id: "static", title: "2.3 Static pods and crictl", tag: "core", domain: "arch",
      blurb: "Pods the kubelet runs from files, mirror pods in the API, and seeing containers when the API is down.",
      learn: `
<p>A <b>static pod</b> is defined by a manifest file in the kubelet's <code>staticPodPath</code>. The kubelet runs it directly, without the scheduler or the API server, and creates a read-only <b>mirror pod</b> in the API named <code>&lt;pod&gt;-&lt;nodename&gt;</code>. That's how the control plane bootstraps itself.</p>
<ul>
<li>Deleting the mirror pod with kubectl does nothing; the kubelet recreates it. <b>Delete or move the file</b> to stop it.</li>
<li>Editing the file restarts the pod. That's how you change API server flags on kubeadm (edit <code>/etc/kubernetes/manifests/kube-apiserver.yaml</code>).</li>
<li>A typo in a control plane manifest means that component never starts and kubectl may stop working. Check the containers with <code>crictl</code>, not kubectl.</li></ul>
<h3>Create one fast</h3>
<pre><code>kubectl run static-web --image=nginx $do &gt; /etc/kubernetes/manifests/static-web.yaml   # kubeadm
# RKE2: /var/lib/rancher/rke2/agent/pod-manifests/static-web.yaml
kubectl get pods -A | grep static-web      # -&gt; static-web-&lt;node&gt;</code></pre>
<h3>crictl, for when kubectl can't help</h3>
<pre><code>crictl ps -a                         # all containers incl. exited ones
crictl ps --name kube-apiserver -a   # is the API server crash-looping?
crictl logs &lt;container-id&gt;           # its logs, even when the API is down
crictl pods                          # pod sandboxes
crictl inspect &lt;id&gt; | grep -i pid    # PID for nsenter</code></pre>`,
      lab: {
        intro: "<p>On worker <code>node01</code> of a kubeadm cluster.</p>", prompt: "root@node01:~#",
        steps: [
          { task: "Generate a pod manifest for <code>static-web</code> (image nginx) straight into the kubelet's static pod dir on kubeadm.", answer: "kubectl run static-web --image=nginx --dry-run=client -o yaml > /etc/kubernetes/manifests/static-web.yaml",
            accept: ["(kubectl|k) run static-web( --image[ =]nginx(:\\S+)?| --dry-run=client| -o yaml| \\$do)+ > /etc/kubernetes/manifests/static-web\\.yaml"], output: "" },
          { task: "List running containers on this node named <code>static-web</code> with crictl.", answer: "crictl ps --name static-web", accept: ["crictl ps( -a)? --name[ =]static-web", "crictl ps( -a)? \\| grep static-web"],
            output: "CONTAINER      IMAGE          CREATED         STATE     NAME         ATTEMPT   POD ID         POD\n3f9a1c2b7d10   9bea9f2796e2   8 seconds ago   Running   static-web   0         a1b2c3d4e5f6   static-web-node01" },
          { task: "Stop the static pod the right way: remove its manifest file.", answer: "rm /etc/kubernetes/manifests/static-web.yaml",
            accept: ["rm( -f)? /etc/kubernetes/manifests/static-web\\.yaml", "mv /etc/kubernetes/manifests/static-web\\.yaml \\S+"], output: "", note: "Deleting the mirror pod with kubectl would just bring it back." },
          { task: "The API server isn't answering. Show all kube-apiserver containers, including exited ones.", answer: "crictl ps -a --name kube-apiserver", accept: ["crictl ps (-a --name[ =]kube-apiserver|--name[ =]kube-apiserver -a)", "crictl ps -a \\| grep kube-apiserver"],
            output: "CONTAINER      IMAGE          CREATED          STATE    NAME             ATTEMPT\n77ab01cd9e3f   a4a1e3fb0c32   12 seconds ago   Exited   kube-apiserver   6" },
          { task: "Show that container's logs (<code>77ab01cd9e3f</code>).", answer: "crictl logs 77ab01cd9e3f", accept: ["crictl logs( --tail[ =]?\\d+)? 77ab01cd9e3f( --tail[ =]?\\d+)?"],
            output: "Error: invalid argument \"--etcd-servers=https://127.0.0.1:2397\" ... dial tcp 127.0.0.1:2397: connect: connection refused",
            note: "Typo in the etcd port (2397 vs 2379) in kube-apiserver.yaml. Fix the manifest and the kubelet restarts it." }
        ]
      },
      live: {
        id: "day2-static", scope: "node", timebox: 8,
        intro: "<p>Run on any RKE2 node as root. Creates a static pod on that node, then you remove it.</p>",
        tasks: [
          "Create a static pod named <code>cka-static</code> (image nginx:1.27) on this node, with label <code>app=cka-static</code>.",
          "Confirm the mirror pod <code>cka-static-&lt;node&gt;</code> shows up in the default namespace and is Running.",
          "Write the mirror pod's full name to <code>~/cka-answers/d2-mirror.txt</code>.",
          "Leave it running and run the check. (Reset removes it.)"
        ],
        solution: `<pre><code>export PATH=$PATH:/var/lib/rancher/rke2/bin KUBECONFIG=/etc/rancher/rke2/rke2.yaml
kubectl run cka-static --image=nginx:1.27 --labels=app=cka-static --dry-run=client -o yaml \\
  &gt; /var/lib/rancher/rke2/agent/pod-manifests/cka-static.yaml
kubectl get pods -l app=cka-static -o name | sed 's#pod/##' &gt; ~/cka-answers/d2-mirror.txt</code></pre>`,
        rke2: "Exam equivalent: the same command, writing to <code>/etc/kubernetes/manifests/</code> on the node you SSH into."
      },
      quiz: [
        { q: "You <code>kubectl delete pod etcd-cp1</code>. What happens?", o: ["etcd is gone", "The kubelet recreates the mirror pod immediately; the static pod never stopped", "The cluster breaks", "The scheduler reschedules it"], a: 1, why: "Static pods are owned by the kubelet and its manifest file." },
        { q: "A static pod on node01 is named <code>web</code>. What's its name in the API?", o: ["web", "web-node01", "node01-web", "static-web"], a: 1, why: "Mirror pods get the node name appended." },
        { q: "kubectl times out after you edited kube-apiserver.yaml. Best next step?", o: ["Reboot", "crictl ps -a and crictl logs on the API server container to find the error", "kubeadm reset", "Restart etcd"], a: 1, why: "With the API down, crictl talks to the runtime directly." },
        { q: "Where would you find a kubeadm node's staticPodPath if it's not the default?", o: ["/etc/kubernetes/admin.conf", "/var/lib/kubelet/config.yaml (staticPodPath)", "kubeadm-config ConfigMap only", "/etc/cni/net.d"], a: 1, why: "The kubelet config file holds it. Also check the kubelet's --config flag in its systemd unit." }
      ]
    },
    {
      id: "ext", title: "2.4 Extension interfaces: CRI, CNI, CSI", tag: "core", domain: "arch",
      blurb: "The three plug points: container runtime, network, storage. What each does and where its config lives.",
      learn: `
<table><tr><th>Interface</th><th>Plugs in</th><th>Who calls it</th><th>Config / binaries</th><th>Examples</th></tr>
<tr><td><b>CRI</b></td><td>Container runtime</td><td>kubelet over gRPC</td><td>kubelet <code>--container-runtime-endpoint</code>; socket path</td><td>containerd, CRI-O</td></tr>
<tr><td><b>CNI</b></td><td>Pod networking</td><td>the runtime, on pod sandbox create/delete</td><td><code>/etc/cni/net.d/</code>, <code>/opt/cni/bin/</code></td><td>Cilium, Calico, Flannel</td></tr>
<tr><td><b>CSI</b></td><td>Storage volumes</td><td>kubelet + external sidecars (provisioner, attacher)</td><td>CSIDriver objects, node plugin DaemonSet, controller Deployment</td><td>Longhorn, vSphere CSI, AWS EBS, local-path</td></tr></table>
<p>The Kubernetes core knows none of these implementations; it only speaks the interface. That's why you can swap containerd for CRI-O, or Flannel for Cilium, without touching Kubernetes itself.</p>
<pre><code>k get csidrivers                     # which CSI drivers are registered
k get storageclass                   # which provisioner backs each class
ls /etc/cni/net.d/                   # active CNI config (first file wins)
k get nodes -o wide                  # CONTAINER-RUNTIME column</code></pre>
<p>More on CNI internals: <a href="#/lib/podnet/cni">CNI spec deep dive</a>.</p>`,
      quiz: [
        { q: "Which component talks to the container runtime over CRI?", o: ["kube-apiserver", "kubelet", "kube-proxy", "scheduler"], a: 1, why: "The kubelet is the CRI client on each node." },
        { q: "Where do you see the container runtime and version for each node?", o: ["kubectl get nodes -o wide", "kubectl version", "kubectl get csidrivers", "/etc/cni/net.d"], a: 0, why: "The CONTAINER-RUNTIME column shows e.g. containerd://2.1.4-k3s1." },
        { q: "A StorageClass's <code>provisioner</code> field names:", o: ["A CNI plugin", "The CSI driver that creates volumes for that class", "The node", "The kubelet"], a: 1, why: "e.g. driver.longhorn.io or rancher.io/local-path." }
      ]
    },
    {
      id: "ha", title: "2.5 Highly available control planes", tag: "core", domain: "arch",
      blurb: "Stacked vs external etcd, quorum math, and why --control-plane-endpoint matters on day one.",
      learn: `
<p>An HA control plane runs the API server, controller-manager and scheduler on three (or five) nodes behind one stable endpoint, with etcd replicated across them.</p>
<div class="two"><div class="panel"><h3>Stacked etcd</h3><p>etcd runs as a static pod on each control plane node. Fewer machines, the kubeadm and RKE2 default. Losing a node loses one etcd member too.</p></div>
<div class="panel"><h3>External etcd</h3><p>etcd on its own 3 or 5 machines. More hardware, but control plane and data failures are separated. Common in big or regulated setups.</p></div></div>
<h3>Quorum</h3>
<table><tr><th>etcd members</th><th>Quorum</th><th>Failures tolerated</th></tr><tr><td>1</td><td>1</td><td>0</td></tr><tr><td>3</td><td>2</td><td>1</td></tr><tr><td>5</td><td>3</td><td>2</td></tr><tr><td>4</td><td>3</td><td>1 (no better than 3)</td></tr></table>
<p>Always an odd number. Lose quorum and etcd goes read-only, so the API server can't write anything.</p>
<h3>The endpoint</h3>
<ul><li><b>kubeadm:</b> <code>kubeadm init --control-plane-endpoint=lb.lab:6443 --upload-certs</code>, then join more control planes with <code>kubeadm join ... --control-plane --certificate-key &lt;key&gt;</code>. You can't easily add <code>--control-plane-endpoint</code> later, so set it from the start.</li>
<li><b>RKE2:</b> point the second and third servers at the first (<code>server: https://&lt;fixed-address&gt;:9345</code>) and put the fixed registration address behind a load balancer or a DNS name. Add it to <code>tls-san</code>.</li>
<li>Workers and kubeconfigs should use the load-balanced endpoint, never one control plane node's IP.</li></ul>`,
      quiz: [
        { q: "How many etcd member failures can a 3-member cluster survive?", o: ["0", "1", "2", "3"], a: 1, why: "Quorum is 2 of 3." },
        { q: "Is 4 etcd members better than 3?", o: ["Yes, tolerates 2 failures", "No; still tolerates only 1 failure and adds replication cost", "Yes for reads", "Required for HA"], a: 1, why: "Quorum of 4 is 3, so one failure is still the limit." },
        { q: "Why pass <code>--control-plane-endpoint</code> at init even with one control plane?", o: ["It's required", "It's hard to add later, and it lets you add control planes behind a load balancer", "Faster startup", "Enables etcd encryption"], a: 1, why: "Certificates and kubeconfigs embed that endpoint." },
        { q: "Stacked etcd means:", o: ["etcd on separate machines", "etcd runs on the control plane nodes as static pods", "etcd in a Deployment", "No etcd"], a: 1, why: "It's the default for kubeadm and RKE2." }
      ]
    }
  ],
  debrief: "<p>You can now explain the whole control plane, build a cluster with kubeadm, and know where RKE2 differs. Tomorrow: keeping a cluster alive, with upgrades, etcd backups and node maintenance.</p>"
});
