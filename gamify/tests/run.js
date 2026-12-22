// Node self-test: generate many rounds per game and check answers against independent brute force.
const path = require("path"), fs = require("fs");
global.window = globalThis;
const dir = path.join(__dirname, "..", "assets");
require(path.join(dir, "core.js"));
fs.readdirSync(path.join(dir, "games")).forEach(f => require(path.join(dir, "games", f)));
const A = globalThis.ARCADE;
const checks = {};
fs.readdirSync(__dirname).filter(f => f.startsWith("check_")).forEach(f => Object.assign(checks, require(path.join(__dirname, f))(A)));
globalThis.__checks = checks; // lets composite games reuse the per-game checkers
let fail = 0, total = 0;
for (const g of A.games) {
  const chk = checks[g.id];
  if (!chk) { console.log("NO CHECK for", g.id); fail++; continue; }
  let bad = 0;
  for (let s = 1; s <= 400; s++) {
    const rng = A.rng(s * 7919), ctx = {};
    for (let i = 0; i < (g.rounds || 3); i++) {
      total++;
      let r; try { r = g.gen(rng, i, ctx); } catch (e) { bad++; if (bad < 4) console.log(g.id, "gen threw", e.message); continue; }
      const err = chk(r, i, g);
      if (err) { bad++; if (bad < 4) console.log(g.id, "seed", s, "round", i, err); }
    }
  }
  console.log((bad ? "FAIL " : "ok   ") + g.id.padEnd(14) + (bad ? bad + " bad" : ""));
  fail += bad ? 1 : 0;
}
console.log(`${A.games.length} games, ${total} rounds checked, ${fail} failing games`);
process.exit(fail ? 1 : 0);
