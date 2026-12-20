# desc: node labels, nodeSelector/affinity, taints and tolerations, quota, LimitRange, QoS
# scope: ns
TITLE="scheduling"; SCOPE=ns; TIMEBOX=20; NS=cka-d6
tasks() { cat <<T
 Target node: $(state_get node || echo "<chosen at setup>")  (label and taint changes are undone by reset)
 1. Label the target node cka-disk=ssd.
 2. Deployment 'fast' ($IMG, 2 replicas) in $NS that may ONLY run on nodes labeled cka-disk=ssd.
 3. Taint the target node cka-dedicated=batch:NoSchedule.
 4. Pod 'batch' ($BUSY, command: sleep 3600) in $NS that tolerates that taint AND lands on the target node.
 5. ResourceQuota 'cka-quota' in $NS: pods=10, requests.cpu=2, limits.memory=4Gi.
 6. LimitRange 'cka-limits' in $NS: default container cpu request 100m, default memory limit 256Mi.
 7. Pod 'gold' ($IMG) in $NS with QoS class Guaranteed (cpu 100m, memory 64Mi).
T
}
setup() {
  local n="${CKA_NODE:-$(first_worker)}"; [[ -n "$n" ]] || die "no worker node; set CKA_NODE"
  echo "Target node: ${B}$n${N}. You will label and taint it (NoSchedule doesn't evict running pods)."
  if [[ -z "${CKA_YES:-}" ]]; then read -r -p "Type the node name to confirm: " c; [[ "$c" == "$n" ]] || die "not confirmed"; fi
  state_set node "$n"; mkns "$NS"
}
check() {
  local n; n="$(state_get node)"; [[ -n "$n" ]] || die "run setup first"
  eq "node label cka-disk=ssd"                 "ssd" "$(k get node "$n" -o jsonpath='{.metadata.labels.cka-disk}')"
  t  "only target node has cka-disk=ssd"       bash -c "[[ \$($KC get nodes -l cka-disk=ssd --no-headers | wc -l) -eq 1 ]]"
  t  "fast has 2 ready replicas"               bash -c "[[ \$($KC -n $NS get deploy fast -o jsonpath='{.status.readyReplicas}') == 2 ]]"
  t  "fast requires cka-disk=ssd (nodeSelector or required affinity)" bash -c "$KC -n $NS get deploy fast -o json | grep -q 'cka-disk'"
  t  "all fast pods on $n"                     bash -c "[[ -z \$($KC -n $NS get pods -l app=fast -o jsonpath='{range .items[*]}{.spec.nodeName}{\"\\n\"}{end}' | grep -vx '$n') ]]"
  t  "node tainted cka-dedicated=batch:NoSchedule" bash -c "$KC get node $n -o jsonpath='{range .spec.taints[*]}{.key}={.value}:{.effect}{\"\\n\"}{end}' | grep -qx 'cka-dedicated=batch:NoSchedule'"
  eq "batch runs on $n"                        "$n" "$(k -n $NS get pod batch -o jsonpath='{.spec.nodeName}' 2>/dev/null)"
  eq "batch is Running"                        "Running" "$(k -n $NS get pod batch -o jsonpath='{.status.phase}' 2>/dev/null)"
  t  "batch tolerates the taint"               bash -c "$KC -n $NS get pod batch -o jsonpath='{.spec.tolerations[*].key}' | grep -qw cka-dedicated"
  eq "quota pods=10"                           "10" "$(k -n $NS get quota cka-quota -o jsonpath='{.spec.hard.pods}' 2>/dev/null)"
  eq "quota requests.cpu=2"                    "2"  "$(k -n $NS get quota cka-quota -o jsonpath='{.spec.hard.requests\.cpu}' 2>/dev/null)"
  eq "quota limits.memory=4Gi"                 "4Gi" "$(k -n $NS get quota cka-quota -o jsonpath='{.spec.hard.limits\.memory}' 2>/dev/null)"
  eq "limitrange default cpu request 100m"     "100m" "$(k -n $NS get limitrange cka-limits -o jsonpath='{.spec.limits[0].defaultRequest.cpu}' 2>/dev/null)"
  eq "limitrange default memory limit 256Mi"   "256Mi" "$(k -n $NS get limitrange cka-limits -o jsonpath='{.spec.limits[0].default.memory}' 2>/dev/null)"
  eq "gold QoS Guaranteed"                     "Guaranteed" "$(k -n $NS get pod gold -o jsonpath='{.status.qosClass}' 2>/dev/null)"
}
reset() { local n; n="$(state_get node)"; rmns; [[ -n "$n" ]] && { k label node "$n" cka-disk- >/dev/null 2>&1; k taint node "$n" cka-dedicated- >/dev/null 2>&1; }; true; }
