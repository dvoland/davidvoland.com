/*
  Five Second FrenziE - retro scoreboard (no dependencies). Exposes window.Leaderboard.

  What it does
    - Title screen: a small "(c) 2011 David Voland - Remastered 2026" line under the game window.
    - High Scores dialog (frmTopScores) and Final Score screen (frmFinalScore): a retro black/green
      scoreboard panel drawn inside the existing high-score group box (the old Name/Score labels and
      list box are hidden; the group box frame and caption stay). World | Local tabs, World first,
      top 5 rows (rank, name, time, date) and a "More" button.
    - "More": full leaderboard pop-up in a standard game window (title bar, border, red X),
      World / Local, sort by time or by date, scrollable.
    - Local runs: localStorage "fiveSecondFrenzie.localRuns" = JSON [{name, score, date}], one entry
      per finished game. The original "fiveSecondFrenzie.topScores" key is still written by the game
      (unchanged) but no longer shown. Real runs found in that old key are imported once (date unknown).
    - World: a finished game is saved locally right away. A message box then shows the rank in this browser and
      in the world and asks "Post to world leaderboard?" Only Yes sends it to the Worker (once).

  Hooks called by the game (all wrapped in try/catch there):
    Leaderboard.onScreen(formName, form)   engine.js go() / exitApp()
    Leaderboard.onDialog(formName, form)   engine.js showDialog()
    Leaderboard.onGameOver(name, score)    logic.js frmFinalScore, right after the local save
    Leaderboard.askToPost(isOpen)          logic.js frmFinalScore timer: rank message + Yes/No

  While WORKER_URL is still the placeholder, NOTHING touches the network: World shows the 2011 seed
  with a small "coming soon" note. Scores are seconds; LOWER is better.
*/
(function (global) {
  "use strict";

  var WORKER_URL = "https://five-second-frenzie-scores.davidvoland.workers.dev";
  var OLD_KEY = "fiveSecondFrenzie.topScores";          // original game key (still written by logic.js)
  var RUNS_KEY = "fiveSecondFrenzie.localRuns";          // new: every finished game in this browser
  var MIGRATED_KEY = "fiveSecondFrenzie.localRunsMigrated";
  var OLD_DEFAULT = "David  67.8  Rob  102.1  Andrew  287.6  Kabba  603.9  Piron  806.5";
  var FULL_LIMIT = 100, RUNS_CAP = 500;
  var NAME_MIN = 1, NAME_MAX = 14;
  var P = "fsflb-"; // class prefix so these styles never clash with css/style.css

  /* World seed: the game's original 2011 scores with full names, each with a fixed 2011 date.
     Must match SEED_SCORES in the Worker (planning folder). */
  var SEED = [
    { name: "David Voland", score: 67.8,  timestamp: "2011-06-06T03:43:48.221Z" },
    { name: "Rob Mohr",     score: 102.1, timestamp: "2011-05-03T04:27:10.447Z" },
    { name: "Andrew Hutch", score: 287.6, timestamp: "2011-01-22T13:36:19.306Z" },
    { name: "Kaba",         score: 603.9, timestamp: "2011-02-09T01:15:48.741Z" },
    { name: "Piron",        score: 806.5, timestamp: "2011-05-15T01:30:31.836Z" }
  ];

  /* ---------- name check (same rules as the Worker; the Worker is the real gatekeeper) ---------- */
  var NAME_CHARS = /^[A-Za-z0-9 ._\-!]+$/;
  var BAD_WORDS = ["fuck", "shit", "bitch", "cunt", "asshole", "dick", "nigg", "fag"]; // placeholder list; keep in step with the Worker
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

  /* ---------- formatting ---------- */
  function formatScore(n) {
    var v = Number(n);
    if (!isFinite(v)) return "-";
    return (Math.round(v * 10) / 10).toFixed(1);
  }
  function shortDate(ts) {               // 6/6/11 (UTC, same on every device); "—" when unknown
    if (!ts) return "\u2014";
    var d = new Date(ts);
    if (isNaN(d.getTime())) return "\u2014";
    return (d.getUTCMonth() + 1) + "/" + d.getUTCDate() + "/" + String(d.getUTCFullYear()).slice(-2);
  }
  function normalizeRows(list) {
    return list.map(function (s) {
      return { name: String(s.name == null ? "" : s.name), score: Number(s.score), scoreText: formatScore(s.score),
        date: s.date || s.timestamp || null };
    });
  }
  function sortRows(rows, mode) {
    var r = rows.slice();
    function t(x) { var v = x.date ? new Date(x.date).getTime() : NaN; return isNaN(v) ? -Infinity : v; }
    if (mode === "date") r.sort(function (a, b) { return (t(b) - t(a)) || (a.score - b.score); });
    else r.sort(function (a, b) { return (a.score - b.score) || (t(b) - t(a)); });
    return r;
  }

  /* ---------- local runs ---------- */
  function lsGet(k) { try { return global.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { global.localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  var memRuns = null; // fallback when localStorage is blocked

  function readRuns() {
    var raw = lsGet(RUNS_KEY), arr = null;
    if (raw) { try { arr = JSON.parse(raw); } catch (e) { arr = null; } }
    if (!Array.isArray(arr)) arr = memRuns || [];
    return arr.filter(function (r) { return r && typeof r.name === "string" && isFinite(Number(r.score)); });
  }
  function writeRuns(arr) {
    if (arr.length > RUNS_CAP) arr = sortRows(normalizeRows(arr), "time").slice(0, RUNS_CAP).map(function (r) { return { name: r.name, score: r.score, date: r.date }; });
    memRuns = arr;
    lsSet(RUNS_KEY, JSON.stringify(arr));
  }
  function addRun(name, score) {
    var n = Number(score);
    if (!isFinite(n)) return;
    var runs = readRuns();
    runs.push({ name: String(name == null ? "" : name).replace(/\s+$/, "") || "Anonymous", score: Math.round(n * 10) / 10, date: new Date().toISOString() });
    writeRuns(runs);
  }
  function hasLocal() { return readRuns().length > 0; }
  function clearLocal() { memRuns = []; lsSet(RUNS_KEY, "[]"); }

  // Same tokenizer as G.parseScores in engine.js (old two-space text format).
  function parseOldText(text) {
    var items = [], line = "", sc = 0;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i]; line += ch;
      if (ch === " ") { if (sc === 1) { items.push(line); line = ""; } sc++; } else sc = 0;
    }
    items.push(line);
    var out = [];
    for (var k = 0; k < 5; k++) out.push({ name: (items[k * 2] || "").replace(/\s+$/, ""), scoreText: (items[k * 2 + 1] || "").trim() });
    return out;
  }
  // One time: copy real runs from the old top-5 key (anything that is not one of the five
  // built-in 2011 defaults) into localRuns with an unknown date.
  function migrateOnce() {
    if (lsGet(MIGRATED_KEY)) return;
    var old = lsGet(OLD_KEY);
    if (old && old !== OLD_DEFAULT) {
      var defaults = {};
      parseOldText(OLD_DEFAULT).forEach(function (d) { defaults[d.name + "|" + d.scoreText] = true; });
      var runs = readRuns(), added = 0;
      parseOldText(old).forEach(function (e) {
        if (!e.name || !e.scoreText || defaults[e.name + "|" + e.scoreText]) return;
        var s = parseFloat(e.scoreText);
        if (!isFinite(s)) return;
        runs.push({ name: e.name, score: s, date: null });
        added++;
      });
      if (added) writeRuns(runs);
    }
    lsSet(MIGRATED_KEY, "1");
  }
  try { migrateOnce(); } catch (e) {}

  function loadLocal() { return normalizeRows(readRuns()); }

  /* ---------- world scores ---------- */
  function configured() { return !!WORKER_URL && WORKER_URL.indexOf("YOUR-WORKER") === -1; }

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
  // Safe loader for the UI. Placeholder URL => no network, returns the seed with comingSoon:true.
  function loadWorld(limit) {
    if (!configured()) return Promise.resolve({ rows: normalizeRows(SEED).slice(0, limit || FULL_LIMIT), comingSoon: true });
    return fetchWorld(limit).then(function (rows) { return { rows: rows, comingSoon: false }; });
  }
  // POST a score. Resolves {ok:false, skipped:...} with no request when not configured or the name fails.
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
    var G1 = "#33ff66", G2 = "#1d7a3a";
    var css =
      /* shared */
      "." + P + "cursor{display:inline-block;width:.6em;height:1em;background:currentColor;vertical-align:-.15em;margin-left:4px;" +
        "animation:" + P + "blink 1s steps(1,end) infinite}" +
      "@keyframes " + P + "blink{0%,49%{opacity:1}50%,100%{opacity:0}}" +
      "@media (prefers-reduced-motion:reduce){." + P + "cursor{animation:none}}" +
      /* full-list overlay */
      "." + P + "overlay{position:fixed;inset:0;z-index:300;display:flex;align-items:center;justify-content:center;" +
        "background:rgba(0,0,0,.6);padding:12px;box-sizing:border-box}" +
      /* window chrome: the box reuses the game's own .win.dialog / .titlebar / .tclose / .client classes */
      "." + P + "win{width:460px;max-width:100%;max-height:calc(100vh - 24px);max-height:calc(100dvh - 24px);display:flex;flex-direction:column;" +
        "-webkit-user-select:none;user-select:none}" +
      "." + P + "win .titlebar{flex:none}" +
      "." + P + "body{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;background:#000;color:" + G1 + ";" +
        "font:16px/1.4 " + mono + ";padding:10px;box-sizing:border-box}" +
      "." + P + "tabs{display:flex;gap:8px;margin:10px 0 6px}" +
      "." + P + "tab{flex:1;min-height:44px;font:bold 16px " + mono + ";color:" + G1 + ";background:#000;" +
        "border:2px solid " + G2 + ";cursor:pointer;touch-action:manipulation}" +
      "." + P + "tab[aria-pressed=true]{background:" + G1 + ";color:#000;border-color:" + G1 + "}" +
      "." + P + "sortrow{display:flex;align-items:center;gap:6px;margin:0 0 6px;font-size:14px}" +
      "." + P + "sort{min-height:36px;padding:0 12px;font:bold 14px " + mono + ";color:" + G1 + ";background:#000;" +
        "border:1px solid " + G2 + ";cursor:pointer;touch-action:manipulation}" +
      "." + P + "sort[aria-pressed=true]{border-color:" + G1 + ";background:#0b3a1a}" +
      "." + P + "note{font-size:12px;opacity:.85;margin:0 0 6px;min-height:1.4em}" +
      "." + P + "list{overflow:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;touch-action:pan-y;margin:0;padding:0;flex:1;min-height:80px}" +
      "." + P + "row{display:flex;gap:8px;padding:3px 0;border-bottom:1px dotted " + G2 + ";align-items:baseline}" +
      "." + P + "rank{flex:none;width:2.6em;text-align:right}" +
      "." + P + "name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
      "." + P + "date{flex:none;font-size:12px;opacity:.7;min-width:4.6em;text-align:right}" +
      "." + P + "score{flex:none;text-align:right;min-width:4.6em}" +
      "." + P + "msg{padding:14px 4px;text-align:center}" +
      /* embedded panel (form coordinates; scales with the game window) */
      "." + P + "panel{position:absolute;left:6px;top:18px;width:167px;height:305px;z-index:5;box-sizing:border-box;" +
        "display:flex;flex-direction:column;gap:3px;padding:4px;background:#000;color:" + G1 + ";border:2px solid " + G1 + ";" +
        "box-shadow:0 0 6px rgba(51,255,102,.35);font-family:" + mono + ";-webkit-user-select:none;user-select:none;cursor:default}" +
      "." + P + "ptabs{display:flex;gap:3px;flex:none}" +
      "." + P + "ptab{flex:1;height:24px;padding:0;font:bold 12px/20px " + mono + ";color:" + G1 + ";background:#000;border:1px solid " + G2 + ";" +
        "cursor:pointer;touch-action:manipulation;-webkit-appearance:none;appearance:none}" +
      "." + P + "ptab[aria-pressed=true]{background:" + G1 + ";color:#000;border-color:" + G1 + "}" +
      "." + P + "pnote{flex:none;height:14px;font-size:11px;line-height:14px;text-align:center;opacity:.85;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
      "." + P + "plist{flex:1;min-height:0;overflow:hidden}" +
      "." + P + "prow{height:41px;box-sizing:border-box;padding:2px 1px 0;border-bottom:1px dotted " + G2 + "}" +
      "." + P + "pl1{font:bold 15px/19px " + mono + ";white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
      "." + P + "pl2{display:flex;justify-content:space-between;font:13px/17px " + mono + ";opacity:.85;padding-left:1.2em}" +
      "." + P + "pempty{padding:40px 6px 0;text-align:center;font:13px/18px " + mono + "}" +
      "." + P + "pmore{flex:none;height:28px;padding:0;font:bold 14px/24px " + mono + ";color:" + G1 + ";background:#000;border:2px solid " + G1 + ";" +
        "cursor:pointer;touch-action:manipulation;-webkit-appearance:none;appearance:none}" +
      "." + P + "pmore:active{background:" + G1 + ";color:#000}" +
      /* title-screen line under the game window */
      "." + P + "foot{flex:none;display:none;width:100%;justify-content:center;align-items:flex-start;box-sizing:border-box;padding:0 6px}" +
      "." + P + "built{font:bold 15px/21px " + mono + ";color:#32CD32;letter-spacing:.5px;text-align:center;max-width:100%;" +
        "text-shadow:0 1px 2px rgba(0,0,0,.75),0 0 6px rgba(0,0,0,.35);-webkit-user-select:none;user-select:none;pointer-events:none}" +
      "@media (max-width:420px){." + P + "built{font-size:13px;letter-spacing:0}}";
    var st = document.createElement("style");
    st.id = STYLE_ID;
    st.textContent = css;
    document.head.appendChild(st);
  }

  /* ---------- DOM helpers (names go in via textContent, never innerHTML) ---------- */
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function btn(cls, text, onClick) {
    var b = el("button", cls, text);
    b.type = "button";
    b.addEventListener("click", function (e) { e.stopPropagation(); onClick(); });
    return b;
  }

  /* ---------- full-list overlay ---------- */
  var overlay = null, ovSource = "world", ovSort = "time", lastFocus = null, loadToken = 0;

  function buildOverlay() {
    var ov = el("div", P + "overlay");
    ov.setAttribute("role", "dialog");
    ov.setAttribute("aria-modal", "true");
    ov.setAttribute("aria-label", "Full Leaderboard");
    // Same window chrome as the game's own windows/dialogs (engine.js Form.mount): .win.dialog,
    // blue .titlebar with the game icon and title, and the red .tclose X.
    var box = el("div", "win dialog " + P + "win");
    var tb = el("div", "titlebar");
    var ic = el("img", "ticon"); ic.src = "assets/icon.ico"; ic.alt = "";
    var title = el("span", "ttext", "Full Leaderboard");
    var close = btn("tclose", "\u2715", hide);
    close.title = "Close";
    close.setAttribute("aria-label", "Close full leaderboard");
    tb.appendChild(ic); tb.appendChild(title); tb.appendChild(close);
    var body = el("div", "client " + P + "body");
    box.appendChild(tb); box.appendChild(body);

    var tabs = el("div", P + "tabs");
    var tWorld = btn(P + "tab", "WORLD", function () { ovSource = "world"; paintOverlay(); });
    var tLocal = btn(P + "tab", "LOCAL", function () { ovSource = "local"; paintOverlay(); });
    tabs.appendChild(tWorld); tabs.appendChild(tLocal);

    var sortRow = el("div", P + "sortrow");
    sortRow.appendChild(el("span", null, "Sort:"));
    var sTime = btn(P + "sort", "Time", function () { ovSort = "time"; paintOverlay(); });
    var sDate = btn(P + "sort", "Date", function () { ovSort = "date"; paintOverlay(); });
    sTime.title = "Fastest first"; sDate.title = "Newest first";
    sortRow.appendChild(sTime); sortRow.appendChild(sDate);
    var sortHint = el("span", P + "date", "");
    sortRow.appendChild(sortHint);

    var note = el("div", P + "note", "");
    var list = el("div", P + "list");
    [tabs, sortRow, note, list].forEach(function (x) { body.appendChild(x); });
    ov.appendChild(box);
    ov.addEventListener("click", function (e) { if (e.target === ov) hide(); });
    ov._ = { tWorld: tWorld, tLocal: tLocal, sTime: sTime, sDate: sDate, sortHint: sortHint, note: note, list: list, close: close };
    return ov;
  }

  function fullRows(listEl, rows) {
    listEl.textContent = "";
    rows.forEach(function (s, i) {
      var row = el("div", P + "row");
      row.appendChild(el("span", P + "rank", (i + 1) + "."));
      row.appendChild(el("span", P + "name", s.name));
      row.appendChild(el("span", P + "date", shortDate(s.date)));
      row.appendChild(el("span", P + "score", s.scoreText + " s"));
      listEl.appendChild(row);
    });
  }

  // Keep the pop-up window the same size while the World list reloads (sort or tab toggle):
  // remember the window's current layout height as a minimum until the new rows are drawn.
  // Layout pixels (offsetHeight), so the desktop zoom is not affected.
  function holdSize() {
    if (!overlay || overlay._.held) return;
    var win = overlay.firstChild, h = win.offsetHeight;
    if (h > 0) { win.style.minHeight = h + "px"; overlay._.held = true; }
  }
  function releaseSize() {
    if (!overlay || !overlay._.held) return;
    overlay.firstChild.style.minHeight = "";
    overlay._.held = false;
  }

  function paintOverlay() {
    if (!overlay) return;
    var u = overlay._, token = ++loadToken;
    u.tWorld.setAttribute("aria-pressed", ovSource === "world" ? "true" : "false");
    u.tLocal.setAttribute("aria-pressed", ovSource === "local" ? "true" : "false");
    u.sTime.setAttribute("aria-pressed", ovSort === "time" ? "true" : "false");
    u.sDate.setAttribute("aria-pressed", ovSort === "date" ? "true" : "false");
    u.sortHint.textContent = ovSort === "time" ? "fastest first" : "newest first";
    u.list.scrollTop = 0;
    if (ovSource === "local") {
      var rows = sortRows(loadLocal(), ovSort);
      u.note.textContent = "Lower score is better. Local = this browser only.";
      if (!rows.length) { u.list.textContent = ""; u.list.appendChild(el("div", P + "msg", "No local scores yet \u2014 finish a game!")); }
      else fullRows(u.list, rows);
      releaseSize(); // local rows are drawn synchronously
      return;
    }
    // Re-sorting / switching back to World: keep the rows already shown until the new ones arrive,
    // and hold the window's size meanwhile. Only a first load (nothing shown yet) says "Loading".
    if (u.list.childNodes.length) holdSize();
    else { u.list.textContent = ""; u.list.appendChild(el("div", P + "msg", "Loading world scores...")); }
    u.note.textContent = configured() ? "Lower score is better. World = everyone who played." : "World scoreboard coming soon! The original 2011 scores:";
    loadWorld(FULL_LIMIT).then(function (res) {
      if (token !== loadToken || !overlay) return;
      if (!res.rows.length) { u.list.textContent = ""; u.list.appendChild(el("div", P + "msg", "No scores yet.")); }
      else fullRows(u.list, sortRows(res.rows, ovSort));
      releaseSize();
    }).catch(function () {
      if (token !== loadToken || !overlay) return;
      u.list.textContent = "";
      u.list.appendChild(el("div", P + "msg", "World scores unavailable"));
      releaseSize();
    });
  }

  function onKey(e) {
    if (e.key === "Escape" && overlay) { e.stopPropagation(); e.preventDefault(); hide(); }
  }
  // source: "world" | "local"; sort: "time" (fastest first) | "date" (newest first)
  function showFull(source, sort) {
    injectStyles();
    ovSource = source === "local" ? "local" : "world";
    if (sort) ovSort = sort === "date" ? "date" : "time";
    if (!overlay) {
      overlay = buildOverlay();
      lastFocus = document.activeElement;
      document.body.appendChild(overlay);
      bindFit();
      window.addEventListener("keydown", onKey, true); // before the game's own key handling
    }
    paintOverlay();
    fitOverlay();
    overlay._.close.focus();
  }
  // Draw the pop-up at the same zoom as the game windows behind it (dialogs are scaled up to
  // 1.6x), so its title bar, border and red X come out the same size. Never below 1x, and never
  // so big that the window would not fit the screen.
  function fitOverlay() {
    if (!overlay) return;
    var win = overlay.firstChild, vv = global.visualViewport;
    var vw = vv ? vv.width : global.innerWidth, vh = vv ? vv.height : global.innerHeight;
    win.style.zoom = ""; win.style.width = ""; win.style.maxHeight = "";
    var want = 1, scaled = document.querySelector(".dlg-overlay .win, .stage-wrap .win");
    if (scaled) { var m = /scale\(([\d.]+)\)/.exec(scaled.style.transform || ""); if (m) want = parseFloat(m[1]) || 1; }
    want = Math.max(1, Math.min(1.6, want));
    var natW = win.offsetWidth || 460;
    var back = document.querySelector(".site-back"), rb = 0;
    if (back) { var br = back.getBoundingClientRect(); if (br.height) rb = Math.max(0, Math.ceil(vh - br.top) + 3); } // strip kept for the back link
    overlay.style.bottom = rb ? rb + "px" : "";
    var s = Math.min(want, (vw - 24) / natW, (vh - rb - 24) / (win.offsetHeight || 1));
    if (s > 1.001 || (rb && s < 0.999)) { // also shrink below 1 when the back-link strip leaves too little height
      win.style.width = Math.min(460, (vw - 24) / s) + "px";
      win.style.maxHeight = ((vh - rb - 24) / s) + "px";
      // zoom, not transform: a transform on .win makes Chrome paint its drop shadow as a hard
      // dark rectangle.
      win.style.zoom = String(s);
    }
  }
  var fitBound = false;
  function bindFit() {
    if (fitBound) return;
    fitBound = true;
    global.addEventListener("resize", fitOverlay);
    if (global.visualViewport) global.visualViewport.addEventListener("resize", fitOverlay);
  }

  function hide() {
    if (!overlay) return;
    window.removeEventListener("keydown", onKey, true);
    if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
    overlay = null;
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} }
    lastFocus = null;
    refresh();
  }

  /* ---------- embedded panel inside a form's high-score group box ---------- */
  var panels = [];
  var pending = null, lastResult = null;

  function panelRows(listEl, rows) {
    listEl.textContent = "";
    rows.slice(0, 5).forEach(function (s, i) {
      var row = el("div", P + "prow");
      var l1 = el("div", P + "pl1", (i + 1) + ". " + s.name);
      l1.title = s.name;
      var l2 = el("div", P + "pl2");
      l2.appendChild(el("span", null, s.scoreText + " s"));
      l2.appendChild(el("span", null, shortDate(s.date)));
      row.appendChild(l1); row.appendChild(l2);
      listEl.appendChild(row);
    });
  }

  function paintPanel(p) {
    var token = ++p.token;
    p.tWorld.setAttribute("aria-pressed", p.tab === "world" ? "true" : "false");
    p.tLocal.setAttribute("aria-pressed", p.tab === "local" ? "true" : "false");
    if (p.tab === "local") {
      var rows = sortRows(loadLocal(), "time");
      p.note.textContent = rows.length ? "This browser" : "";
      if (!rows.length) { p.list.textContent = ""; p.list.appendChild(el("div", P + "pempty", "No local scores yet \u2014 finish a game!")); }
      else panelRows(p.list, rows);
      return;
    }
    p.note.textContent = configured() ? "Lower is better" : "World board coming soon";
    p.list.textContent = "";
    p.list.appendChild(el("div", P + "pempty", "Loading..."));
    function go() {
      if (token !== p.token) return;
      loadWorld(5).then(function (res) {
        if (token !== p.token) return;
        if (!res.rows.length) { p.list.textContent = ""; p.list.appendChild(el("div", P + "pempty", "No scores yet.")); return; }
        var shown = res.rows;
        if (p.final && !res.comingSoon && lastResult && lastResult.entry && !shown.some(function (r) { return r.name === lastResult.entry.name && r.score === Number(lastResult.entry.score) && r.date === lastResult.entry.timestamp; }))
          shown = shown.concat(normalizeRows([lastResult.entry])); // just posted: show it even if the board read is a moment behind
        panelRows(p.list, sortRows(shown, "time"));
        if (p.final && !res.comingSoon && lastResult) {
          if (lastResult.rank) p.note.textContent = "You're #" + lastResult.rank + " in the world!";
          else if (lastResult.skipped === "name") p.note.textContent = "Name not eligible for World";
          else if (lastResult.error) p.note.textContent = "Score not sent (offline?)";
        }
      }).catch(function () {
        if (token !== p.token) return;
        p.list.textContent = "";
        p.list.appendChild(el("div", P + "pempty", "World scores unavailable"));
      });
    }
    // On the game-over screen, wait for this game's submit so the new score can show up.
    if (p.final && pending) pending.then(go, go); else go();
  }

  function mountPanel(F, isFinal) {
    if (!F || !F.c || !F.c.gbxHighScores) return;
    injectStyles();
    var g = F.c.gbxHighScores, host = g.inner || g.e;
    if (!host) return;
    ["lstHighScores", "lblName", "lblScore"].forEach(function (n) { if (F.c[n]) F.c[n].visible = false; });
    var panel = el("div", P + "panel");
    panel.setAttribute("role", "region");
    panel.setAttribute("aria-label", "Scoreboard");
    // Keep the game's own pointer handling (WinForms-style click/hover) out of the panel.
    ["pointerdown", "pointerup", "pointermove", "mousedown", "touchstart"].forEach(function (t) {
      panel.addEventListener(t, function (e) { e.stopPropagation(); }, { passive: true });
    });
    var p = { panel: panel, tab: "world", token: 0, final: !!isFinal };
    var tabs = el("div", P + "ptabs");
    p.tWorld = btn(P + "ptab", "World", function () { p.tab = "world"; paintPanel(p); });
    p.tLocal = btn(P + "ptab", "Local", function () { p.tab = "local"; paintPanel(p); });
    tabs.appendChild(p.tWorld); tabs.appendChild(p.tLocal);
    p.note = el("div", P + "pnote", "");
    p.list = el("div", P + "plist");
    var more = btn(P + "pmore", "More \u25B8", function () { showFull(p.tab, "time"); });
    [tabs, p.note, p.list, more].forEach(function (x) { panel.appendChild(x); });
    host.appendChild(panel);
    panels = panels.filter(function (q) { return q.panel.isConnected; });
    panels.push(p);
    paintPanel(p);
  }

  // Re-draw any panel on screen (after a local clear, or closing the pop-up).
  function refresh() {
    panels = panels.filter(function (q) { return q.panel.isConnected; });
    panels.forEach(paintPanel);
  }

  /* ---------- title-screen line under the game window ---------- */
  var foot = null;
  function ensureFoot() {
    if (foot && foot.parentNode) return foot;
    var wrap = document.querySelector(".stage-wrap");
    if (!wrap || !wrap.parentNode) return null;
    injectStyles();
    foot = el("div", P + "foot");
    wrap.parentNode.insertBefore(foot, wrap.nextSibling);
    return foot;
  }
  function setBelow() {
    if (!global.G) return;
    var h = 0;
    if (foot && foot.parentNode && foot.style.display === "flex") {
      var gap = 8;
      try { gap = parseFloat(getComputedStyle(foot.parentNode).rowGap) || 8; } catch (e) {}
      h = foot.offsetHeight + gap;
    }
    global.G.belowH = h;
  }
  function hideFoot() {
    if (foot) { foot.style.display = "none"; foot.textContent = ""; }
    if (global.G) global.G.belowH = 0;
  }
  function showTitleLine() {
    var f = ensureFoot();
    if (!f) return;
    f.textContent = "";
    var b = el("div", P + "built", "\u00A9 2011 David Voland \u00B7 Remastered 2026");
    b.appendChild(el("span", P + "cursor"));
    f.appendChild(b);
    f.style.display = "flex";
    setBelow();
  }

  /* ---------- hooks ---------- */
  function onScreen(name, F) {
    try {
      if (name === "frmTitlePage") showTitleLine(); else hideFoot();
      if (name === "frmFinalScore") mountPanel(F || global.currentForm, true);
    } catch (e) { hideFoot(); }
  }
  function onDialog(name, F) {
    try { if (name === "frmTopScores") mountPanel(F, false); } catch (e) {}
  }
  /* ---------- end of game: ranks, then ask before posting ---------- */
  var run = null; // the game just finished: {name, score, browserRank, world: Promise<rows|null>, asked, posting, posted}

  function ordinal(n) {
    var m100 = n % 100, m10 = n % 10;
    if (m100 >= 11 && m100 <= 13) return n + "th";
    return n + (m10 === 1 ? "st" : m10 === 2 ? "nd" : m10 === 3 ? "rd" : "th");
  }
  function bestPhrase(rank) { return rank === 1 ? "the best" : "the " + ordinal(rank) + " best"; }
  function tenths(x) { return Math.round(Number(x) * 10); }

  // Full world list (up to the Worker's cap of 100) with a short timeout. Resolves rows, or null if unreachable.
  function fetchWorldTimed(limit, ms) {
    return new Promise(function (resolve) {
      if (!configured() || !global.fetch) { resolve(null); return; }
      var done = false, ctl = global.AbortController ? new AbortController() : null;
      function finish(v) { if (done) return; done = true; clearTimeout(timer); resolve(v); }
      var timer = setTimeout(function () { if (ctl) { try { ctl.abort(); } catch (e) {} } finish(null); }, ms);
      var url = WORKER_URL.replace(/\/+$/, "") + "/scores?limit=" + encodeURIComponent(limit);
      var opts = { method: "GET", cache: "no-store" };
      if (ctl) opts.signal = ctl.signal;
      fetch(url, opts).then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      }).then(function (data) {
        finish(normalizeRows((data && Array.isArray(data.scores)) ? data.scores : []));
      }).catch(function () { finish(null); });
    });
  }

  // Right after the game's own local save: record the run locally and work out the ranks.
  // Nothing is sent to World here; that only happens when the player says Yes (askToPost).
  function onGameOver(name, score) {
    run = null; lastResult = null; pending = null;
    var n = Math.round(Number(score) * 10) / 10;
    if (!isFinite(n)) return;
    var nm = String(name == null ? "" : name).trim() || "Anonymous";
    var before = readRuns(), t = tenths(n);
    var browserRank = 1 + before.filter(function (r) { return tenths(r.score) <= t; }).length; // ties go after existing equal scores
    try { addRun(nm, n); } catch (e) {}
    run = { name: nm, score: n, browserRank: browserRank, world: fetchWorldTimed(FULL_LIMIT, 4000), asked: false, posting: false, posted: false };
  }

  function showWorldPanel() {
    panels = panels.filter(function (q) { return q.panel.isConnected; });
    panels.forEach(function (p) { if (p.final) p.tab = "world"; paintPanel(p); });
  }

  function post(r) { // one post at most; the Yes button can be tapped again after a failure only
    if (r.posting || r.posted) return Promise.resolve();
    r.posting = true;
    var G = global.G;
    return submit(r.name, r.score).then(function (res) {
      r.posting = false; r.posted = true; lastResult = res || null;
      showWorldPanel();
    }, function (err) {
      r.posting = false;
      if (err && (err.status === 400 || err.status === 429)) {
        var why = err.status === 429 ? "Too many scores were sent from your connection just now. Try again in a little while." : "The world leaderboard didn't accept that score (" + (err.message || "rejected") + ").";
        return G.msgbox(why + "\n\nYour score is still saved in this browser.", "Five Second Frenzie - Top Scores", "OK", "warning");
      }
      return G.msgbox("The world leaderboard couldn't be reached. Your score is still saved in this browser.\n\nTry posting again?", "Five Second Frenzie - Top Scores", "YesNo", "question", { defaultButton: "Yes" })
        .then(function (a) { if (a === "Yes") return post(r); });
    });
  }

  // Rank message plus "Post to world leaderboard?" Yes/No. isOpen() says whether the final-score screen is still showing.
  function askToPost(isOpen) {
    var r = run, G = global.G;
    if (!r || r.asked || !G || !G.msgbox) return Promise.resolve();
    r.asked = true;
    return r.world.then(function (rows) {
      if (isOpen && !isOpen()) return;
      var text = "Congrats, " + r.name + "! This was " + bestPhrase(r.browserRank) + " score in your browser";
      var canPost = false;
      if (rows === null) {
        text += ".\n\nThe world leaderboard couldn't be reached, so this score is only saved in your browser.";
      } else if (validateName(r.name)) {
        text += ".\n\nYour name can't go on the world leaderboard, so this score stays in your browser.";
      } else {
        var t = tenths(r.score), worldRank = 1 + rows.filter(function (x) { return tenths(x.score) <= t; }).length;
        if (rows.length >= FULL_LIMIT && worldRank > rows.length) text += ", and it's outside the world's top " + FULL_LIMIT + "!";
        else text += ", and it's " + bestPhrase(worldRank) + " score in the world!";
        text += "\n\nPost to world leaderboard?";
        canPost = true;
      }
      var title = "Five Second Frenzie - Top Scores";
      if (!canPost) return G.msgbox(text, title, "OK", "info");
      return G.msgbox(text, title, "YesNo", "question", { defaultButton: "Yes" }).then(function (a) {
        if (a === "Yes") return post(r);
      });
    });
  }

  global.Leaderboard = {
    WORKER_URL: WORKER_URL,
    RUNS_KEY: RUNS_KEY,
    SEED: SEED,
    configured: configured,
    validateName: validateName,
    loadLocal: loadLocal,
    hasLocal: hasLocal,
    clearLocal: clearLocal,
    fetchWorld: fetchWorld,
    loadWorld: loadWorld,
    submit: submit,
    showFull: showFull,
    hide: hide,
    refresh: refresh,
    onScreen: onScreen,
    onDialog: onDialog,
    onGameOver: onGameOver,
    askToPost: askToPost
  };
})(window);
