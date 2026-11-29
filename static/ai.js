/* ascendr. — Ascendr AI shell controller.
 *
 * The page is the entry point of the AI surface: a composer plus the sidebar.
 * Submitting an ask hands the text to the catalogue search, because that is the
 * only retrieval surface wired up right now — no model endpoint exists yet.
 */
(function () {
  "use strict";

  var RECENT_KEY = "ascendr.ai.recent";
  var RECENT_MAX = 5;

  var esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  };

  var input = document.getElementById("ais-input");
  var form = document.getElementById("ais-composer");
  var historyBtn = document.getElementById("ais-history-btn");
  var historyBox = document.getElementById("ais-history");
  var burger = document.getElementById("ais-burger");
  var sidebar = document.getElementById("ais-sidebar");
  var scrim = document.getElementById("ais-scrim");

  // ── RECENT ASKS (browser only) ─────────────────────────────────────────────
  function readRecent() {
    try {
      var stored = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
      return Array.isArray(stored) ? stored.slice(0, RECENT_MAX) : [];
    } catch (err) {
      return [];
    }
  }

  function remember(text) {
    try {
      var list = readRecent().filter(function (item) { return item !== text; });
      list.unshift(text);
      localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, RECENT_MAX)));
    } catch (err) { /* storage blocked — history simply stays empty */ }
  }

  function renderHistory() {
    var list = readRecent();
    if (!list.length) {
      historyBox.innerHTML = "Nothing yet — your latest asks will show here.";
      return;
    }
    historyBox.innerHTML = list.map(function (text) {
      return '<a href="/catalogue?q=' + encodeURIComponent(text) + '">' + esc(text) + "</a>";
    }).join("<br>");
  }

  historyBtn.addEventListener("click", function () {
    var open = historyBox.classList.toggle("open");
    historyBtn.setAttribute("aria-expanded", String(open));
    if (open) renderHistory();
  });

  // ── COMPOSER ───────────────────────────────────────────────────────────────
  form.addEventListener("submit", function (event) {
    event.preventDefault();
    var text = input.value.trim();
    if (!text) { input.focus(); return; }
    remember(text);
    location.href = "/catalogue?q=" + encodeURIComponent(text);
  });

  // ── MOBILE DRAWER ──────────────────────────────────────────────────────────
  function setDrawer(open) {
    sidebar.classList.toggle("open", open);
    scrim.classList.toggle("show", open);
    burger.setAttribute("aria-expanded", String(open));
  }

  burger.addEventListener("click", function () {
    setDrawer(!sidebar.classList.contains("open"));
  });
  scrim.addEventListener("click", function () { setDrawer(false); });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") setDrawer(false);
  });

  input.focus();
})();
