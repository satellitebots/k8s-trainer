# desc: drain a worker node respecting a PodDisruptionBudget (moves workloads off one node)
# scope: ns
TITLE="drain a node"; SCOPE=ns; TIMEBOX=10; NS=cka-d3
tasks() { cat <<T
 Target node: $(state_get node || echo "<chosen at setup>")
 1. Drain the target node: cordoned, no $NS pods left on it (DaemonSets stay).
 2. Deployment 'web' in $NS back to 4 ready replicas on other nodes.
 3. Write the number of currently schedulable nodes to $ANS/d3-schedulable.txt
 Leave the node cordoned. 'reset' uncordons it.
T
}
setup() {
  local n="${CKA_NODE:-$(first_worker)}"
  [[ -n "$n" ]] || die "no worker node found; set CKA_NODE=<node>"
  echo "This will ask you to drain node: ${B}$n${N}. Other workloads on it will be moved."
  if [[ -z "${CKA_YES:-}" ]]; then read -r -p "Type the node name to confirm: " c; [[ "$c" == "$n" ]] || die "not confirmed"; fi
  state_set node "$n"
  mkns "$NS"
  k -n "$NS" create deploy web --image="$IMG" --replicas=4 >/dev/null
  k -n "$NS" create pdb web-pdb --selector=app=web --min-available=2 >/dev/null
  k -n "$NS" rollout status deploy/web --timeout=120s
  rm -f "$ANS/d3-schedulable.txt"
}
check() {
  local n; n="$(state_get node)"; [[ -n "$n" ]] || die "run setup first"
  t "node $n is cordoned"                      bash -c "[[ \$($KC get node $n -o jsonpath='{.spec.unschedulable}') == true ]]"
  t "no $NS pods remain on $n"                 bash -c "[[ -z \$($KC -n $NS get pods --field-selector spec.nodeName=$n -o name) ]]"
  t "web has 4 ready replicas"                 bash -c "[[ \$($KC -n $NS get deploy web -o jsonpath='{.status.readyReplicas}') == 4 ]]"
  t "PDB web-pdb still exists"                 k -n "$NS" get pdb web-pdb
  file_eq "d3-schedulable.txt"                 "$ANS/d3-schedulable.txt" "$(k get nodes -o jsonpath='{range .items[*]}{.spec.unschedulable}{"\n"}{end}' | grep -vc true)"
}
reset() { local n; n="$(state_get node)"; [[ -n "$n" ]] && k uncordon "$n" >/dev/null; rmns; }
