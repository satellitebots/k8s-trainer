# desc: static PV/PVC binding, mounting a claim, default StorageClass, dynamic provisioning
# scope: ns
TITLE="storage"; SCOPE=ns; TIMEBOX=15; NS=cka-d7
tasks() { cat <<T
 1. PersistentVolume cka-pv: 1Gi, ReadWriteOnce, reclaim Retain, storageClassName cka-manual,
    hostPath /tmp/cka-pv (type DirectoryOrCreate).
 2. PVC cka-pvc in $NS: 500Mi, RWO, storageClassName cka-manual. It must bind to cka-pv.
 3. Pod 'writer' ($BUSY) in $NS mounting cka-pvc at /data, running:
    sh -c 'echo cka > /data/hello.txt && sleep 3600'
 4. Write the name of the cluster's default StorageClass to $ANS/d7-sc.txt (write "none" if there isn't one).
 5. If there is a default StorageClass: PVC dyn-pvc in $NS, 1Gi, RWO, no storageClassName, and a pod
    'dyn' ($BUSY, sleep 3600) using it so it binds.
T
}
setup() { mkns "$NS"; rm -f "$ANS/d7-sc.txt"; }
check() {
  eq "PV capacity 1Gi"               "1Gi" "$(k get pv cka-pv -o jsonpath='{.spec.capacity.storage}' 2>/dev/null)"
  eq "PV reclaim Retain"             "Retain" "$(k get pv cka-pv -o jsonpath='{.spec.persistentVolumeReclaimPolicy}' 2>/dev/null)"
  eq "PV class cka-manual"           "cka-manual" "$(k get pv cka-pv -o jsonpath='{.spec.storageClassName}' 2>/dev/null)"
  eq "PVC bound to cka-pv"           "cka-pv" "$(k -n $NS get pvc cka-pvc -o jsonpath='{.spec.volumeName}' 2>/dev/null)"
  eq "PVC phase Bound"               "Bound" "$(k -n $NS get pvc cka-pvc -o jsonpath='{.status.phase}' 2>/dev/null)"
  eq "writer Running"                "Running" "$(k -n $NS get pod writer -o jsonpath='{.status.phase}' 2>/dev/null)"
  t  "writer mounts the claim at /data" bash -c "$KC -n $NS get pod writer -o jsonpath='{.spec.volumes[*].persistentVolumeClaim.claimName}' | grep -qw cka-pvc && $KC -n $NS get pod writer -o jsonpath='{.spec.containers[0].volumeMounts[*].mountPath}' | grep -qw /data"
  t  "/data/hello.txt contains cka"  bash -c "$KC -n $NS exec writer -- cat /data/hello.txt | grep -qx cka"
  local sc; sc="$(k get sc -o jsonpath='{range .items[?(@.metadata.annotations.storageclass\.kubernetes\.io/is-default-class=="true")]}{.metadata.name}{"\n"}{end}' | head -1)"
  file_eq "d7-sc.txt"                "$ANS/d7-sc.txt" "${sc:-none}"
  if [[ -n "$sc" ]]; then
    eq "dyn-pvc Bound"               "Bound" "$(k -n $NS get pvc dyn-pvc -o jsonpath='{.status.phase}' 2>/dev/null)"
    eq "dyn-pvc got class $sc"       "$sc" "$(k -n $NS get pvc dyn-pvc -o jsonpath='{.spec.storageClassName}' 2>/dev/null)"
  else
    skip "no default StorageClass: dynamic provisioning part skipped (install local-path-provisioner to practice it)"
  fi
}
reset() { rmns; k delete pv cka-pv --ignore-not-found >/dev/null 2>&1; true; }
