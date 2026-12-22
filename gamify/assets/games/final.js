/* World: Exam Gauntlet (cumulative, CKA-weighted) */
(function (root) {
  "use strict";
  const A = root.ARCADE;
  // official CKA weights mapped onto the arcade worlds; terminal skills ride along with the architecture share
  const WEIGHTS = [["ops", 30], ["cp", 20], ["term", 5], ["net", 20], ["work", 15], ["store", 10]];
  A.gauntletWeights = WEIGHTS;
  function pickWorld(rng) { let x = rng() * 100; for (const [w, p] of WEIGHTS) { if ((x -= p) < 0) return w; } return "ops"; }
  A.register({
    id: "final-sprint", world: "final", title: "Weighted Sprint", mode: "rounds", rounds: 10, noDaily: true,
    blurb: "Ten rounds pulled from every world, in proportion to the real CKA domain weights (troubleshooting 30%, architecture 25%, networking 20%, workloads 15%, storage 10%).",
    how: "Mixed games, one round each. A tag shows which game each round comes from.",
    gen(rng, i) {
      const w = pickWorld(rng); const pool = A.games.filter(g => g.world === w && g.mode !== "blitz");
      const g = rng.pick(pool.length ? pool : A.games.filter(x => x.world === w));
      return { g, r: g.gen(rng, i % (g.rounds || 3), {}) };
    },
    render(x, ui) { ui.el.insertAdjacentHTML("beforeend", `<div class="tag">${x.g.title}</div>`); x.g.render(x.r, ui); },
  });
})(typeof window !== "undefined" ? window : globalThis);
