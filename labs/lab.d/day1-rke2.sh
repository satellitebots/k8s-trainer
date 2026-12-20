# desc: find your way around an RKE2 node (run as root on a server node)
# scope: node
TITLE="RKE2 orientation"; SCOPE=node; TIMEBOX=15
tasks() { cat <<T
 Answer each into a file in $ANS (one value per file, nothing else):
 1. d1-manifests.txt  - directory the kubelet watches for static pod manifests on this node
 2. d1-crisock.txt    - path of the containerd socket RKE2 uses
 3. d1-cni.txt        - name of the CNI DaemonSet running in kube-system (just the name)
 4. d1-routing.txt    - Cilium's routing mode from its config ("tunnel" or "native")
 5. d1-etcd.txt       - number of etcd pods in the cluster
 6. d1-k8sver.txt     - this node's kubelet version exactly as kubectl shows it
T
}
setup() { rm -f "$ANS"/d1-{manifests,crisock,cni,routing,etcd,k8sver}.txt; is_rke2 || warn "this doesn't look like an RKE2 node; answers will still be graded against what's here"; }
check() {
  local man=/var/lib/rancher/rke2/agent/pod-manifests sock=/run/k3s/containerd/containerd.sock
  [[ -d $man ]] || man=/etc/kubernetes/manifests
  [[ -S $sock ]] || sock=/run/containerd/containerd.sock
  file_eq "static pod manifest dir" "$ANS/d1-manifests.txt" "$man"
  file_eq "containerd socket"       "$ANS/d1-crisock.txt"   "$sock"
  local cni; cni="$(k -n kube-system get ds -o name | sed 's#.*/##' | grep -E -m1 '^(cilium|rke2-canal|canal|calico-node|kube-flannel-ds)$')"
  file_eq "CNI DaemonSet name"      "$ANS/d1-cni.txt"       "$cni"
  local rm; rm="$(jp -n kube-system get cm cilium-config -o jsonpath='{.data.routing-mode}')"
  [[ -z "$rm" ]] && { tun="$(jp -n kube-system get cm cilium-config -o jsonpath='{.data.tunnel}')"; [[ "$tun" == disabled ]] && rm=native || rm=tunnel; }
  file_eq "Cilium routing mode"     "$ANS/d1-routing.txt"   "$rm"
  file_eq "etcd pod count"          "$ANS/d1-etcd.txt"      "$(k -n kube-system get pods -l component=etcd --no-headers | wc -l | tr -d ' ')"
  file_eq "kubelet version"         "$ANS/d1-k8sver.txt"    "$(k get node "$(this_node)" -o jsonpath='{.status.nodeInfo.kubeletVersion}' 2>/dev/null || k get nodes -o jsonpath='{.items[0].status.nodeInfo.kubeletVersion}')"
}
reset() { :; }
