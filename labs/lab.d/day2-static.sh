# desc: create a static pod on this node (run as root on the node)
# scope: node
TITLE="static pod"; SCOPE=node; TIMEBOX=8
MANDIR=/var/lib/rancher/rke2/agent/pod-manifests
[[ -d $MANDIR ]] || MANDIR=/etc/kubernetes/manifests
tasks() { cat <<T
 1. Create a static pod 'cka-static' (image $IMG, label app=cka-static) on THIS node.
 2. Confirm the mirror pod appears in 'default' and is Running.
 3. Write the mirror pod's full name to $ANS/d2-mirror.txt
 (kubelet watches: $MANDIR)
T
}
setup() {
  rm -f "$ANS/d2-mirror.txt"
  if [[ -z "$(k get ns default -o jsonpath='{.metadata.labels.pod-security\.kubernetes\.io/enforce}' 2>/dev/null)" ]] && [[ -f /etc/rancher/rke2/config.yaml ]] && grep -q '^profile:' /etc/rancher/rke2/config.yaml; then
    warn "CIS profile detected: 'default' enforces PSA restricted, so the mirror pod may be rejected."
    warn "for this lab: kubectl label ns default pod-security.kubernetes.io/enforce=baseline (reset removes it)"
  fi
}
check() {
  local f; f="$(grep -l 'name: cka-static' "$MANDIR"/*.y*ml 2>/dev/null | head -1)"
  t "a manifest for cka-static exists in $MANDIR" test -n "$f"
  local mp; mp="$(k get pods -n default -l app=cka-static -o jsonpath='{.items[0].metadata.name}' 2>/dev/null)"
  t "mirror pod exists in default"                 test -n "$mp"
  t "mirror pod is owned by a Node (static)"       bash -c "[[ \$($KC get pod -n default '$mp' -o jsonpath='{.metadata.ownerReferences[0].kind}') == Node ]]"
  t "mirror pod is Running"                        bash -c "[[ \$($KC get pod -n default '$mp' -o jsonpath='{.status.phase}') == Running ]]"
  t "mirror pod image is $IMG"                     bash -c "[[ \$($KC get pod -n default '$mp' -o jsonpath='{.spec.containers[0].image}') == '$IMG' ]]"
  file_eq "d2-mirror.txt holds the mirror pod name" "$ANS/d2-mirror.txt" "$mp"
}
reset() { grep -l 'name: cka-static' "$MANDIR"/*.y*ml 2>/dev/null | xargs -r rm -f; k label ns default pod-security.kubernetes.io/enforce- >/dev/null 2>&1 || true; }
