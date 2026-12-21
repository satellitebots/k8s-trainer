# desc: run workloads under Pod Security "restricted" (what RKE2 profile: cis enforces)
# scope: ns
TITLE="PSA restricted"; SCOPE=ns; TIMEBOX=15; NS=cka-gov
tasks() { cat <<T
 Namespace $NS enforces Pod Security "restricted" (labels set by setup; don't change them).
 1. Deployment 'secure-web' (2 replicas) using an unprivileged nginx image, e.g. nginxinc/nginx-unprivileged:1.27
    (listens on 8080), that is admitted and Ready.
 2. Pod 'secure-sh' ($BUSY, sleep 3600) admitted and Running.
 Both must satisfy restricted: runAsNonRoot, allowPrivilegeEscalation false, capabilities drop ALL,
 seccompProfile RuntimeDefault.
 3. Write the exact PSA level enforced on namespace kube-system (label value, or "none") to $ANS/gov-ks.txt
T
}
setup() {
  k create ns "$NS" --dry-run=client -o yaml | k label --local -f - cka-trainer=true "cka-lab=$LAB_ID" \
    pod-security.kubernetes.io/enforce=restricted pod-security.kubernetes.io/warn=restricted -o yaml | k apply -f - >/dev/null
  rm -f "$ANS/gov-ks.txt"
  say "try: kubectl -n $NS run test --image=$IMG   (watch it get rejected, read the message)"
}
check() {
  eq "namespace still enforces restricted"     "restricted" "$(k get ns $NS -o jsonpath='{.metadata.labels.pod-security\.kubernetes\.io/enforce}')"
  t  "secure-web has 2 ready replicas"         bash -c "[[ \$($KC -n $NS get deploy secure-web -o jsonpath='{.status.readyReplicas}') == 2 ]]"
  eq "secure-sh Running"                       "Running" "$(k -n $NS get pod secure-sh -o jsonpath='{.status.phase}' 2>/dev/null)"
  t  "secure-sh drops ALL capabilities"        bash -c "$KC -n $NS get pod secure-sh -o jsonpath='{.spec.containers[0].securityContext.capabilities.drop}' | grep -q ALL"
  local v; v="$(k get ns kube-system -o jsonpath='{.metadata.labels.pod-security\.kubernetes\.io/enforce}')"
  file_eq "gov-ks.txt"                         "$ANS/gov-ks.txt" "${v:-none}"
}
reset() { rmns; }
