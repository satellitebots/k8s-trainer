# desc: incident drill: five things broken in one namespace (selectors, images, config, probes, ports)
# scope: ns
TITLE="broken app incident"; SCOPE=ns; TIMEBOX=25; NS=cka-d11
tasks() { cat <<T
 Namespace $NS is on fire. Fix everything without deleting the Deployments or Services
 (recreating a bare pod is fine). A 'toolbox' pod is there for testing.
 1. Service 'web' has no endpoints. Make it route to the web pods.
 2. Deployment 'api' never becomes ready. Get both replicas running.
 3. Pod 'cfg-app' is stuck. It expects ConfigMap 'app-settings' with MODE=prod.
 4. Deployment 'worker' is Running but 0 pods are Ready. Fix it.
 5. 'wget -qO- http://api.$NS' from toolbox must return the nginx page.
 6. Pod 'crasher' keeps restarting. Write the exact error line it prints to $ANS/d11-crash.txt
T
}
setup() {
  mkns "$NS"; rm -f "$ANS/d11-crash.txt"
  k -n "$NS" create deploy web --image="$IMG" --replicas=2 --port=80 >/dev/null
  k -n "$NS" create svc clusterip web --tcp=80:80 >/dev/null
  k -n "$NS" patch svc web -p '{"spec":{"selector":{"app":"web-frontend"}}}' >/dev/null
  k -n "$NS" create deploy api --image="${IMG}-typo" --replicas=2 --port=80 >/dev/null
  k -n "$NS" create svc clusterip api --tcp=80:8080 >/dev/null
  k -n "$NS" apply -f - >/dev/null <<Y
apiVersion: v1
kind: Pod
metadata: { name: cfg-app, labels: { app: cfg-app } }
spec:
  containers:
  - name: app
    image: $BUSY
    command: [sh, -c, 'echo mode=\$MODE; sleep 36000']
    env: [{ name: MODE, valueFrom: { configMapKeyRef: { name: app-settings, key: MODE } } }]
---
apiVersion: apps/v1
kind: Deployment
metadata: { name: worker }
spec:
  replicas: 2
  selector: { matchLabels: { app: worker } }
  template:
    metadata: { labels: { app: worker } }
    spec:
      containers:
      - name: nginx
        image: $IMG
        readinessProbe: { httpGet: { path: /, port: 8080 }, periodSeconds: 3 }
---
apiVersion: v1
kind: Pod
metadata: { name: crasher }
spec:
  containers:
  - name: app
    image: $BUSY
    command: [sh, -c, 'echo starting up; sleep 2; echo "FATAL: DB_URL is not set, refusing to start"; exit 1']
Y
  k -n "$NS" run toolbox --image="$BUSY" --restart=Never -- sleep 36000 >/dev/null
  wait_ready "$NS" run=toolbox
  say "incident open. Start the clock."
}
check() {
  t  "web has endpoints"                     bash -c "$KC -n $NS get endpointslices -l kubernetes.io/service-name=web -o jsonpath='{.items[*].endpoints[*].addresses[0]}' | grep -q ."
  t  "web reachable from toolbox"            in_pod "$NS" toolbox wget -qO- -T 3 http://web
  eq "api has 2 ready replicas"              "2" "$(k -n $NS get deploy api -o jsonpath='{.status.readyReplicas}' 2>/dev/null)"
  eq "cfg-app Running"                       "Running" "$(k -n $NS get pod cfg-app -o jsonpath='{.status.phase}' 2>/dev/null)"
  eq "app-settings MODE=prod"                "prod" "$(k -n $NS get cm app-settings -o jsonpath='{.data.MODE}' 2>/dev/null)"
  eq "worker has 2 ready replicas"           "2" "$(k -n $NS get deploy worker -o jsonpath='{.status.readyReplicas}' 2>/dev/null)"
  t  "api Service serves nginx from toolbox" bash -c "$KC -n $NS exec toolbox -- wget -qO- -T 3 http://api 2>/dev/null | grep -qi nginx"
  file_eq "d11-crash.txt has the error line" "$ANS/d11-crash.txt" "FATAL: DB_URL is not set, refusing to start"
}
reset() { rmns; }
