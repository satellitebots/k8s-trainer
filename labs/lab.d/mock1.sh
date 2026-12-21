# desc: MOCK EXAM 1: 17 weighted tasks across all domains, 2 hours, pass at 66%
# scope: ns
TITLE="Mock exam 1"; SCOPE=ns; TIMEBOX=120; NS=cka-m1; MOCK=1
IMG2="${CKA_IMG2:-nginx:1.28}"
tasks() { cat <<T
 All work in namespace $NS unless stated. Cluster-scoped objects are prefixed cka-m1.
  1 [4 pts] Pod m1-pod ($IMG), label tier=web, requests cpu 100m / memory 64Mi.
  2 [5 pts] Deployment m1-web ($IMG, 3 replicas) + ClusterIP Service m1-web, port 8080 -> 80.
  3 [3 pts] Scale deployment m1-scale to 4 replicas.
  4 [6 pts] Update deployment m1-roll to $IMG2 and record change-cause "m1 upgrade".
  5 [5 pts] ConfigMap m1-cfg (COLOR=blue); pod m1-cfgpod ($BUSY, sleep 3600) mounting it at /cfg.
  6 [7 pts] ServiceAccount m1-sa that can only get and list pods in $NS (test with auth can-i).
  7 [7 pts] NetworkPolicy so pods app=m1-db accept ingress ONLY from pods app=m1-api, on TCP 80.
  8 [5 pts] PV cka-m1-pv (2Gi, RWO, Retain, class cka-m1, hostPath /tmp/cka-m1) and PVC m1-pvc (1Gi, class cka-m1) bound to it.
  9 [5 pts] Pod m1-sidecar: container 'writer' ($BUSY) appends date to /log/out.log every 2s; container 'reader'
          ($BUSY) runs tail -F /log/out.log; they share an emptyDir. 'kubectl logs m1-sidecar -c reader' shows dates.
 10 [7 pts] Deployment m1-broken never becomes ready. Fix it (2 ready replicas).
 11 [6 pts] Service m1-svc has no endpoints. Fix it so it routes to the m1-app pods.
 12 [4 pts] Write "<node-name> <InternalIP>" for every node, sorted by name, to $ANS/m1-nodes.txt
 13 [5 pts] HPA m1-web for deployment m1-web: min 3, max 5, 70% CPU.
 14 [6 pts] Job m1-job ($BUSY, echo done): 3 completions, parallelism 2. It must finish.
 15 [4 pts] CronJob m1-cron ($BUSY, date) every 30 minutes, keeping 2 successful jobs in history.
 16 [6 pts] PriorityClass cka-m1-high (value 1000000); pod m1-prio ($IMG) using it, Running.
 17 [5 pts] Pod m1-cp ($BUSY, sleep 3600) that runs on a control plane node.
T
}
setup() {
  mkns "$NS"; rm -f "$ANS/m1-nodes.txt"
  k -n $NS create deploy m1-scale --image="$IMG" --replicas=1 >/dev/null
  k -n $NS create deploy m1-roll --image="$IMG" --replicas=2 >/dev/null
  k -n $NS create deploy m1-broken --image="${IMG}-oops" --replicas=2 >/dev/null
  k -n $NS create deploy m1-app --image="$IMG" --replicas=2 >/dev/null
  k -n $NS create svc clusterip m1-svc --tcp=80:80 >/dev/null
  k -n $NS patch svc m1-svc -p '{"spec":{"selector":{"app":"m1-ap"}}}' >/dev/null
  for p in m1-db m1-api m1-other; do
    k -n $NS run $p --image="$BUSY" --labels=app=$p --restart=Never -- sh -c 'mkdir -p /www && echo ok > /www/index.html && httpd -f -p 80 -h /www' >/dev/null
  done
  k -n $NS expose pod m1-db --port=80 >/dev/null
  wait_ready "$NS" app=m1-db; wait_ready "$NS" app=m1-api; wait_ready "$NS" app=m1-other
  say "Mock exam 1 ready. 120 minutes. Start the clock. './labs/cka mock1 info' shows the tasks again."
}
J() { k -n $NS get "$@" 2>/dev/null; }
check() {
  w 4 "m1-pod image, label, requests" bash -c "[[ \$($KC -n $NS get pod m1-pod -o jsonpath='{.spec.containers[0].image}|{.metadata.labels.tier}|{.spec.containers[0].resources.requests.cpu}|{.spec.containers[0].resources.requests.memory}') == '$IMG|web|100m|64Mi' ]]"
  w 5 "m1-web 3 ready + service 8080->80" bash -c "[[ \$($KC -n $NS get deploy m1-web -o jsonpath='{.status.readyReplicas}') == 3 && \$($KC -n $NS get svc m1-web -o jsonpath='{.spec.ports[0].port}/{.spec.ports[0].targetPort}') == 8080/80 ]]"
  w 3 "m1-scale has 4 replicas" bash -c "[[ \$($KC -n $NS get deploy m1-scale -o jsonpath='{.spec.replicas}') == 4 ]]"
  w 6 "m1-roll on $IMG2 with change-cause" bash -c "[[ \$($KC -n $NS get deploy m1-roll -o jsonpath='{.spec.template.spec.containers[0].image}') == '$IMG2' ]] && $KC -n $NS rollout history deploy/m1-roll | grep -q 'm1 upgrade'"
  w 5 "m1-cfgpod mounts m1-cfg at /cfg" bash -c "$KC -n $NS exec m1-cfgpod -- cat /cfg/COLOR | grep -qx blue"
  w 7 "m1-sa: get/list pods yes, delete pods/get secrets no" bash -c "a='--as=system:serviceaccount:$NS:m1-sa'; [[ \$($KC auth can-i get pods -n $NS \$a) == yes && \$($KC auth can-i list pods -n $NS \$a) == yes && \$($KC auth can-i delete pods -n $NS \$a) == no && \$($KC auth can-i get secrets -n $NS \$a) == no ]]"
  w 7 "m1-db reachable from m1-api only" bash -c "$KC -n $NS exec m1-api -- wget -qO- -T 3 http://m1-db >/dev/null 2>&1 && ! $KC -n $NS exec m1-other -- wget -qO- -T 3 http://m1-db >/dev/null 2>&1"
  w 5 "m1-pvc bound to cka-m1-pv (2Gi Retain)" bash -c "[[ \$($KC -n $NS get pvc m1-pvc -o jsonpath='{.spec.volumeName}') == cka-m1-pv && \$($KC get pv cka-m1-pv -o jsonpath='{.spec.persistentVolumeReclaimPolicy}/{.spec.capacity.storage}') == Retain/2Gi ]]"
  w 5 "m1-sidecar reader shows dates from shared emptyDir" bash -c "$KC -n $NS get pod m1-sidecar -o jsonpath='{.spec.volumes[*].emptyDir}' | grep -q . && [[ -n \$($KC -n $NS logs m1-sidecar -c reader --tail=1) ]]"
  w 7 "m1-broken 2 ready" bash -c "[[ \$($KC -n $NS get deploy m1-broken -o jsonpath='{.status.readyReplicas}') == 2 ]]"
  w 6 "m1-svc has endpoints" bash -c "$KC -n $NS get endpointslices -l kubernetes.io/service-name=m1-svc -o jsonpath='{.items[*].endpoints[*].addresses[0]}' | grep -q ."
  w 4 "m1-nodes.txt correct" bash -c "diff <(tr -s ' ' < $ANS/m1-nodes.txt | sed '/^\$/d') <($KC get nodes -o jsonpath='{range .items[*]}{.metadata.name} {.status.addresses[?(@.type==\"InternalIP\")].address}{\"\\n\"}{end}' | sort | sed '/^\$/d')"
  w 5 "HPA m1-web 3-5 @70%" bash -c "[[ \$($KC -n $NS get hpa m1-web -o jsonpath='{.spec.minReplicas}/{.spec.maxReplicas}/{.spec.metrics[0].resource.target.averageUtilization}') == 3/5/70 ]]"
  w 6 "m1-job: 3 completions, parallelism 2, succeeded" bash -c "[[ \$($KC -n $NS get job m1-job -o jsonpath='{.spec.completions}/{.spec.parallelism}/{.status.succeeded}') == 3/2/3 ]]"
  w 4 "m1-cron every 30 min, history 2" bash -c "[[ \$($KC -n $NS get cronjob m1-cron -o jsonpath='{.spec.schedule}|{.spec.successfulJobsHistoryLimit}') == '*/30 * * * *|2' ]]"
  w 6 "m1-prio uses cka-m1-high and is Running" bash -c "[[ \$($KC get pc cka-m1-high -o jsonpath='{.value}') == 1000000 && \$($KC -n $NS get pod m1-prio -o jsonpath='{.spec.priorityClassName}/{.status.phase}') == cka-m1-high/Running ]]"
  w 5 "m1-cp runs on a control plane node" bash -c "n=\$($KC -n $NS get pod m1-cp -o jsonpath='{.spec.nodeName}'); [[ -n \$n && \$($KC -n $NS get pod m1-cp -o jsonpath='{.status.phase}') == Running ]] && $KC get node \$n --show-labels | grep -q 'node-role.kubernetes.io/control-plane'"
}
reset() { rmns; k delete pv cka-m1-pv --ignore-not-found >/dev/null; k delete pc cka-m1-high --ignore-not-found >/dev/null; true; }
