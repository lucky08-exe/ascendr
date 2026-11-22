/**
 * Ascendr AI — Full Interactive Learning Advisor
 *
 * A conversational RAG-powered experience: users describe their goal, background,
 * and time budget; the advisor performs live credential lookups from the SQLite DB,
 * synthesizes a phased roadmap, streams the response with typewriter animation,
 * and maintains full conversation context.
 *
 * Architecture:
 *  - Conversation state kept as a messages[] array (role, content)
 *  - Live RAG: credential queries hit /api/credentials with FTS5 search
 *  - Response synthesis: domain detection → phased strategy → credential injection
 *  - Typewriter effect streams the HTML response char-by-char into the bubble
 *  - Sidebar reflects session context (domain, hrs/wk, exchange count, sources)
 */

(function () {
  "use strict";

  // ─── DOMAIN KNOWLEDGE BASE ───────────────────────────────────────────────────

  const DOMAINS = {
    ai: {
      id: "ai",
      title: "AI & Applied Machine Learning",
      emoji: "⚡",
      tagline: "From vector intuition to production RAG pipelines, fine-tuning LLMs, and scalable inference.",
      baseHours: 72,
      color: "#6366f1",
      searchQueries: ["machine learning", "analytics", "fundamentals"],
      phases: [
        {
          num: "01", name: "Foundations & Vector Mental Models",
          timeline: "Weeks 1–3 · 18 hrs",
          desc: "Master vectors, loss functions, tokenization geometry, and structured Python pipelines without academic fluff.",
          benchmark: "Build a raw cosine similarity ranker from scratch using Python standard libraries."
        },
        {
          num: "02", name: "Applied AI Systems & RAG Pipelines",
          timeline: "Weeks 4–7 · 28 hrs",
          desc: "Architect context injection pipelines: hybrid search with SQLite FTS5, embeddings, and streaming client protocols.",
          benchmark: "Engineer an async RAG assistant that cites verified DB entries with <300ms latency."
        },
        {
          num: "03", name: "Production MLOps & Capstone Certification",
          timeline: "Weeks 8–10 · 26 hrs",
          desc: "Harden models for production: latency budgets, continuous evaluation metrics, Docker containerization, and safety boundaries.",
          benchmark: "Deploy a production-ready containerized AI service with automated regression testing."
        }
      ]
    },
    cloud: {
      id: "cloud",
      title: "Cloud Solutions Architecture & Kubernetes",
      emoji: "☁️",
      tagline: "Resilient distributed infrastructure, VPC network perimeters, container orchestration, and high availability.",
      baseHours: 80,
      color: "#0ea5e9",
      searchQueries: ["networking", "containers", "cloud engineer"],
      phases: [
        {
          num: "01", name: "Cloud Infrastructure & Network Perimeters",
          timeline: "Weeks 1–3 · 24 hrs",
          desc: "Design secure virtual networks: public/private subnets, NAT gateways, route tables, and zero-trust IAM boundaries.",
          benchmark: "Provision an isolated dual-tier VPC with least-privilege IAM service principals."
        },
        {
          num: "02", name: "Containers & Kubernetes Orchestration",
          timeline: "Weeks 4–7 · 32 hrs",
          desc: "Package scalable services into minimal distroless containers and manage workloads across resilient Kubernetes clusters.",
          benchmark: "Deploy an auto-scaling microservice with readiness probes, ConfigMaps, and Ingress."
        },
        {
          num: "03", name: "High Availability, Telemetry & Disaster Recovery",
          timeline: "Weeks 8–11 · 24 hrs",
          desc: "Multi-region failover strategies, automated telemetry alarms, and Cloud Architect certification drills.",
          benchmark: "Validate a disaster recovery failover drill with recovery point objective <5 minutes."
        }
      ]
    },
    backend: {
      id: "backend",
      title: "Modern Backend Systems & High-Throughput APIs",
      emoji: "🛠",
      tagline: "Dependable distributed backend services, relational schema indexing, async queues, and microservices.",
      baseHours: 70,
      color: "#10b981",
      searchQueries: ["networking", "python", "working with containers"],
      phases: [
        {
          num: "01", name: "HTTP Protocols, Contracts & Data Integrity",
          timeline: "Weeks 1–3 · 21 hrs",
          desc: "Master clean API architecture: idempotency, request validation middlewares, JWT token rotation, and ACID relational transactions.",
          benchmark: "Build a production-grade RESTful API with automated schema validation and connection pooling."
        },
        {
          num: "02", name: "Asynchronous Workflows & Redis Caching",
          timeline: "Weeks 4–6 · 24 hrs",
          desc: "Prevent API bottlenecks: offload heavy processing to background workers, implement cache-aside patterns, handle race conditions.",
          benchmark: "Implement an async task queue with automated retries and dead-letter handling."
        },
        {
          num: "03", name: "Distributed Systems, Observability & Capstone",
          timeline: "Weeks 7–9 · 25 hrs",
          desc: "Scale the system: distributed tracing, rate limiting algorithms, containerization, and blue-green deployments.",
          benchmark: "Load test to sustain 1,000+ req/sec with p99 latency under 45ms."
        }
      ]
    },
    data: {
      id: "data",
      title: "Data Analytics & Modern Analytics Engineering",
      emoji: "📊",
      tagline: "Turn messy operational data into clean analytical schemas, automated ETL pipelines, and decision intelligence.",
      baseHours: 64,
      color: "#f59e0b",
      searchQueries: ["analytics", "data", "data engineer"],
      phases: [
        {
          num: "01", name: "Advanced Analytical SQL & Dimensional Design",
          timeline: "Weeks 1–3 · 20 hrs",
          desc: "Master window partitioning, recursive queries, cohort retention modeling, and star schema architectures.",
          benchmark: "Write analytical queries calculating rolling metrics and cohort retention across 100K+ rows."
        },
        {
          num: "02", name: "Cloud Warehousing & Automated Ingestion",
          timeline: "Weeks 4–6 · 22 hrs",
          desc: "Modern analytics infrastructure: partitioning, clustering, cost-efficient querying, and scheduled ingestion workflows.",
          benchmark: "Build an automated pipeline ingesting daily CSV/API dumps into a partitioned warehouse."
        },
        {
          num: "03", name: "Executive Dashboards & Decision Storytelling",
          timeline: "Weeks 7–8 · 22 hrs",
          desc: "Transform queries into executive impact: metrics governance, dashboard UX principles, anomaly detection.",
          benchmark: "Publish an interactive KPI dashboard with automated weekly email digest reports."
        }
      ]
    },
    security: {
      id: "security",
      title: "Cloud Security & Site Reliability (SRE)",
      emoji: "🛡",
      tagline: "Fortify cloud perimeters, enforce zero-trust identity, audit container vulnerabilities, engineer self-healing systems.",
      baseHours: 76,
      color: "#ef4444",
      searchQueries: ["security", "fundamentals", "networking"],
      phases: [
        {
          num: "01", name: "Zero-Trust Identity & Perimeter Hardening",
          timeline: "Weeks 1–3 · 22 hrs",
          desc: "Automate credential rotation, fine-grained IAM policy scoping, and cryptographically verified network channels.",
          benchmark: "Perform an automated audit to uncover and remediate all over-privileged IAM roles."
        },
        {
          num: "02", name: "Container & Pipeline Security Compliance",
          timeline: "Weeks 4–7 · 30 hrs",
          desc: "Shift security left: static code analysis, container image CVE scanning, non-root execution, and secret vault integration.",
          benchmark: "Establish a CI/CD build gate that blocks deployments on critical vulnerabilities."
        },
        {
          num: "03", name: "Site Reliability, Chaos Testing & Capstone",
          timeline: "Weeks 8–10 · 24 hrs",
          desc: "Configure Prometheus alerting, execute chaos drills, and formulate runbooks for critical outages.",
          benchmark: "Execute a simulated black-hole network partition and verify automated failover within SLA."
        }
      ]
    }
  };

  // ─── CONVERSATION INTENTS ─────────────────────────────────────────────────────

  const INTENTS = {
    adjust_hours: /(\d+)\s*(hours?|hrs?)/i,
    cert_focus: /certif|official|exam|badge/i,
    prerequisites: /prerequisite|before|require|need to know|beginner/i,
    weekend_labs: /weekend|hands.on|lab|practice|today/i,
    compare: /compare|vs|versus|difference|which|better/i,
    roadmap: /roadmap|plan|path|journey|guide|how (do|should) i/i,
    greeting: /^(hi|hello|hey|sup|yo|good (morning|afternoon|evening))[\s!?.]*$/i,
    thanks: /^(thanks|thank you|ty|great|awesome|perfect|nice|cool|got it)[\s!?.]*$/i,
  };

  // ─── STATE ────────────────────────────────────────────────────────────────────

  const chatStream  = document.getElementById("chat-stream");
  const chatForm    = document.getElementById("chat-form");
  const chatInput   = document.getElementById("chat-input");
  const sendBtn     = document.getElementById("send-btn");
  const restartBtn  = document.getElementById("sidebar-restart-btn");
  const charHint    = document.getElementById("char-hint");
  const sidebarToggleBtn = document.getElementById("ai-sidebar-toggle");
  const aiSidebar   = document.getElementById("ai-sidebar");

  // Session state
  let sessionState = {
    domainId: null,
    weeklyHours: 8,
    exchanges: 0,
    lastSources: [],
    conversationHistory: [], // [{role, content}]
    isStreaming: false,
  };

  // Credential cache
  const credsCache = new Map();

  // ─── RAG: CREDENTIAL RETRIEVAL ────────────────────────────────────────────────

  async function fetchCredentials(queries, limit = 3) {
    const key = queries.join("|") + "|" + limit;
    if (credsCache.has(key)) return credsCache.get(key);

    let items = [];
    for (const q of queries) {
      try {
        const res = await api("/api/credentials", { q, page_size: 2 });
        if (res?.items?.length) {
          res.items.forEach(c => {
            if (!items.find(x => x.id === c.id)) items.push(c);
          });
        }
      } catch (e) {
        console.warn("[Ascendr AI] Credential lookup failed:", e);
      }
      if (items.length >= limit) break;
    }

    // Fallback: fetch top items if no results
    if (!items.length) {
      try {
        const fallback = await api("/api/credentials", { page_size: limit });
        items = fallback.items || [];
      } catch (e) { items = []; }
    }

    const result = items.slice(0, limit);
    credsCache.set(key, result);
    return result;
  }

  // ─── DOMAIN DETECTION ────────────────────────────────────────────────────────

  function detectDomain(text) {
    const l = text.toLowerCase();
    if (/cloud|k8s|kubernetes|aws|gcp|azure|architect|vpc|terraform/.test(l)) return "cloud";
    if (/backend|api|rest|graphql|server|microservice|django|fastapi|node/.test(l)) return "backend";
    if (/data|sql|analytic|bi|warehouse|bigquery|pandas|dbt|etl/.test(l)) return "data";
    if (/security|sre|cyber|iam|threat|devsecops|pentest|soc/.test(l)) return "security";
    if (/ai|machine.learning|ml|llm|rag|embedding|model|nlp|deep.learning|neural|gpt/.test(l)) return "ai";
    return sessionState.domainId; // keep current domain
  }

  // ─── RESPONSE SYNTHESIS ───────────────────────────────────────────────────────

  async function synthesizeResponse(userText) {
    const lower = userText.toLowerCase();

    // Detect greeting
    if (INTENTS.greeting.test(userText.trim())) {
      return {
        html: `<p>Hey there! 👋 I'm Ascendr AI, your personal learning advisor.</p>
        <p>Tell me what you're trying to achieve — a target role, a skill you want to master, or a certification you're eyeing — and I'll build you a structured, phased roadmap with real credentials from our database.</p>
        <p>Or pick a track below to get started instantly:</p>
        ${renderStarterChips()}`,
        sources: []
      };
    }

    // Detect thanks
    if (INTENTS.thanks.test(userText.trim())) {
      return {
        html: `<p>Glad I could help! 🎯 Is there anything else you'd like to refine — the pacing, a specific phase, or a different domain to explore?</p>
        ${renderFollowupChips(["Adjust my weekly hours", "Show me certification credentials", "What should I do first this week?", "Explore a different track"])}`,
        sources: []
      };
    }

    // Detect domain & hours
    const detectedDomain = detectDomain(userText);
    if (detectedDomain) sessionState.domainId = detectedDomain;
    if (!sessionState.domainId) sessionState.domainId = "ai"; // default

    const hourMatch = lower.match(/(\d+)\s*(?:hours?|hrs?)\s*(?:a|per)?\s*(?:week|wk)?/i);
    if (hourMatch) sessionState.weeklyHours = Math.max(2, Math.min(40, parseInt(hourMatch[1], 10)));

    const domain = DOMAINS[sessionState.domainId];
    const totalWeeks = Math.max(3, Math.ceil(domain.baseHours / sessionState.weeklyHours));

    // Fetch credentials (RAG)
    const credentials = await fetchCredentials(domain.searchQueries, 3);
    sessionState.lastSources = credentials;

    // Detect intent type for response shaping
    const isCertFocus = INTENTS.cert_focus.test(lower);
    const isPrerequisites = INTENTS.prerequisites.test(lower);
    const isWeekend = INTENTS.weekend_labs.test(lower);
    const isAdjustHours = INTENTS.adjust_hours.test(lower) && sessionState.exchanges > 0;
    const isCompare = INTENTS.compare.test(lower);

    // Hour adjustment response
    if (isAdjustHours && sessionState.exchanges > 0) {
      const newWeeks = Math.max(3, Math.ceil(domain.baseHours / sessionState.weeklyHours));
      return {
        html: `<p>Updated your schedule to <strong>${sessionState.weeklyHours} hours/week</strong>. Here's the revised timeline for <strong>${esc(domain.title)}</strong>:</p>
        ${renderStrategyHeader(domain, newWeeks, sessionState.weeklyHours)}
        <p>The three phases remain the same but are stretched across <strong>${newWeeks} weeks</strong> at this pace. Want me to highlight which labs fit best into a ${sessionState.weeklyHours}-hour week?</p>
        ${renderFollowupChips(["Show weekend-sized labs", "Focus on certifications", "What's the quickest phase to complete?"])}`,
        sources: credentials
      };
    }

    // Prerequisites / beginner response
    if (isPrerequisites) {
      return {
        html: `<p>Before diving into <strong>${esc(domain.title)}</strong>, here's what I'd recommend having in place:</p>
        ${renderPrerequisiteBlock(domain)}
        <p>Once you have those foundations, the structured pathway below will carry you through to production-ready competency.</p>
        ${renderFollowupChips(["Show me the full roadmap", "I'm ready — what's first?", "Show beginner-friendly labs"])}`,
        sources: credentials
      };
    }

    // Weekend / quick labs response
    if (isWeekend) {
      const labCreds = credentials.filter(c => c.type === "lab" || c.duration_minutes <= 120);
      const displayCreds = labCreds.length ? labCreds : credentials;
      return {
        html: `<p>Here are the best hands-on labs from our database to knock out this weekend for <strong>${esc(domain.title)}</strong>:</p>
        <p>These are designed to be self-contained, practical, and completable in a few hours each:</p>
        ${renderCredentialCards(displayCreds)}
        <p>Each lab targets a core skill in the pathway. After these, you'll have clear footholds for Phase 01 of the roadmap.</p>
        ${renderFollowupChips(["Show me the full roadmap", "Find more intermediate labs", "Adjust my weekly schedule"])}`,
        sources: displayCreds
      };
    }

    // Certification-focused response
    if (isCertFocus) {
      const certCreds = credentials.filter(c => c.type !== "lab");
      const display = certCreds.length ? certCreds : credentials;
      return {
        html: `<p>Here are the most relevant official credentials and certification pathways for <strong>${esc(domain.title)}</strong>:</p>
        ${renderCredentialCards(display)}
        <p>I recommend pairing each certification with the hands-on lab work in the roadmap so you're building real skills alongside exam prep.</p>
        ${renderFollowupChips(["Show the full phased roadmap", "What hands-on labs complement these?", "How long will certification prep take?"])}`,
        sources: display
      };
    }

    // Compare tracks response
    if (isCompare && sessionState.exchanges > 0) {
      const other = Object.values(DOMAINS).find(d => d.id !== sessionState.domainId);
      return {
        html: `${renderTrackComparison(domain, other)}
        ${renderFollowupChips(["Go deep on " + domain.title, "Go deep on " + other.title, "Show me prerequisites for both"])}`,
        sources: []
      };
    }

    // Default: full roadmap synthesis
    return {
      html: `<p>I've mapped out a tailored learning strategy for <strong>${esc(domain.title)}</strong> based on your input.</p>
      ${renderStrategyHeader(domain, totalWeeks, sessionState.weeklyHours)}
      <p>Here's how I recommend structuring your journey across three high-impact phases:</p>
      ${renderPhases(domain)}
      <p><strong>Verified Credentials & Hands-on Labs from the Ascendr Database:</strong></p>
      ${renderCredentialCards(credentials)}
      <p>How does this roadmap look? You can ask me to adjust the schedule, zoom into a specific phase, or focus on certifications.</p>
      ${renderFollowupChips([
        `Adjust to ${sessionState.weeklyHours <= 5 ? 10 : 4} hrs/week`,
        "Show me only certification credentials",
        "What hands-on labs fit a weekend?",
        "What are the prerequisites for this track?",
      ])}`,
      sources: credentials
    };
  }

  // ─── HTML RENDERERS ───────────────────────────────────────────────────────────

  function renderStarterChips() {
    return `<div class="chat-starter-grid">
      ${Object.values(DOMAINS).map(d => `
        <button class="chat-starter-card" data-text="I want to master ${d.title}. Guide me through a complete roadmap.">
          <span class="csc-emoji">${d.emoji}</span>
          <span class="csc-title">${esc(d.title)}</span>
          <svg class="csc-arrow" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
        </button>
      `).join("")}
    </div>`;
  }

  function renderStrategyHeader(domain, weeks, hrs) {
    return `<div class="chat-strategy-block">
      <div class="csb-domain-tag" style="--domain-color:${domain.color}">
        <span>${domain.emoji}</span>
        <span>${esc(domain.title)}</span>
      </div>
      <div class="csb-tagline">${esc(domain.tagline)}</div>
      <div class="csb-pills">
        <span class="csb-pill">⏱ ~${weeks} Weeks</span>
        <span class="csb-pill">📅 ${hrs} hrs/week</span>
        <span class="csb-pill">📦 ${domain.baseHours} total hours</span>
        <span class="csb-pill csb-pill-rag">⚡ Live DB Retrieved</span>
      </div>
    </div>`;
  }

  function renderPhases(domain) {
    return `<div class="chat-phases">
      ${domain.phases.map((p, i) => `
        <div class="chat-phase" style="--phase-delay:${i * 0.08}s">
          <div class="cp-header">
            <div class="cp-num">Phase ${p.num}</div>
            <div class="cp-timeline">${esc(p.timeline)}</div>
          </div>
          <div class="cp-name">${esc(p.name)}</div>
          <div class="cp-desc">${esc(p.desc)}</div>
          <div class="cp-milestone">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>
            <span><strong>Milestone:</strong> ${esc(p.benchmark)}</span>
          </div>
        </div>
      `).join("")}
    </div>`;
  }

  function renderCredentialCards(creds) {
    if (!creds?.length) return `<p class="chat-no-creds">No credentials found for this search. <a href="/catalogue">Browse the full catalogue →</a></p>`;
    return `<div class="chat-cred-grid">
      ${creds.map(c => `
        <div class="chat-cred-item">
          <div class="cci-top">
            <span class="cci-type">${KT[c.type] || "Credential"}</span>
            <span class="cci-dur">${dur(c.duration_minutes)}</span>
          </div>
          <div class="cci-title">${esc(c.title)}</div>
          ${c.description ? `<div class="cci-desc">${esc(c.description.slice(0, 90))}…</div>` : ""}
          <div class="cci-footer">
            <span class="cci-level">
              <span class="cci-level-dot ${c.level ? "lvl-" + c.level : ""}"></span>
              ${cap(c.level)}
            </span>
            ${c.url
              ? `<a class="cci-link" href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">Start Lab ↗</a>`
              : `<a class="cci-link" href="/catalogue?q=${encodeURIComponent(c.title)}">View in Catalogue ↗</a>`}
          </div>
        </div>
      `).join("")}
    </div>`;
  }

  function renderFollowupChips(labels) {
    return `<div class="chat-followup-row">
      ${labels.map(l => `<button class="chat-fu-chip" data-text="${esc(l)}">${esc(l)}</button>`).join("")}
    </div>`;
  }

  function renderPrerequisiteBlock(domain) {
    const prereqs = {
      ai: ["Basic Python proficiency (functions, lists, dicts)", "Comfort with mathematical notation (vectors, matrices)", "Some exposure to data manipulation (CSV/JSON files)", "No prior ML experience needed"],
      cloud: ["Familiarity with Linux command line", "Basic networking concepts (IP, DNS, HTTP)", "Some programming experience (any language)", "Understanding of what a server is"],
      backend: ["Intermediate Python or JavaScript/Node.js", "Basic understanding of HTTP requests & responses", "Comfort with the command line", "Familiarity with SQL basics"],
      data: ["Basic SQL knowledge (SELECT, WHERE, JOIN)", "Some spreadsheet experience", "Basic Python or R (optional but helpful)", "Comfort reading and reasoning about numbers"],
      security: ["Networking fundamentals (OSI model, TCP/IP)", "Linux administration basics", "Some cloud exposure (any provider)", "Understanding of authentication concepts"],
    };
    const items = prereqs[domain.id] || [];
    return `<div class="chat-prereq-block">
      <div class="cpb-label">Prerequisites for ${esc(domain.title)}</div>
      <ul class="cpb-list">
        ${items.map(i => `<li><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>${esc(i)}</li>`).join("")}
      </ul>
    </div>`;
  }

  function renderTrackComparison(a, b) {
    return `<div class="chat-compare">
      <div class="cc-title">Track Comparison</div>
      <div class="cc-grid">
        <div class="cc-col" style="--col-color:${a.color}">
          <div class="cc-col-head">${a.emoji} ${esc(a.title)}</div>
          <div class="cc-col-body">
            <div class="cc-row"><span>Duration</span><strong>~${a.baseHours} hrs</strong></div>
            <div class="cc-row"><span>Demand</span><strong>Very High</strong></div>
            <div class="cc-row"><span>Best for</span><strong>Engineers & researchers</strong></div>
            <div class="cc-row"><span>Ceiling</span><strong>ML Engineer, AI Architect</strong></div>
          </div>
        </div>
        <div class="cc-col" style="--col-color:${b.color}">
          <div class="cc-col-head">${b.emoji} ${esc(b.title)}</div>
          <div class="cc-col-body">
            <div class="cc-row"><span>Duration</span><strong>~${b.baseHours} hrs</strong></div>
            <div class="cc-row"><span>Demand</span><strong>High</strong></div>
            <div class="cc-row"><span>Best for</span><strong>Ops-minded builders</strong></div>
            <div class="cc-row"><span>Ceiling</span><strong>Cloud Architect, SRE Lead</strong></div>
          </div>
        </div>
      </div>
    </div>`;
  }

  // ─── SIDEBAR UPDATER ──────────────────────────────────────────────────────────

  function updateSidebar() {
    const domainPill = document.getElementById("ais-domain-pill");
    const domainName = document.getElementById("ais-domain-name");
    const statsRow   = document.getElementById("ais-stats-row");
    const statHrs    = document.getElementById("ais-stat-hrs");
    const statWks    = document.getElementById("ais-stat-wks");
    const statMsgs   = document.getElementById("ais-stat-msgs");
    const sourcesSection = document.getElementById("ais-sources-section");
    const sourcesList    = document.getElementById("ais-sources-list");

    if (sessionState.domainId) {
      const d = DOMAINS[sessionState.domainId];
      domainPill.style.borderColor = d.color + "55";
      domainName.textContent = d.emoji + " " + d.title;
      statsRow.style.display = "flex";
      statHrs.textContent = sessionState.weeklyHours;
      const weeks = Math.max(3, Math.ceil(d.baseHours / sessionState.weeklyHours));
      statWks.textContent = "~" + weeks;
      statMsgs.textContent = sessionState.exchanges;
    } else {
      domainName.textContent = "Awaiting your goal…";
      statsRow.style.display = "none";
    }

    // RAG sources
    if (sessionState.lastSources.length) {
      sourcesSection.style.display = "block";
      sourcesList.innerHTML = sessionState.lastSources.map(c => `
        <div class="ais-source-item">
          <div class="ais-source-type">${KT[c.type] || "Credential"}</div>
          <div class="ais-source-title">${esc(c.title)}</div>
        </div>
      `).join("");
    } else {
      sourcesSection.style.display = "none";
    }
  }

  // ─── MESSAGE RENDERING ────────────────────────────────────────────────────────

  function appendUserMessage(text) {
    const div = document.createElement("div");
    div.className = "ai-msg ai-msg-user";
    div.innerHTML = `
      <div class="aim-bubble aim-bubble-user">
        <div class="aim-text">${esc(text)}</div>
      </div>
    `;
    chatStream.appendChild(div);
    scrollToBottom();
    return div;
  }

  function createAIMessageShell() {
    const wrapper = document.createElement("div");
    wrapper.className = "ai-msg ai-msg-ai";
    const inner = document.createElement("div");
    inner.className = "aim-ai-inner";
    inner.innerHTML = `
      <div class="aim-avatar">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>
      </div>
      <div class="aim-bubble aim-bubble-ai">
        <div class="aim-text" id="ai-typing-target"></div>
      </div>
    `;
    wrapper.appendChild(inner);
    chatStream.appendChild(wrapper);
    scrollToBottom();
    return wrapper;
  }

  function showThinkingBubble() {
    const wrapper = document.createElement("div");
    wrapper.className = "ai-msg ai-msg-ai";
    wrapper.id = "thinking-bubble";
    wrapper.innerHTML = `
      <div class="aim-ai-inner">
        <div class="aim-avatar">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>
        </div>
        <div class="aim-bubble aim-bubble-ai aim-thinking">
          <div class="ai-think-wrap">
            <div class="ai-think-dots"><span></span><span></span><span></span></div>
            <div class="ai-think-label">Querying credential database…</div>
          </div>
        </div>
      </div>
    `;
    chatStream.appendChild(wrapper);
    scrollToBottom();
    return wrapper;
  }

  /**
   * Typewriter effect — streams HTML into a target element
   * Uses requestAnimationFrame for smooth rendering
   */
  async function typewriterEffect(targetEl, html, charsPerFrame = 4) {
    return new Promise(resolve => {
      // We render the full HTML into a hidden container first,
      // then read its textContent progressively while also revealing
      // the structure by clipping. For rich HTML we use a progressive
      // reveal approach: set innerHTML chunk by chunk at increasing lengths.
      const chars = html.split("");
      let i = 0;
      let buffer = "";

      function tick() {
        const end = Math.min(i + charsPerFrame, chars.length);
        for (; i < end; i++) buffer += chars[i];
        // We allow partial HTML tags — browsers are lenient here
        targetEl.innerHTML = buffer;
        scrollToBottom();
        if (i < chars.length) {
          requestAnimationFrame(tick);
        } else {
          resolve();
        }
      }
      requestAnimationFrame(tick);
    });
  }

  // ─── CORE HANDLER ─────────────────────────────────────────────────────────────

  async function handleUserSubmit(text) {
    if (!text?.trim() || sessionState.isStreaming) return;
    const cleanText = text.trim();

    // Reset input
    chatInput.value = "";
    chatInput.style.height = "auto";
    charHint.textContent = "";
    setInputEnabled(false);
    sessionState.isStreaming = true;

    // Drop the hero welcome so the conversation starts at the top
    chatStream.querySelector(".ai-welcome")?.remove();

    // Append user message
    appendUserMessage(cleanText);
    sessionState.conversationHistory.push({ role: "user", content: cleanText });

    // Show thinking
    const thinkBubble = showThinkingBubble();

    // Animate thinking label through states
    const thinkStates = [
      "Querying credential database…",
      "Analyzing your learning goal…",
      "Building your personalized roadmap…",
      "Retrieving verified credentials…",
    ];
    let thinkIdx = 0;
    const thinkLabel = thinkBubble.querySelector(".ai-think-label");
    const thinkTimer = setInterval(() => {
      thinkIdx = (thinkIdx + 1) % thinkStates.length;
      if (thinkLabel) thinkLabel.textContent = thinkStates[thinkIdx];
    }, 900);

    try {
      // Slight delay for realism
      await sleep(600 + Math.random() * 400);

      const { html, sources } = await synthesizeResponse(cleanText);

      sessionState.lastSources = sources;
      sessionState.exchanges++;

      clearInterval(thinkTimer);
      thinkBubble.remove();

      // Create AI message shell and typewrite response
      const aiMsgEl = createAIMessageShell();
      const typingTarget = aiMsgEl.querySelector("#ai-typing-target");

      await typewriterEffect(typingTarget, html, 6);

      // Update session state & sidebar
      if (sessionState.domainId) updateSidebar();

      sessionState.conversationHistory.push({ role: "assistant", content: html });

    } catch (err) {
      clearInterval(thinkTimer);
      thinkBubble.remove();
      const errEl = createAIMessageShell();
      const t = errEl.querySelector("#ai-typing-target");
      t.innerHTML = `<p>I ran into an issue retrieving credentials. Please try again — your question was: <em>${esc(cleanText)}</em></p>`;
      console.error("[Ascendr AI] Error:", err);
    } finally {
      sessionState.isStreaming = false;
      setInputEnabled(true);
      chatInput.focus();
    }
  }

  // ─── WELCOME MESSAGE ──────────────────────────────────────────────────────────

  function renderWelcome() {
    chatStream.innerHTML = "";
    sessionState = {
      domainId: null,
      weeklyHours: 8,
      exchanges: 0,
      lastSources: [],
      conversationHistory: [],
      isStreaming: false,
    };
    updateSidebar();

    const wrapper = document.createElement("div");
    wrapper.className = "ai-msg ai-msg-ai ai-welcome";
    wrapper.innerHTML = `
      <div class="aiw-body">
        <h2 class="aiwh-heading">What do you want to <em>master</em>?</h2>
        <p class="aiwh-sub">Tell me your goal, your current background, and how many hours a week you can commit — I'll build you a structured, phased roadmap and retrieve the best credentials from our live database.</p>
        <div class="aiw-tracks">
          ${Object.values(DOMAINS).map(d => `
            <button class="aiw-track" data-text="I want to master ${d.title}. Guide me through a complete roadmap.">${d.emoji} ${esc(d.title)}</button>
          `).join("")}
        </div>
      </div>
    `;
    chatStream.appendChild(wrapper);
  }

  // ─── UTILITIES ────────────────────────────────────────────────────────────────

  function scrollToBottom() {
    chatStream.scrollTop = chatStream.scrollHeight;
  }

  function setInputEnabled(enabled) {
    chatInput.disabled = !enabled;
    sendBtn.disabled = !enabled;
    sendBtn.classList.toggle("ai-send-loading", !enabled);
  }

  function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

  // ─── EVENT LISTENERS ──────────────────────────────────────────────────────────

  function initListeners() {
    // Form submit
    chatForm?.addEventListener("submit", e => {
      e.preventDefault();
      handleUserSubmit(chatInput.value);
    });

    // Enter to send (Shift+Enter = newline)
    chatInput?.addEventListener("keydown", e => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        handleUserSubmit(chatInput.value);
      }
    });

    // Auto-grow textarea + char hint
    chatInput?.addEventListener("input", () => {
      chatInput.style.height = "auto";
      chatInput.style.height = Math.min(chatInput.scrollHeight, 140) + "px";
      const len = chatInput.value.length;
      charHint.textContent = len > 20 ? len + " chars" : "";
    });

    // Restart conversation
    restartBtn?.addEventListener("click", () => {
      if (sessionState.isStreaming) return;
      renderWelcome();
    });

    // Delegate: starter chips, followup chips, quick prompts
    chatStream.addEventListener("click", e => {
      const btn = e.target.closest(".chat-starter-card, .chat-fu-chip, .aiw-track");
      if (btn?.dataset?.text) handleUserSubmit(btn.dataset.text);
    });

    // Sidebar track buttons
    document.querySelectorAll(".ais-track-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        const track = btn.dataset.track;
        const d = DOMAINS[track];
        if (d) handleUserSubmit(`I want to master ${d.title}. Build me a complete learning roadmap.`);
      });
    });

    // Mobile sidebar toggle
    sidebarToggleBtn?.addEventListener("click", () => {
      aiSidebar?.classList.toggle("ai-sidebar-open");
    });

    // Click outside sidebar on mobile
    document.addEventListener("click", e => {
      if (window.innerWidth < 900 && aiSidebar?.classList.contains("ai-sidebar-open")) {
        if (!aiSidebar.contains(e.target) && !sidebarToggleBtn?.contains(e.target)) {
          aiSidebar.classList.remove("ai-sidebar-open");
        }
      }
    });
  }

  // ─── URL PARAM HANDLING ───────────────────────────────────────────────────────

  function handleUrlParams() {
    const params = new URLSearchParams(window.location.search);
    const p = params.get("path") || params.get("intent") || params.get("domain") || params.get("track");
    if (!p) return;
    const slugMap = {
      "cloud-computing": "cloud", "cloud": "cloud",
      "first-steps-ai-ml": "ai", "ai": "ai",
      "backend-foundations": "backend", "backend": "backend",
      "data-analytics": "data", "data": "data",
      "security": "security",
    };
    const target = slugMap[p];
    if (target) {
      const d = DOMAINS[target];
      setTimeout(() => handleUserSubmit(`I want to explore the ${d.title} pathway. What's the best sequence to get started?`), 500);
    }
  }

  // ─── BOOTSTRAP ────────────────────────────────────────────────────────────────

  function init() {
    initListeners();
    renderWelcome();
    handleUrlParams();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

})();
