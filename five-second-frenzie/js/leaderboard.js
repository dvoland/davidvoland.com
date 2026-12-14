/*
  Five Second FrenziE - scoreboard module (no dependencies). Exposes window.Leaderboard.

  What it does
    - Title screen: a small "Built in 2011" label under the game window.
    - Game-over screen (frmFinalScore): a World top-5 strip under the window with a "More" button
      that opens the full SCOREBOARD pop-up (Local / World toggle).
    - Sends the finished game's score to the World board (once per game), after the game's own local save.

  The game calls three hooks (all wrapped so a failure here can never break the game):
    Leaderboard.onScreen(formName)      from engine.js go() and exitApp()
    Leaderboard.onGameOver(name, score) from logic.js frmFinalScore, right after the local save

  While WORKER_URL is still the placeholder, NOTHING touches the network:
  the World view shows "World scoreboard coming soon" with the original 2011 scores.

  Local scores: the game's existing localStorage entry
    key   "fiveSecondFrenzie.topScores"
    value "David  67.8  Rob  102.1  Andrew  287.6  Kabba  603.9  Piron  806.5"
  Scores are seconds. LOWER is better.
*/
(function (global) {
  "use strict";

  var WORKER_URL = "https://YOUR-WORKER.workers.dev"; // placeholder: paste the deployed Worker URL here
  var LOCAL_KEY = "fiveSecondFrenzie.topScores";
  var LOCAL_DEFAULT = "David  67.8  Rob  102.1  Andrew  287.6  Kabba  603.9  Piron  806.5";
  var FULL_LIMIT = 50;
  var NAME_MIN = 1, NAME_MAX = 14;
  var P = "fsflb-"; // class prefix so these styles never clash with css/style.css

  /* The game's original built-in scores from the 2011 Visual Basic score file (G.HS_DEFAULT),
     each given a fixed date in 2011. Shown in the World view until the Worker is connected.
     The Worker draft seeds its empty "top" key with these same five entries. */
  var SEED = [
    { name: "David",  score: 67.8,  timestamp: "2011-06-06T03:43:48.221Z" },
    { name: "Rob",    score: 102.1, timestamp: "2011-05-03T04:27:10.447Z" },
    { name: "Andrew", score: 287.6, timestamp: "2011-01-22T13:36:19.306Z" },
    { name: "Kabba",  score: 603.9, timestamp: "2011-02-09T01:15:48.741Z" },
    { name: "Piron",  score: 806.5, timestamp: "2011-05-15T01:30:31.836Z" }
  ];

  /* ---------- name check (same rules as the Worker; the Worker is the real gatekeeper) ---------- */
  var NAME_CHARS = /^[A-Za-z0-9 ._\-!]+$/;
  var BAD_WORDS = ["fuck", "shit", "bitch", "cunt", "asshole", "dick", "nigg", "fag"]; // placeholder list; extend with the Worker's
  var LEET = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s", "!": "i", "|": "l" };
  function validateName(name) {
    if (typeof name !== "string") return "name must be text";
    var n = name.trim();
    if (n.length < NAME_MIN || n.length > NAME_MAX) return "name must be " + NAME_MIN + "-" + NAME_MAX + " characters";
    if (!NAME_CHARS.test(n)) return "name has characters that are not allowed";
    if (n.indexOf("  ") !== -1) return "name cannot contain two spaces in a row";
    var flat = n.toLowerCase().split("").map(function (c) { return LEET[c] || c; }).join("").replace(/[^a-z]/g, "");
    for (var i = 0; i < BAD_WORDS.length; i++) if (flat.indexOf(BAD_WORDS[i]) !== -1) return "name is not allowed";
    return null;
  }

  /* ---------- local scores (same tokenizer as G.parseScores in engine.js) ---------- */
  function parseLocalText(text) {
    var items = [], line = "", sc = 0;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      line += ch;
      if (ch === " ") { if (sc === 1) { items.push(line); line = ""; } sc++; } else sc = 0;
    }
    items.push(line);
    var out = [];
    for (var k = 0; k < 5; k++) {
      out.push({
        name: (items[k * 2] || "").replace(/\s+$/, ""),
        score: parseFloat(items[k * 2 + 1]) || 0,
        scoreText: (items[k * 2 + 1] || "0").trim()
      });
    }
    return out;
  }
  function readLocal() {
    var text = null;
    try {
      if (global.G && typeof global.G.readScoresText === "function") text = global.G.readScoresText();
      else text = global.localStorage.getItem(LOCAL_KEY);
    } catch (e) { text = null; }
    return parseLocalText(text || LOCAL_DEFAULT);
  }

  /* ---------- world scores ---------- */
  function configured() { return !!WORKER_URL && WORKER_URL.indexOf("YOUR-WORKER") === -1; }

  function formatScore(n) {
    var v = Number(n);
    if (!isFinite(v)) return "-";
    return (Math.round(v * 10) / 10).toFixed(1);
  }
  function normalizeRows(list) {
    return list.map(function (s) {
      return { name: String(s.name == null ? "" : s.name), score: Number(s.score), scoreText: formatScore(s.score), timestamp: s.timestamp };
    });
  }

  // Real network fetch. Only call when configured().
  function fetchWorld(limit) {
    if (!configured() || !global.fetch) return Promise.reject(new Error("worker not configured"));
    var url = WORKER_URL.replace(/\/+$/, "") + "/scores?limit=" + encodeURIComponent(limit || FULL_LIMIT);
    return fetch(url, { method: "GET", cache: "no-store" }).then(function (res) {
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.json();
    }).then(function (data) {
      return normalizeRows((data && Array.isArray(data.scores)) ? data.scores : []);
    });
  }

  // Safe loader used by the UI. Placeholder URL => no network, returns the 2011 seed with comingSoon:true.
  function loadWorld(limit) {
    if (!configured()) return Promise.resolve({ rows: normalizeRows(SEED).slice(0, limit || FULL_LIMIT), comingSoon: true });
    return fetchWorld(limit).then(function (rows) { return { rows: rows, comingSoon: false }; });
  }

  // POST a score. Resolves {ok:false, skipped:...} without any network request when the URL is a
  // placeholder or the name fails the check. Rejects on a network or server error.
  function submit(name, score) {
    if (!configured() || !global.fetch) return Promise.resolve({ ok: false, skipped: "not-configured" });
    var bad = validateName(name);
    if (bad) return Promise.resolve({ ok: false, skipped: "name", reason: bad });
    var n = Number(score);
    if (!isFinite(n) || n < 0) return Promise.resolve({ ok: false, skipped: "score" });
    return fetch(WORKER_URL.replace(/\/+$/, "") + "/score", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: String(name).trim(), score: n, timestamp: new Date().toISOString() })
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) { var err = new Error(data.error || ("HTTP " + res.status)); err.status = res.status; throw err; }
        return data;
      });
    });
  }

  /* ---------- styles ---------- */
  var STYLE_ID = P + "style";
  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    var mono = "'Courier New',Courier,monospace";
    var css =
      /* full-list overlay */
      "." + P + "overlay{position:fixed;inset:0;z-index:300;display:flex;align-items:center;justify-content:center;" +
        "background:rgba(0,0,0,.6);padding:12px;box-sizing:border-box}" +
      "." + P + "box{width:min(440px,100%);max-height:90vh;display:flex;flex-direction:column;background:#000;color:#33ff66;" +
        "border:3px solid #33ff66;box-shadow:0 0 18px rgba(51,255,102,.45);font:16px/1.4 " + mono + ";" +
        "padding:12px;box-sizing:border-box;-webkit-user-select:none;user-select:none}" +
      "." + P + "head{display:flex;align-items:center;justify-content:space-between;gap:8px;border-bottom:2px dashed #33ff66;padding-bottom:6px}" +
      "." + P + "title{font-weight:bold;letter-spacing:2px;font-size:20px}" +
      "." + P + "cursor{display:inline-block;width:.6em;height:1em;background:currentColor;vertical-align:-.15em;margin-left:4px;" +
        "animation:" + P + "blink 1s steps(1,end) infinite}" +
      "@keyframes " + P + "blink{0%,49%{opacity:1}50%,100%{opacity:0}}" +
      "@media (prefers-reduced-motion:reduce){." + P + "cursor{animation:none}}" +
      "." + P + "close{min-width:44px;min-height:44px;font:bold 20px " + mono + ";color:#33ff66;background:#000;" +
        "border:2px solid #33ff66;cursor:pointer;touch-action:manipulation}" +
      "." + P + "tabs{display:flex;gap:8px;margin:10px 0 6px}" +
      "." + P + "tab{flex:1;min-height:44px;font:bold 16px " + mono + ";color:#33ff66;background:#000;" +
        "border:2px solid #1d7a3a;cursor:pointer;touch-action:manipulation}" +
      "." + P + "tab[aria-pressed=true]{background:#33ff66;color:#000;border-color:#33ff66}" +
      "." + P + "note{font-size:12px;opacity:.85;margin:0 0 6px;min-height:1.4em}" +
      "." + P + "list{overflow:auto;-webkit-overflow-scrolling:touch;margin:0;padding:0;flex:1;min-height:60px}" +
      "." + P + "row{display:flex;gap:8px;padding:3px 0;border-bottom:1px dotted #1d7a3a;align-items:baseline}" +
      "." + P + "rank{flex:none;width:2.5em;text-align:right}" +
      "." + P + "name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
      "." + P + "date{flex:none;font-size:12px;opacity:.65}" +
      "." + P + "score{flex:none;text-align:right}" +
      "." + P + "msg{padding:12px 0;text-align:center}" +
      /* footer under the game window (title label / game-over strip) */
      "." + P + "foot{flex:none;display:none;width:100%;justify-content:center;align-items:flex-start;box-sizing:border-box;font-family:" + mono + "}" +
      "." + P + "built{font:bold 15px/22px " + mono + ";color:#32CD32;letter-spacing:1px;text-shadow:0 1px 2px rgba(0,0,0,.75),0 0 6px rgba(0,0,0,.35);" +
        "-webkit-user-select:none;user-select:none;pointer-events:none;white-space:nowrap}" +
      "." + P + "strip{width:min(440px,100%);background:#000;color:#33ff66;border:2px solid #33ff66;box-shadow:0 0 12px rgba(51,255,102,.35);" +
        "padding:6px 10px 6px;box-sizing:border-box;font:13px/18px " + mono + ";-webkit-user-select:none;user-select:none}" +
      "." + P + "shead{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:44px}" +
      "." + P + "stitle{font-weight:bold;letter-spacing:2px;font-size:15px}" +
      "." + P + "more{min-width:88px;min-height:44px;padding:0 12px;font:bold 15px " + mono + ";color:#33ff66;background:#000;" +
        "border:2px solid #33ff66;cursor:pointer;touch-action:manipulation;-webkit-appearance:none;appearance:none}" +
      "." + P + "more:active{background:#33ff66;color:#000}" +
      "." + P + "slist{min-height:90px}" +
      "." + P + "slist ." + P + "row{padding:0;height:18px;gap:6px;border-bottom:1px dotted #1d7a3a;overflow:hidden}" +
      "." + P + "slist ." + P + "rank{width:2em}" +
      "." + P + "slist ." + P + "msg{padding:0;line-height:90px}" +
      "." + P + "snote{min-height:18px;font-size:12px;opacity:.9;text-align:center;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}";
    var st = document.createElement("style");
    st.id = STYLE_ID;
    st.textContent = css;
    document.head.appendChild(st);
  }

  /* ---------- rendering (names go in via textContent, never innerHTML) ---------- */
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function shortDate(ts) {
    var d = new Date(ts);
    if (isNaN(d.getTime())) return "";
    return d.toISOString().slice(0, 10); // UTC date, same on every device
  }
  function renderRows(listEl, list, opts) {
    opts = opts || {};
    listEl.textContent = "";
    var rows = opts.max ? list.slice(0, opts.max) : list;
    if (!rows.length) { listEl.appendChild(el("div", P + "msg", "No scores yet.")); return; }
    rows.forEach(function (s, i) {
      var row = el("div", P + "row");
      row.appendChild(el("span", P + "rank", (i + 1) + "."));
      row.appendChild(el("span", P + "name", s.name));
      if (opts.dates && s.timestamp) row.appendChild(el("span", P + "date", shortDate(s.timestamp)));
      row.appendChild(el("span", P + "score", (s.scoreText || formatScore(s.score)) + " s"));
      listEl.appendChild(row);
    });
  }

  // Fills containerEl with a top 5 from "local" or "world". Returns a Promise.
  function renderTop5(containerEl, source) {
    if (!containerEl) return Promise.resolve();
    injectStyles();
    containerEl.textContent = "";
    var wrap = el("div", P + "slist");
    containerEl.appendChild(wrap);
    if (source === "world") {
      wrap.appendChild(el("div", P + "msg", "Loading world scores..."));
      return loadWorld(5).then(function (res) {
        renderRows(wrap, res.rows, { max: 5 });
      }).catch(function () {
        wrap.textContent = "";
        wrap.appendChild(el("div", P + "msg", "World scores unavailable"));
      });
    }
    renderRows(wrap, readLocal(), { max: 5 });
    return Promise.resolve();
  }

  /* ---------- full-list overlay ---------- */
  var overlay = null, currentSource = "world", lastFocus = null, loadToken = 0;

  function buildOverlay() {
    var ov = el("div", P + "overlay");
    ov.setAttribute("role", "dialog");
    ov.setAttribute("aria-modal", "true");
    ov.setAttribute("aria-label", "Scoreboard");

    var box = el("div", P + "box");
    var head = el("div", P + "head");
    var title = el("div", P + "title", "SCOREBOARD");
    title.appendChild(el("span", P + "cursor"));
    var close = el("button", P + "close", "\u00D7");
    close.type = "button";
    close.setAttribute("aria-label", "Close scoreboard");
    close.addEventListener("click", hide);
    head.appendChild(title);
    head.appendChild(close);

    var tabs = el("div", P + "tabs");
    var tLocal = el("button", P + "tab", "LOCAL");
    var tWorld = el("button", P + "tab", "WORLD");
    [tLocal, tWorld].forEach(function (t) { t.type = "button"; });
    tLocal.addEventListener("click", function () { setSource("local"); });
    tWorld.addEventListener("click", function () { setSource("world"); });
    tabs.appendChild(tLocal);
    tabs.appendChild(tWorld);

    var note = el("div", P + "note", "");
    var list = el("div", P + "list");

    box.appendChild(head);
    box.appendChild(tabs);
    box.appendChild(note);
    box.appendChild(list);
    ov.appendChild(box);
    ov.addEventListener("click", function (e) { if (e.target === ov) hide(); });

    ov._tabs = { local: tLocal, world: tWorld };
    ov._list = list;
    ov._note = note;
    ov._close = close;
    return ov;
  }

  function setSource(source) {
    currentSource = source === "local" ? "local" : "world";
    if (!overlay) return;
    overlay._tabs.local.setAttribute("aria-pressed", currentSource === "local" ? "true" : "false");
    overlay._tabs.world.setAttribute("aria-pressed", currentSource === "world" ? "true" : "false");
    var list = overlay._list, token = ++loadToken;
    if (currentSource === "local") {
      overlay._note.textContent = "Lower score is better. Local = this browser only.";
      renderRows(list, readLocal());
      return;
    }
    overlay._note.textContent = configured() ? "Lower score is better. World = everyone who played." : "World scoreboard coming soon! The original 2011 scores:";
    list.textContent = "";
    list.appendChild(el("div", P + "msg", "Loading world scores..."));
    loadWorld(FULL_LIMIT).then(function (res) {
      if (token !== loadToken || !overlay) return;
      renderRows(list, res.rows, { dates: true });
    }).catch(function () {
      if (token !== loadToken || !overlay) return;
      list.textContent = "";
      list.appendChild(el("div", P + "msg", "World scores unavailable"));
    });
  }

  function onKey(e) {
    if (e.key === "Escape" && overlay) { e.stopPropagation(); e.preventDefault(); hide(); }
  }

  function showFull(source) {
    injectStyles();
    if (!overlay) {
      overlay = buildOverlay();
      lastFocus = document.activeElement;
      document.body.appendChild(overlay);
      // Window + capture phase, so the game's own key handling never sees this Escape.
      window.addEventListener("keydown", onKey, true);
    }
    setSource(source || currentSource);
    overlay._close.focus();
  }

  function hide() {
    if (!overlay) return;
    window.removeEventListener("keydown", onKey, true);
    if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
    overlay = null;
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} }
    lastFocus = null;
  }

  /* ---------- game integration: footer under the game window ---------- */
  var foot = null, screenName = "", footMode = "", pending = null, lastResult = null, footToken = 0;

  function ensureFoot() {
    if (foot && foot.parentNode) return foot;
    var wrap = document.querySelector(".stage-wrap");
    if (!wrap || !wrap.parentNode) return null;
    injectStyles();
    foot = el("div", P + "foot");
    foot.setAttribute("aria-live", "polite");
    wrap.parentNode.insertBefore(foot, wrap.nextSibling);
    window.addEventListener("resize", onResize);
    return foot;
  }

  function setBelow() {
    if (!global.G) return;
    var h = 0;
    if (foot && foot.style.display !== "none" && foot.parentNode && foot.style.display) {
      var gap = 8;
      try { gap = parseFloat(getComputedStyle(foot.parentNode).rowGap) || 8; } catch (e) {}
      h = foot.offsetHeight + gap;
    }
    global.G.belowH = h;
  }

  function hideFoot() {
    footToken++;
    footMode = "";
    if (foot) { foot.style.display = "none"; foot.textContent = ""; }
    if (global.G) global.G.belowH = 0;
  }

  function showTitle() {
    var f = ensureFoot();
    if (!f) return;
    footToken++;
    footMode = "title";
    f.textContent = "";
    var b = el("div", P + "built", "Built in 2011");
    b.appendChild(el("span", P + "cursor"));
    f.appendChild(b);
    f.style.display = "flex";
    setBelow();
  }

  function compact() { return (window.innerHeight || 800) < 620; }

  function showStrip() {
    var f = ensureFoot();
    if (!f) return;
    var token = ++footToken;
    var small = compact();
    footMode = small ? "strip-compact" : "strip";
    f.textContent = "";
    var strip = el("div", P + "strip");
    var head = el("div", P + "shead");
    var title = el("div", P + "stitle", small ? "SCOREBOARD" : "WORLD TOP 5");
    title.appendChild(el("span", P + "cursor"));
    var more = el("button", P + "more", "More \u25B8");
    more.type = "button";
    more.addEventListener("click", function () { showFull("world"); });
    head.appendChild(title);
    head.appendChild(more);
    strip.appendChild(head);
    f.appendChild(strip);
    f.style.display = "flex";
    if (small) { setBelow(); return; }

    var list = el("div", P + "slist");
    var note = el("div", P + "snote", "");
    strip.appendChild(list);
    strip.appendChild(note);
    list.appendChild(el("div", P + "msg", "Loading..."));
    setBelow();

    function paint() {
      if (token !== footToken) return;
      loadWorld(5).then(function (res) {
        if (token !== footToken) return;
        renderRows(list, res.rows, { max: 5 });
        if (res.comingSoon) note.textContent = "World scoreboard coming soon";
        else if (lastResult && lastResult.skipped === "name") note.textContent = "Your name isn't eligible for the World board";
        else if (lastResult && lastResult.error) note.textContent = "Couldn't send your score (offline?)";
        else if (lastResult && lastResult.rank) note.textContent = "You are #" + lastResult.rank + " in the world!";
      }).catch(function () {
        if (token !== footToken) return;
        list.textContent = "";
        list.appendChild(el("div", P + "msg", "World scores unavailable"));
      });
    }
    // Wait for this game's submit (if any) so the new score can show up in the list.
    if (pending) pending.then(paint, paint); else paint();
  }

  function onResize() {
    if (!foot || foot.style.display === "none") return;
    if (screenName === "frmFinalScore") {
      var want = compact() ? "strip-compact" : "strip";
      if (want !== footMode) { showStrip(); window.dispatchEvent(new Event("resize")); }
    }
  }

  // Called by engine.js on every screen change (go) and on exitApp (name "").
  function onScreen(name) {
    screenName = name || "";
    try {
      if (screenName === "frmTitlePage") showTitle();
      else if (screenName === "frmFinalScore") showStrip();
      else hideFoot();
    } catch (e) { hideFoot(); }
  }

  // Called by logic.js (frmFinalScore) right after the local save. Once per finished game.
  function onGameOver(name, score) {
    lastResult = null;
    pending = submit(name, score).then(function (res) { lastResult = res || null; return res; },
      function (err) { lastResult = { ok: false, error: String(err && err.message || err) }; });
  }

  global.Leaderboard = {
    WORKER_URL: WORKER_URL,
    LOCAL_KEY: LOCAL_KEY,
    SEED: SEED,
    configured: configured,
    validateName: validateName,
    readLocal: readLocal,
    fetchWorld: fetchWorld,
    loadWorld: loadWorld,
    submit: submit,
    renderTop5: renderTop5,
    showFull: showFull,
    hide: hide,
    onScreen: onScreen,
    onGameOver: onGameOver
  };
})(window);
