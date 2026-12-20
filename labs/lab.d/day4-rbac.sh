# desc: service account RBAC, namespaced and cluster-wide, graded with auth can-i
# scope: ns
TITLE="RBAC for a service account"; SCOPE=ns; TIMEBOX=10; NS=cka-d4
SA="system:serviceaccount:$NS:deployer"
tasks() { cat <<T
 1. Create service account 'deployer' in $NS.
 2. It may get/list/watch/create/update/patch/delete deployments in $NS,
    and get/list pods and pods/log in $NS. Nothing else there.
 3. It may get/list nodes cluster-wide via ClusterRole 'cka-node-reader'.
 4. It must NOT delete pods, read secrets, or create deployments in other namespaces.
T
}
setup() { mkns "$NS"; mkns cka-d4-other; }
can()  { [[ "$(k auth can-i "$@" --as="$SA" 2>/dev/null)" == yes ]]; }
cant() { ! can "$@"; }
check() {
  t "service account exists"                  k -n "$NS" get sa deployer
  for v in get list watch create update patch delete; do t "can $v deployments in $NS" can "$v" deployments.apps -n "$NS"; done
  t "can get pods in $NS"                     can get pods -n "$NS"
  t "can list pods in $NS"                    can list pods -n "$NS"
  t "can get pods/log in $NS"                 can get pods --subresource=log -n "$NS"
  t "can list nodes"                          can list nodes
  t "ClusterRole cka-node-reader exists"      k get clusterrole cka-node-reader
  t "cannot delete pods in $NS"               cant delete pods -n "$NS"
  t "cannot get secrets in $NS"               cant get secrets -n "$NS"
  t "cannot create deployments in cka-d4-other" cant create deployments.apps -n cka-d4-other
  t "cannot exec into pods"                   cant create pods --subresource=exec -n "$NS"
  t "cannot delete nodes"                     cant delete nodes
}
reset() { rmns; k delete clusterrole cka-node-reader --ignore-not-found >/dev/null; k get clusterrolebinding -o name | while read -r b; do k get "$b" -o jsonpath='{.subjects[*].namespace}' 2>/dev/null | grep -qw "$NS" && k delete "$b" >/dev/null; done; }
