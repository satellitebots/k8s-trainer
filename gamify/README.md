# Cluster Arcade

A game version of the CKA campaign. No build step: it's served from `gamify/` next to the trainer and loads the campaign's scripts (without starting the campaign) so the bosses can use its quiz bank.

## Worlds

| World | Games |
|---|---|
| Terminal Range | Command Builder (blitz), JSONPath Sniper |
| Control Plane Keep | RBAC Judge, Runbook Order, Version Skew |
| Workload Works | Scheduler Says, Rollout Math (surge/unavailable, PDB, HPA), QoS Classifier, Cron Clock |
| Volume Vault | PV Matchmaker, Access & Reclaim |
| Packet Port | Selector Sniper, Policy Firewall, DNS Detective, Port Mapper, CIDR Calculator |
| Incident Room | Triage Blitz, Exit Codes & Backoff, Where Do I Look? |
| Exam Gauntlet | Weighted Sprint (rounds drawn by CKA domain weight) |

Every world also has a boss: 10 campaign questions for that domain, 3 lives.

## How answers are made

Most games generate a fresh scenario and compute the answer with a small model of the Kubernetes rule. These are in `assets/games/*.js`: `selMatch`, `npAllowed`, `schedFeasible`, `rbacAllowed`, `pvBind`, `dnsResolve`, `qosOf`, the rollout/PDB/HPA rounding rules, a cron parser and a JSONPath subset. The hand-written banks (kubectl commands, triage cases, runbooks, node paths, storage facts) are reviewed by hand. Tests only check their structure.

## Tests

```
node gamify/tests/run.js
```

The script plays 400 seeds of every game and re-checks each answer with an independent re-implementation in `tests/check_*.js`. `check_index.js` fails if the campaign adds a script that `gamify/index.html` doesn't load (bosses would quietly miss those questions). It must print 0 failing games.

## Adding a game

`ARCADE.register({ id, world, title, blurb, how, mode: "rounds" | "blitz", rounds | time, gen, render })` in a world file. Keep `gen` free of DOM code and add a checker for the new id, otherwise `run.js` fails.
