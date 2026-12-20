K8S.add({
  id: "d7", kind: "day", short: "Storage", title: "Day 7 · Storage",
  blurb: "PersistentVolumes, claims, binding rules, access modes and reclaim policies, StorageClasses and dynamic provisioning, expansion, and the volume types pods use directly.",
  objectives: [
    "Write a PV and PVC by hand and get them to bind",
    "Explain RWO, ROX, RWX and RWOP, and Retain vs Delete",
    "Provision dynamically through a StorageClass and expand a claim",
    "Mount a claim, emptyDir and hostPath into pods and share a volume between containers"
  ],
  sections: [
    {
      id: "pvpvc", title: "7.1 PersistentVolumes and claims", tag: "core", domain: "store",
      blurb: "The storage supply (PV), the demand (PVC), and the rules that match them.",
      learn: `
<div class="walk" data-steps='[
 {"hl":["pv"],"t":"An admin (or a provisioner) creates a <b>PersistentVolume</b>: a piece of real storage with a size, access modes, a storageClassName and a reclaim policy. PVs are cluster-scoped."},
 {"hl":["pvc"],"t":"A user creates a <b>PersistentVolumeClaim</b> in a namespace: “I need 500Mi, RWO, class cka-manual”."},
 {"hl":["pv","bind","pvc"],"t":"The PV controller looks for a PV with the same storageClassName, a compatible access mode, and at least the requested size. It binds the pair one-to-one. A 1Gi PV can satisfy a 500Mi claim; the claim then gets the whole 1Gi."},
 {"hl":["pvc","pod"],"t":"A pod refers to the claim by name in <code>volumes[].persistentVolumeClaim.claimName</code>. The kubelet mounts the underlying storage into the container."},
 {"hl":["pv"],"t":"Delete the claim and the reclaim policy decides the PV&apos;s fate. <b>Retain</b>: PV becomes Released and keeps the data, but won&apos;t bind again until an admin clears <code>spec.claimRef</code>. <b>Delete</b>: the storage is deleted too (the default for dynamic provisioning)."}
]'>
<figure><svg viewBox="0 0 760 140">
  <rect data-id="pv" class="bx purple" x="20" y="40" width="190" height="60"/><text x="115" y="64" text-anchor="middle" class="t-b">PV cka-pv</text><text x="115" y="82" text-anchor="middle" class="t-sm">1Gi · RWO · Retain · cka-manual</text>
  <path data-id="bind" class="ln-a" d="M210 70 H300"/><text x="255" y="62" text-anchor="middle" class="t-sm">bind</text>
  <rect data-id="pvc" class="bx blue" x="300" y="40" width="190" height="60"/><text x="395" y="64" text-anchor="middle" class="t-b">PVC cka-pvc</text><text x="395" y="82" text-anchor="middle" class="t-sm">500Mi · RWO · cka-manual</text>
  <rect data-id="pod" class="bx green" x="560" y="40" width="180" height="60"/><text x="650" y="64" text-anchor="middle" class="t-b">pod writer</text><text x="650" y="82" text-anchor="middle" class="t-sm">mounts at /data</text>
  <path class="ln" d="M490 70 H560"/>
  <text x="115" y="125" text-anchor="middle" class="t-sm">cluster-scoped</text><text x="395" y="125" text-anchor="middle" class="t-sm">namespaced</text>
</svg></figure></div>
<h3>Access modes</h3>
<table><tr><th>Mode</th><th>Short</th><th>Meaning</th></tr>
<tr><td>ReadWriteOnce</td><td>RWO</td><td>Read-write by one <b>node</b> (several pods on that node can share it)</td></tr>
<tr><td>ReadOnlyMany</td><td>ROX</td><td>Read-only by many nodes</td></tr>
<tr><td>ReadWriteMany</td><td>RWX</td><td>Read-write by many nodes (NFS, CephFS, Longhorn RWX)</td></tr>
<tr><td>ReadWriteOncePod</td><td>RWOP</td><td>Read-write by exactly one pod</td></tr></table>
<h3>Manifests (copy from docs: "Configure a Pod to Use a PersistentVolume for Storage")</h3>
<pre><code>apiVersion: v1
kind: PersistentVolume
metadata: { name: cka-pv }
spec:
  capacity: { storage: 1Gi }
  accessModes: [ReadWriteOnce]
  persistentVolumeReclaimPolicy: Retain
  storageClassName: cka-manual
  hostPath: { path: /tmp/cka-pv, type: DirectoryOrCreate }
---
apiVersion: v1
kind: PersistentVolumeClaim
metadata: { name: cka-pvc, namespace: cka-d7 }
spec:
  accessModes: [ReadWriteOnce]
  resources: { requests: { storage: 500Mi } }
  storageClassName: cka-manual</code></pre>
<div class="warn"><b>Why is my PVC Pending?</b>No PV matches (class, mode, size), or the class has <code>volumeBindingMode: WaitForFirstConsumer</code> and no pod uses the claim yet (that's normal), or there's no default StorageClass and you left <code>storageClassName</code> out. <code>k describe pvc</code> says which.</div>`,
      lab: {
        intro: "<p>Static provisioning in namespace <code>cka-d7</code>. You've written pv.yaml and pvc.yaml.</p>",
        steps: [
          { task: "Apply both files in one command.", answer: "kubectl apply -f pv.yaml -f pvc.yaml", accept: ["(kubectl|k) (apply|create) -f pv\\.yaml -f pvc\\.yaml", "(kubectl|k) (apply|create) -f pvc\\.yaml -f pv\\.yaml"],
            output: "persistentvolume/cka-pv created\npersistentvolumeclaim/cka-pvc created" },
          { task: "Show PVs and PVCs together across namespaces.", answer: "kubectl get pv,pvc -A", accept: ["(kubectl|k) get (pv,pvc|pvc,pv)( -A| --all-namespaces)?"],
            output: "NAME                      CAPACITY   ACCESS MODES   RECLAIM POLICY   STATUS   CLAIM            STORAGECLASS\npersistentvolume/cka-pv   1Gi        RWO            Retain           Bound    cka-d7/cka-pvc   cka-manual\n\nNAMESPACE   NAME                            STATUS   VOLUME   CAPACITY   ACCESS MODES   STORAGECLASS\ncka-d7      persistentvolumeclaim/cka-pvc   Bound    cka-pv   1Gi        RWO            cka-manual" },
          { task: "The claim was deleted and the PV shows Released. Clear its claimRef so it can bind again (JSON patch remove <code>/spec/claimRef</code>).", answer: "kubectl patch pv cka-pv --type=json -p '[{\"op\":\"remove\",\"path\":\"/spec/claimRef\"}]'",
            accept: ["(kubectl|k) patch pv cka-pv --type[ =]json (-p|--patch)[ =]'\\[\\{\"op\": ?\"remove\", ?\"path\": ?\"/spec/claimRef\"\\}\\]'", "(kubectl|k) patch pv cka-pv (-p|--patch)[ =]'\\{\"spec\": ?\\{\"claimRef\": ?null\\}\\}'", "(kubectl|k) edit pv cka-pv"],
            output: "persistentvolume/cka-pv patched", note: "Status goes Released → Available. The old data is still on the volume." }
        ]
      },
      quiz: [
        { q: "A 1Gi RWO PV and a 2Gi RWO PVC, same class. Do they bind?", o: ["Yes", "No, the PV is smaller than the request", "Yes, the PVC shrinks", "Only with WaitForFirstConsumer"], a: 1, why: "The PV must be at least the requested size." },
        { q: "RWO means:", o: ["One pod", "One node (multiple pods on that node can use it)", "Read-only", "One namespace"], a: 1, why: "ReadWriteOncePod is the one-pod mode." },
        { q: "PVC deleted, PV has reclaim Retain. PV status?", o: ["Available", "Released, data kept, won't rebind until claimRef is cleared", "Deleted", "Bound"], a: 1, why: "Retain protects the data; an admin decides what's next." },
        { q: "Are PVs namespaced?", o: ["Yes", "No, PVs are cluster-scoped; PVCs are namespaced", "Both namespaced", "Neither"], a: 1, why: "That's why listing PVs needs cluster-level RBAC." }
      ]
    },
    {
      id: "sc", title: "7.2 StorageClasses, dynamic provisioning, expansion", tag: "core", domain: "store",
      blurb: "Let a provisioner create PVs on demand, pick the default class, and grow volumes.",
      learn: `
<pre><code>apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata:
  name: fast
  annotations: { storageclass.kubernetes.io/is-default-class: "true" }
provisioner: rancher.io/local-path          # the CSI driver / provisioner name
reclaimPolicy: Delete                        # default for dynamic PVs
volumeBindingMode: WaitForFirstConsumer      # provision after a pod is scheduled
allowVolumeExpansion: true</code></pre>
<ul>
<li>A PVC with <code>storageClassName: fast</code> (or none, if <code>fast</code> is the default) makes the provisioner create a matching PV automatically.</li>
<li><code>storageClassName: ""</code> (empty string) means "no class, static PVs only". Leaving the field out means "use the default class". They're different.</li>
<li><b>WaitForFirstConsumer</b> keeps the PVC Pending until a pod uses it, so the volume is created on the node or zone where the pod lands. Needed for node-local storage.</li>
<li><b>Expansion:</b> if <code>allowVolumeExpansion: true</code>, edit the PVC's <code>spec.resources.requests.storage</code> upward. You can't shrink a PVC.</li></ul>
<pre><code>k get sc
k patch sc fast -p '{"metadata":{"annotations":{"storageclass.kubernetes.io/is-default-class":"true"}}}'
k patch pvc data -p '{"spec":{"resources":{"requests":{"storage":"2Gi"}}}}'</code></pre>
<div class="note"><b>RKE2 has no StorageClass out of the box</b>For labs, install Rancher's local-path-provisioner (one manifest) and mark it default. In production RKE2 clusters it's usually Longhorn, vSphere CSI, or a SAN/NFS CSI driver.</div>`,
      lab: {
        intro: "<p>A cluster with StorageClasses <code>local-path</code> and <code>fast</code>.</p>",
        steps: [
          { task: "List the StorageClasses.", answer: "kubectl get sc", accept: ["(kubectl|k) get (sc|storageclass|storageclasses)"],
            output: "NAME                   PROVISIONER             RECLAIMPOLICY   VOLUMEBINDINGMODE      ALLOWVOLUMEEXPANSION\nlocal-path (default)   rancher.io/local-path   Delete          WaitForFirstConsumer   false\nfast                   driver.longhorn.io      Delete          Immediate              true" },
          { task: "Make <code>fast</code> the default class (patch its is-default-class annotation to \"true\").", answer: "kubectl patch sc fast -p '{\"metadata\":{\"annotations\":{\"storageclass.kubernetes.io/is-default-class\":\"true\"}}}'",
            accept: ["(kubectl|k) patch (sc|storageclass) fast (-p|--patch)[ =]'\\{\"metadata\": ?\\{\"annotations\": ?\\{\"storageclass\\.kubernetes\\.io/is-default-class\": ?\"true\"\\}\\}\\}'", "(kubectl|k) annotate (sc|storageclass) fast storageclass\\.kubernetes\\.io/is-default-class=['\"]?true['\"]?( --overwrite)?"],
            output: "storageclass.storage.k8s.io/fast patched", note: "Unset it on local-path too, or you'll have two defaults." },
          { task: "Grow PVC <code>data</code> (class fast) to 2Gi with a merge patch.", answer: "kubectl patch pvc data -p '{\"spec\":{\"resources\":{\"requests\":{\"storage\":\"2Gi\"}}}}'",
            accept: ["(kubectl|k) patch pvc data (-p|--patch)[ =]'\\{\"spec\": ?\\{\"resources\": ?\\{\"requests\": ?\\{\"storage\": ?\"2Gi\"\\}\\}\\}\\}'", "(kubectl|k) edit pvc data"],
            output: "persistentvolumeclaim/data patched" }
        ]
      },
      quiz: [
        { q: "PVC uses a class with WaitForFirstConsumer. It's Pending and no pod uses it. Problem?", o: ["Yes, provisioner broken", "No, that's expected until a pod is scheduled with it", "Quota", "No default class"], a: 1, why: "Provisioning waits for scheduling to pick a node/zone." },
        { q: "<code>storageClassName: \"\"</code> on a PVC means:", o: ["Use the default class", "Bind only to static PVs with no class", "Invalid", "Use any class"], a: 1, why: "Omitting the field uses the default; the empty string opts out of dynamic provisioning." },
        { q: "Can you shrink a PVC from 2Gi to 1Gi?", o: ["Yes", "No, only expansion is supported", "Only with Retain", "Only RWX"], a: 1, why: "Create a new smaller volume and copy the data instead." },
        { q: "Default reclaim policy for dynamically provisioned PVs?", o: ["Retain", "Delete (inherited from the StorageClass)", "Recycle", "None"], a: 1, why: "Set reclaimPolicy: Retain on the class if you need to keep data." }
      ]
    },
    {
      id: "vols", title: "7.3 Volume types in pods", tag: "core", domain: "store",
      blurb: "emptyDir, hostPath, projected volumes, and sharing a volume between containers.",
      learn: `
<table><tr><th>Type</th><th>Lives as long as</th><th>Typical use</th></tr>
<tr><td><code>emptyDir</code></td><td>The pod (survives container restarts)</td><td>Scratch space, sharing files between containers in a pod; <code>medium: Memory</code> for tmpfs</td></tr>
<tr><td><code>hostPath</code></td><td>The node</td><td>Node agents (logs, sockets). Risky for apps; blocked by PSA baseline/restricted</td></tr>
<tr><td><code>configMap</code> / <code>secret</code> / <code>projected</code></td><td>The object</td><td>Config files, tokens; projected combines several sources in one dir</td></tr>
<tr><td><code>persistentVolumeClaim</code></td><td>The PV</td><td>Anything that must outlive the pod</td></tr></table>
<h3>Sidecar sharing a volume</h3>
<pre><code>spec:
  volumes: [{ name: logs, emptyDir: {} }]
  containers:
  - name: app
    image: busybox
    command: [sh, -c, 'while true; do date &gt;&gt; /var/log/app.log; sleep 2; done']
    volumeMounts: [{ name: logs, mountPath: /var/log }]
  - name: tail
    image: busybox
    command: [sh, -c, 'tail -F /var/log/app.log']
    volumeMounts: [{ name: logs, mountPath: /var/log }]</code></pre>
<p>Then <code>k logs pod -c tail</code> streams the app's file. Native sidecars (an init container with <code>restartPolicy: Always</code>) start before and stop after the main container.</p>`,
      live: {
        id: "day7-storage", scope: "ns", timebox: 15,
        intro: "<p>Static and dynamic provisioning on your cluster. If there's no default StorageClass, the dynamic part is skipped (install local-path-provisioner to practice it).</p>",
        tasks: [
          "PV <code>cka-pv</code>: 1Gi, RWO, reclaim Retain, class <code>cka-manual</code>, hostPath <code>/tmp/cka-pv</code> (DirectoryOrCreate).",
          "PVC <code>cka-pvc</code> in <code>cka-d7</code>: 500Mi, RWO, class cka-manual. It must bind to cka-pv.",
          "Pod <code>writer</code> (busybox) mounting cka-pvc at <code>/data</code>, running <code>sh -c 'echo cka &gt; /data/hello.txt &amp;&amp; sleep 3600'</code>.",
          "Write the default StorageClass name to <code>~/cka-answers/d7-sc.txt</code> (or <code>none</code>).",
          "If there's a default class: PVC <code>dyn-pvc</code> (1Gi, RWO, no class) plus a pod <code>dyn</code> using it so it binds."
        ],
        solution: `<pre><code>k apply -f pv.yaml -f pvc.yaml      # manifests from 7.1, namespace cka-d7
k -n cka-d7 run writer --image=busybox:1.36 $do -- sh -c 'echo cka &gt; /data/hello.txt &amp;&amp; sleep 3600' &gt; w.yaml
# add volumes: [{name: d, persistentVolumeClaim: {claimName: cka-pvc}}] and volumeMounts: [{name: d, mountPath: /data}]
k get sc -o jsonpath='{.items[?(@.metadata.annotations.storageclass\\.kubernetes\\.io/is-default-class=="true")].metadata.name}' &gt; ~/cka-answers/d7-sc.txt</code></pre>`
      },
      quiz: [
        { q: "A container restarts. What happens to its emptyDir data?", o: ["Lost", "Kept; emptyDir lives as long as the pod", "Moved", "Copied to a PV"], a: 1, why: "It's deleted when the pod is removed from the node." },
        { q: "Two containers in one pod need to share files. Simplest volume?", o: ["hostPath", "emptyDir mounted in both", "A PVC each", "ConfigMap"], a: 1, why: "Same pod, same emptyDir." },
        { q: "Why is hostPath discouraged for apps?", o: ["Slow", "Ties the pod to a node's filesystem and can expose the host; PSA baseline blocks it", "Not supported", "Needs RWX"], a: 1, why: "It's mainly for node-level agents." }
      ]
    }
  ],
  debrief: "<p>Storage is only 10% of the exam but the tasks are short. Tomorrow and the day after: networking, which is 20%.</p>"
});
