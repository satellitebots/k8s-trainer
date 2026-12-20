# desc: ClusterIP, NodePort, headless Services, traffic policy and DNS lookups
# scope: ns
TITLE="services and DNS"; SCOPE=ns; TIMEBOX=15; NS=cka-d8
NP="${CKA_NODEPORT:-30880}"
tasks() { cat <<T
 Deployment 'backend' (labels app=backend, 3 replicas, port 80) exists in $NS, plus a 'toolbox' pod.
 1. ClusterIP Service 'backend' on port 80 selecting the backend pods.
 2. NodePort Service 'backend-np': port 80 -> targetPort 80, nodePort $NP, externalTrafficPolicy Local.
 3. Headless Service 'backend-hl' (clusterIP None) on port 80 for the same pods.
 4. From the toolbox pod, look up backend.$NS.svc.cluster.local and write the IP it returns to $ANS/d8-ip.txt
 5. Write the cluster DNS Service IP (the kube-dns / rke2-coredns Service in kube-system) to $ANS/d8-dns.txt
 6. Write how many A records backend-hl.$NS returns to $ANS/d8-hl.txt
T
}
setup() {
  mkns "$NS"; rm -f "$ANS"/d8-{ip,dns,hl}.txt
  k -n "$NS" create deploy backend --image="$IMG" --replicas=3 --port=80 >/dev/null
  k -n "$NS" run toolbox --image="$BUSY" --restart=Never -- sleep 36000 >/dev/null
  k -n "$NS" rollout status deploy/backend --timeout=120s; wait_ready "$NS" run=toolbox
}
check() {
  local ip; ip="$(k -n $NS get svc backend -o jsonpath='{.spec.clusterIP}' 2>/dev/null)"
  t  "service backend exists (ClusterIP)"      bash -c "[[ \$($KC -n $NS get svc backend -o jsonpath='{.spec.type}') == ClusterIP ]]"
  t  "backend has 3 endpoints"                 bash -c "[[ \$($KC -n $NS get endpointslices -l kubernetes.io/service-name=backend -o jsonpath='{.items[*].endpoints[*].addresses[0]}' | wc -w) -eq 3 ]]"
  t  "backend answers HTTP from toolbox"       in_pod "$NS" toolbox wget -qO- -T 3 http://backend
  eq "backend-np type NodePort"                "NodePort" "$(k -n $NS get svc backend-np -o jsonpath='{.spec.type}' 2>/dev/null)"
  eq "backend-np nodePort $NP"                 "$NP" "$(k -n $NS get svc backend-np -o jsonpath='{.spec.ports[0].nodePort}' 2>/dev/null)"
  eq "backend-np externalTrafficPolicy Local"  "Local" "$(k -n $NS get svc backend-np -o jsonpath='{.spec.externalTrafficPolicy}' 2>/dev/null)"
  eq "backend-hl is headless"                  "None" "$(k -n $NS get svc backend-hl -o jsonpath='{.spec.clusterIP}' 2>/dev/null)"
  file_eq "d8-ip.txt is backend's ClusterIP"   "$ANS/d8-ip.txt" "$ip"
  local dns; dns="$(k -n kube-system get svc -l k8s-app=kube-dns -o jsonpath='{.items[0].spec.clusterIP}' 2>/dev/null)"
  [[ -z "$dns" ]] && dns="$(k -n kube-system get svc rke2-coredns-rke2-coredns -o jsonpath='{.spec.clusterIP}' 2>/dev/null)"
  file_eq "d8-dns.txt is the DNS Service IP"   "$ANS/d8-dns.txt" "$dns"
  file_eq "d8-hl.txt is 3"                     "$ANS/d8-hl.txt" "3"
}
reset() { rmns; }
