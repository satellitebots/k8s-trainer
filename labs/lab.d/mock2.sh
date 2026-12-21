# desc: MOCK EXAM 2: 16 weighted tasks, different mix, 2 hours, pass at 66%
# scope: ns
TITLE="Mock exam 2"; SCOPE=ns; TIMEBOX=120; NS=cka-m2; MOCK=1
tasks() { cat <<T
 All work in namespace $NS unless stated. Cluster-scoped objects are prefixed cka-m2.
  1 [6 pts] Pod m2-init: an initContainer ($BUSY) writes "hello from init" to /work/index.html on an emptyDir;
          main container ($IMG) mounts the same emptyDir at /usr/share/nginx/html.
  2 [5 pts] Deployment m2-spread ($IMG, 2 replicas) whose pods prefer different nodes (podAntiAffinity, hostname).
  3 [7 pts] StatefulSet m2-db ($BUSY, sleep 3600, 2 replicas) with headless Service m2-db. m2-db-0.m2-db must resolve
          from the m2-tool pod.
  4 [5 pts] Secret m2-sec (pass=hunter2); pod m2-env ($BUSY, sleep 3600) with env DB_PASS from it.
  5 [7 pts] ClusterRole cka-m2-pv-reader (get, list persistentvolumes) bound to user m2-auditor cluster-wide.
  6 [7 pts] NetworkPolicy: pod m2-client may send traffic ONLY to m2-backend on TCP 80, plus DNS.
  7 [5 pts] Ingress m2-ing: host m2.example.com, path / (Prefix) -> service m2-backend port 80.
  8 [5 pts] ResourceQuota m2-quota: configmaps=5, secrets=5, pods=12.
  9 [6 pts] Pod m2-crash is crash-looping. Fix it so it stays Running (recreating it is fine).
 10 [6 pts] Deployment m2-pending has 0 pods running. Fix it (1 ready replica).
 11 [6 pts] Deployment m2-probe is Running but never Ready. Fix the probe.
 12 [4 pts] Write "<pod> <node>" for every pod in kube-system, sorted by pod name, to $ANS/m2-ks.txt
 13 [6 pts] PV cka-m2-pv exists. Create PVC m2-claim that binds to it, and pod m2-store ($BUSY, sleep 3600) mounting it at /data.
 14 [4 pts] Write your kubeconfig's current context name to $ANS/m2-ctx.txt
 15 [6 pts] DaemonSet m2-ds ($BUSY, sleep 3600) with a pod on EVERY node, including control plane nodes.
 16 [5 pts] ServiceAccount m2-quiet with token automount disabled; pod m2-quiet ($BUSY, sleep 3600) runs as it.
T
}
setup() {
  mkns "$NS"; rm -f "$ANS/m2-ks.txt" "$ANS/m2-ctx.txt"
  k -n $NS run m2-tool --image="$BUSY" --restart=Never -- sleep 36000 >/dev/null
  for p in m2-backend m2-other; do
    k -n $NS run $p --image="$BUSY" --labels=app=$p --restart=Never -- sh -c 'mkdir -p /www && echo ok > /www/index.html && httpd -f -p 80 -h /www' >/dev/null
    k -n $NS expose pod $p --port=80 >/dev/null
  done
  k -n $NS run m2-client --image="$BUSY" --labels=app=m2-client --restart=Never -- sleep 36000 >/dev/null
  k -n $NS run m2-crash --image="$BUSY" --restart=Never -- sh -c 'sleeep 3600' >/dev/null
  k -n $NS create deploy m2-pending --image="$IMG" >/dev/null
  k -n $NS patch deploy m2-pending -p '{"spec":{"template":{"spec":{"nodeSelector":{"disk":"quantum"}}}}}' >/dev/null
  k -n $NS apply -f - >/dev/null <<Y
apiVersion: apps/v1
kind: Deployment
metadata: { name: m2-probe }
spec:
  replicas: 1
  selector: { matchLabels: { app: m2-probe } }
  template:
    metadata: { labels: { app: m2-probe } }
    spec:
      containers:
      - name: nginx
        image: $IMG
        readinessProbe: { httpGet: { path: /healthz, port: 80 }, periodSeconds: 3 }
---
apiVersion: v1
kind: PersistentVolume
metadata: { name: cka-m2-pv }
spec:
  capacity: { storage: 512Mi }
  accessModes: [ReadWriteOnce]
  persistentVolumeReclaimPolicy: Retain
  storageClassName: cka-m2
  hostPath: { path: /tmp/cka-m2, type: DirectoryOrCreate }
Y
  wait_ready "$NS" run=m2-tool; wait_ready "$NS" app=m2-backend; wait_ready "$NS" app=m2-client
  say "Mock exam 2 ready. 120 minutes. Start the clock."
}
check() {
  w 6 "m2-init serves the init-written page" bash -c "$KC -n $NS exec m2-init -c \$($KC -n $NS get pod m2-init -o jsonpath='{.spec.containers[0].name}') -- cat /usr/share/nginx/html/index.html | grep -q 'hello from init'"
  w 5 "m2-spread has podAntiAffinity on hostname, 2 ready" bash -c "$KC -n $NS get deploy m2-spread -o jsonpath='{.spec.template.spec.affinity.podAntiAffinity}' | grep -q kubernetes.io/hostname && [[ \$($KC -n $NS get deploy m2-spread -o jsonpath='{.status.readyReplicas}') == 2 ]]"
  w 7 "m2-db StatefulSet ready and m2-db-0.m2-db resolves" bash -c "[[ \$($KC -n $NS get sts m2-db -o jsonpath='{.status.readyReplicas}') == 2 && \$($KC -n $NS get svc m2-db -o jsonpath='{.spec.clusterIP}') == None ]] && $KC -n $NS exec m2-tool -- nslookup m2-db-0.m2-db.$NS.svc.cluster.local >/dev/null"
  w 5 "m2-env has DB_PASS=hunter2 from the secret" bash -c "$KC -n $NS exec m2-env -- printenv DB_PASS | grep -qx hunter2 && $KC -n $NS get pod m2-env -o jsonpath='{.spec.containers[0].env[*].valueFrom.secretKeyRef.name}' | grep -qw m2-sec"
  w 7 "m2-auditor can list PVs, can't delete them" bash -c "[[ \$($KC auth can-i list persistentvolumes --as=m2-auditor) == yes && \$($KC auth can-i delete persistentvolumes --as=m2-auditor) == no ]] && $KC get clusterrole cka-m2-pv-reader >/dev/null"
  w 7 "m2-client egress: backend yes, other no, DNS yes" bash -c "$KC -n $NS exec m2-client -- wget -qO- -T 3 http://m2-backend >/dev/null 2>&1 && ! $KC -n $NS exec m2-client -- wget -qO- -T 3 http://m2-other >/dev/null 2>&1 && $KC -n $NS exec m2-client -- nslookup m2-backend.$NS.svc.cluster.local >/dev/null 2>&1"
  w 5 "Ingress m2-ing rule" bash -c "[[ \$($KC -n $NS get ing m2-ing -o jsonpath='{.spec.rules[0].host}|{.spec.rules[0].http.paths[0].path}|{.spec.rules[0].http.paths[0].backend.service.name}|{.spec.rules[0].http.paths[0].backend.service.port.number}') == 'm2.example.com|/|m2-backend|80' ]]"
  w 5 "ResourceQuota m2-quota" bash -c "[[ \$($KC -n $NS get quota m2-quota -o jsonpath='{.spec.hard.configmaps}/{.spec.hard.secrets}/{.spec.hard.pods}') == 5/5/12 ]]"
  w 6 "m2-crash Running" bash -c "[[ \$($KC -n $NS get pod m2-crash -o jsonpath='{.status.phase}') == Running && \$($KC -n $NS get pod m2-crash -o jsonpath='{.status.containerStatuses[0].ready}') == true ]]"
  w 6 "m2-pending 1 ready" bash -c "[[ \$($KC -n $NS get deploy m2-pending -o jsonpath='{.status.readyReplicas}') == 1 ]]"
  w 6 "m2-probe 1 ready" bash -c "[[ \$($KC -n $NS get deploy m2-probe -o jsonpath='{.status.readyReplicas}') == 1 ]]"
  w 4 "m2-ks.txt correct" bash -c "diff <(tr -s ' ' < $ANS/m2-ks.txt | sed '/^\$/d') <($KC -n kube-system get pods -o jsonpath='{range .items[*]}{.metadata.name} {.spec.nodeName}{\"\\n\"}{end}' | sort | sed '/^\$/d')"
  w 6 "m2-claim bound to cka-m2-pv, mounted by m2-store" bash -c "[[ \$($KC -n $NS get pvc m2-claim -o jsonpath='{.spec.volumeName}') == cka-m2-pv && \$($KC -n $NS get pod m2-store -o jsonpath='{.status.phase}') == Running ]] && $KC -n $NS get pod m2-store -o jsonpath='{.spec.volumes[*].persistentVolumeClaim.claimName}' | grep -qw m2-claim"
  w 4 "m2-ctx.txt is the current context" bash -c "[[ \$(tr -d ' \\n' < $ANS/m2-ctx.txt) == \$($KC config current-context) ]]"
  w 6 "m2-ds on every node" bash -c "n=\$($KC get nodes --no-headers | wc -l); [[ \$($KC -n $NS get ds m2-ds -o jsonpath='{.status.numberReady}') == \$n && \$($KC -n $NS get ds m2-ds -o jsonpath='{.status.desiredNumberScheduled}') == \$n ]]"
  w 5 "m2-quiet: SA without automount, no token in pod" bash -c "[[ \$($KC -n $NS get sa m2-quiet -o jsonpath='{.automountServiceAccountToken}') == false && \$($KC -n $NS get pod m2-quiet -o jsonpath='{.spec.serviceAccountName}') == m2-quiet ]] && ! $KC -n $NS exec m2-quiet -- ls /var/run/secrets/kubernetes.io/serviceaccount/token >/dev/null 2>&1"
}
reset() { rmns; k delete pv cka-m2-pv --ignore-not-found >/dev/null; k delete clusterrole cka-m2-pv-reader --ignore-not-found >/dev/null; k get clusterrolebinding -o name | while read -r b; do k get "$b" -o jsonpath='{.roleRef.name}' | grep -qx cka-m2-pv-reader && k delete "$b" >/dev/null; done; true; }
