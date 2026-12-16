# K8s Network Trainer

A self-study trainer for Kubernetes with most of the weight on networking: Linux plumbing, the pod network model, Services and DNS, CNI plugins, Cilium/eBPF, NetworkPolicy, ingress/egress and troubleshooting.

Each section has three parts:

- **Learn**: explanation with diagrams. Diagrams with a "Start walk" button step through a packet's path and highlight each hop.
- **Terminal**: a simulated shell that checks real commands step by step (`hint`, `answer`, `clear` work inside it).
- **Quiz**: multiple choice with an explanation for every answer.

There's also a cheatsheet, a review list of every question you've missed, and a 30-question timed mock exam. Progress is stored in the browser (localStorage).

## Run it

No build step. Open `index.html` in a browser, or serve the folder:

```
python3 -m http.server 8000
```

## Layout

```
index.html        shell and script includes
styles.css        light/dark theme, diagram styles
app.js            router, quiz engine, terminal simulator, packet walks, progress
content/          one file per module, each calls K8S.add({...})
```

## Modules

0. Start here (and building a kind + Cilium lab)
1. Core concepts
2. Linux networking: namespaces, veth, bridges, netfilter/conntrack, VXLAN and MTU
3. The pod network model and the CNI spec
4. Services, kube-proxy and DNS
5. CNI plugins compared (Flannel, Calico, Cilium, Multus)
6. Cilium and eBPF: datapath, identities, kube-proxy replacement, performance features, Hubble
7. NetworkPolicy and CiliumNetworkPolicy
8. Ingress, Gateway API, load balancers and egress
9. Troubleshooting
10. Cumulative review

## Adding content

A section looks like this:

```js
{
  id: "netns", title: "2.1 ...", blurb: "...",
  learn: `<p>HTML, with optional <div class="walk" data-steps='[{"hl":["id"],"t":"caption"}]'><svg>...data-id="id"...</svg></div></p>`,
  lab: { intro: "...", prompt: "root@node1:~#", steps: [
    { task: "...", answer: "exact command", accept: ["regex", "..."], hint: "...", output: "...", note: "..." }
  ]},
  quiz: [ { q: "...", o: ["a", "b", "c"], a: 1, why: "..." } ]
}
```

Accept patterns are anchored and case-insensitive; whitespace is collapsed before matching.
