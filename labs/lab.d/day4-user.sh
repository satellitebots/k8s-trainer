# desc: create a certificate user via the CSR API, standalone kubeconfig, group RBAC
# scope: ns
TITLE="CSR user + kubeconfig"; SCOPE=ns; TIMEBOX=15; NS=cka-d4u
KCF="$ANS/jane.kubeconfig"
tasks() { cat <<T
 1. Key + CSR for user cka-jane (group cka-devs). Submit CSR object 'cka-jane'
    (signer kubernetes.io/kube-apiserver-client) and approve it.
 2. Standalone kubeconfig at $KCF: cluster, user (embedded certs), context with
    default namespace $NS, set as current-context.
 3. Group cka-devs gets ClusterRole 'edit' in $NS only.
T
}
setup() { mkns "$NS"; rm -f "$KCF"; k delete csr cka-jane --ignore-not-found >/dev/null; }
check() {
  t "CSR cka-jane is approved and issued"      bash -c "$KC get csr cka-jane -o jsonpath='{.status.certificate}' | grep -q ."
  t "kubeconfig file exists"                   test -s "$KCF"
  t "kubeconfig authenticates"                 k --kubeconfig="$KCF" auth whoami
  t "identity is cka-jane"                     bash -c "$KC --kubeconfig='$KCF' auth whoami -o jsonpath='{.status.userInfo.username}' | grep -qx cka-jane"
  t "identity has group cka-devs"              bash -c "$KC --kubeconfig='$KCF' auth whoami -o jsonpath='{.status.userInfo.groups}' | grep -q cka-devs"
  t "default namespace is $NS"                 bash -c "[[ \$($KC --kubeconfig='$KCF' config view --minify -o jsonpath='{..namespace}') == $NS ]]"
  t "jane can create deployments in $NS"       bash -c "[[ \$($KC --kubeconfig='$KCF' auth can-i create deployments.apps -n $NS) == yes ]]"
  t "jane cannot list nodes"                   bash -c "[[ \$($KC --kubeconfig='$KCF' auth can-i list nodes) == no ]]"
  t "jane cannot create deployments in default" bash -c "[[ \$($KC --kubeconfig='$KCF' auth can-i create deployments.apps -n default) == no ]]"
  t "permission comes from the group (binding subject is Group cka-devs)" bash -c "$KC -n $NS get rolebinding -o jsonpath='{range .items[*]}{.subjects[*].kind}:{.subjects[*].name}{\"\\n\"}{end}' | grep -q 'Group:cka-devs'"
}
reset() { rmns; k delete csr cka-jane --ignore-not-found >/dev/null; }
