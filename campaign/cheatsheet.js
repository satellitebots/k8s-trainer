K8S.cheatsheet = `
<h1>CKA cheatsheet</h1>
<p class="lede">Grouped by the task you're doing. Exam column first, RKE2 notes where they differ.</p>
<h2>First minute of the exam</h2>
<pre><code>alias k=kubectl; export do="--dry-run=client -o yaml"; export now="--force --grace-period=0"
printf 'set expandtab tabstop=2 shiftwidth=2 autoindent number\\n' &gt;&gt; ~/.vimrc</code></pre>
<h2>Generate YAML</h2>
<pre><code>k run p --image=nginx --port=80 --labels=a=b $do
k create deploy d --image=nginx --replicas=3 $do
k expose deploy d --port=80 --target-port=8080 --type=NodePort $do
k create cm c --from-literal=K=V; k create secret generic s --from-literal=K=V
k create job j --image=busybox -- sh -c 'date'; k create cronjob cj --image=busybox --schedule="*/1 * * * *" -- date
k create role r --verb=get,list --resource=pods; k create rolebinding rb --role=r --serviceaccount=ns:sa
k create ingress i --rule="host/path=svc:80"; k create pdb p --selector=app=d --min-available=1
k create quota q --hard=pods=10; k create priorityclass pc --value=1000</code></pre>
<h2>Cluster lifecycle</h2>
<pre><code>kubeadm token create --print-join-command
kubeadm upgrade plan; kubeadm upgrade apply v1.37.1; kubeadm upgrade node
k drain n --ignore-daemonsets --delete-emptydir-data; k uncordon n
kubeadm certs check-expiration; kubeadm certs renew all
# RKE2: curl -sfL https://get.rke2.io | INSTALL_RKE2_VERSION=v1.37.1+rke2r1 sh - ; systemctl restart rke2-server</code></pre>
<h2>etcd</h2>
<pre><code>ETCDCTL_API=3 etcdctl --endpoints=https://127.0.0.1:2379 --cacert=/etc/kubernetes/pki/etcd/ca.crt \\
  --cert=/etc/kubernetes/pki/etcd/server.crt --key=/etc/kubernetes/pki/etcd/server.key snapshot save /opt/x.db
etcdutl snapshot status /opt/x.db -w table
etcdutl snapshot restore /opt/x.db --data-dir /var/lib/etcd-new   # then edit etcd.yaml hostPath
# RKE2: rke2 etcd-snapshot save --name x ; certs in /var/lib/rancher/rke2/server/tls/etcd/</code></pre>
<h2>RBAC and users</h2>
<pre><code>k auth can-i create deploy -n dev --as=system:serviceaccount:dev:sa
k auth can-i --list --as=jane -n dev
k certificate approve jane; k get csr jane -o jsonpath='{.status.certificate}' | base64 -d &gt; jane.crt
k config set-credentials jane --client-key=jane.key --client-certificate=jane.crt --embed-certs
k config set-context jane --cluster=X --user=jane; k config get-contexts</code></pre>
<h2>Find things</h2>
<pre><code>k explain pod.spec.affinity --recursive | less
k api-resources | grep -i gateway
k get pods -A --sort-by=.metadata.creationTimestamp
k get pods -o custom-columns=N:.metadata.name,NODE:.spec.nodeName --no-headers
k get events -A --sort-by=.lastTimestamp | tail
k top pods -A --sort-by=memory</code></pre>
<h2>Node and control plane</h2>
<pre><code>systemctl status kubelet; journalctl -u kubelet -n 50 --no-pager
crictl ps -a; crictl logs ID; crictl pods
cat /var/lib/kubelet/config.yaml | grep -i staticPodPath
ls /etc/kubernetes/manifests
# RKE2: export PATH=$PATH:/var/lib/rancher/rke2/bin KUBECONFIG=/etc/rancher/rke2/rke2.yaml CRI_CONFIG_FILE=/var/lib/rancher/rke2/agent/etc/crictl.yaml
#       manifests /var/lib/rancher/rke2/agent/pod-manifests ; logs /var/lib/rancher/rke2/agent/logs/kubelet.log</code></pre>
<h2>Networking</h2>
<pre><code>k get svc,endpointslices -n ns
k run tmp --rm -it --image=busybox --restart=Never -- wget -qO- -T2 http://svc.ns:80
k run tmp --rm -it --image=busybox --restart=Never -- nslookup svc.ns
k get netpol -A; k describe netpol x
# Cilium: k -n kube-system exec ds/cilium -- cilium-dbg status --brief ; hubble observe --verdict DROPPED</code></pre>
<h2>Storage</h2>
<pre><code>k get pv,pvc,sc; k describe pvc x
k patch pvc x -p '{"spec":{"resources":{"requests":{"storage":"2Gi"}}}}'</code></pre>
<h2>Helm and Kustomize</h2>
<pre><code>helm repo add x URL; helm install r x/chart -n ns --create-namespace --set k=v; helm upgrade r x/chart -f v.yaml
helm list -A; helm rollback r 1 -n ns; helm uninstall r -n ns
k kustomize dir; k apply -k dir</code></pre>
`;
