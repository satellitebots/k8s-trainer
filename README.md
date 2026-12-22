# CKA Campaign

A gamified 14-day study plan for the Certified Kubernetes Administrator exam, built around RKE2 and Cilium because that's what I run. Every day is a mission:

- **Learn**: the concept, with diagrams and step-through packet walks
- **Simulator**: a browser terminal that checks real commands step by step
- **Live lab**: an exam-style task on a real cluster, graded by a script in `labs/`
- **Quiz**: multiple choice with explanations

Progress, XP, ranks, streaks and badges are kept in the browser. Live labs pay out the most XP: the grader prints a completion code when every check passes, and you enter it in the page.

Sections are tagged **core** (on the exam), **hard** (on the exam, and where people lose points) or **optional** (useful, not tested). The dashboard shows readiness per CKA domain, weighted by the official exam weights.

The exam uses kubeadm. My clusters use RKE2. Every section that touches the node shows both: the kubeadm way for the exam, and the RKE2 paths and commands for practice.

## Schedule

Exam: **Sunday, January 3, 2027**. The dates live in `campaign/config.js` and can be changed on the dashboard.

| Day | Date | Mission |
| --- | --- | --- |
| 1 | Sun Dec 20 | Terminal & exam ops |
| 2 | Mon Dec 21 | Architecture & install |
| 3 | Tue Dec 22 | Upgrades & etcd |
| 4 | Wed Dec 23 | RBAC & access |
| 5 | Thu Dec 24 | Workloads |
| 6 | Fri Dec 25 | Scheduling |
| 7 | Sat Dec 26 | Storage |
| 8 | Sun Dec 27 | Networking I: Services, DNS, CNI |
| 9 | Mon Dec 28 | Networking II: NetworkPolicy, Ingress, Gateway |
| 10 | Tue Dec 29 | Helm, Kustomize, CRDs |
| 11 | Wed Dec 30 | Troubleshooting I: apps and networking |
| 12 | Thu Dec 31 | Troubleshooting II: nodes and control plane |
| 13 | Fri Jan 1 | Mock exam 1 (+ killer.sh session 1) |
| 14 | Sat Jan 2 | Mock exam 2 (+ killer.sh session 2), exam-day checklist |
| Exam | Sun Jan 3 | CKA |

## Run the trainer

No build step. Open `index.html`, or serve the folder:

```
python3 -m http.server 8000
```

## Run the live labs

Copy `labs/` to a machine that can reach your cluster (or onto an RKE2 server node for node-scoped labs).

```
./labs/cka list                 # all labs and their scope
./labs/cka day1-speed setup     # create the scenario
./labs/cka day1-speed check     # grade it; prints a completion code when all checks pass
./labs/cka day1-speed reset     # clean up
```

- **ns** labs only create namespaces starting with `cka-` (labeled `cka-trainer=true`) and are safe on a shared cluster.
- **node** labs must run as root on the node. Some (drain, etcd restore) are disruptive and say so before they start.
- Lab namespaces get Pod Security `baseline` so plain images run on RKE2 clusters using `profile: cis`. Set `CKA_PSA=restricted` to practice writing compliant specs.
- Environment overrides: `CKA_IMG` (default `nginx:1.27`, point it at a private registry if air-gapped), `CKA_NODE` (target node for node labs), `CKA_ANS` (answers dir, default `~/cka-answers`), `CKA_YES=1` (skip confirmations).
- With no `KUBECONFIG` set on an RKE2 server, the runner uses `/etc/rancher/rke2/rke2.yaml` and RKE2's bundled kubectl.

## Cluster Arcade (gamify/)

`gamify/` is a game sub-project: seven worlds that follow the CKA domains, 20 games plus a boss per world, a daily challenge and trophies. Most puzzles are generated and scored by code that applies the real rules (NetworkPolicy, scheduler filtering, RBAC, PV binding, DNS search paths, rollout/PDB/HPA math). Bosses draw from the campaign's quiz bank. Open `gamify/` from the top bar. `node gamify/tests/run.js` re-checks every game's answers and must print 0 failing games before you push. See `gamify/README.md`.

## Layout

```
index.html, styles.css, app.js   the trainer (router, XP engine, simulator, quiz, live-lab code check)
campaign/                        the 14 days and side quests
content/                         deep-dive reference library (networking, Cilium, troubleshooting); days pull sections from here
labs/cka, labs/lib.sh            live-lab runner and grading helpers
labs/lab.d/<id>.sh               one file per lab: tasks(), setup(), check(), reset()
gamify/                          Cluster Arcade (games + self-tests)
```

## Mock exams

`./labs/cka mock1 setup` and `mock2 setup` build a full exam scenario in one namespace (17 and 16 weighted tasks across every domain). Work it for 120 minutes, then `check` prints per-task PASS/FAIL and a score; 66% or better prints the completion code. `reset` cleans up, including the cluster-scoped objects (all prefixed `cka-m1`/`cka-m2`).

## Status

- Days 1-14: complete. Every day has lessons, simulator drills, quizzes and a live lab; Days 13 and 14 are the two mock exams.
- Side quests: government Kubernetes (CIS profile, Pod Security restricted lab, STIG evidence, FIPS, air-gap) and a Cilium/Linux deep dive.
- The live-lab graders have only been tested against a fake cluster so far. Expect to fix small things on first real runs.
