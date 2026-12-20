# desc: imperative kubectl speed run (pods, deployments, services, configmaps, output to files)
# scope: ns
TITLE="kubectl speed run"; SCOPE=ns; TIMEBOX=12; NS=cka-d1
tasks() { cat <<T
 1. In namespace $NS create pod 'web' (image $IMG) with label tier=front and containerPort 80.
 2. Create deployment 'api' (image $IMG) with 3 replicas in $NS.
 3. Expose deployment 'api' as ClusterIP service 'api-svc', port 8080 -> targetPort 80.
 4. Create configmap 'app-cfg' in $NS with MODE=prod and LOG=debug.
 5. Write the names of all pods in kube-system, sorted by creation time (oldest first),
    one per line, to $ANS/d1-pods.txt
 6. Write "<node-name> <kubelet-version>" for every node, one per line, to $ANS/d1-nodes.txt
T
}
setup() { mkns "$NS"; rm -f "$ANS/d1-pods.txt" "$ANS/d1-nodes.txt"; }
check() {
  t "pod web exists with image $IMG"       bash -c "[[ \$($KC -n $NS get pod web -o jsonpath='{.spec.containers[0].image}') == '$IMG' ]]"
  t "pod web has label tier=front"         bash -c "[[ \$($KC -n $NS get pod web -o jsonpath='{.metadata.labels.tier}') == front ]]"
  t "pod web declares containerPort 80"    bash -c "[[ \$($KC -n $NS get pod web -o jsonpath='{.spec.containers[0].ports[0].containerPort}') == 80 ]]"
  t "deployment api has 3 ready replicas"  bash -c "[[ \$($KC -n $NS get deploy api -o jsonpath='{.status.readyReplicas}') == 3 ]]"
  t "service api-svc port 8080"            bash -c "[[ \$($KC -n $NS get svc api-svc -o jsonpath='{.spec.ports[0].port}') == 8080 ]]"
  t "service api-svc targetPort 80"        bash -c "[[ \$($KC -n $NS get svc api-svc -o jsonpath='{.spec.ports[0].targetPort}') == 80 ]]"
  t "service api-svc has endpoints"        bash -c "$KC -n $NS get endpointslices -l kubernetes.io/service-name=api-svc -o jsonpath='{.items[*].endpoints[*].addresses[*]}' | grep -q ."
  t "configmap MODE=prod"                  bash -c "[[ \$($KC -n $NS get cm app-cfg -o jsonpath='{.data.MODE}') == prod ]]"
  t "configmap LOG=debug"                  bash -c "[[ \$($KC -n $NS get cm app-cfg -o jsonpath='{.data.LOG}') == debug ]]"
  file_eq "d1-pods.txt matches the cluster" "$ANS/d1-pods.txt" "$(k -n kube-system get pods --sort-by=.metadata.creationTimestamp -o custom-columns=N:.metadata.name --no-headers)"
  file_eq "d1-nodes.txt matches the cluster" "$ANS/d1-nodes.txt" "$(k get nodes -o jsonpath='{range .items[*]}{.metadata.name} {.status.nodeInfo.kubeletVersion}{"\n"}{end}')"
}
reset() { rmns; }
