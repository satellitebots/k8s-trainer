# desc: fix a broken static pod on a node (two faults), and read node health (run as root on the node)
# scope: node
TITLE="node troubleshooting"; SCOPE=node; TIMEBOX=20
MANDIR=/var/lib/rancher/rke2/agent/pod-manifests; [[ -d $MANDIR ]] || MANDIR=/etc/kubernetes/manifests
tasks() { cat <<T
 A static pod 'cka-broken' (namespace kube-system) on THIS node never starts. Its manifest is in $MANDIR.
 1. Find out why using crictl, the kubelet log, and events. Fix it so the mirror pod is Running with image $IMG.
    There is more than one fault. The app config it expects should contain: mode=prod
 2. Write this node's MemoryPressure condition status (True/False) to $ANS/d12-mem.txt
 3. Write this node's container runtime version exactly as 'kubectl get node -o wide' shows it to $ANS/d12-cri.txt
 Hints: RKE2 kubelet log is /var/lib/rancher/rke2/agent/logs/kubelet.log
T
}
NODE() { k get nodes -o name | sed 's#node/##' | grep -x -m1 -e "$(hostname -s)" -e "$(hostname -f)" || hostname -s; }
setup() {
  rm -f "$ANS/d12-mem.txt" "$ANS/d12-cri.txt" /etc/cka/app.conf
  cat > "$MANDIR/cka-broken.yaml" <<Y
apiVersion: v1
kind: Pod
metadata: { name: cka-broken, namespace: kube-system, labels: { app: cka-broken } }
spec:
  containers:
  - name: app
    image: ${IMG}-nope
    volumeMounts: [{ name: cfg, mountPath: /etc/app/app.conf, readOnly: true }]
  volumes:
  - name: cfg
    hostPath: { path: /etc/cka/app.conf, type: File }
Y
  say "static pod dropped on $(NODE). Go."
}
check() {
  local n mp; n="$(NODE)"; mp="cka-broken-$n"
  t  "manifest still in $MANDIR"              test -f "$MANDIR/cka-broken.yaml"
  t  "/etc/cka/app.conf contains mode=prod"   grep -qx 'mode=prod' /etc/cka/app.conf
  eq "mirror pod image is $IMG"               "$IMG" "$(k -n kube-system get pod "$mp" -o jsonpath='{.spec.containers[0].image}' 2>/dev/null)"
  eq "mirror pod Running"                     "Running" "$(k -n kube-system get pod "$mp" -o jsonpath='{.status.phase}' 2>/dev/null)"
  t  "app sees the config file"               bash -c "$KC -n kube-system exec $mp -- cat /etc/app/app.conf | grep -qx mode=prod"
  file_eq "d12-mem.txt"                       "$ANS/d12-mem.txt" "$(k get node "$n" -o jsonpath='{.status.conditions[?(@.type=="MemoryPressure")].status}')"
  file_eq "d12-cri.txt"                       "$ANS/d12-cri.txt" "$(k get node "$n" -o jsonpath='{.status.nodeInfo.containerRuntimeVersion}')"
}
reset() { rm -f "$MANDIR/cka-broken.yaml" /etc/cka/app.conf; rmdir /etc/cka 2>/dev/null; true; }
