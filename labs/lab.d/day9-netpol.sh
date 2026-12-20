# desc: default-deny namespace with DNS, frontend->api->db allow chain, cross-namespace block
# scope: ns
TITLE="network policy"; SCOPE=ns; TIMEBOX=20; NS=cka-d9; OTH=cka-d9-other
tasks() { cat <<T
 In $NS: pods frontend (app=frontend), api (app=api, :80), db (app=db, :80) with Services api and db.
 In $OTH: pod intruder.
 1. Default-deny all ingress AND egress for every pod in $NS.
 2. Allow DNS (UDP+TCP 53) egress to kube-system for every pod in $NS.
 3. Allow frontend -> api on TCP 80, and api -> db on TCP 80. Nothing else.
 4. Result: frontend can reach api but not db; api can reach db; intruder ($OTH) can't reach api;
    frontend can't reach the internet; DNS works everywhere in $NS.
T
}
web() { k -n "$NS" run "$1" --image="$BUSY" --labels="app=$1" --port=80 --restart=Never -- sh -c 'mkdir -p /www && echo ok > /www/index.html && httpd -f -p 80 -h /www' >/dev/null; }
setup() {
  mkns "$NS"; mkns "$OTH"
  web api; web db
  k -n "$NS" run frontend --image="$BUSY" --labels=app=frontend --restart=Never -- sleep 36000 >/dev/null
  k -n "$NS" expose pod api --port=80 >/dev/null; k -n "$NS" expose pod db --port=80 >/dev/null
  k -n "$OTH" run intruder --image="$BUSY" --restart=Never -- sleep 36000 >/dev/null
  wait_ready "$NS" app=api; wait_ready "$NS" app=db; wait_ready "$NS" app=frontend; wait_ready "$OTH" run=intruder
  say "connectivity is fully open right now: lock it down"
}
reach() { in_pod "$1" "$2" wget -qO- -T 3 "$3"; }
check() {
  t "policy count >= 1 in $NS"                bash -c "[[ \$($KC -n $NS get netpol --no-headers 2>/dev/null | wc -l) -ge 1 ]]"
  t "a default-deny selects all pods for Ingress+Egress" bash -c "$KC -n $NS get netpol -o jsonpath='{range .items[*]}{.spec.podSelector}|{.spec.policyTypes}{\"\\n\"}{end}' | grep -E '^\\{\\}\\|' | grep -q Ingress && $KC -n $NS get netpol -o jsonpath='{range .items[*]}{.spec.podSelector}|{.spec.policyTypes}{\"\\n\"}{end}' | grep -E '^\\{\\}\\|' | grep -q Egress"
  t "DNS works from frontend"                 in_pod "$NS" frontend nslookup api.$NS.svc.cluster.local
  t "frontend -> api allowed"                 reach "$NS" frontend http://api.$NS
  t "api -> db allowed"                       reach "$NS" api http://db.$NS
  t "frontend -> db blocked"                  bash -c "! $KC -n $NS exec frontend -- wget -qO- -T 3 http://db.$NS >/dev/null 2>&1"
  t "db -> api blocked"                       bash -c "! $KC -n $NS exec db -- wget -qO- -T 3 http://api.$NS >/dev/null 2>&1"
  t "intruder -> api blocked"                 bash -c "! $KC -n $OTH exec intruder -- wget -qO- -T 3 http://api.$NS >/dev/null 2>&1"
  t "frontend -> internet blocked"            bash -c "! $KC -n $NS exec frontend -- wget -qO- -T 3 http://1.1.1.1 >/dev/null 2>&1"
}
reset() { rmns; }
