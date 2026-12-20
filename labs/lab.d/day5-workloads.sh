# desc: rollout, bad deploy + rollback, ConfigMap/Secret wiring, probes, HPA
# scope: ns
TITLE="workloads"; SCOPE=ns; TIMEBOX=20; NS=cka-d5
IMG2="${CKA_IMG2:-nginx:1.28}"
tasks() { cat <<T
 Deployment 'shop' (3 replicas, $IMG) already exists in $NS.
 1. Update shop to $IMG2, recording change-cause "upgrade to $IMG2".
 2. Then "deploy" the bad image nginx:does-not-exist, see it stall, and roll back so shop runs $IMG2 again.
 3. Create ConfigMap shop-cfg (THEME=dark) and expose it to the container as env var THEME.
 4. Create Secret shop-db (password=Sup3r) and mount it read-only at /etc/db.
 5. Give the container a cpu request of 50m and a readinessProbe: HTTP GET / on port 80.
 6. Create an HPA named shop: min 3, max 6, target 60% CPU.
 End state: 3 ready replicas.
T
}
setup() {
  mkns "$NS"
  k -n "$NS" create deploy shop --image="$IMG" --replicas=3 >/dev/null
  k -n "$NS" annotate deploy shop kubernetes.io/change-cause="initial $IMG" >/dev/null
  k -n "$NS" rollout status deploy/shop --timeout=120s
}
jpd() { k -n "$NS" get deploy shop -o jsonpath="$1" 2>/dev/null; }
check() {
  eq "image is $IMG2"                            "$IMG2" "$(jpd '{.spec.template.spec.containers[0].image}')"
  t  "rollout went through a rollback (revision >= 4)" bash -c "[[ \$($KC -n $NS get deploy shop -o jsonpath='{.metadata.annotations.deployment\.kubernetes\.io/revision}') -ge 4 ]]"
  t  "a revision's change-cause mentions $IMG2"  bash -c "$KC -n $NS rollout history deploy/shop | grep -q 'upgrade to $IMG2'"
  t  "env THEME comes from configmap shop-cfg"   bash -c "[[ \$($KC -n $NS get deploy shop -o jsonpath='{.spec.template.spec.containers[0].env[?(@.name==\"THEME\")].valueFrom.configMapKeyRef.name}') == shop-cfg ]] || $KC -n $NS get deploy shop -o jsonpath='{.spec.template.spec.containers[0].envFrom[*].configMapRef.name}' | grep -qw shop-cfg"
  eq "configmap THEME=dark"                      "dark" "$(k -n $NS get cm shop-cfg -o jsonpath='{.data.THEME}' 2>/dev/null)"
  eq "secret password=Sup3r"                     "Sup3r" "$(k -n $NS get secret shop-db -o jsonpath='{.data.password}' 2>/dev/null | base64 -d 2>/dev/null)"
  t  "secret shop-db is a volume"                bash -c "$KC -n $NS get deploy shop -o jsonpath='{.spec.template.spec.volumes[*].secret.secretName}' | grep -qw shop-db"
  t  "mounted read-only at /etc/db"              bash -c "$KC -n $NS get deploy shop -o jsonpath='{range .spec.template.spec.containers[0].volumeMounts[*]}{.mountPath}={.readOnly}{\"\\n\"}{end}' | grep -qx '/etc/db=true'"
  eq "cpu request 50m"                           "50m" "$(jpd '{.spec.template.spec.containers[0].resources.requests.cpu}')"
  eq "readinessProbe httpGet port 80"            "80" "$(jpd '{.spec.template.spec.containers[0].readinessProbe.httpGet.port}')"
  eq "hpa min 3"                                 "3"  "$(k -n $NS get hpa shop -o jsonpath='{.spec.minReplicas}' 2>/dev/null)"
  eq "hpa max 6"                                 "6"  "$(k -n $NS get hpa shop -o jsonpath='{.spec.maxReplicas}' 2>/dev/null)"
  eq "hpa target 60% cpu"                        "60" "$(k -n $NS get hpa shop -o jsonpath='{.spec.metrics[0].resource.target.averageUtilization}' 2>/dev/null)"
  t  "3 ready replicas"                          bash -c "[[ \$($KC -n $NS get deploy shop -o jsonpath='{.status.readyReplicas}') -ge 3 ]]"
}
reset() { rmns; }
