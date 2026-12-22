/* CKA Campaign Trainer - plain JS, no build step.
   K8S.add(day)   registers a campaign day or side quest (kind: "day" | "side")
   K8S.lib(mod)   registers a reference-library module; days pull its sections with {ref:"mod/section"} */
(function () {
  const K8S = (window.K8S = { modules: [], library: {}, cheatsheet: "" });
  const KEY = "cka-campaign-v1";
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // ---------- state ----------
  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  let S = Object.assign({ xp: {}, quiz: {}, lab: {}, live: {}, misses: {}, days: [], theme: null, start: null, exam: null, badges: {} }, load());
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }

  K8S.add = (m) => K8S.modules.push(m);
  K8S.lib = (m) => { K8S.library[m.id] = m; };

  // CKA domains (official weights)
  const DOMAINS = {
    trouble: { name: "Troubleshooting", w: 30 },
    arch: { name: "Cluster Architecture, Installation & Config", w: 25 },
    net: { name: "Services & Networking", w: 20 },
    work: { name: "Workloads & Scheduling", w: 15 },
    store: { name: "Storage", w: 10 }
  };
  K8S.DOMAINS = DOMAINS;

  const RANKS = [
    [0, "Pod"], [200, "ReplicaSet"], [500, "Deployment"], [900, "DaemonSet"], [1400, "Node"],
    [2000, "Control Plane"], [2700, "Cluster Admin"], [3500, "CKA Ready"]
  ];
  const XP = { read: 5, step: 3, quizQ: 10, labDone: 25, live: 60, boss: 150 };

  // ---------- resolve sections (refs into library) ----------
  function resolve() {
    K8S.modules.forEach((m) => {
      m.sections = (m.sections || []).map((s) => {
        if (!s.ref) return s;
        const [mid, sid] = s.ref.split("/");
        const lm = K8S.library[mid], ls = lm && (lm.sections || []).find((x) => x.id === sid);
        if (!ls) return Object.assign({ id: sid || "missing", title: "Missing: " + s.ref, learn: "<p>Library section not found.</p>" }, s);
        return Object.assign({}, ls, s, { id: s.id || mid + "-" + sid, title: s.title || ls.title });
      });
    });
  }

  // ---------- xp / progress ----------
  function totalXP() { return Object.values(S.xp).reduce((a, b) => a + b, 0); }
  function rankOf(xp) { let r = RANKS[0], next = null; for (let i = 0; i < RANKS.length; i++) { if (xp >= RANKS[i][0]) { r = RANKS[i]; next = RANKS[i + 1] || null; } } return { r, next }; }
  function today() { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function award(key, pts, why) {
    if (S.xp[key]) return false;
    S.xp[key] = pts;
    const t = today(); if (!S.days.includes(t)) S.days.push(t);
    save(); toast("+" + pts + " XP " + (why ? "· " + why : ""));
    checkBadges(); renderTop();
    return true;
  }
  function streak() {
    const set = new Set(S.days); let n = 0; const d = new Date();
    if (!set.has(today())) d.setDate(d.getDate() - 1);
    for (;;) { const k = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); if (set.has(k)) { n++; d.setDate(d.getDate() - 1); } else break; }
    return n;
  }
  function secKey(m, s) { return m.id + "/" + s.id; }
  function secState(m, s) {
    const k = secKey(m, s), need = [], got = [];
    if (s.quiz && s.quiz.length) { need.push(1); const q = S.quiz[k]; if (q && q.best / q.total >= 0.8) got.push(1); }
    if (s.lab && s.lab.steps) { need.push(1); if (S.lab[k]) got.push(1); }
    if (s.live) { need.push(1); if (S.live[s.live.id]) got.push(1); }
    if (!need.length) return S.xp["read:" + k] ? (s.brief ? "part" : "done") : "";
    if (got.length === need.length) return "done";
    return got.length || S.xp["read:" + k] ? "part" : "";
  }
  function modProgress(m) {
    const secs = (m.sections || []).filter((s) => s.tag !== "optional");
    const list = secs.length ? secs : m.sections || [];
    if (!list.length) return 0;
    let n = 0; list.forEach((s) => { const st = secState(m, s); n += st === "done" ? 1 : st === "part" ? 0.5 : 0; });
    return n / list.length;
  }
  function domainReadiness() {
    const out = {}; Object.keys(DOMAINS).forEach((d) => (out[d] = { n: 0, t: 0 }));
    K8S.modules.forEach((m) => (m.sections || []).forEach((s) => {
      if (s.tag === "optional" || !s.domain || !out[s.domain]) return;
      const st = secState(m, s); out[s.domain].t++; out[s.domain].n += st === "done" ? 1 : st === "part" ? 0.4 : 0;
    }));
    let overall = 0; Object.keys(out).forEach((d) => { const v = out[d].t ? out[d].n / out[d].t : 0; out[d].p = v; overall += v * DOMAINS[d].w; });
    return { by: out, overall: Math.round(overall) };
  }

  // ---------- badges ----------
  const BADGES = [
    { id: "first", name: "First Pod", desc: "Earn your first XP", test: () => totalXP() > 0 },
    { id: "live1", name: "Hands on Metal", desc: "Pass a live lab on a real cluster", test: () => Object.keys(S.live).length >= 1 },
    { id: "live5", name: "Field Operator", desc: "Pass 5 live labs", test: () => Object.keys(S.live).length >= 5 },
    { id: "etcd", name: "etcd Survivor", desc: "Pass the etcd backup/restore live lab", test: () => !!S.live["day3-etcd"] },
    { id: "rbac", name: "Least Privilege", desc: "Pass the RBAC live lab", test: () => !!S.live["day4-rbac"] },
    { id: "streak3", name: "On a Roll", desc: "3-day streak", test: () => streak() >= 3 },
    { id: "streak7", name: "Battle Rhythm", desc: "7-day streak", test: () => streak() >= 7 },
    { id: "quiz50", name: "Fifty Correct", desc: "50 quiz questions answered right", test: () => Object.keys(S.xp).filter((k) => k.startsWith("q:")).length >= 50 },
    { id: "boss", name: "Boss Down", desc: "Pass the knowledge boss or a mock exam", test: () => !!(S.xp["boss:pass"] || S.live["mock1"] || S.live["mock2"]) },
    { id: "mocks", name: "Exam Ready", desc: "Pass both mock exams on your cluster", test: () => !!(S.live["mock1"] && S.live["mock2"]) },
    { id: "ready", name: "CKA Ready", desc: "Reach 80% exam readiness", test: () => domainReadiness().overall >= 80 }
  ];
  function checkBadges() { BADGES.forEach((b) => { if (!S.badges[b.id] && b.test()) { S.badges[b.id] = today(); save(); toast("Badge unlocked: " + b.name, true); } }); }

  // ---------- ui helpers ----------
  function toast(t, big) {
    const d = document.createElement("div"); d.className = "toast" + (big ? " big" : ""); d.textContent = t;
    document.body.appendChild(d); setTimeout(() => d.classList.add("show"), 10);
    setTimeout(() => { d.classList.remove("show"); setTimeout(() => d.remove(), 400); }, big ? 3200 : 1800);
  }
  function dot(st) { return '<span class="dot ' + st + '"></span>'; }
  function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function tagChips(s) {
    let h = "";
    if (s.tag) h += '<span class="chip ' + s.tag + '">' + s.tag + "</span>";
    if (s.domain && DOMAINS[s.domain]) h += '<span class="chip dom">' + DOMAINS[s.domain].name + "</span>";
    return h;
  }
  function campaignDay() {
    if (!S.start) return null;
    const a = new Date(S.start + "T00:00:00"), b = new Date(today() + "T00:00:00");
    return Math.floor((b - a) / 86400000) + 1;
  }
  function daysToExam() { if (!S.exam) return null; return Math.ceil((new Date(S.exam + "T00:00:00") - new Date(today() + "T00:00:00")) / 86400000); }

  function renderTop() {
    const xp = totalXP(), { r, next } = rankOf(xp), el = $("#rank");
    if (!el) return;
    const pct = next ? Math.round(((xp - r[0]) / (next[0] - r[0])) * 100) : 100;
    el.innerHTML = '<span class="rk">' + r[1] + '</span><span class="xpbar"><i style="width:' + pct + '%"></i></span><span class="xpn">' + xp + " XP</span>" +
      '<span class="streak" title="day streak">' + streak() + "d</span>";
  }

  function renderSidebar(route) {
    const sb = $("#sidebar");
    let h = '<a href="#/" class="home">Dashboard</a>';
    const groups = [["day", "14-day campaign"], ["side", "Side quests (optional)"]];
    groups.forEach(([kind, label]) => {
      const mods = K8S.modules.filter((m) => (m.kind || "day") === kind);
      if (!mods.length) return;
      h += '<div class="grp">' + label + "</div>";
      mods.forEach((m) => {
        const p = modProgress(m), st = p >= 1 ? "done" : p > 0 ? "part" : "", on = route.mod === m.id;
        h += '<a href="#/m/' + m.id + '" class="' + (on && !route.sec ? "active" : "") + '">' + dot(st) + esc(m.short || m.title) + "</a>";
        if (on) (m.sections || []).forEach((s) => {
          h += '<a href="#/m/' + m.id + "/" + s.id + '" class="sub ' + (route.sec === s.id ? "active" : "") + '">' + dot(secState(m, s)) + esc(s.title) + (s.tag === "hard" ? ' <span class="mini hard">hard</span>' : s.tag === "optional" ? ' <span class="mini optional">opt</span>' : "") + "</a>";
        });
      });
    });
    h += '<div class="grp">Reference library</div><a href="#/library" class="' + (route.page === "library" ? "active" : "") + '">All deep-dive modules</a>';
    sb.innerHTML = h;
  }

  // ---------- views ----------
  function viewHome() {
    const xp = totalXP(), { r, next } = rankOf(xp), cd = campaignDay(), dte = daysToExam(), rd = domainReadiness();
    const days = K8S.modules.filter((m) => (m.kind || "day") === "day");
    let h = '<div class="hero"><div><h1>CKA in 14 days</h1><p class="lede">A campaign, not a course. Each day is a mission: learn it, drill it in the simulator, then prove it on your own RKE2 + Cilium cluster with a grader script. Finish every core section and live lab and you are ready for the exam.</p></div>' +
      '<div class="stats"><div class="stat"><b>' + r[1] + "</b><span>rank" + (next ? " · " + (next[0] - xp) + " XP to " + next[1] : "") + '</span></div><div class="stat"><b>' + streak() + '</b><span>day streak</span></div><div class="stat"><b>' + rd.overall + '%</b><span>exam readiness</span></div><div class="stat"><b>' + (dte == null ? "-" : dte) + "</b><span>days to exam</span></div></div></div>";
    h += '<div class="panel row"><label>Campaign start <input type="date" id="dStart" value="' + (S.start || "") + '"></label><label>Exam date <input type="date" id="dExam" value="' + (S.exam || "") + '"></label>' +
      (cd > 0 ? '<span class="muted">Today is <b>day ' + cd + "</b> of the campaign.</span>" : cd !== null ? '<span class="muted">Campaign starts in <b>' + (1 - cd) + " day" + (1 - cd === 1 ? "" : "s") + "</b>.</span>" : '<span class="muted">Set a start date to track the day-by-day plan. Book the exam first; a fixed date does more than any plan.</span>') + "</div>";
    if (cd && cd >= 1 && cd <= days.length) {
      const m = days[cd - 1];
      h += '<a class="mission" href="#/m/' + m.id + '"><span class="muted">Today\'s mission</span><h2>' + esc(m.title) + "</h2><p>" + esc(m.blurb || "") + "</p></a>";
    }
    h += "<h2>Campaign map</h2><div class=\"map\">";
    days.forEach((m, i) => {
      const p = modProgress(m), cls = p >= 1 ? "done" : p > 0 ? "part" : "", isToday = cd === i + 1;
      let dl = "";
      if (S.start) { const d = new Date(S.start + "T00:00:00"); d.setDate(d.getDate() + i); dl = " · " + d.toLocaleDateString(undefined, { weekday: "short" }) + " " + (d.getMonth() + 1) + "/" + d.getDate(); }
      h += '<a class="tile ' + cls + (isToday ? " today" : "") + (m.boss ? " boss" : "") + '" href="#/m/' + m.id + '"><span class="dn">Day ' + (i + 1) + dl + "</span><b>" + esc(m.short) + '</b><span class="bar"><i style="width:' + Math.round(p * 100) + '%"></i></span></a>';
    });
    h += "</div>";
    h += '<div class="two"><div class="panel"><h3>Readiness by exam domain</h3>' + Object.keys(DOMAINS).map((d) =>
      '<div class="drow"><span>' + DOMAINS[d].name + ' <span class="muted">' + DOMAINS[d].w + '%</span></span><span class="bar"><i style="width:' + Math.round(rd.by[d].p * 100) + '%"></i></span></div>').join("") +
      '<p class="muted small">Weighted by the official CKA domain weights. Core and hard sections count; optional ones do not.</p></div>';
    h += '<div class="panel"><h3>Badges</h3><div class="badges">' + BADGES.map((b) => '<div class="badge ' + (S.badges[b.id] ? "got" : "") + '" title="' + esc(b.desc) + '"><b>' + esc(b.name) + "</b><span>" + esc(b.desc) + "</span></div>").join("") + "</div></div></div>";
    const sides = K8S.modules.filter((m) => m.kind === "side");
    if (sides.length) {
      h += '<a class="card" href="gamify/" style="display:block;margin:18px 0"><h3>Cluster Arcade</h3><p>Drill the same skills as games: NetworkPolicy, scheduling, RBAC, PV binding, DNS, rollouts, kubectl and triage. The puzzles are generated and the answers are computed. Separate XP and trophies.</p></a>';
      h += "<h2>Side quests</h2><div class=\"cards\">" + sides.map((m) => '<a class="card" href="#/m/' + m.id + '"><h3>' + esc(m.title) + "</h3><p>" + esc(m.blurb || "") + "</p></a>").join("") + "</div>";
    }
    return h;
  }
  function mountHome() {
    const st = $("#dStart"), ex = $("#dExam");
    if (st) st.onchange = () => { S.start = st.value || null; save(); render(); };
    if (ex) ex.onchange = () => { S.exam = ex.value || null; save(); render(); };
  }

  function viewModule(m) {
    let h = '<div class="crumbs"><a href="#/">Dashboard</a> / ' + esc(m.short || m.title) + "</div><h1>" + esc(m.title) + "</h1>" + (m.intro || '<p class="lede">' + esc(m.blurb || "") + "</p>");
    if (m.objectives) h += '<div class="panel"><h3>Mission objectives</h3><ul class="obj">' + m.objectives.map((o) => "<li>" + o + "</li>").join("") + "</ul></div>";
    h += '<div class="list">';
    (m.sections || []).forEach((s) => {
      const meta = [];
      if (s.lab && s.lab.steps) meta.push(s.lab.steps.length + " sim steps");
      if (s.live) meta.push("live lab");
      if (s.quiz) meta.push(s.quiz.length + " quiz Qs");
      h += '<a class="card" href="#/m/' + m.id + "/" + s.id + '"><h3>' + dot(secState(m, s)) + esc(s.title) + " " + tagChips(s) + "</h3><p>" + esc(s.blurb || "") + '</p><div class="meta">' + meta.join(" · ") + "</div></a>";
    });
    h += "</div>";
    if (m.debrief) h += '<div class="panel"><h3>Debrief</h3>' + m.debrief + "</div>";
    return h;
  }

  function viewSection(m, s, tab) {
    const tabs = [["learn", "Learn"]];
    if (s.lab && s.lab.steps) tabs.push(["lab", "Simulator (" + s.lab.steps.length + ")"]);
    if (s.live) tabs.push(["live", "Live lab"]);
    if (s.quiz && s.quiz.length) tabs.push(["quiz", "Quiz (" + s.quiz.length + ")"]);
    if (!tabs.find((t) => t[0] === tab)) tab = "learn";
    let h = '<div class="crumbs"><a href="#/">Dashboard</a> / <a href="#/m/' + m.id + '">' + esc(m.short || m.title) + "</a></div><h1>" + esc(s.title) + '</h1><div class="chips">' + tagChips(s) + '</div><p class="lede">' + esc(s.blurb || "") + "</p>";
    h += '<div class="tabs">' + tabs.map((t) => '<button data-tab="' + t[0] + '" class="' + (t[0] === tab ? "on" : "") + '">' + t[1] + "</button>").join("") + '</div><div class="pane" id="pane"></div>';
    const secs = m.sections, i = secs.indexOf(s);
    h += '<div class="footer-nav"><span>' + (i > 0 ? '<a href="#/m/' + m.id + "/" + secs[i - 1].id + '">&larr; ' + esc(secs[i - 1].title) + "</a>" : "") + "</span><span>" +
      (i < secs.length - 1 ? '<a href="#/m/' + m.id + "/" + secs[i + 1].id + '">' + esc(secs[i + 1].title) + " &rarr;</a>" : '<a href="#/m/' + m.id + '">Mission debrief &rarr;</a>') + "</span></div>";
    return { html: h, tab };
  }

  function mountSection(m, s, tab) {
    document.querySelectorAll(".tabs button").forEach((b) => b.addEventListener("click", () => { location.hash = "#/m/" + m.id + "/" + s.id + "/" + b.dataset.tab; }));
    const pane = $("#pane"), k = secKey(m, s);
    if (tab === "learn") {
      pane.innerHTML = s.learn || "";
      enhanceWalks(pane); enhanceCopy(pane);
      award("read:" + k, XP.read, "read " + s.title);
      const nx = [];
      if (s.lab && s.lab.steps) nx.push('<a class="btn" href="#/m/' + m.id + "/" + s.id + '/lab">Simulator &rarr;</a>');
      if (s.live) nx.push('<a class="btn" href="#/m/' + m.id + "/" + s.id + '/live">Live lab &rarr;</a>');
      if (s.quiz && s.quiz.length) nx.push('<a class="btn ghost" href="#/m/' + m.id + "/" + s.id + '/quiz">Quiz &rarr;</a>');
      pane.insertAdjacentHTML("beforeend", '<div class="row" style="margin-top:26px">' + nx.join("") + "</div>");
    } else if (tab === "lab") mountLab(pane, m, s);
    else if (tab === "live") mountLive(pane, m, s);
    else if (tab === "quiz") mountQuiz(pane, s.quiz.map((q, i) => ({ q, m, s, i })), { record: k });
  }

  // ---------- copy buttons on <pre> ----------
  function enhanceCopy(root) {
    root.querySelectorAll("pre").forEach((p) => {
      const b = document.createElement("button"); b.className = "copy"; b.textContent = "Copy";
      b.onclick = () => { try { navigator.clipboard.writeText(p.innerText.replace(/^Copy\n?/, "")).then(() => { b.textContent = "Copied"; setTimeout(() => (b.textContent = "Copy"), 1200); }, () => {}); } catch (e) {} };
      p.style.position = "relative"; p.appendChild(b);
    });
  }

  // ---------- packet walks ----------
  function enhanceWalks(root) {
    root.querySelectorAll(".walk").forEach((w) => {
      let steps; try { steps = JSON.parse(w.dataset.steps); } catch (e) { return; }
      let i = -1;
      const ctl = document.createElement("div"); ctl.className = "walk-ctl";
      ctl.innerHTML = '<button class="btn small ghost" data-a="prev">&larr; Back</button><button class="btn small" data-a="next">Start walk</button><div class="cap">Step through the diagram.</div><button class="btn small ghost" data-a="reset">Reset</button>';
      w.after(ctl);
      const cap = ctl.querySelector(".cap"), next = ctl.querySelector('[data-a="next"]');
      function draw() {
        w.querySelectorAll("[data-id]").forEach((e) => e.classList.remove("hl"));
        if (i < 0) { w.classList.remove("active"); cap.innerHTML = "Step through the diagram."; next.textContent = "Start walk"; return; }
        w.classList.add("active");
        (steps[i].hl || []).forEach((id) => w.querySelectorAll('[data-id="' + id + '"]').forEach((e) => e.classList.add("hl")));
        cap.innerHTML = "<b>" + (i + 1) + "/" + steps.length + "</b> " + steps[i].t;
        next.textContent = i < steps.length - 1 ? "Next \u2192" : "Done";
      }
      ctl.addEventListener("click", (e) => { const a = e.target.dataset.a; if (!a) return; if (a === "next") i = i < steps.length - 1 ? i + 1 : -1; if (a === "prev") i = Math.max(-1, i - 1); if (a === "reset") i = -1; draw(); });
      draw();
    });
  }

  // ---------- quiz ----------
  function mountQuiz(pane, items, opts) {
    opts = opts || {};
    let answered = 0, right = 0;
    pane.innerHTML = (opts.head || "") + items.map((it, n) => {
      const order = shuffle(it.q.o.map((_, k) => k));
      return '<div class="q" data-n="' + n + '"><div class="qn">Question ' + (n + 1) + (opts.showSrc ? " · " + esc(it.m.short || it.m.title) + " / " + esc(it.s.title) : "") + '</div><div class="qt">' + it.q.q + "</div>" +
        order.map((k) => '<button class="opt" data-k="' + k + '">' + it.q.o[k] + "</button>").join("") + '<div class="whyslot"></div></div>';
    }).join("") + '<div class="score" id="qscore"></div>';
    pane.querySelectorAll(".q").forEach((qel) => {
      const it = items[+qel.dataset.n];
      qel.addEventListener("click", (e) => {
        const b = e.target.closest(".opt"); if (!b || b.disabled) return;
        const k = +b.dataset.k, ok = k === it.q.a;
        qel.querySelectorAll(".opt").forEach((o) => { o.disabled = true; if (+o.dataset.k === it.q.a) o.classList.add("right"); });
        if (!ok) b.classList.add("wrong");
        qel.querySelector(".whyslot").innerHTML = '<div class="why ' + (ok ? "" : "no") + '"><b>' + (ok ? "Right." : "Not quite.") + "</b> " + (it.q.why || "") + "</div>";
        const key = it.m.id + "/" + it.s.id + "/" + it.i;
        if (ok) { right++; if (opts.review) delete S.misses[key]; award("q:" + key, XP.quizQ); } else S.misses[key] = Date.now();
        answered++; save();
        if (answered === items.length) finish();
      });
    });
    function finish() {
      const pct = Math.round((right / items.length) * 100);
      if (opts.record) { const prev = S.quiz[opts.record]; if (!prev || right > prev.best) S.quiz[opts.record] = { best: right, total: items.length }; }
      save();
      $("#qscore").innerHTML = "Score: " + right + " / " + items.length + " (" + pct + "%)" + (pct >= 80 ? " &mdash; passed" : " &mdash; 80% marks it done") + ' <button class="btn small ghost" id="retake">Retake</button>';
      $("#retake").onclick = () => mountQuiz(pane, items, opts);
      if (opts.onDone) opts.onDone(right, items.length);
      checkBadges(); renderSidebar(parse());
    }
  }

  // ---------- simulated terminal ----------
  function mountLab(pane, m, s) {
    const lab = s.lab, key = secKey(m, s);
    let cur = 0;
    pane.innerHTML = '<div class="lab-intro">' + (lab.intro || "") + '</div><ol class="steps">' + lab.steps.map((st) => "<li>" + st.task + "</li>").join("") +
      '</ol><div class="term" id="term"></div><div class="row term-ctl"><button class="btn small ghost" id="hintBtn">Hint</button><button class="btn small ghost" id="showBtn">Show answer</button><button class="btn small ghost" id="resetBtn">Restart</button><span class="muted small">Type <span class="kbd">help</span> in the terminal. Answers that use the hint or answer earn no step XP.</span></div>';
    const term = $("#term"), lis = pane.querySelectorAll(".steps li"), prompt = lab.prompt || "admin@lab:~$";
    const inrow = document.createElement("div"); inrow.className = "inrow";
    inrow.innerHTML = '<span class="ps">' + esc(prompt) + '</span><input id="tin" autocomplete="off" spellcheck="false" aria-label="terminal input">';
    term.appendChild(inrow);
    const tin = $("#tin"), hist = []; let hp = 0, peeked = false;
    function line(t, cls) { const d = document.createElement("div"); d.className = "ln " + (cls || ""); d.innerHTML = t; term.insertBefore(d, inrow); term.scrollTop = term.scrollHeight; }
    term.addEventListener("click", () => tin.focus());
    function hintFor(st) { if (st.hint) return esc(st.hint); const w = st.answer.split(" "); return "starts with: " + esc(w.slice(0, Math.min(3, Math.ceil(w.length / 2))).join(" ")) + " ..."; }
    function mark() {
      lis.forEach((li, i) => { li.className = i < cur ? "ok" : i === cur ? "cur" : ""; });
      if (cur >= lab.steps.length) {
        tin.disabled = true; line("Lab complete.", "okl"); if (lab.outro) line(lab.outro, "dim");
        S.lab[key] = true; save(); award("lab:" + key, XP.labDone, "simulator cleared"); renderSidebar(parse());
      }
    }
    const norm = (x) => x.trim().replace(/\s+/g, " ");
    function run(raw) {
      const cmd = norm(raw);
      line('<span class="ps">' + esc(prompt) + "</span> " + esc(raw)); if (!cmd) return;
      hist.push(raw); hp = hist.length;
      if (cmd === "clear") { term.querySelectorAll(".ln").forEach((e) => e.remove()); return; }
      if (cmd === "help") { line("Guided lab. Each step expects a real command.\n  hint    hint for this step\n  answer  show the expected command\n  clear   clear the screen", "dim"); return; }
      const st = lab.steps[cur]; if (!st) return;
      if (cmd === "hint") { peeked = true; line("hint: " + hintFor(st), "dim"); return; }
      if (cmd === "answer") { peeked = true; line("expected: " + esc(st.answer), "dim"); return; }
      const ok = (st.accept || [st.answer.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")]).some((p) => new RegExp("^" + p + "$", "i").test(cmd));
      if (ok) {
        if (st.output) line(esc(st.output)); if (st.note) line("# " + st.note, "dim");
        if (!peeked) award("step:" + key + ":" + cur, XP.step);
        peeked = false; cur++; mark();
      } else {
        const fb = (st.wrong || []).find((w) => new RegExp(w[0], "i").test(cmd));
        line(fb ? fb[1] : "Not what this step needs. Type hint if stuck.", "err");
      }
    }
    tin.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { const v = tin.value; tin.value = ""; run(v); }
      else if (e.key === "ArrowUp") { if (hp > 0) { hp--; tin.value = hist[hp]; } e.preventDefault(); }
      else if (e.key === "ArrowDown") { if (hp < hist.length) { hp++; tin.value = hist[hp] || ""; } e.preventDefault(); }
    });
    $("#hintBtn").onclick = () => { if (lab.steps[cur]) { peeked = true; line("hint: " + hintFor(lab.steps[cur]), "dim"); } tin.focus(); };
    $("#showBtn").onclick = () => { if (lab.steps[cur]) { peeked = true; tin.value = lab.steps[cur].answer; tin.focus(); } };
    $("#resetBtn").onclick = () => mountLab(pane, m, s);
    if (lab.banner) line(esc(lab.banner), "dim");
    mark();
  }

  // ---------- live lab (real cluster + grader script) ----------
  async function codeFor(id) {
    const txt = "cka-trainer:" + id;
    try {
      const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(txt));
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 8);
    } catch (e) { return null; }
  }
  K8S.codeFor = codeFor;
  function mountLive(pane, m, s) {
    const L = s.live, done = S.live[L.id];
    pane.innerHTML = '<div class="live-head"><span class="chip live">LIVE</span> Runs on your own cluster. ' + (L.scope === "node" ? '<span class="chip hard">touches a node</span> Use a node you can afford to break.' : 'Everything lives in namespaces starting with <code>cka-</code>.') + "</div>" +
      (L.intro || "") +
      '<h3>1. Set up the scenario</h3><pre><code>./labs/cka ' + esc(L.id) + " setup</code></pre>" +
      "<h3>2. Your tasks</h3><ol class=\"tasks\">" + L.tasks.map((t) => "<li>" + t + "</li>").join("") + "</ol>" +
      (L.timebox ? '<p class="muted">Timebox: <b>' + L.timebox + " minutes</b>. That's roughly exam pace.</p>" : "") +
      '<h3>3. Grade it</h3><pre><code>./labs/cka ' + esc(L.id) + " check</code></pre>" +
      '<p>' + (/^mock/.test(L.id) ? "Score 66% or better and the grader prints a completion code. Enter it here:" : "When every check passes, the grader prints a completion code. Enter it here:") + '</p><div class="row"><input id="code" class="codein" placeholder="8-character code" maxlength="8"><button class="btn" id="codeBtn">Submit</button><span id="codeMsg" class="muted"></span></div>' +
      (L.solution ? '<details class="sol"><summary>Solution (try first)</summary>' + L.solution + "</details>" : "") +
      '<h3>4. Clean up</h3><pre><code>./labs/cka ' + esc(L.id) + " reset</code></pre>" +
      (L.rke2 ? '<div class="note"><b>RKE2 vs exam (kubeadm)</b>' + L.rke2 + "</div>" : "");
    enhanceCopy(pane);
    if (done) $("#codeMsg").innerHTML = '<span class="okc">Completed ' + done + "</span>";
    $("#codeBtn").onclick = async () => {
      const v = $("#code").value.trim().toLowerCase(), want = await codeFor(L.id), msg = $("#codeMsg");
      if (want === null ? /^[0-9a-f]{8}$/.test(v) : v === want) {
        S.live[L.id] = today(); save(); award("live:" + L.id, /^mock/.test(L.id) ? XP.boss : XP.live, /^mock/.test(L.id) ? "mock exam passed" : "live lab passed"); msg.innerHTML = '<span class="okc">Accepted. Nice work.</span>'; renderSidebar(parse());
      } else msg.innerHTML = '<span class="bad">That code doesn\'t match this lab. Run the check again.</span>';
    };
  }

  // ---------- mock (quiz boss) & review ----------
  function allQuestions(filter) {
    const out = [];
    K8S.modules.forEach((m) => (m.sections || []).forEach((s) => (s.quiz || []).forEach((q, i) => { if (!filter || filter(m, s, i)) out.push({ q, m, s, i }); })));
    return out;
  }
  let mockTimer = null;
  function viewMock(main) {
    const pool = allQuestions((m, s) => s.tag !== "optional");
    main.innerHTML = '<div class="crumbs"><a href="#/">Dashboard</a> / Knowledge boss</div><h1>Knowledge boss</h1><p class="lede">30 random questions from every core section, 40 minutes. Score 66% or better to take it down (the real exam pass mark is 66%). The hands-on boss is the mock exam grader in Days 13 and 14.</p><p>Pool: ' + pool.length + ' questions.</p><button class="btn" id="go">Fight</button>';
    $("#go").onclick = () => {
      const items = shuffle(pool).slice(0, 30); let left = 40 * 60;
      main.innerHTML = '<div class="mock-head"><b>Knowledge boss</b><span class="timer" id="tmr">40:00</span></div><div id="mpane"></div>';
      mountQuiz($("#mpane"), items, { showSrc: true, onDone: (r, t) => { clearInterval(mockTimer); if (r / t >= 0.66) award("boss:pass", XP.boss, "boss defeated"); } });
      clearInterval(mockTimer);
      mockTimer = setInterval(() => {
        left--; const t = $("#tmr"); if (!t) return clearInterval(mockTimer);
        t.textContent = String(Math.floor(left / 60)).padStart(2, "0") + ":" + String(left % 60).padStart(2, "0");
        if (left <= 0) { clearInterval(mockTimer); t.textContent = "time"; document.querySelectorAll("#mpane .opt").forEach((o) => (o.disabled = true)); }
      }, 1000);
    };
  }
  function viewReview(main) {
    const items = allQuestions((m, s, i) => S.misses[m.id + "/" + s.id + "/" + i]);
    main.innerHTML = '<div class="crumbs"><a href="#/">Dashboard</a> / Review misses</div><h1>Review misses</h1><p class="lede">Every question you got wrong. Get it right here and it drops off.</p><div id="rpane"></div>';
    if (!items.length) { $("#rpane").innerHTML = '<p class="empty">Nothing to review.</p>'; return; }
    mountQuiz($("#rpane"), items, { showSrc: true, review: true, head: '<div class="row"><button class="btn small ghost" id="clr">Clear list</button></div>' });
    $("#clr").onclick = () => { S.misses = {}; save(); viewReview(main); };
  }
  function viewLibrary(main) {
    const mods = Object.values(K8S.library);
    main.innerHTML = '<div class="crumbs"><a href="#/">Dashboard</a> / Reference library</div><h1>Reference library</h1><p class="lede">The deep-dive modules the campaign draws from. Read them when a day links here or when you want more depth than the exam needs.</p><div class="cards">' +
      mods.map((m) => '<a class="card" href="#/lib/' + m.id + '"><h3>' + esc(m.title) + "</h3><p>" + esc(m.blurb || "") + '</p><div class="meta">' + (m.sections || []).length + " sections</div></a>").join("") + "</div>";
  }
  function viewLibModule(main, id, sid) {
    const m = K8S.library[id]; if (!m) { main.innerHTML = "<p>Not found.</p>"; return; }
    const s = sid && m.sections.find((x) => x.id === sid);
    if (!s) {
      main.innerHTML = '<div class="crumbs"><a href="#/library">Library</a> / ' + esc(m.title) + "</div><h1>" + esc(m.title) + "</h1>" + (m.intro || "") + '<div class="list">' +
        m.sections.map((x) => '<a class="card" href="#/lib/' + m.id + "/" + x.id + '"><h3>' + esc(x.title) + "</h3><p>" + esc(x.blurb || "") + "</p></a>").join("") + "</div>";
      return;
    }
    main.innerHTML = '<div class="crumbs"><a href="#/library">Library</a> / <a href="#/lib/' + m.id + '">' + esc(m.title) + "</a></div><h1>" + esc(s.title) + '</h1><p class="lede">' + esc(s.blurb || "") + "</p><div>" + (s.learn || "") + "</div>";
    enhanceWalks(main); enhanceCopy(main);
  }

  // ---------- router ----------
  function parse() {
    const p = location.hash.replace(/^#\/?/, "").split("/");
    if (p[0] === "m") return { mod: p[1], sec: p[2], tab: p[3] };
    if (p[0] === "lib") return { page: "lib", lib: p[1], sec: p[2] };
    return { page: p[0] || "home" };
  }
  function render() {
    clearInterval(mockTimer);
    const r = parse(), main = $("#main");
    renderSidebar(r); renderTop();
    $("#sidebar").classList.remove("open");
    if (r.mod) {
      const m = K8S.modules.find((x) => x.id === r.mod);
      if (!m) { main.innerHTML = "<p>Not found.</p>"; return; }
      const s = r.sec && m.sections.find((x) => x.id === r.sec);
      if (s) { const v = viewSection(m, s, r.tab || "learn"); main.innerHTML = v.html; mountSection(m, s, v.tab); }
      else { main.innerHTML = viewModule(m); enhanceWalks(main); enhanceCopy(main); }
    } else if (r.page === "mock") viewMock(main);
    else if (r.page === "review") viewReview(main);
    else if (r.page === "library") viewLibrary(main);
    else if (r.page === "lib") viewLibModule(main, r.lib, r.sec);
    else if (r.page === "cheatsheet") { main.innerHTML = '<div class="crumbs"><a href="#/">Dashboard</a> / Cheatsheet</div>' + K8S.cheatsheet; enhanceCopy(main); }
    else { main.innerHTML = viewHome(); mountHome(); }
    window.scrollTo(0, 0);
  }

  K8S.start = function () {
    const dayNum = (m) => ((m.kind || "day") === "day" ? parseInt(String(m.id).replace(/\D/g, ""), 10) || 0 : 1000);
    K8S.modules.sort((a, b) => dayNum(a) - dayNum(b));
    resolve();
    const cfg = K8S.config || {};
    if (!S.start && cfg.start) S.start = cfg.start;
    if (!S.exam && cfg.exam) S.exam = cfg.exam;
    save();
    const root = document.documentElement, vt = root.getAttribute("data-theme");
    if (S.theme === "dark" || (S.theme == null && (vt === "dark" || (!vt && window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches)))) root.classList.add("dark");
    if (S.theme) root.removeAttribute("data-theme");
    $("#themeBtn").onclick = () => { root.removeAttribute("data-theme"); const d = root.classList.toggle("dark"); S.theme = d ? "dark" : "light"; save(); };
    $("#menuBtn").onclick = () => $("#sidebar").classList.toggle("open");
    window.addEventListener("hashchange", render);
    render(); checkBadges();
  };
})();
