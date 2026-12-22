module.exports = A => {
  const mcOk = r => new Set(r.options).size === 4 && r.correct >= 0 ? null : "options";
  const meaning = { 0: "Completed", 1: "Generic", 126: "not executable", 127: "Command not found", 137: "SIGKILL", 139: "SIGSEGV", 143: "SIGTERM" };
  return {
    "ops-triage": r => mcOk(r) || (r.options[r.correct] === r.c[1] ? null : "key"),
    "ops-where": r => mcOk(r) || (r.options[r.correct] === r.w[1] ? null : "key"),
    "ops-exit": r => {
      if (r.t === "code") return mcOk(r) || (r.options[r.correct].includes(meaning[r.code]) ? null : "code meaning");
      if (r.t === "signal") return r.ans === r.code - 128 ? null : "signal";
      let d = 10; for (let k = 1; k < r.n; k++) d = Math.min(d * 2, 300); return d === r.ans ? null : "backoff";
    },
    "final-sprint": r => { const c = globalThis.__checks[r.g.id]; if (!c) return "no checker for " + r.g.id; if (r.g.mode === "blitz") return "blitz game in sprint"; return c(r.r); },
  };
};
