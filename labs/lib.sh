#!/usr/bin/env bash
# Shared helpers for CKA Campaign labs.

STATE_DIR="${CKA_STATE:-$HOME/.cka-state}"
ANS="${CKA_ANS:-$HOME/cka-answers}"
IMG="${CKA_IMG:-nginx:1.27}"           # override if your cluster pulls from a private registry
BUSY="${CKA_BUSYBOX:-busybox:1.36}"
mkdir -p "$STATE_DIR" "$ANS"

if [[ -t 1 ]]; then G=$'\e[32m'; R=$'\e[31m'; Y=$'\e[33m'; B=$'\e[1m'; N=$'\e[0m'; else G=; R=; Y=; B=; N=; fi
die()  { echo "${R}error:${N} $*" >&2; exit 2; }
say()  { echo "${B}==>${N} $*"; }
warn() { echo "${Y}warn:${N} $*"; }

# kubectl: use PATH, else RKE2's bundled binary; kubeconfig: env, ~/.kube/config, else RKE2's.
KC="$(command -v kubectl || true)"
[[ -z "$KC" && -x /var/lib/rancher/rke2/bin/kubectl ]] && KC=/var/lib/rancher/rke2/bin/kubectl
if [[ -z "${KUBECONFIG:-}" && ! -f "$HOME/.kube/config" && -r /etc/rancher/rke2/rke2.yaml ]]; then
  export KUBECONFIG=/etc/rancher/rke2/rke2.yaml
fi
k() { "$KC" "$@"; }

preflight() {
  [[ -n "$KC" ]] || die "kubectl not found"
  k version --request-timeout=5s >/dev/null 2>&1 || die "can't reach the cluster with current kubeconfig"
  if [[ "${SCOPE:-ns}" == "node" ]]; then
    [[ $EUID -eq 0 ]] || die "this lab touches the node itself: run it as root on the node (sudo -E)"
  fi
}

info_banner() {
  echo "${B}$LAB_ID${N}: ${TITLE:-}"
  echo "scope: ${SCOPE:-ns}   answers dir: $ANS"
  [[ -n "${TIMEBOX:-}" ]] && echo "timebox: ${TIMEBOX} min"
  [[ "$(type -t tasks)" == "function" ]] && { echo; tasks; }
  echo
}

mark_setup()  { date +%s > "$STATE_DIR/$LAB_ID.setup"; say "scenario ready. Start the clock."; }
setup_time()  { cat "$STATE_DIR/$LAB_ID.setup" 2>/dev/null || echo 0; }
clear_state() { rm -f "$STATE_DIR/$LAB_ID".*; }
state_set()   { echo "$2" > "$STATE_DIR/$LAB_ID.$1"; }
state_get()   { cat "$STATE_DIR/$LAB_ID.$1" 2>/dev/null; }

# namespaces owned by a lab carry labels so reset can find them
# Lab namespaces get PSA "baseline" so plain nginx pods run even on RKE2 clusters with profile: cis
# (which enforces "restricted" by default). Set CKA_PSA=restricted to practice compliant specs.
mkns() { k create ns "$1" --dry-run=client -o yaml | k label --local -f - cka-trainer=true "cka-lab=$LAB_ID" \
  "pod-security.kubernetes.io/enforce=${CKA_PSA:-baseline}" -o yaml | k apply -f - >/dev/null; }
rmns() { k delete ns -l "cka-lab=$LAB_ID" --wait=false >/dev/null 2>&1 || true; }

PASS=0; FAIL=0
# t "description" command...   -> passes when the command exits 0
t() {
  local d="$1"; shift
  if "$@" >/dev/null 2>&1; then echo "  ${G}PASS${N} $d"; PASS=$((PASS+1)); else echo "  ${R}FAIL${N} $d"; FAIL=$((FAIL+1)); fi
}
skip() { echo "  ${Y}SKIP${N} $*"; }
# run a command inside a lab pod; quiet; returns its exit code
in_pod() { local ns="$1" pod="$2"; shift 2; k -n "$ns" exec "$pod" -- "$@" >/dev/null 2>&1; }
wait_ready() { k -n "$1" wait --for=condition=Ready pod -l "$2" --timeout="${3:-120s}" >/dev/null 2>&1; }
# eq "description" "expected" "actual"
eq() {
  if [[ "$2" == "$3" ]]; then echo "  ${G}PASS${N} $1"; PASS=$((PASS+1));
  else echo "  ${R}FAIL${N} $1"; echo "        expected: ${2:0:200}"; echo "        got:      ${3:0:200}"; FAIL=$((FAIL+1)); fi
}
# file_has "description" file "expected content (whitespace-normalized)"
norm() { tr -s ' \t' ' ' | sed 's/^ //; s/ $//' | sed '/^$/d'; }
file_eq() {
  local d="$1" f="$2" want="$3"
  if [[ ! -f "$f" ]]; then echo "  ${R}FAIL${N} $d (missing $f)"; FAIL=$((FAIL+1)); return; fi
  eq "$d" "$(printf '%s\n' "$want" | norm)" "$(norm < "$f")"
}
jp() { k "$@" 2>/dev/null; }   # jsonpath helper, quiet

# weighted tasks for mock exams: w <weight> "desc" command...
SCORE=0; TOTAL=0
w() {
  local wt="$1" d="$2"; shift 2; TOTAL=$((TOTAL+wt))
  if "$@" >/dev/null 2>&1; then echo "  ${G}PASS${N} [${wt} pts] $d"; SCORE=$((SCORE+wt)); PASS=$((PASS+1));
  else echo "  ${R}FAIL${N} [${wt} pts] $d"; FAIL=$((FAIL+1)); fi
}
mock_finish() {
  local pct=$(( TOTAL>0 ? SCORE*100/TOTAL : 0 ))
  echo; echo "${B}Score: $SCORE / $TOTAL  ($pct%)${N}   pass mark 66%"
  local st; st="$(setup_time)"; [[ "$st" -gt 0 ]] && echo "elapsed: $(( ($(date +%s)-st)/60 )) min (exam budget 120)"
  if [[ $pct -ge 66 ]]; then echo "${G}${B}PASS.${N} completion code: ${B}$(code_for "$LAB_ID")${N}"; exit 0
  else echo "${R}Below the pass mark.${N} Review the FAILs, then run check again."; exit 1; fi
}

code_for() { printf 'cka-trainer:%s' "$1" | sha256sum | cut -c1-8; }
finish() {
  echo
  if [[ $FAIL -eq 0 && $PASS -gt 0 ]]; then
    echo "${G}${B}All $PASS checks passed.${N}"
    echo "completion code: ${B}$(code_for "$LAB_ID")${N}   (enter it in the trainer)"
    exit 0
  else
    echo "${R}$FAIL of $((PASS+FAIL)) checks failed.${N} Fix and run check again."
    exit 1
  fi
}

# node helpers
first_worker() { k get nodes -l '!node-role.kubernetes.io/control-plane' -o jsonpath='{.items[0].metadata.name}' 2>/dev/null; }
this_node()    { hostname -s; }
is_rke2()      { [[ -d /var/lib/rancher/rke2 ]] || k get nodes -o jsonpath='{.items[0].status.nodeInfo.kubeletVersion}' 2>/dev/null | grep -q rke2; }
