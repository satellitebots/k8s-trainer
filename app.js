/* K8s Network Trainer - plain JS, no build step.
   Content files call K8S.add({...}) to register modules. */
(function () {
  const K8S = (window.K8S = { modules: [], cheatsheet: "" });
  const KEY = "k8s-trainer-v1";
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // ---------- storage ----------
  function load() {
    try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; }
  }
  let S = Object.assign({ quiz: {}, lab: {}, misses: {}, theme: null }, load());
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }

  K8S.add = function (m) { K8S.modules.push(m); };

  // ---------- helpers ----------
  function findMod(id) { return K8S.modules.find((m) => m.id === id); }
  function findSec(m, id) { return (m.sections || []).find((s) => s.id === id); }
  function qKey(m, s, i) { return m.id + "/" + s.id + "/" + i; }
  function secState(m, s) {
    const hasQ = s.quiz && s.quiz.length, hasL = s.lab && s.lab.steps && s.lab.steps.length;
    const q = S.quiz[m.id + "/" + s.id], qOk = q && q.best / q.total >= 0.8;
    const lOk = !!S.lab[m.id + "/" + s.id];
    let need = 0, got = 0;
    if (hasQ) { need++; if (qOk) got++; }
    if (hasL) { need++; if (lOk) got++; }
    if (!need) return S.lab[m.id + "/" + s.id + "#read"] ? "done" : "";
    return got === need ? "done" : got || q ? "part" : "";
  }
  function modProgress(m) {
    const secs = m.sections || [];
    if (!secs.length) return 0;
    let n = 0; secs.forEach((s) => { const st = secState(m, s); n += st === "done" ? 1 : st === "part" ? 0.5 : 0; });
    return n / secs.length;
  }
  function dot(st) { return '<span class="dot ' + st + '"></span>'; }
  function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  // ---------- sidebar ----------
  function renderSidebar(route) {
    const sb = $("#sidebar");
    let h = '<a href="#/" class="home">Home</a>';
    K8S.modules.forEach((m) => {
      const p = modProgress(m), st = p >= 1 ? "done" : p > 0 ? "part" : "";
      const on = route.mod === m.id;
      h += '<a href="#/m/' + m.id + '" class="' + (on && !route.sec ? "active" : "") + '">' + dot(st) + esc(m.num != null ? m.num + " · " + m.short : m.short || m.title) + "</a>";
      if (on) (m.sections || []).forEach((s) => {
        h += '<a href="#/m/' + m.id + "/" + s.id + '" class="sub ' + (route.sec === s.id ? "active" : "") + '">' + esc(s.title) + "</a>";
      });
    });
    sb.innerHTML = h;
  }

  // ---------- views ----------
  function viewHome() {
    let h = '<h1>Kubernetes Network Trainer</h1><p class="lede">Kubernetes from the ground up, with most of the weight on networking: Linux plumbing, the pod network model, Services, CNI plugins and Cilium/eBPF, NetworkPolicy, ingress, and how to troubleshoot all of it.</p>' +
      "<p>Each module works the same way: <b>Learn</b> the idea with diagrams and packet walks you can step through, run the <b>Terminal</b> lab (a simulated shell that checks your commands), then take the <b>Quiz</b>. Misses land in <a href=\"#/review\">Review misses</a>. When you're done, take the timed <a href=\"#/mock\">mock exam</a>.</p>";
    h += '<div class="cards">';
    K8S.modules.forEach((m) => {
      const p = modProgress(m);
      h += '<a class="card" href="#/m/' + m.id + '"><h3>' + dot(p >= 1 ? "done" : p > 0 ? "part" : "") + esc(m.title) + "</h3><p>" + esc(m.blurb || "") +
        '</p><div class="meta">' + (m.sections || []).length + ' sections</div><div class="bar"><i style="width:' + Math.round(p * 100) + '%"></i></div></a>';
    });
    h += "</div>";
    return h;
  }

  function viewModule(m) {
    let h = '<div class="crumbs"><a href="#/">Home</a> / ' + esc(m.title) + "</div><h1>" + esc(m.title) + "</h1>" + (m.intro || '<p class="lede">' + esc(m.blurb || "") + "</p>");
    h += '<div class="list" style="margin-top:20px">';
    (m.sections || []).forEach((s) => {
      const st = secState(m, s);
      const meta = [];
      if (s.lab && s.lab.steps) meta.push(s.lab.steps.length + " terminal steps");
      if (s.quiz) meta.push(s.quiz.length + " quiz Qs");
      h += '<a class="card" href="#/m/' + m.id + "/" + s.id + '"><h3>' + dot(st) + esc(s.title) + "</h3><p>" + esc(s.blurb || "") + '</p><div class="meta">' + meta.join(" · ") + "</div></a>";
    });
    h += "</div>";
    return h;
  }

  function viewSection(m, s, tab) {
    const tabs = [["learn", "Learn"]];
    if (s.lab && s.lab.steps) tabs.push(["lab", "Terminal (" + s.lab.steps.length + ")"]);
    if (s.quiz && s.quiz.length) tabs.push(["quiz", "Quiz (" + s.quiz.length + ")"]);
    if (!tabs.find((t) => t[0] === tab)) tab = "learn";
    let h = '<div class="crumbs"><a href="#/">Home</a> / <a href="#/m/' + m.id + '">' + esc(m.title) + "</a></div><h1>" + esc(s.title) + '</h1><p class="lede">' + esc(s.blurb || "") + "</p>";
    h += '<div class="tabs">' + tabs.map((t) => '<button data-tab="' + t[0] + '" class="' + (t[0] === tab ? "on" : "") + '">' + t[1] + "</button>").join("") + "</div>";
    h += '<div class="pane" id="pane"></div>';
    const secs = m.sections, i = secs.indexOf(s);
    h += '<div class="footer-nav"><span>' + (i > 0 ? '<a href="#/m/' + m.id + "/" + secs[i - 1].id + '">&larr; ' + esc(secs[i - 1].title) + "</a>" : "") + "</span><span>" +
      (i < secs.length - 1 ? '<a href="#/m/' + m.id + "/" + secs[i + 1].id + '">' + esc(secs[i + 1].title) + " &rarr;</a>" : '<a href="#/m/' + m.id + '">Back to module</a>') + "</span></div>";
    return { html: h, tab };
  }

  function mountSection(m, s, tab) {
    document.querySelectorAll(".tabs button").forEach((b) =>
      b.addEventListener("click", () => { location.hash = "#/m/" + m.id + "/" + s.id + "/" + b.dataset.tab; }));
    const pane = $("#pane");
    if (tab === "learn") {
      pane.innerHTML = s.learn || "";
      enhanceWalks(pane);
      const nx = [];
      if (s.lab && s.lab.steps) nx.push('<a class="btn" href="#/m/' + m.id + "/" + s.id + '/lab">Terminal lab &rarr;</a>');
      if (s.quiz && s.quiz.length) nx.push('<a class="btn ghost" href="#/m/' + m.id + "/" + s.id + '/quiz">Quiz &rarr;</a>');
      if (!nx.length) { S.lab[m.id + "/" + s.id + "#read"] = true; save(); }
      pane.insertAdjacentHTML("beforeend", '<div class="row" style="margin-top:26px">' + nx.join("") + "</div>");
    } else if (tab === "lab") mountLab(pane, m, s);
    else if (tab === "quiz") mountQuiz(pane, s.quiz.map((q, i) => ({ q, m, s, i })), { record: m.id + "/" + s.id });
  }

  // ---------- packet walks ----------
  // <div class="walk" data-steps='[{"hl":["id1","id2"],"t":"caption"}]'><svg>... data-id="id1" ...</svg></div>
  function enhanceWalks(root) {
    root.querySelectorAll(".walk").forEach((w) => {
      let steps; try { steps = JSON.parse(w.dataset.steps); } catch (e) { return; }
      let i = -1;
      const ctl = document.createElement("div");
      ctl.className = "walk-ctl";
      ctl.innerHTML = '<button class="btn small ghost" data-a="prev">&larr; Back</button><button class="btn small" data-a="next">Start walk</button><div class="cap">Step through the diagram to follow the packet.</div><button class="btn small ghost" data-a="reset">Reset</button>';
      w.after(ctl);
      const cap = ctl.querySelector(".cap"), next = ctl.querySelector('[data-a="next"]');
      function draw() {
        w.querySelectorAll("[data-id]").forEach((e) => e.classList.remove("hl"));
        if (i < 0) { w.classList.remove("active"); cap.innerHTML = "Step through the diagram to follow the packet."; next.textContent = "Start walk"; return; }
        w.classList.add("active");
        (steps[i].hl || []).forEach((id) => w.querySelectorAll('[data-id="' + id + '"]').forEach((e) => e.classList.add("hl")));
        cap.innerHTML = "<b>" + (i + 1) + "/" + steps.length + "</b> " + steps[i].t;
        next.textContent = i < steps.length - 1 ? "Next →" : "Done";
      }
      ctl.addEventListener("click", (e) => {
        const a = e.target.dataset.a; if (!a) return;
        if (a === "next") i = i < steps.length - 1 ? i + 1 : -1;
        if (a === "prev") i = Math.max(-1, i - 1);
        if (a === "reset") i = -1;
        draw();
      });
      draw();
    });
  }

  // ---------- quiz ----------
  function mountQuiz(pane, items, opts) {
    opts = opts || {};
    let answered = 0, right = 0;
    pane.innerHTML = (opts.head || "") + items.map((it, n) => {
      const order = shuffle(it.q.o.map((_, k) => k));
      it.order = order;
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
        const key = qKey(it.m, it.s, it.i);
        if (ok) { right++; if (opts.review) delete S.misses[key]; } else S.misses[key] = Date.now();
        answered++;
        if (answered === items.length) finish();
        save();
      });
    });
    function finish() {
      const pct = Math.round((right / items.length) * 100);
      if (opts.record) {
        const prev = S.quiz[opts.record];
        if (!prev || right > prev.best) S.quiz[opts.record] = { best: right, total: items.length };
      }
      save();
      $("#qscore").innerHTML = "Score: " + right + " / " + items.length + " (" + pct + "%)" + (pct >= 80 ? " &mdash; passed" : " &mdash; 80% marks it done") +
        ' <button class="btn small ghost" id="retake">Retake</button>';
      $("#retake").onclick = () => mountQuiz(pane, items, opts);
      if (opts.onDone) opts.onDone(right, items.length);
      renderSidebar(parse());
    }
  }

  // ---------- terminal lab ----------
  function mountLab(pane, m, s) {
    const lab = s.lab, key = m.id + "/" + s.id;
    let cur = 0;
    pane.innerHTML = '<div class="lab-intro">' + (lab.intro || "") + '</div><ol class="steps">' +
      lab.steps.map((st) => "<li>" + st.task + "</li>").join("") + '</ol><div class="term" id="term"></div>' +
      '<div class="row term-ctl"><button class="btn small ghost" id="hintBtn">Hint</button><button class="btn small ghost" id="showBtn">Show answer</button><button class="btn small ghost" id="resetBtn">Restart lab</button><span class="dim" style="font-size:13px;color:var(--muted)">Type <span class="kbd">help</span> for terminal commands.</span></div>';
    const term = $("#term"), lis = pane.querySelectorAll(".steps li");
    const prompt = lab.prompt || "admin@lab:~$";
    function line(t, cls) { const d = document.createElement("div"); d.className = "ln " + (cls || ""); d.innerHTML = t; term.insertBefore(d, inrow); term.scrollTop = term.scrollHeight; }
    const inrow = document.createElement("div");
    inrow.className = "inrow";
    inrow.innerHTML = '<span class="ps">' + esc(prompt) + '</span><input id="tin" autocomplete="off" spellcheck="false" aria-label="terminal input">';
    term.appendChild(inrow);
    const tin = $("#tin");
    term.addEventListener("click", () => tin.focus());
    const hist = []; let hp = 0;
    function mark() {
      lis.forEach((li, i) => { li.className = i < cur ? "ok" : i === cur ? "cur" : ""; });
      if (cur >= lab.steps.length) {
        tin.disabled = true;
        line("Lab complete. Nice work.", "okl");
        if (lab.outro) line(lab.outro, "dim");
        S.lab[key] = true; save(); renderSidebar(parse());
      }
    }
    function hintFor(st) {
      if (st.hint) return esc(st.hint);
      const w = st.answer.split(" ");
      return "starts with: " + esc(w.slice(0, Math.min(3, Math.ceil(w.length / 2))).join(" ")) + " ...";
    }
    function norm(x) { return x.trim().replace(/\s+/g, " "); }
    function run(raw) {
      const cmd = norm(raw);
      line('<span class="ps">' + esc(prompt) + "</span> " + esc(raw));
      if (!cmd) return;
      hist.push(raw); hp = hist.length;
      if (cmd === "clear") { term.querySelectorAll(".ln").forEach((e) => e.remove()); return; }
      if (cmd === "help") { line("This is a guided lab. Each step expects a real command; type it like you would on a cluster.\n  hint   show a hint for the current step\n  answer show the expected command\n  clear  clear the screen", "dim"); return; }
      const st = lab.steps[cur]; if (!st) return;
      if (cmd === "hint") { line("hint: " + hintFor(st), "dim"); return; }
      if (cmd === "answer") { line("expected: " + esc(st.answer), "dim"); return; }
      const ok = (st.accept || [st.answer]).some((p) => new RegExp("^" + p + "$", "i").test(cmd));
      if (ok) {
        if (st.output) line(esc(st.output));
        if (st.note) line("# " + st.note, "dim");
        cur++; mark();
      } else {
        const fb = (st.wrong || []).find((w) => new RegExp(w[0], "i").test(cmd));
        line(fb ? fb[1] : "That's not what this step needs. Type hint if you're stuck.", "err");
      }
    }
    tin.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { const v = tin.value; tin.value = ""; run(v); }
      else if (e.key === "ArrowUp") { if (hp > 0) { hp--; tin.value = hist[hp]; } e.preventDefault(); }
      else if (e.key === "ArrowDown") { if (hp < hist.length) { hp++; tin.value = hist[hp] || ""; } e.preventDefault(); }
    });
    $("#hintBtn").onclick = () => { if (lab.steps[cur]) line("hint: " + hintFor(lab.steps[cur]), "dim"); tin.focus(); };
    $("#showBtn").onclick = () => { if (lab.steps[cur]) { tin.value = lab.steps[cur].answer; tin.focus(); } };
    $("#resetBtn").onclick = () => mountLab(pane, m, s);
    if (lab.banner) line(esc(lab.banner), "dim");
    mark();
  }

  // ---------- mock & review ----------
  function allQuestions(filter) {
    const out = [];
    K8S.modules.forEach((m) => (m.sections || []).forEach((s) => (s.quiz || []).forEach((q, i) => { if (!filter || filter(m, s, i)) out.push({ q, m, s, i }); })));
    return out;
  }
  let mockTimer = null;
  function viewMock(main) {
    const pool = allQuestions((m) => !m.noMock);
    main.innerHTML = '<div class="crumbs"><a href="#/">Home</a> / Mock exam</div><h1>Mock exam</h1><p class="lede">30 questions drawn at random from every module, 40 minutes. Answers lock in as you click, like a real exam. Misses go to Review.</p>' +
      "<p>Pool: " + pool.length + ' questions.</p><button class="btn" id="go">Start</button>';
    $("#go").onclick = () => {
      const items = shuffle(pool).slice(0, 30);
      let left = 40 * 60;
      main.innerHTML = '<div class="mock-head"><b>Mock exam</b><span class="timer" id="tmr">40:00</span></div><div id="mpane"></div>';
      mountQuiz($("#mpane"), items, { showSrc: true, onDone: () => clearInterval(mockTimer) });
      clearInterval(mockTimer);
      mockTimer = setInterval(() => {
        left--; const t = $("#tmr"); if (!t) return clearInterval(mockTimer);
        t.textContent = String(Math.floor(left / 60)).padStart(2, "0") + ":" + String(left % 60).padStart(2, "0");
        if (left <= 0) { clearInterval(mockTimer); t.textContent = "time"; document.querySelectorAll("#mpane .opt").forEach((o) => (o.disabled = true)); }
      }, 1000);
    };
  }
  function viewReview(main) {
    const items = allQuestions((m, s, i) => S.misses[qKey(m, s, i)]);
    main.innerHTML = '<div class="crumbs"><a href="#/">Home</a> / Review misses</div><h1>Review misses</h1><p class="lede">Every question you got wrong, anywhere. Get it right here and it drops off the list.</p><div id="rpane"></div>';
    if (!items.length) { $("#rpane").innerHTML = '<p class="empty">Nothing to review. Go miss some questions.</p>'; return; }
    mountQuiz($("#rpane"), items, { showSrc: true, review: true, head: '<div class="row"><button class="btn small ghost" id="clr">Clear list</button></div>' });
    $("#clr").onclick = () => { S.misses = {}; save(); viewReview(main); };
  }

  // ---------- router ----------
  function parse() {
    const p = location.hash.replace(/^#\/?/, "").split("/");
    if (p[0] === "m") return { mod: p[1], sec: p[2], tab: p[3] };
    return { page: p[0] || "home" };
  }
  function render() {
    clearInterval(mockTimer);
    const r = parse(), main = $("#main");
    renderSidebar(r);
    $("#sidebar").classList.remove("open");
    if (r.mod) {
      const m = findMod(r.mod);
      if (!m) { main.innerHTML = "<p>Not found.</p>"; return; }
      const s = r.sec && findSec(m, r.sec);
      if (s) { const v = viewSection(m, s, r.tab || "learn"); main.innerHTML = v.html; mountSection(m, s, v.tab); }
      else { main.innerHTML = viewModule(m); enhanceWalks(main); }
    } else if (r.page === "mock") viewMock(main);
    else if (r.page === "review") viewReview(main);
    else if (r.page === "cheatsheet") { main.innerHTML = '<div class="crumbs"><a href="#/">Home</a> / Cheatsheet</div>' + K8S.cheatsheet; enhanceWalks(main); }
    else main.innerHTML = viewHome();
    window.scrollTo(0, 0);
  }

  K8S.start = function () {
    const root = document.documentElement, vt = root.getAttribute("data-theme");
    if (S.theme === "dark" || (S.theme == null && (vt === "dark" || (!vt && window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches)))) root.classList.add("dark");
    if (S.theme) root.removeAttribute("data-theme");
    $("#themeBtn").onclick = () => { root.removeAttribute("data-theme"); const d = root.classList.toggle("dark"); S.theme = d ? "dark" : "light"; save(); };
    $("#menuBtn").onclick = () => $("#sidebar").classList.toggle("open");
    window.addEventListener("hashchange", render);
    render();
  };
})();
