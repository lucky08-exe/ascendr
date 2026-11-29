/* ascendr. — Ascendr AI guidance engine (deterministic).
 *
 * Every "decision" the advisor makes lives in this file so the UI never has to
 * change when a real model arrives: replace compose() with a POST to a future
 * /api/ai/plan endpoint and keep the same plan object shape. compose() and
 * revise() are the only two functions the UI calls.
 *
 * Deterministic rules used today:
 *   - goal text -> path: explicit keyword table first, then token overlap with
 *     the path title / tagline / outcome / stage titles / skills.
 *   - effort: path duration (weeks, hrs/week) x background multiplier x target.
 *   - stage hours: fixed 38 / 34 / 28 weighting across the three stages.
 *   - credentials: live /api/credentials FTS5 lookups using each stage's
 *     `search` term, placeholder rows filtered out.
 */
window.AscendrAI = (function () {
  "use strict";

  var HOURS = [3, 5, 8, 12];

  var STOP = new Set(("a an the i im i'm want wants wanted to get getting into and with my own be able do doing " +
    "learn learning work working of in on for some how that this would make worth it at use using build building " +
    "become becoming move moving job role career better good more less you your").split(" "));

  // Explicit hints beat fuzzy matching. Order matters: AI is checked before
  // "data" so "data science" resolves to the AI path.
  var KEYWORDS = [
    { slug: "first-steps-ai-ml", words: ["ai", "ml", "machine", "learning", "llm", "genai", "generative", "model", "models", "neural", "prompt", "rag", "embedding", "science", "deep"] },
    { slug: "backend-foundations", words: ["backend", "back-end", "api", "apis", "server", "servers", "python", "django", "flask", "fastapi", "database", "databases", "microservice", "microservices"] },
    { slug: "cloud-computing", words: ["cloud", "kubernetes", "k8s", "docker", "devops", "infrastructure", "aws", "gcp", "azure", "terraform", "sre", "networking", "deploy"] },
    { slug: "data-analytics", words: ["data", "analytics", "analyst", "sql", "bigquery", "dashboard", "dashboards", "reporting", "bi", "warehouse"] }
  ];

  var pathCache = null;

  async function loadPaths() {
    if (pathCache) return pathCache;
    try {
      var res = await api("/api/paths");
      pathCache = (res && (res.items || res.paths)) || [];
    } catch (err) {
      pathCache = [];
    }
    return pathCache;
  }

  function tokens(value) {
    return String(value || "").toLowerCase().match(/[a-z0-9+#.]+/g) || [];
  }

  function escapeRe(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function scorePath(path, goal) {
    var wanted = new Set(tokens(goal).filter(function (t) { return t.length > 2 && !STOP.has(t); }));
    if (!wanted.size) return 0;
    var hay = new Set(tokens([
      path.title, path.tagline, path.outcome, path.level,
      (path.stages || []).map(function (s) {
        return [s.title, s.desc, (s.skills || []).join(" ")].join(" ");
      }).join(" ")
    ].join(" ")));
    var hits = 0;
    wanted.forEach(function (word) {
      var found = false;
      hay.forEach(function (h) {
        if (!found && (h.indexOf(word) !== -1 || word.indexOf(h) !== -1)) found = true;
      });
      if (found) hits++;
    });
    return hits / wanted.size;
  }

  function matchPath(goal, paths) {
    var text = String(goal || "").toLowerCase();
    if (text && paths.length) {
      for (var i = 0; i < KEYWORDS.length; i++) {
        var hint = KEYWORDS[i];
        var target = paths.filter(function (p) { return p.slug === hint.slug; })[0];
        if (!target) continue;
        for (var w = 0; w < hint.words.length; w++) {
          var re = new RegExp("(^|[^a-z])" + escapeRe(hint.words[w]) + "([^a-z]|$)");
          if (re.test(text)) return target;
        }
      }
      var best = null;
      var bestScore = 0;
      paths.forEach(function (p) {
        var s = scorePath(p, text);
        if (s > bestScore) { best = p; bestScore = s; }
      });
      if (best && bestScore >= 0.34) return best;
    }
    return paths.filter(function (p) { return p.slug === "first-steps-ai-ml"; })[0] || paths[0] || null;
  }

  function midpoint(m) {
    if (!m) return null;
    return m.length === 3 ? (Number(m[1]) + Number(m[2])) / 2 : Number(m[1]);
  }

  // "8 weeks (4–5 hrs/week)" -> { weeks: 8, perWeek: 4.5 }
  function parseDuration(value) {
    var s = String(value || "");
    var weeks = midpoint(s.match(/(\d+)\s*[–—-]\s*(\d+)\s*weeks?/i) || s.match(/(\d+)\s*weeks?/i));
    var perWeek = midpoint(s.match(/(\d+)\s*[–—-]\s*(\d+)\s*hrs?\s*\/?\s*week/i) || s.match(/(\d+)\s*hrs?\s*\/?\s*week/i));
    return { weeks: weeks || 8, perWeek: perWeek || 4 };
  }

  // Stage weeks are allocated so they always add up to plan.weeks: every stage
  // keeps one week, the remainder is shared by largest fractional part.
  function retime(plan) {
    var active = plan.stages.filter(function (s) { return !s.excluded; });
    plan.totalHours = active.reduce(function (sum, s) { return sum + s.hours; }, 0);
    plan.weeks = Math.max(active.length || 1, Math.ceil(plan.totalHours / plan.hoursPerWeek));

    var weightSum = active.reduce(function (sum, s) { return sum + s.hours; }, 0) || 1;
    var extra = plan.weeks - active.length;
    var shares = active.map(function (s) { return (s.hours / weightSum) * extra; });
    var whole = shares.map(function (s) { return Math.floor(s); });
    var rest = extra - whole.reduce(function (a, b) { return a + b; }, 0);
    shares
      .map(function (share, index) { return { index: index, frac: share - Math.floor(share) }; })
      .sort(function (a, b) { return b.frac - a.frac; })
      .slice(0, rest)
      .forEach(function (entry) { whole[entry.index] += 1; });

    var cursor = 0;
    active.forEach(function (stage, index) {
      stage.weeks = 1 + whole[index];
      stage.startWeek = cursor + 1;
      cursor += stage.weeks;
      stage.weekLabel = stage.weeks === 1
        ? "week " + stage.startWeek
        : "weeks " + stage.startWeek + "–" + cursor;
      stage.hoursLabel = "≈ " + stage.hours + " hrs · " + stage.weeks + " wk";
    });

    plan.stages.filter(function (s) { return s.excluded; }).forEach(function (stage) {
      stage.weeks = 0;
      stage.weekLabel = "skipped";
      stage.hoursLabel = "≈ " + stage.hours + " hrs · skipped";
    });
    return plan;
  }

  async function attachCredentials(plan) {
    await Promise.all(plan.stages.map(async function (stage) {
      try {
        var res = await api("/api/credentials", { q: stage.search || plan.path.title, page_size: 3 });
        stage.creds = ((res && res.items) || []).filter(function (c) {
          return String(c.id || "").indexOf("placeholder_") !== 0 &&
            String(c.title || "").indexOf("Placeholder:") !== 0;
        });
      } catch (err) {
        stage.creds = [];
      }
    }));
    return plan;
  }

  // ── COMPOSE ────────────────────────────────────────────────────────────────
  async function compose(brief, deepPath) {
    var paths = await loadPaths();
    if (!paths.length) return null;

    var path = (deepPath && paths.filter(function (p) { return p.slug === deepPath; })[0]) ||
      matchPath(brief.goal, paths);
    if (!path) return null;

    var hoursPerWeek = Number(brief.hours) || 5;
    var background = brief.background || "some";
    var target = brief.target || "curious";
    var duration = parseDuration(path.duration);

    var backgroundFactor = { "new": 1.25, "some": 1, "pro": 0.85 }[background] || 1;
    var targetFactor = target === "certification" ? 1.1 : target === "job" ? 1.05 : 1;
    var totalHours = Math.round((duration.weeks * duration.perWeek * backgroundFactor * targetFactor) / 5) * 5;

    var weights = [0.38, 0.34, 0.28];
    var stages = (path.stages || []).map(function (stage, index, all) {
      var weight = weights[index] || (1 / all.length);
      return {
        num: stage.num,
        title: stage.title,
        desc: stage.desc,
        search: stage.search,
        skills: stage.skills || [],
        hours: Math.max(5, Math.round((totalHours * weight) / 5) * 5),
        excluded: false,
        optional: false,
        skipNote: "",
        depthNote: ""
      };
    });

    var plan = {
      goal: brief.goal || "",
      hoursPerWeek: hoursPerWeek,
      background: background,
      target: target,
      totalHours: 0,
      weeks: 0,
      path: {
        slug: path.slug,
        title: path.title,
        tagline: path.tagline,
        outcome: path.outcome,
        level: path.level,
        certification: path.certification || ""
      },
      stages: stages,
      certification: target === "certification" ? (path.certification || "") : "",
      assumed: Object.assign({}, brief.assumed || {}),
      notes: [],
      changeNote: ""
    };

    plan.why = deepPath
      ? "You asked to adapt " + path.title + ". I kept its " + stages.length + " stages and re-timed them around " + hoursPerWeek + " hrs a week."
      : "“" + (brief.goal || path.title) + "” maps closest to " + path.title + ". I re-timed its " + stages.length + " stages around " + hoursPerWeek + " hrs a week.";

    if (plan.assumed.goal) plan.notes.push("Your goal was left open, so I started from " + path.title + " — the broadest entry point.");
    if (plan.assumed.background) plan.notes.push("Assumed some coding experience. If that's wrong, edit it and I'll add a foundations stage.");
    if (plan.assumed.hours) plan.notes.push("Assumed " + hoursPerWeek + " hrs a week — tell me otherwise and I'll re-time it.");
    if (background === "pro") stages[0].skipNote = "Marked optional: you already work in the field, so skip stage one if these skills look familiar.";
    if (background === "new") stages[0].depthNote = "Starting fresh: give this stage its full weeks rather than rushing into stage two.";
    if (target === "certification" && path.certification) plan.notes.push("Weighted toward certification: " + path.certification + ".");

    retime(plan);
    await attachCredentials(plan);
    return plan;
  }

  // ── REVISE ─────────────────────────────────────────────────────────────────
  function revise(plan, intent) {
    var next = JSON.parse(JSON.stringify(plan));
    var at = HOURS.indexOf(next.hoursPerWeek);
    var note = "";

    if (intent === "shorter") {
      var faster = HOURS[Math.min(HOURS.length - 1, at + 1)];
      if (faster === next.hoursPerWeek) {
        note = "This is already the tightest calendar I'd recommend at 12 hrs a week. Dropping a stage is the honest way to go shorter.";
      } else {
        next.hoursPerWeek = faster;
        note = "Same stages, tighter calendar: " + faster + " hrs a week instead of " + plan.hoursPerWeek + ".";
      }
    } else if (intent === "deeper") {
      var slower = HOURS[Math.max(0, at - 1)];
      if (slower === next.hoursPerWeek) {
        note = "You're already on the deepest pace at 3 hrs a week. Adding a practice lab per skill is the next lever.";
      } else {
        next.hoursPerWeek = slower;
        next.stages.forEach(function (stage) {
          if (!stage.depthNote) stage.depthNote = "Add one practice lab per skill before moving on.";
        });
        note = "Stretched to " + slower + " hrs a week — more weeks, more practice between stages.";
      }
    } else if (intent === "skip") {
      var droppable = next.stages.filter(function (s) { return !s.excluded; })[0];
      if (!droppable || next.stages.filter(function (s) { return !s.excluded; }).length < 2) {
        note = "That's the only stage left before the certification pass — I'd keep it.";
      } else {
        droppable.excluded = true;
        droppable.optional = true;
        droppable.skipNote = "Skipped at your request — kept here so you can add it back.";
        note = "Dropped stage 0" + droppable.num + " (" + droppable.title + ") and re-timed the rest.";
      }
    } else if (intent === "restore") {
      var skipped = next.stages.filter(function (s) { return s.excluded; })[0];
      if (!skipped) {
        note = "Nothing is skipped right now.";
      } else {
        skipped.excluded = false;
        skipped.optional = false;
        skipped.skipNote = "";
        note = "Added stage 0" + skipped.num + " back into the sequence.";
      }
    } else if (intent === "cert") {
      if (next.certification) {
        note = next.path.certification + " is already the target on this plan.";
      } else if (!next.path.certification) {
        note = "This path has no mapped certification yet — the catalogue is the place to look for one.";
      } else {
        next.certification = next.path.certification;
        note = "Weighted toward " + next.path.certification + ". I added roughly 10% effort for the certification pass.";
        next.stages.forEach(function (stage) {
          if (!stage.excluded) stage.hours = Math.round((stage.hours * 1.1) / 5) * 5;
        });
      }
    }

    next.changeNote = note;
    retime(next);
    return next;
  }

  function intentFrom(text) {
    var t = String(text || "").toLowerCase();
    if (/\b(reset|start over|begin again|restart)\b/.test(t)) return "restart";
    if (/\b(add back|restore|unskip|bring back)\b/.test(t)) return "restore";
    if (/\b(shorter|faster|less time|tighten|compress|too long|quicker)\b/.test(t)) return "shorter";
    if (/\b(deeper|more depth|slower|more time|thorough|stretch|go deeper)\b/.test(t)) return "deeper";
    if (/\b(skip|already know|already familiar|basics|know this|no need)\b/.test(t)) return "skip";
    if (/\b(certif|certificate|exam)\b/.test(t)) return "cert";
    return null;
  }

  return {
    compose: compose,
    revise: revise,
    intentFrom: intentFrom,
    matchPath: matchPath,
    parseDuration: parseDuration,
    getPath: async function (slug) {
      var paths = await loadPaths();
      return paths.filter(function (p) { return p.slug === slug; })[0] || null;
    }
  };
})();
