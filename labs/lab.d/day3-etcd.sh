# desc: etcd snapshots with etcdctl and rke2 (run as root on an RKE2 server node)
# scope: node
TITLE="etcd snapshots"; SCOPE=node; TIMEBOX=15
SNAPDIR=/var/lib/rancher/rke2/server/db/snapshots
tasks() { cat <<T
 1. With etcdctl and RKE2's etcd certs (/var/lib/rancher/rke2/server/tls/etcd/), save a snapshot
    to /opt/cka/etcd-snap.db
 2. Take an RKE2-native snapshot named cka-d3
 3. Write the snapshot's total key count (etcdutl snapshot status) to $ANS/d3-keys.txt
 Needs etcdctl/etcdutl on PATH (not shipped with RKE2; match your etcd version).
T
}
setup() {
  command -v etcdctl >/dev/null || warn "etcdctl not on PATH yet: install it before you start"
  command -v etcdutl >/dev/null || warn "etcdutl not on PATH yet: install it before you start"
  rm -f /opt/cka/etcd-snap.db "$ANS/d3-keys.txt"; mkdir -p /opt/cka
}
check() {
  local f=/opt/cka/etcd-snap.db st; st="$(setup_time)"
  t "snapshot file exists"                       test -s "$f"
  t "snapshot is newer than lab setup"           bash -c "[[ \$(stat -c %Y $f 2>/dev/null || echo 0) -ge $st ]]"
  if command -v etcdutl >/dev/null; then
    local keys; keys="$(etcdutl snapshot status "$f" -w json 2>/dev/null | grep -o '"totalKey":[0-9]*' | cut -d: -f2)"
    t "etcdutl can read the snapshot"            test -n "$keys"
    file_eq "d3-keys.txt matches the snapshot"   "$ANS/d3-keys.txt" "$keys"
  else
    echo "  ${R}FAIL${N} etcdutl not installed, can't verify the snapshot"; FAIL=$((FAIL+1))
  fi
  t "RKE2 snapshot named cka-d3 exists"          bash -c "ls $SNAPDIR/cka-d3* >/dev/null 2>&1 || rke2 etcd-snapshot list 2>/dev/null | grep -q '^cka-d3'"
}
reset() { rm -f /opt/cka/etcd-snap.db; ls $SNAPDIR/cka-d3* >/dev/null 2>&1 && rke2 etcd-snapshot delete $(cd $SNAPDIR && ls cka-d3* | head -1) >/dev/null 2>&1 || true; }
