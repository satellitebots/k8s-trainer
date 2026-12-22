/* Cluster Arcade UI: router, save state, runner, widgets, juice. */
(function () {
  "use strict";
  const A = window.ARCADE, $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const app = $("#app");

  /* ---------- save state ---------- */
  const KEY = "cka-arcade-v1";
  const blank = { xp: 0, best: {}, stars: {}, boss: {}, badges: {}, days: [], daily: {}, sound: true, played: 0, maxCombo: 0, corrects: 0 };
  let S;
  try { S = Object.assign({}, blank, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) { S = Object.assign({}, blank); }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage off */ } };
  const today = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
  function streak() {
    const set = new Set(S.days); let n = 0; const d = new Date();
    if (!set.has(today())) d.setDate(d.getDate() - 1);
    for (;;) { const k = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); if (!set.has(k)) break; n++; d.setDate(d.getDate() - 1); }
    return n;
  }

  /* ---------- HUD ---------- */
  function hud() {
    const L = A.levelFor(S.xp);
    $("#hud-lvl").textContent = "Lv " + L.lv; $("#hud-lvl").title = A.titleFor(L.lv) + " · " + S.xp + " XP";
    $("#hud-xp").style.width = Math.round(100 * L.into / L.need) + "%";
    $("#hud-streak").textContent = "🔥 " + streak();
    $("#snd").textContent = S.sound ? "🔊" : "🔈";
  }
  $("#snd").onclick = () => { S.sound = !S.sound; save(); hud(); };

  /* ---------- sound + fx ---------- */
  let ac;
  function beep(kind) {
    if (!S.sound) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const notes = { ok: [660, 880], bad: [220, 160], win: [523, 659, 784, 1046], tick: [990] }[kind] || [440];
      notes.forEach((f, i) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = kind === "bad" ? "sawtooth" : "triangle"; o.frequency.value = f; g.gain.setValueAtTime(0.0001, ac.currentTime + i * 0.09); g.gain.exponentialRampToValueAtTime(0.12, ac.currentTime + i * 0.09 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + i * 0.09 + 0.16); o.connect(g).connect(ac.destination); o.start(ac.currentTime + i * 0.09); o.stop(ac.currentTime + i * 0.09 + 0.18); });
    } catch (e) { /* no audio */ }
  }
  function confetti() {
    const cv = $("#fx"), ctx = cv.getContext("2d"); cv.width = innerWidth; cv.height = innerHeight; cv.style.display = "block";
    const cols = ["#f59e0b", "#22c55e", "#06b6d4", "#a855f7", "#ef4444", "#ec4899"];
    const P = A.range(140).map(() => ({ x: innerWidth / 2, y: innerHeight / 3, vx: (Math.random() - .5) * 14, vy: Math.random() * -12 - 3, c: cols[Math.floor(Math.random() * 6)], s: 4 + Math.random() * 5, r: Math.random() * 6 }));
    let t = 0; (function step() { ctx.clearRect(0, 0, cv.width, cv.height); P.forEach(p => { p.x += p.vx; p.y += p.vy; p.vy += .35; p.r += .2; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * .6); ctx.restore(); }); if (++t < 110) requestAnimationFrame(step); else cv.style.display = "none"; })();
  }
  let toastT;
  function toast(html) { const t = $("#toast"); t.innerHTML = html; t.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("on"), 2600); }
  const typeset = el => { if (window.renderMathInElement) try { renderMathInElement(el, { delimiters: [{ left: "$$", right: "$$", display: true }, { left: "$", right: "$", display: false }], throwOnError: false }); } catch (e) { /* ignore */ } };

  /* ---------- trophies ---------- */
  const TROPHIES = [
    { id: "first", name: "First Steps", desc: "Finish any game." },
    { id: "combo5", name: "On Fire", desc: "Reach a 5x combo." },
    { id: "combo12", name: "Unstoppable", desc: "Reach a 12x combo." },
    { id: "perfect", name: "Flawless", desc: "Finish a round-based game with every answer right." },
    { id: "boss1", name: "Giant Slayer", desc: "Beat any boss." },
    { id: "bossall", name: "Exam Ready", desc: "Beat every boss." },
    { id: "daily", name: "Daily Grind", desc: "Finish a daily challenge." },
    { id: "streak3", name: "Habit Forming", desc: "Play three days in a row." },
    { id: "streak7", name: "Week Warrior", desc: "Play seven days in a row." },
    { id: "allworlds", name: "World Tour", desc: "Earn at least one star in every world." },
    { id: "star3all", name: "Completionist", desc: "Three stars on every game." },
    { id: "c100", name: "Centurion", desc: "Answer 100 questions correctly." },
    { id: "c500", name: "Grinder", desc: "Answer 500 questions correctly." },
    { id: "lv5", name: "Level 5", desc: "Reach level 5." },
    { id: "lv10", name: "Level 10", desc: "Reach level 10." },
  ];
  function award(id) { if (S.badges[id]) return; S.badges[id] = today(); const t = TROPHIES.find(x => x.id === id); setTimeout(() => { toast(`🏆 Trophy unlocked: <b>${t.name}</b>`); beep("win"); }, 600); }
  function checkTrophies() {
    if (S.played > 0) award("first");
    if (S.maxCombo >= 5) award("combo5"); if (S.maxCombo >= 12) award("combo12");
    const bosses = A.worlds.filter(w => S.boss[w.id]); if (bosses.length) award("boss1"); if (bosses.length === A.worlds.length) award("bossall");
    const st = streak(); if (st >= 3) award("streak3"); if (st >= 7) award("streak7");
    if (A.worlds.every(w => A.games.some(g => g.world === w.id && S.stars[g.id] > 0))) award("allworlds");
    if (A.games.every(g => S.stars[g.id] >= 3)) award("star3all");
    if (S.corrects >= 100) award("c100"); if (S.corrects >= 500) award("c500");
    const lv = A.levelFor(S.xp).lv; if (lv >= 5) award("lv5"); if (lv >= 10) award("lv10");
  }

  /* ---------- widgets ---------- */
  const numval = s => { s = String(s).trim().replace(/,/g, ""); if (/^-?\d+\s*\/\s*-?\d+$/.test(s)) { const [a, b] = s.split("/").map(Number); return a / b; } return s === "" ? NaN : Number(s); };
  const UI = A.UI = {
    numval,
    feedback(el, ok, html) { const f = document.createElement("div"); f.className = "fb " + (ok ? "good" : "bad"); f.innerHTML = html; el.appendChild(f); typeset(f); },
    prompt(el, html) { const p = document.createElement("div"); p.className = "prompt"; p.innerHTML = html; el.appendChild(p); typeset(p); return p; },
    mc(el, q, done) { // q: {prompt, options[], correct, explain}
      if (q.prompt) UI.prompt(el, q.prompt);
      const box = document.createElement("div"); box.className = "opts"; el.appendChild(box);
      q.options.forEach((o, i) => { const b = document.createElement("button"); b.className = "opt"; b.innerHTML = `<kbd>${i + 1}</kbd><span>${o}</span>`; b.onclick = () => pick(i); box.appendChild(b); });
      let used = false;
      function pick(i) { if (used) return; used = true; const ok = i === q.correct; $$(".opt", box).forEach((b, j) => { b.disabled = true; if (j === q.correct) b.classList.add("right"); else if (j === i) b.classList.add("wrong"); }); done({ ok, explain: q.explain }); }
      UI.keys = e => { const n = +e.key; if (n >= 1 && n <= q.options.length) pick(n - 1); };
      typeset(el);
    },
    num(el, q, done) { // q: {prompt, answer (num | [num]), tol, explain, unit}
      if (q.prompt) UI.prompt(el, q.prompt);
      const f = document.createElement("form"); f.className = "numrow"; f.innerHTML = `<input class="numin" inputmode="text" autocomplete="off" placeholder="${q.placeholder || "Your answer"}"><button class="btn">Submit</button>`; el.appendChild(f);
      const inp = $("input", f); setTimeout(() => inp.focus(), 30);
      f.onsubmit = e => { e.preventDefault(); if (inp.disabled || inp.value.trim() === "") return; const v = numval(inp.value); const ans = [].concat(q.answer); const ok = ans.some(a => Math.abs(v - a) <= (q.tol || 1e-9)); inp.disabled = true; $("button", f).disabled = true; inp.classList.add(ok ? "right" : "wrong"); done({ ok, explain: q.explain, answer: ok ? null : ans[0] }); };
      typeset(el);
    },
    fields(el, q, done) { // q: {prompt, fields:[{label, answer, tol}], explain}
      if (q.prompt) UI.prompt(el, q.prompt);
      const f = document.createElement("form"); f.className = "fields";
      f.innerHTML = q.fields.map((x, i) => `<label><span>${x.label}</span><input data-i="${i}" autocomplete="off"></label>`).join("") + `<button class="btn">Check</button>`; el.appendChild(f);
      setTimeout(() => { const i = $("input", f); i && i.focus(); }, 30);
      f.onsubmit = e => { e.preventDefault(); const ins = $$("input", f); if (ins.some(i => i.value.trim() === "") || ins[0].disabled) return; let right = 0; ins.forEach((inp, i) => { const x = q.fields[i]; const ok = Math.abs(numval(inp.value) - x.answer) <= (x.tol || 1e-9); right += ok; inp.disabled = true; inp.classList.add(ok ? "right" : "wrong"); if (!ok) inp.insertAdjacentHTML("afterend", `<em class="fix">${x.answer}</em>`); }); $("button", f).disabled = true; done({ ok: right === ins.length, score: right / ins.length, explain: q.explain }); };
      typeset(el);
    },
    grid(el, q, done) { // q: {prompt, cols[], rows:[{label, cells:[{v, blank}]}], explain, caption}
      if (q.prompt) UI.prompt(el, q.prompt);
      const f = document.createElement("form"); f.className = "gridform";
      let h = `<div class="gwrap"><table class="dpgrid"><tr><th></th>${q.cols.map(c => `<th>${c}</th>`).join("")}</tr>`;
      q.rows.forEach((r, ri) => { h += `<tr><th>${r.label}</th>` + r.cells.map((c, ci) => c.blank ? `<td class="blank"><input data-r="${ri}" data-c="${ci}" autocomplete="off" inputmode="numeric"></td>` : `<td>${c.v === null ? "" : c.v}</td>`).join("") + "</tr>"; });
      h += `</table></div>${q.caption ? `<p class="cap">${q.caption}</p>` : ""}<button class="btn">Check table</button>`; f.innerHTML = h; el.appendChild(f);
      setTimeout(() => { const i = $("input", f); i && i.focus(); }, 30);
      f.onsubmit = e => { e.preventDefault(); const ins = $$("input", f); if (ins[0].disabled) return; if (ins.some(i => i.value.trim() === "")) { toast("Fill every highlighted cell first."); return; } let right = 0; ins.forEach(inp => { const c = q.rows[+inp.dataset.r].cells[+inp.dataset.c]; const ok = numval(inp.value) === c.v; right += ok; inp.disabled = true; inp.parentNode.classList.add(ok ? "right" : "wrong"); if (!ok) inp.insertAdjacentHTML("afterend", `<em class="fix">${c.v}</em>`); }); $("button", f).disabled = true; done({ ok: right === ins.length, score: right / ins.length, explain: q.explain }); };
      typeset(el);
    },
    graph(el, svgOpts, handlers) { // renders svg; handlers {node(i, g), edge(i, g)}; returns redraw(svgOpts)
      const holder = document.createElement("div"); holder.className = "gholder"; el.appendChild(holder);
      const draw = o => { holder.innerHTML = A.svgGraph(o); if (handlers.node) holder.classList.add("pick-n"); if (handlers.edge) holder.classList.add("pick-e"); };
      holder.addEventListener("click", e => { const n = e.target.closest(".node"), ed = e.target.closest(".edge"); if (n && handlers.node) handlers.node(+n.dataset.n); else if (ed && handlers.edge) handlers.edge(+ed.dataset.e); });
      draw(svgOpts); return draw;
    },
    button(el, label, fn, cls = "btn") { const b = document.createElement("button"); b.className = cls; b.innerHTML = label; b.onclick = fn; el.appendChild(b); return b; },
  };
  document.addEventListener("keydown", e => { if (e.target.tagName === "INPUT") return; if (e.key === "Enter" && UI.enter) { e.preventDefault(); UI.enter(); return; } if (UI.keys) UI.keys(e); });

  /* ---------- pages ---------- */
  const starStr = n => "★★★".slice(0, n) + "☆☆☆".slice(0, 3 - n);
  const worldStars = w => { const gs = A.games.filter(g => g.world === w.id); return { got: gs.reduce((a, g) => a + (S.stars[g.id] || 0), 0) + (S.boss[w.id] || 0), max: gs.length * 3 + 3 }; };

  function home() {
    const L = A.levelFor(S.xp); const st = streak(); const dailyDone = S.daily[today()];
    const weakest = A.worlds.map(w => ({ w, s: worldStars(w) })).sort((a, b) => a.s.got / a.s.max - b.s.got / b.s.max)[0].w;
    app.innerHTML = `<section class="hero">
      <div><h1>Cluster Arcade</h1><p class="sub">CKA drills as games. Most puzzles are generated fresh, and the game works out the answer by applying the real Kubernetes rules (NetworkPolicy, scheduling, RBAC, PV binding, DNS, rollouts), so you can replay as much as you like.</p></div>
      <div class="pcard"><div class="pl">Lv ${L.lv}</div><div><b>${A.titleFor(L.lv)}</b><div class="xpline"><i style="width:${Math.round(100 * L.into / L.need)}%"></i></div><small>${L.into} / ${L.need} XP · 🔥 ${st}-day streak · ${S.corrects} correct</small></div></div>
    </section>
    <div class="quick">
      <a class="qbtn daily ${dailyDone ? "done" : ""}" href="#/daily"><b>${dailyDone ? "✓ Daily done" : "▶ Daily challenge"}</b><small>${dailyDone ? `Score ${dailyDone}% · come back tomorrow` : "6 mixed rounds · 2x XP"}</small></a>
      <a class="qbtn" href="#/w/${weakest.id}"><b>Train weakest: ${weakest.name}</b><small>${weakest.topic}</small></a>
    </div>
    <h2 class="sec">Worlds</h2>
    <div class="worlds">${A.worlds.map((w, i) => { const s = worldStars(w); return `<a class="world" href="#/w/${w.id}" style="--wc:${w.color}"><div class="wnum">${i + 1}</div><div class="wicon">${w.icon}</div><div class="wtxt"><b>${w.name}</b><small>${w.topic}</small><div class="wbar"><i style="width:${Math.round(100 * s.got / s.max)}%"></i></div><small>${s.got}/${s.max} ★ ${S.boss[w.id] ? "· boss beaten" : ""}</small></div></a>`; }).join("")}</div>`;
  }

  function world(id) {
    const w = A.worlds.find(x => x.id === id); if (!w) return home();
    const gs = A.games.filter(g => g.world === id); const bank = bossBank(w);
    app.innerHTML = `<div class="crumb"><a href="#/">Arcade</a> / ${w.name}</div>
    <section class="whead" style="--wc:${w.color}"><div class="wicon big">${w.icon}</div><div><h1>${w.name}</h1><p class="sub">${w.topic}</p></div></section>
    <div class="glist">${gs.map(g => `<a class="gcard" href="#/play/${g.id}" style="--wc:${w.color}"><div class="gtop"><b>${g.title}</b><span class="stars">${starStr(S.stars[g.id] || 0)}</span></div><p>${g.blurb}</p><small>${g.mode === "blitz" ? `⏱ ${g.time}s blitz · 3 lives` : `${g.rounds} rounds`}${S.best[g.id] != null ? ` · best ${S.best[g.id]}${g.mode === "blitz" ? "" : "%"}` : ""}</small></a>`).join("")}
    ${bank.length ? `<a class="gcard boss" href="#/boss/${w.id}" style="--wc:${w.color}"><div class="gtop"><b>👹 Boss: ${w.topic}</b><span class="stars">${starStr(S.boss[w.id] || 0)}</span></div><p>10 questions from the campaign's quiz bank. You have 3 lives, and you keep a star for each life left.</p><small>${bank.length} questions in the pool</small></a>` : ""}</div>
    <p class="muted small">Read up first in the <a href="../">CKA Campaign</a>.</p>`;
  }

  function trophies() {
    app.innerHTML = `<div class="crumb"><a href="#/">Arcade</a> / Trophies</div><h1>Trophies</h1><p class="sub">${Object.keys(S.badges).length} of ${TROPHIES.length} unlocked</p>
    <div class="trophies">${TROPHIES.map(t => `<div class="trophy ${S.badges[t.id] ? "got" : ""}"><div class="ti">${S.badges[t.id] ? "🏆" : "🔒"}</div><b>${t.name}</b><small>${t.desc}</small>${S.badges[t.id] ? `<em>${S.badges[t.id]}</em>` : ""}</div>`).join("")}</div>
    <h2 class="sec">Stats</h2><p>${S.played} games played · ${S.corrects} correct answers · best combo ${S.maxCombo}x · ${S.xp} XP</p>
    <p><button class="btn ghost" id="reset">Reset all progress</button></p>`;
    $("#reset").onclick = () => { if (confirm("Erase all arcade progress on this device?")) { S = Object.assign({}, blank); save(); hud(); trophies(); } };
  }

  /* ---------- boss bank from trainer ---------- */
  function bossBank(w) {
    const K = window.K8S; if (!K || !K.modules) return [];
    const out = [];
    K.modules.forEach(m => (m.sections || []).forEach(s0 => {
      let s = s0;
      if (s0.ref) { const [mid, sid] = s0.ref.split("/"); const lm = K.library[mid]; const ls = lm && (lm.sections || []).find(x => x.id === sid); if (!ls) return; s = Object.assign({}, ls, s0, { title: s0.title || ls.title }); }
      const b = w.boss || {};
      const hit = b.all || ((b.mods || []).includes(m.id)) || ((b.domains || []).includes(s.domain) && !(b.notMods || []).includes(m.id));
      if (!hit) return;
      (s.quiz || []).forEach(q => out.push({ q: q.q, o: q.o, a: q.a, why: q.why, src: (m.short || m.title) + " · " + s.title }));
    }));
    return out;
  }
  function bossGame(w) {
    const bank = bossBank(w);
    return {
      id: "boss-" + w.id, world: w.id, title: `Boss: ${w.topic}`, mode: "boss", rounds: Math.min(10, bank.length), boss: true,
      how: "Ten questions from the campaign. A wrong answer costs a life. Lose all three and the boss wins.",
      gen: (rng, i, ctx) => { if (!ctx.order) ctx.order = rng.shuffle(A.range(bank.length)); return bank[ctx.order[i % bank.length]]; },
      render: (q, ui) => renderTrainerQ(q, ui),
    };
  }
  function renderTrainerQ(q, ui) {
    // campaign questions are single-answer multiple choice: {q, o[], a, why}; shuffle the options here
    const order = ui.rng.shuffle(A.range(q.o.length));
    UI.mc(ui.el, { prompt: `<p>${q.q}</p>`, options: order.map(i => q.o[i]), correct: order.indexOf(q.a), explain: `<p>${q.why || ""}</p><p class="muted small">From: ${A.esc(q.src)}</p>` }, ui.done);
  }

  /* ---------- runner ---------- */
  function play(game, opts = {}) {
    const w = A.worlds.find(x => x.id === game.world) || { color: "#eab308", name: "Daily" };
    const seed = opts.seed != null ? opts.seed : (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0;
    const rng = A.rng(seed), ctx = {};
    const R = { i: 0, cur: 0, right: 0, score: 0, combo: 0, best: 0, lives: 3, xp: 0, t0: Date.now(), timeLeft: game.time || 0, over: false, paused: false };
    const blitz = game.mode === "blitz", boss = game.mode === "boss";
    app.innerHTML = `<div class="crumb"><a href="#/">Arcade</a> / ${opts.daily ? "Daily challenge" : `<a href="#/w/${game.world}">${w.name}</a> / ${game.title}`}</div>
      <div class="playhead" style="--wc:${w.color}"><h1>${game.title}</h1><div class="pstats"><span id="p-prog"></span><span id="p-combo" class="combo"></span><span id="p-lives"></span><span id="p-time"></span><span id="p-xp" class="xpchip">+0 XP</span></div></div>
      <div class="howto" id="howto">${game.how || ""}</div><div id="stage" class="stage" style="--wc:${w.color}"></div>`;
    const stage = $("#stage"); let timer; typeset($("#howto"));
    function stats() {
      $("#p-prog").textContent = blitz ? `Score ${R.right}` : `Round ${Math.min(R.cur + 1, game.rounds)}/${game.rounds}`;
      $("#p-combo").textContent = R.combo >= 2 ? `${R.combo}x combo` : ""; $("#p-combo").classList.toggle("hot", R.combo >= 5);
      $("#p-lives").textContent = blitz || boss ? "❤".repeat(R.lives) + "♡".repeat(3 - R.lives) : "";
      $("#p-time").textContent = blitz ? `⏱ ${Math.max(0, Math.ceil(R.timeLeft))}s` : ""; $("#p-time").classList.toggle("low", blitz && R.timeLeft <= 10);
      $("#p-xp").textContent = `+${Math.round(R.xp)} XP`;
    }
    if (blitz) { let last = Date.now(); timer = setInterval(() => { const now = Date.now(); if (!R.paused && !R.over) { R.timeLeft -= (now - last) / 1000; if (R.timeLeft <= 0) { R.timeLeft = 0; finish(); } stats(); } last = now; }, 200); }
    window.__arcadeStop = () => clearInterval(timer);
    function next() {
      if (R.over) return;
      if (!blitz && R.i >= game.rounds) return finish();
      UI.keys = null; UI.enter = null; stage.innerHTML = ""; R.cur = R.i; stats();
      const round = game.gen(rng, R.i, ctx); const box = document.createElement("div"); box.className = "round"; stage.appendChild(box);
      const ui = { el: box, rng, done: res => onDone(res, box) };
      game.render(round, ui);
    }
    function onDone(res, box) {
      if (R.over) return;
      UI.keys = null;
      const sc = res.score != null ? res.score : res.ok ? 1 : 0;
      R.i++; R.score += sc;
      if (res.ok) { R.right++; R.combo++; R.best = Math.max(R.best, R.combo); S.corrects++; beep("ok"); } else { R.combo = 0; if (blitz || boss) R.lives--; beep("bad"); box.classList.add("shake"); }
      R.xp += 10 * sc * (1 + 0.2 * Math.min(R.combo, 5)) * (opts.daily ? 2 : 1);
      S.maxCombo = Math.max(S.maxCombo, R.best);
      stats();
      const fbHtml = `<b>${res.ok ? "✓ Correct" : sc > 0 ? `◐ ${Math.round(sc * 100)}% right` : "✗ Not quite"}</b>${res.answer != null ? ` · answer: <code>${A.esc(res.answer)}</code>` : ""}${res.explain ? `<div class="why">${res.explain}</div>` : ""}`;
      const outOfLives = (blitz || boss) && R.lives <= 0;
      if (blitz && res.ok) { setTimeout(next, 450); UI.feedback(box, true, "<b>✓</b>"); return; }
      if (blitz) R.paused = true;
      UI.feedback(box, res.ok, fbHtml);
      const btn = UI.button(box, outOfLives ? "See results" : (!blitz && R.i >= game.rounds ? "Finish" : "Next ↵"), go, "btn next");
      UI.enter = go; setTimeout(() => btn.focus(), 30);
      function go() { UI.enter = null; R.paused = false; if (outOfLives) finish(); else next(); }
    }
    function finish() {
      if (R.over) return; R.over = true; clearInterval(timer); UI.keys = null; UI.enter = null;
      let stars, pct, line;
      if (blitz) { const th = game.stars || [5, 10, 15]; stars = th.filter(t => R.right >= t).length; line = `${R.right} correct before ${R.lives <= 0 ? "running out of lives" : "time ran out"}`; pct = R.right; }
      else if (boss) { const won = R.lives > 0; stars = won ? R.lives : 0; pct = Math.round(100 * R.score / game.rounds); line = won ? `Boss defeated with ${R.lives} ${R.lives === 1 ? "life" : "lives"} left` : `The boss won (${R.right}/${R.i} right)`; }
      else { pct = Math.round(100 * R.score / game.rounds); stars = pct >= 100 ? 3 : pct >= 80 ? 2 : pct >= 50 ? 1 : 0; line = `${pct}% accuracy · best combo ${R.best}x`; if (pct >= 100) award("perfect"); }
      const key = opts.daily ? null : game.id; let bonus = 0;
      if (key) {
        const prevStars = boss ? (S.boss[game.world] || 0) : (S.stars[key] || 0);
        if (stars > prevStars) { bonus = 25 * (stars - prevStars); if (boss) S.boss[game.world] = stars; else S.stars[key] = stars; }
        if (!boss) S.best[key] = Math.max(S.best[key] || 0, pct);
      }
      if (opts.daily) { S.daily[today()] = pct; award("daily"); }
      R.xp += bonus; const before = A.levelFor(S.xp).lv; S.xp += Math.round(R.xp); S.played++;
      if (!S.days.includes(today())) S.days.push(today()); S.days = S.days.slice(-400);
      checkTrophies(); save(); hud();
      const after = A.levelFor(S.xp).lv;
      if (stars === 3) { confetti(); beep("win"); }
      stage.innerHTML = `<div class="results"><div class="bigstars">${starStr(stars)}</div><h2>${stars === 3 ? "Perfect!" : stars === 2 ? "Great run" : stars === 1 ? "Nice work" : "Keep at it"}</h2><p>${line}</p>
        <p class="xpgain">+${Math.round(R.xp)} XP${bonus ? ` (includes a +${bonus} new-star bonus)` : ""}${after > before ? ` · <b>Level up! Lv ${after}, ${A.titleFor(after)}</b>` : ""}</p>
        <div class="rbtns"><button class="btn" id="again">${opts.daily ? "Back to the arcade" : "Play again"}</button>${opts.daily ? "" : `<a class="btn ghost" href="#/w/${game.world}">World map</a>`}</div></div>`;
      $("#again").onclick = () => opts.daily ? (location.hash = "#/") : play(game);
      UI.enter = () => $("#again").click();
    }
    next();
  }

  function daily() {
    const d = today(); const seed = A.seedFromString("daily-" + d); const r = A.rng(seed);
    const pool = A.games.filter(g => g.mode !== "blitz" && !g.noDaily);
    const picks = r.sample(pool, Math.min(6, pool.length));
    const game = { id: "daily", world: "final", title: "Daily challenge · " + d, mode: "rounds", rounds: picks.length,
      how: "Six rounds from six different games. Everyone gets the same puzzles today, and XP counts double.",
      gen: (rng, i) => ({ g: picks[i], r: picks[i].gen(rng, 0, {}) }), render: (x, ui) => { ui.el.insertAdjacentHTML("beforeend", `<div class="tag">${x.g.title}</div>`); x.g.render(x.r, ui); } };
    play(game, { daily: true, seed });
  }

  /* ---------- router ---------- */
  function route() {
    if (window.__arcadeStop) window.__arcadeStop(); UI.keys = null; UI.enter = null;
    const h = location.hash.replace(/^#\/?/, "").split("/");
    if (h[0] === "w") world(h[1]);
    else if (h[0] === "play") { const g = A.game(h[1]); g ? play(g) : home(); }
    else if (h[0] === "boss") { const w = A.worlds.find(x => x.id === h[1]); w && bossBank(w).length ? play(bossGame(w)) : home(); }
    else if (h[0] === "daily") daily();
    else if (h[0] === "trophies") trophies();
    else home();
    hud(); window.scrollTo(0, 0);
  }
  addEventListener("hashchange", route);
  route();
  addEventListener("load", () => typeset(app)); // KaTeX is deferred: re-render math in the first screen once it arrives
})();
