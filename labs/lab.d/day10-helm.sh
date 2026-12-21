# desc: Helm install/upgrade/rollback from a local chart, a Kustomize overlay, and a custom resource
# scope: ns
TITLE="Helm, Kustomize, CRDs"; SCOPE=ns; TIMEBOX=20; NS=cka-d10; NSK=cka-d10k
WORK="${CKA_WORK:-$HOME/cka-lab/day10}"
REPO="${IMG%:*}"; TAG1="${IMG##*:}"; IMG2="${CKA_IMG2:-nginx:1.28}"; TAG2="${IMG2##*:}"
tasks() { cat <<T
 Files are in $WORK (needs helm on PATH).
 1. Install release 'web' from the local chart $WORK/webchart into $NS with replicaCount=2 and service.type=NodePort.
 2. Upgrade 'web' setting image.tag=$TAG2 (keep the other values).
 3. Roll 'web' back to revision 1.
 4. Write an overlay at $WORK/kust/prod that uses ../base and sets: namespace $NSK, namePrefix prod-,
    3 replicas, label env=prod on everything. Apply it with kubectl apply -k.
 5. CRD backups.cka.example.com is installed. Create a Backup named 'nightly' in $NS with
    spec.schedule "0 2 * * *" and spec.target "db".
 6. Write the CRD's short name to $ANS/d10-short.txt
T
}
setup() {
  command -v helm >/dev/null || die "helm not found on PATH"
  mkns "$NS"; mkns "$NSK"; rm -rf "$WORK"; mkdir -p "$WORK/kust/base" "$WORK/kust/prod"; rm -f "$ANS/d10-short.txt"
  (cd "$WORK" && helm create webchart >/dev/null)
  sed -i "s#^  repository: .*#  repository: $REPO#; s#^  tag: .*#  tag: \"$TAG1\"#" "$WORK/webchart/values.yaml"
  k create deploy api --image="$IMG" --replicas=1 --dry-run=client -o yaml > "$WORK/kust/base/deploy.yaml"
  k create svc clusterip api --tcp=80:80 --dry-run=client -o yaml > "$WORK/kust/base/svc.yaml"
  printf 'resources:\n- deploy.yaml\n- svc.yaml\n' > "$WORK/kust/base/kustomization.yaml"
  k apply -f - >/dev/null <<Y
apiVersion: apiextensions.k8s.io/v1
kind: CustomResourceDefinition
metadata: { name: backups.cka.example.com }
spec:
  group: cka.example.com
  scope: Namespaced
  names: { plural: backups, singular: backup, kind: Backup, shortNames: [bk] }
  versions:
  - name: v1
    served: true
    storage: true
    schema:
      openAPIV3Schema:
        type: object
        properties:
          spec:
            type: object
            properties: { schedule: { type: string }, target: { type: string } }
Y
}
check() {
  t  "helm release web is deployed"               bash -c "helm -n $NS status web 2>/dev/null | grep -q 'STATUS: deployed'"
  t  "history shows an upgrade and a rollback"    bash -c "[[ \$(helm -n $NS history web 2>/dev/null | tail -n +2 | wc -l) -ge 3 ]] && helm -n $NS history web | grep -qi 'rollback to 1'"
  t  "values: replicaCount=2"                     bash -c "helm -n $NS get values web -a -o json | grep -q '\"replicaCount\":2'"
  t  "values: service.type=NodePort"              bash -c "helm -n $NS get values web -a -o json | grep -q '\"type\":\"NodePort\"'"
  t  "running image is back to tag $TAG1"         bash -c "$KC -n $NS get deploy -l app.kubernetes.io/instance=web -o jsonpath='{..containers[0].image}' | grep -q ':$TAG1'"
  t  "web has 2 ready replicas"                   bash -c "[[ \$($KC -n $NS get deploy -l app.kubernetes.io/instance=web -o jsonpath='{.items[0].status.readyReplicas}') == 2 ]]"
  t  "overlay kustomization.yaml exists"          test -f "$WORK/kust/prod/kustomization.yaml"
  t  "deployment prod-api in $NSK"                k -n "$NSK" get deploy prod-api
  eq "prod-api has 3 replicas"                    "3" "$(k -n $NSK get deploy prod-api -o jsonpath='{.spec.replicas}' 2>/dev/null)"
  eq "prod-api labeled env=prod"                  "prod" "$(k -n $NSK get deploy prod-api -o jsonpath='{.metadata.labels.env}' 2>/dev/null)"
  t  "service prod-api in $NSK"                   k -n "$NSK" get svc prod-api
  eq "backup nightly schedule"                    "0 2 * * *" "$(k -n $NS get backup nightly -o jsonpath='{.spec.schedule}' 2>/dev/null)"
  eq "backup nightly target"                      "db" "$(k -n $NS get backup nightly -o jsonpath='{.spec.target}' 2>/dev/null)"
  file_eq "d10-short.txt"                         "$ANS/d10-short.txt" "bk"
}
reset() { helm -n "$NS" uninstall web >/dev/null 2>&1; rmns; k delete crd backups.cka.example.com --ignore-not-found >/dev/null; rm -rf "$WORK"; true; }
