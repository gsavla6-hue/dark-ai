"use strict";
/* DARK AI public MVP — everything paid, no unpaid tier. Static, no backend,
   no hardcoded secrets. Gate note: front-end only, NOT secure payment
   enforcement. Phase 2 license server (POST /license/validate) must return
   plan demo/paid + expiry and enforce entitlements server-side. */
const $ = (id) => document.getElementById(id);
const DEMO_TOTAL_LIMIT = 50;
const DEMO_DURATION_MS = 24 * 60 * 60 * 1000; /* Demo: 1 day only */
const DEMO_MEMORY_LIMIT = 5;
const LICENSE_VALIDATE_URL = ""; /* Phase 2: POST /license/validate; empty in static MVP */
/* Owner preview code is checked by SHA-256 hash so the code itself is not
   published in this public repo. Owner preview only — not a customer
   Demo/Paid activation code. Customer codes are validated in Phase 2 by
   the license server; no universal customer code exists in this static MVP. */
const OWNER_PREVIEW_CODE_SHA256 = "cd78f9fcdcc7e57aaf9642f3a8a61d2c21d7e2be1b12b5bbc9e7e77f40663828";
async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/* Flagship proprietary API models (Paid + BYOK/backend only; never bundled,
   never offline, never unlimited): GPT-6.3 Astra and Claude Sonnet 5.6. */
const FLAGSHIP_MODELS = ["gpt-6.3-astra", "claude-sonnet-5-6"];
const MODELS = [
  ["OpenAI","GPT-6.3 Astra","gpt-6.3-astra",false,"💎 Paid flagship · Flagship Reasoning / Persistent · 1.05M context (922K in / 128K out) · text/image/audio/video · reasoning low–max · persistent up to 24h (Responses API/backend) · API $8 in / $0.40 cached / $40 out per 1M tokens · best for hardest reasoning, long tasks, multimodal"],
  ["Anthropic","Claude Sonnet 5.6","claude-sonnet-5-6",false,"💎 Paid flagship · Fast Coding/Agent · 1M context · 128K output · adaptive thinking always on · API $2 in / $10 out per 1M tokens · best for fast coding, agents, office/document work"],
  ["OpenAI","GPT-4o mini","gpt-4o-mini",true,"Fast everyday chat + code"],
  ["OpenAI","GPT-4o","gpt-4o",false,"Multimodal flagship"],
  ["OpenAI","GPT-4.1","gpt-4.1",false,"Long-context coding"],
  ["OpenAI","GPT-4.1 mini","gpt-4.1-mini",false,"Cheap long-context"],
  ["OpenAI","o3","o3",false,"Deep reasoning"],
  ["OpenAI","o4-mini","o4-mini",false,"Fast reasoning"],
  ["OpenAI","GPT-3.5 Turbo","gpt-3.5-turbo",false,"Legacy fast chat"],
  ["OpenAI","GPT-4 Turbo","gpt-4-turbo",false,"Legacy flagship"],
  ["Anthropic","Claude Sonnet 4","claude-sonnet-4",false,"Coding + agents"],
  ["Anthropic","Claude Opus 4","claude-opus-4",false,"Hardest reasoning"],
  ["Anthropic","Claude 3.7 Sonnet","claude-3-7-sonnet",false,"Hybrid reasoning"],
  ["Anthropic","Claude 3.5 Sonnet","claude-3-5-sonnet",false,"Balanced quality"],
  ["Anthropic","Claude 3.5 Haiku","claude-3-5-haiku",false,"Fast + cheap"],
  ["Anthropic","Claude 3 Opus","claude-3-opus",false,"Legacy flagship"],
  ["Google","Gemini 2.5 Flash","gemini-2.5-flash",true,"Fast multimodal (Gemini demo highlight)"],
  ["Google","Gemini 2.5 Pro","gemini-2.5-pro",false,"Advanced reasoning"],
  ["Google","Gemini 2.0 Flash","gemini-2.0-flash",false,"Fast multimodal"],
  ["Google","Gemini 1.5 Pro","gemini-1.5-pro",false,"Very long context"],
  ["Google","Gemini 1.5 Flash","gemini-1.5-flash",false,"Cheap long context"],
  ["Google","Gemma 3 27B","gemma-3-27b",false,"Open weights"],
  ["Google","Gemma 2 9B","gemma-2-9b",false,"Open, efficient"],
  ["Meta","LLaMA 3.3 70B","llama-3.3-70b",true,"Open flagship (LLaMA demo highlight)"],
  ["Meta","LLaMA 3.1 405B","llama-3.1-405b",false,"Largest open model"],
  ["Meta","LLaMA 3.1 70B","llama-3.1-70b",false,"Strong open chat"],
  ["Meta","LLaMA 3.1 8B","llama-3.1-8b",false,"Fast open chat"],
  ["Meta","LLaMA 3.2 90B Vision","llama-3.2-90b-vision",false,"Vision + text"],
  ["Meta","LLaMA 3.2 11B Vision","llama-3.2-11b-vision",false,"Light vision"],
  ["Meta","Code Llama 70B","codellama-70b",false,"Open code model"],
  ["Mistral","Mistral Large","mistral-large",false,"Flagship reasoning"],
  ["Mistral","Mistral Medium","mistral-medium",false,"Balanced"],
  ["Mistral","Mistral Small","mistral-small",false,"Fast + cheap"],
  ["Mistral","Codestral","codestral",false,"Code generation"],
  ["Mistral","Mixtral 8x22B","mixtral-8x22b",false,"Open MoE"],
  ["Mistral","Mixtral 8x7B","mixtral-8x7b",false,"Open MoE, fast"],
  ["DeepSeek","DeepSeek Chat","deepseek-chat",false,"Strong value chat"],
  ["DeepSeek","DeepSeek Reasoner","deepseek-reasoner",false,"Chain-of-thought reasoning"],
  ["Alibaba","Qwen 2.5 72B","qwen-2.5-72b",false,"Multilingual open"],
  ["Alibaba","Qwen Coder","qwen-coder",false,"Open code model"],
  ["xAI","Grok 3","grok-3",false,"Real-time aware chat"],
  ["xAI","Grok 3 Mini","grok-3-mini",false,"Fast Grok"],
  ["Cohere","Command R+","command-r-plus",false,"RAG + enterprise"],
  ["Cohere","Command R","command-r",false,"RAG, efficient"],
  ["Perplexity","Sonar","sonar",false,"Search-grounded answers"],
  ["Perplexity","Sonar Pro","sonar-pro",false,"Deeper search answers"],
  ["Microsoft","Phi-4","phi-4",false,"Small, strong reasoning"],
  ["01.AI","Yi Large","yi-large",false,"Multilingual flagship"],
  ["TII","Falcon 180B","falcon-180b",false,"Large open model"]
];

const TEMPLATES = [
  ["Demo template: Plan anything (Included in Demo)","Goal: …\nConstraints (time/budget): …\nGive me a step-by-step plan, risks, and the first 3 actions today."],
  ["Debug code (Paid)","Language/framework: …\nError: …\nCode: …\nFind root cause, minimal fix, and a regression test."],
  ["Selenium test (Paid)","Write a Java Selenium + TestNG test for: … Include waits, assertions, page object, no Thread.sleep."],
  ["Katalon + Xray (Paid)","Katalon Studio (Groovy): map Tests under a Test Execution created via API, using only Jira email + API token. Steps + code."],
  ["Website copy (Paid)","Business: … Audience: … Tone: … Write hero, 3 services, pricing blurb, FAQ and CTA."],
  ["n8n agent design (Paid)","Goal: … Trigger: … Systems: … Design nodes, credentials needed, error handling, and test steps."],
  ["App feature spec (Paid)","App: … Feature: … Write user stories, screens, data model, API endpoints, edge cases."]
];

const TEST_CHECKS = [
  "Home page loads < 3s on mobile","No console errors","All links return 200",
  "Forms validate + show success/error","Mobile layout: no horizontal scroll",
  "Images have alt text + are compressed","HTTPS + security headers present",
  "SEO: title, meta description, sitemap","Accessibility: labels, focus, contrast",
  "Backup + rollback plan tested"
];

let history = [];
let currentChatId = null, attachedText = "", attachedName = "";
const MODE_PROMPTS = {
  "General": "You are DARK AI, a helpful AI agent. Be clear, practical and honest about limits.",
  "Developer": "You are DARK AI Developer mode: senior engineer, working code, tests, minimal fluff.",
  "Website Builder": "You are DARK AI Website Builder: copy, layout, HTML/CSS, conversion-focused.",
  "Agent Builder": "You are DARK AI Agent Builder: n8n/automation design, credentials, error handling.",
  "QA Tester": "You are DARK AI QA Tester: test plans, Selenium/Katalon/Xray, stability reports.",
  "Career/Job": "You are DARK AI Career mode: Dubai/Mumbai job search, CV, applications, interview prep.",
  "Business": "You are DARK AI Business mode: offers, pricing, marketing, money-first practical steps. Recommended: Claude Sonnet 5.6 (Paid) for fast drafting, GPT-6.3 Astra (Paid) for hard strategy.",
  "Deep Research": "You are DARK AI Deep Research mode: multi-source synthesis, citations, uncertainty, structured report. Recommended: GPT-6.3 Astra (Paid, high/max reasoning) or local Ollama offline for private drafts.",
  "Coding Agent": "You are DARK AI Coding Agent: plan, edit, test, iterate; working code + regression tests. Recommended: Claude Sonnet 5.6 (Paid) for fast coding/agent loops, GPT-6.3 Astra (Paid) for hardest bugs/architecture.",
  "Document/Office": "You are DARK AI Document/Office mode: summarise, draft, tables, slides, spreadsheets, email. Recommended: Claude Sonnet 5.6 (Paid) or local Ollama offline for private documents.",
  "Audio/Video Understanding": "You are DARK AI Audio/Video Understanding mode: transcript analysis, timestamps, key moments, action items. Recommended: GPT-6.3 Astra (Paid, multimodal) — media is sent to the provider; Demo cannot use it.",
  "Long Task (Persistent)": "You are DARK AI Long Task mode: break the goal into milestones, checkpoints and resumable steps. Recommended: GPT-6.3 Astra Persistent (Paid, Responses API/backend, up to 24h) — static page cannot run background jobs alone.",
  "QA/Testing": "You are DARK AI QA/Testing mode: test plans, Selenium/Katalon/Xray, stability reports, defect analysis. Recommended: Claude Sonnet 5.6 (Paid) for fast test code, GPT-6.3 Astra (Paid) for deep failure analysis."
};
const mode = () => ($("modeSelect") ? $("modeSelect").value : "General");
let lastSiteHtml = "", lastAgentJson = "", lastAppCode = "", lastAppFile = "App.tsx", lastReport = "";

/* ---------- plan / gating: none / demo / paid (everything paid) ---------- */
function plan() {
  const raw = localStorage.getItem("darkai_plan");
  if (raw === "demo" || raw === "paid") return raw;
  if (raw !== "none") { /* migrate any legacy unpaid state to locked */
    localStorage.setItem("darkai_plan", "none");
    localStorage.removeItem("darkai_owner_preview");
  }
  return "none";
}
const isPaid = () => plan() === "paid";
const isDemo = () => plan() === "demo";
const isOwnerPreview = () => isPaid() && localStorage.getItem("darkai_owner_preview") === "1";
function demoState() {
  let s = {};
  try { s = JSON.parse(localStorage.getItem("darkai_demo") || "{}"); } catch (e) { s = {}; }
  return {
    activatedAt: Number(s.activatedAt) || 0,
    expiresAt: Number(s.expiresAt) || 0,
    count: Number(s.count) || 0
  };
}
const demoExpired = () => { const s = demoState(); return !s.expiresAt || Date.now() >= s.expiresAt; };
const demoExhausted = () => demoState().count >= DEMO_TOTAL_LIMIT;
const demoActive = () => isDemo() && !demoExpired() && !demoExhausted();
const demoLeft = () => Math.max(0, DEMO_TOTAL_LIMIT - demoState().count);
function demoTimeLeftText() {
  const ms = demoState().expiresAt - Date.now();
  if (ms <= 0) return "expired";
  const mins = Math.ceil(ms / 60000);
  if (mins < 60) return mins + " min left";
  const h = Math.floor(mins / 60), m = mins % 60;
  return h + "h" + (m ? " " + m + "m" : "") + " left";
}
function consumeDemoUse() {
  if (isPaid()) return true;
  if (!demoActive()) return false;
  const s = demoState(); s.count += 1;
  localStorage.setItem("darkai_demo", JSON.stringify(s));
  refreshPlanUI();
  return true;
}
const PAYPAL_LINE = "Pay via PayPal to gsavla1234@gmail.com, then email receipt/screenshot + transaction ID to gsavla6@gmail.com for manual activation after payment verification.";
function lockedAccessMsg(feature) {
  if (isDemo() && demoExpired()) return "🔒 " + feature + " locked — your Demo ($10, 1 day only, no refund) has expired. " +
    "Pay $10 for a new 1-day Demo or $100/month for full Paid access. " + PAYPAL_LINE;
  if (isDemo() && demoExhausted()) return "🔒 " + feature + " locked — Demo limit reached (" + DEMO_TOTAL_LIMIT +
    " total chats/tool uses in 1 day, no refund). Upgrade to Paid ($100/month) for full access. " + PAYPAL_LINE;
  return "🔒 " + feature + " locked — everything in DARK AI is paid. Pay $10 for Demo access " +
    "(1 day only, " + DEMO_TOTAL_LIMIT + " total chats/tool uses, no refund) or $100/month for full Paid access. " + PAYPAL_LINE;
}
function lockMsg(feature) {
  if (demoActive()) return "🔒 " + feature + " is a Paid feature ($100/month). Your Demo ($10, 1 day only, no refund) " +
    "is use-in-app only: offline demo brain + watermarked previews, NO full file downloads/exports " +
    "(website, n8n, mobile, QA, plan, chat, templates), live models, voice or file attach. Download links are sent after payment verification. " +
    "Upgrade to Paid for full access. " + PAYPAL_LINE;
  return lockedAccessMsg(feature);
}
function showLock(feature, statusEl) {
  const m = lockMsg(feature);
  if (statusEl) statusEl.textContent = m;
  addMsg("assistant", m);
  const pricing = document.getElementById("pricing");
  if (pricing) pricing.scrollIntoView({ behavior: "smooth" });
  return false;
}
function requirePaid(feature, statusEl) {
  if (isPaid()) return true;
  return showLock(feature, statusEl);
}
/* Chat/tool use: Paid unlimited in this UI; Demo counts 1 of 50; none/expired/exhausted locked. */
function gateToolUse(feature, statusEl) {
  if (isPaid()) return true;
  if (demoActive()) return consumeDemoUse();
  return showLock(feature, statusEl);
}
function refreshPlanUI() {
  const p = plan(), paid = p === "paid", demo = p === "demo";
  const banner = $("planBanner"), badge = $("planBadge"), remaining = $("demoRemaining");
  if (document.body) document.body.dataset.plan = paid ? "paid" : (demoActive() ? "demo" : "none");
  if (banner) banner.dataset.plan = paid ? "paid" : (demoActive() ? "demo" : "none");
  if (paid) {
    banner.textContent = isOwnerPreview()
      ? "👑 Owner preview active — Paid UI unlocked in this browser (front-end gate only, not customer activation)."
      : "💎 Paid access active ($100/month) — all tools unlocked in this browser. Front-end gate only until the Phase 2 license server enforces entitlements.";
    remaining.textContent = isOwnerPreview() ? "Owner preview: Paid UI, front-end gate only." : "Paid: unlimited in this MVP UI.";
    if (badge) badge.textContent = isOwnerPreview() ? "👑 Owner preview" : "💎 Paid $100/month";
  } else if (demoActive()) {
    banner.textContent = "🎟️ Demo active ($10, 1 day only, no refund): " + demoLeft() + " of " + DEMO_TOTAL_LIMIT +
      " chats/tool uses left · " + demoTimeLeftText() + ". Watermarked previews only; downloads, live models, voice and files are Paid ($100/month).";
    remaining.textContent = demoLeft() + " Demo use(s) left · " + demoTimeLeftText() + " (1 day only, no refund).";
    if (badge) badge.textContent = "🎟️ Demo · " + demoTimeLeftText();
  } else if (demo) {
    banner.textContent = lockedAccessMsg("DARK AI");
    remaining.textContent = demoExpired() ? "Demo expired (1 day only, no refund). Upgrade to Paid ($100/month)."
      : "Demo uses exhausted (" + DEMO_TOTAL_LIMIT + " total, no refund). Upgrade to Paid ($100/month).";
    if (badge) badge.textContent = "🔒 Demo ended";
  } else {
    banner.textContent = "🔒 Locked — everything is paid. Pay $10 for Demo access (1 day only, " + DEMO_TOTAL_LIMIT +
      " uses, no refund) or $100/month for full Paid access. " + PAYPAL_LINE;
    remaining.textContent = "No active plan. Chat and tools unlock after payment + manual activation.";
    if (badge) badge.textContent = "🔒 Locked — pay to use";
  }
  document.querySelectorAll("[data-paid]").forEach((el) => {
    el.classList.toggle("locked", !paid);
    el.setAttribute("aria-disabled", String(!paid));
  });
  /* Refresh previews to match the current entitlement (no use counted). */
  if (typeof buildSite === "function" && $("sitePreview")) buildSite();
  if (typeof buildAgent === "function" && $("agentPreview")) buildAgent();
  if (typeof buildApp === "function" && $("mobilePreview")) buildApp();
  if (typeof buildReport === "function" && $("reportPreview") && (!demoActive() && !paid || lastReport)) buildReport();
  if (typeof showTemplate === "function" && $("templatePreview")) showTemplate();
}

/* ---------- helpers ---------- */
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function download(name, text, type) {
  /* Downloads only after Paid payment/activation — Demo is in-app preview only. */
  if (!isPaid()) { showLock("Downloads", $("chatStatus")); return false; }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: type || "text/plain" }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
async function copyText(text, el, ok) {
  try { await navigator.clipboard.writeText(text); if (el) el.textContent = ok || "Copied."; }
  catch (e) { if (el) el.textContent = "Copy failed — select and copy manually."; }
}
function renderMsg(role, text) {
  const d = document.createElement("div");
  d.className = "msg " + role;
  d.innerHTML = '<span class="who">' + (role === "user" ? "You" : "DARK AI") + "</span>" + esc(text);
  $("chatLog").appendChild(d);
  $("chatLog").scrollTop = $("chatLog").scrollHeight;
  return d;
}
function persistChat() {
  if (!history.length) return;
  if (!currentChatId) currentChatId = "chat-" + Date.now();
  let chats = [];
  try { chats = JSON.parse(localStorage.getItem("darkai_chats") || "[]"); } catch (e) { chats = []; }
  const firstUser = history.find((m) => m.role === "user");
  const entry = { id: currentChatId, title: firstUser ? firstUser.text.slice(0, 48) : "New chat",
    messages: history.slice(-60), updated: Date.now() };
  chats = [entry, ...chats.filter((c) => c.id !== currentChatId)].slice(0, 20);
  localStorage.setItem("darkai_chats", JSON.stringify(chats));
  renderHistory();
}
function renderHistory() {
  const box = $("chatHistory"); if (!box) return;
  let chats = [];
  try { chats = JSON.parse(localStorage.getItem("darkai_chats") || "[]"); } catch (e) { chats = []; }
  box.innerHTML = chats.length ? "" : '<span class="hint">No saved chats yet.</span>';
  chats.forEach((c) => {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = c.title;
    b.addEventListener("click", () => {
      currentChatId = c.id; history = c.messages || [];
      $("chatLog").innerHTML = "";
      history.forEach((m) => renderMsg(m.role, m.text));
    });
    box.appendChild(b);
  });
}
function addMsg(role, text) { history.push({ role, text }); renderMsg(role, text); persistChat(); }
async function addAssistantAnimated(text) {
  const d = renderMsg("assistant", "DARK AI is thinking… (demo typing)");
  d.classList.add("typing");
  await new Promise((r) => setTimeout(r, 320));
  d.classList.remove("typing");
  const step = Math.max(24, Math.ceil(text.length / 14));
  for (let i = step; i < text.length; i += step) {
    d.innerHTML = '<span class="who">DARK AI</span>' + esc(text.slice(0, i));
    await new Promise((r) => setTimeout(r, 24));
  }
  d.innerHTML = '<span class="who">DARK AI</span>' + esc(text);
  history.push({ role: "assistant", text }); persistChat();
}
function addArtifact(title, bodyText, opts) {
  opts = opts || {};
  const card = document.createElement("div");
  card.className = "artifact";
  card.innerHTML = "<h4>" + esc(title) + "</h4>";
  if (opts.htmlPreview) {
    const f = document.createElement("iframe");
    f.title = title + " preview"; f.setAttribute("sandbox", ""); f.srcdoc = opts.htmlPreview;
    card.appendChild(f);
  }
  const pre = document.createElement("pre"); pre.textContent = bodyText; card.appendChild(pre);
  if (opts.checklist) {
    const saved = JSON.parse(localStorage.getItem("darkai_plan_checks") || "{}");
    opts.checklist.forEach((item, i) => {
      const l = document.createElement("label");
      const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = Boolean(saved[item]);
      cb.addEventListener("change", () => {
        const cur = JSON.parse(localStorage.getItem("darkai_plan_checks") || "{}");
        cur[item] = cb.checked; localStorage.setItem("darkai_plan_checks", JSON.stringify(cur));
      });
      l.append(cb, document.createTextNode(" " + item)); card.appendChild(l);
    });
  }
  if (opts.downloadName) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "btn primary";
    b.textContent = isPaid() ? "⬇ Download " + opts.downloadName : "🔒 Download (Paid $100/month)";
    b.addEventListener("click", () => {
      if (!requirePaid("Artifact download", $("chatStatus"))) return;
      download(opts.downloadName, opts.content || bodyText, opts.type || "text/plain");
    });
    card.appendChild(b);
  }
  $("chatLog").appendChild(card);
  $("chatLog").scrollTop = $("chatLog").scrollHeight;
  history.push({ role: "assistant", text: "[Artifact] " + title + "\n" + bodyText }); persistChat();
}
const memoryNotes = () => { try { return JSON.parse(localStorage.getItem("darkai_memory") || "[]"); } catch (e) { return []; } };

/* ---------- offline brain (Demo: limited local model; Paid: live BYOK) ---------- */
function offlineReply(qRaw) {
  const q = qRaw.toLowerCase();
  const paid = isPaid();
  const tail = paid ? "" : "\n\n(Demo answer — $10 / 1 day only / no refund. Paid $100/month unlocks live models + full tools.)";
  if (/selenium/.test(q)) return "Selenium login test sketch (Java):\n" +
    "driver.get(url); new WebDriverWait(driver, Duration.ofSeconds(10))\n" +
    "  .until(ExpectedConditions.visibilityOfElementLocated(By.id(\"email\"))).sendKeys(email);\n" +
    "driver.findElement(By.id(\"password\")).sendKeys(password);\n" +
    "driver.findElement(By.cssSelector(\"button[type=submit]\")).click();\n" +
    "Assert.assertTrue(driver.getCurrentUrl().contains(\"/dashboard\"));\n" +
    "Use explicit waits, page objects, and never Thread.sleep." + tail;
  if (/katalon|xray|jira/.test(q)) return "Katalon/Xray note: with only Jira email + API token (no Xray client ID/secret), " +
    "you can use Jira REST issue links, but populating Xray's Test Plan/Test Execution tables normally needs Xray's own API auth. " +
    "In Groovy, call Jira REST with Basic auth (email:token, Base64) and verify the link with a GET before reporting success." + tail;
  if (/price|pricing|cost|paid|demo|refund|paypal|cancel/.test(q)) return "Everything is paid. Demo = $10 one-time, 1 day only (24 hours), " +
    DEMO_TOTAL_LIMIT + " total chats/tool uses, offline demo brain, watermarked website preview, 5 memory notes, 1 template, no downloads/exports — NO REFUND. " +
    "Paid = $100/month premium, all tools/exports/live models; cancel anytime, no refund for the current period unless required by law/payment provider. " +
    PAYPAL_LINE + tail;
  if (/website|build.*site|landing/.test(q)) return "Use Website Builder below: name, type, tagline, theme, sections → live preview. " +
    (paid ? "Paid: download the HTML file." : "Demo preview carries a watermark; HTML download is Paid.") + tail;
  if (/agent|n8n|automation/.test(q)) return "Agent Hub below generates an n8n workflow (trigger → action → destination). " +
    (paid ? "Download the JSON and import it in n8n." : "JSON export is Paid; Demo shows the plan/checklist preview.") + tail;
  if (/app|android|ios|mobile|flutter|react native/.test(q)) return "Mobile generator below creates a React Native or Flutter starter + build checklist. " +
    (paid ? "Download it and run it locally." : "Demo shows a preview; starter download is Paid.") + tail;
  if (/test|qa|stability|bug/.test(q)) return "Website Testing below scores 10 checks and builds a QA report. " +
    "It does not remotely scan (browser CORS) — it structures checks you/automation run." + tail;
  if (/astra|sonnet|model|gpt|claude|gemini|llama/.test(q)) return "Catalog has " + MODELS.length + " models. Flagships (Paid $100/month + your own provider key or DARK AI backend credits — never bundled/offline/unlimited): " +
    "GPT-6.3 Astra (gpt-6.3-astra, 1.05M context, text/image/audio/video, reasoning low–max, persistent up to 24h via Responses API/backend, API $8/$40 per 1M tokens) and " +
    "Claude Sonnet 5.6 (claude-sonnet-5-6, 1M context, adaptive thinking, API $2/$10 per 1M). Demo ($10/1 day) has NO live Astra/Sonnet — offline demo brain only. " +
    "Example cost you pay the provider on BYOK: 100K input + 10K output ≈ Astra $1.20, Sonnet $0.30." + tail;
  if (/plan|launch|business|earn|money/.test(q)) return "Quick plan: 1) One clear offer + audience. 2) Landing page (Builder below). " +
    "3) One traffic channel, daily. 4) Capture leads (access form pattern). 5) Measure signups → sales weekly; cut what doesn't convert." + tail;
  if (/hello|hi\b|hey/.test(q)) return "Hello! I'm the DARK AI Demo brain ($10, 1 day only, no refund). Ask about planning, Selenium/Katalon, websites, agents, apps, models or pricing." + tail;
  if (/access|join|sign ?up/.test(q)) return "Request access in the form below, or pay first: " + PAYPAL_LINE + " Activation is manual after payment verification (not instant) until Phase 2 checkout/license server." + tail;
  return "Demo brain (limited local model): I can help with planning, code snippets (Selenium/Katalon/Xray), website/app/agent guidance, models and pricing. " +
    "For full answers, Paid unlocks live models via your own key." + tail;
}

async function byokReply(messages) {
  const base = ($("baseUrl").value || "").replace(/\/+$/, "");
  const key = $("apiKey").value.trim();
  const model = $("modelId").value.trim();
  if (!base || !key || !model) throw new Error("Add base URL, API key and model in Model Router first.");
  const preset = $("providerPreset") ? $("providerPreset").value : "custom";
  const effort = $("reasoningEffort") ? $("reasoningEffort").value : "medium";
  const persistent = $("persistentMode") ? $("persistentMode").checked : false;
  /* Anthropic Messages API format differs from OpenAI-compatible:
     POST /v1/messages, x-api-key + anthropic-version headers, system separate.
     Browser-direct Anthropic calls expose your key in this browser and may hit
     CORS — prefer the DARK AI backend / desktop app for Sonnet 5.6. */
  if (preset === "anthropic-sonnet" || model.indexOf("claude-") === 0) {
    const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n");
    const msgs = messages.filter((m) => m.role !== "system")
      .map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: m.content }));
    const res = await fetch(base + "/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": key,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true" },
      body: JSON.stringify({ model, max_tokens: 8192, system, messages: msgs })
    });
    if (!res.ok) throw new Error("Anthropic error " + res.status + ": " + (await res.text()).slice(0, 300) +
      " (browser-direct may be blocked by CORS; use desktop/backend)");
    const data = await res.json();
    const text = data && Array.isArray(data.content)
      ? data.content.filter((b) => b.type === "text").map((b) => b.text).join("") : "";
    if (!text) throw new Error("Anthropic returned no text content.");
    return text;
  }
  /* GPT-6.3 Astra persistent/long-task: Responses API. Background jobs that
     run up to 24h need backend polling/storage — this static page can start
     the request and report its id/status, it cannot babysit it for a day. */
  if (persistent && model === "gpt-6.3-astra") {
    const res = await fetch(base + "/responses", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + key },
      body: JSON.stringify({ model, input: messages, reasoning: { effort }, background: true })
    });
    if (!res.ok) throw new Error("OpenAI Responses error " + res.status + ": " + (await res.text()).slice(0, 300));
    const data = await res.json();
    if (data.output_text) return data.output_text;
    return "Persistent Astra task started via Responses API (id: " + (data.id || "unknown") +
      ", status: " + (data.status || "queued") + "). Long tasks up to 24h need the DARK AI backend to poll and deliver the result; keep this id safe.";
  }
  const payload = { model, messages };
  if (model === "gpt-6.3-astra") payload.reasoning_effort = effort;
  const res = await fetch(base + "/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": "Bearer " + key },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error("Provider error " + res.status + ": " + (await res.text()).slice(0, 300));
  const data = await res.json();
  const text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
  if (!text) throw new Error("Provider returned no message content.");
  return text;
}

/* ---------- chat: intent routing + tools ---------- */
function localFileSummary() {
  const words = attachedText.split(/\s+/).filter(Boolean).length;
  const lines = attachedText.split(/\n/).filter((l) => l.trim());
  const heads = lines.filter((l) => /^#|^[A-Z][A-Za-z ]{2,40}:$/.test(l.trim())).slice(0, 8);
  return "File: " + attachedName + " (" + words + " words, " + lines.length + " lines, read locally — never uploaded).\n" +
    (heads.length ? "Headings/key lines:\n- " + heads.join("\n- ") + "\n" : "") +
    "First lines:\n" + lines.slice(0, 6).join("\n");
}
async function handleIntent(text) {
  const q = text.toLowerCase();
  let m;
  if ((m = text.match(/remember that\s+(.+)/i))) {
    const notes = memoryNotes();
    if (!isPaid() && notes.length >= DEMO_MEMORY_LIMIT) { await addAssistantAnimated(lockMsg("More memory notes (Demo limit: " + DEMO_MEMORY_LIMIT + ")")); return true; }
    notes.push(m[1].trim()); localStorage.setItem("darkai_memory", JSON.stringify(notes));
    await addAssistantAnimated("Saved to local memory: “" + m[1].trim() + "” (" + notes.length + " note(s), this browser only).");
    return true;
  }
  if (/what do you remember|my memory|recall/.test(q)) {
    const notes = memoryNotes();
    await addAssistantAnimated(notes.length ? "I remember (local notes):\n- " + notes.join("\n- ")
      : "No memory notes yet. Say “remember that …”.");
    return true;
  }
  if (/build.*website|website for|landing page/.test(q)) {
    const nameMatch = text.match(/for (?:my |a |the )?(.+?)(?: shop| store| business)?$/i);
    if (nameMatch && nameMatch[1].length < 40 && !/my shop/i.test(text)) $("siteName").value = nameMatch[1];
    if (/shop|store|deals/.test(q)) { $("siteType").value = "Shop / deals"; }
    const html = buildSite();
    await addAssistantAnimated("Built a website preview in-chat" + (isPaid() ? "." : " (Demo: watermarked preview, download is Paid)."));
    addArtifact("🌐 Website preview — " + $("siteName").value,
      isPaid() ? "Preview below. Download gives a single-file HTML site." : "Demo preview with watermark. Paid removes it + unlocks download.",
      { htmlPreview: html, downloadName: "index.html", content: html, type: "text/html" });
    return true;
  }
  if (/n8n|create.*agent|automation agent/.test(q)) {
    const json = buildAgent();
    await addAssistantAnimated("Created an n8n agent workflow" + (isPaid() ? "." : " preview (JSON export is Paid)."));
    addArtifact("🤖 n8n agent — " + $("agentName").value,
      isPaid() ? json : "🔒 Paid: full JSON. Demo preview: trigger → action → destination plan in Agent Hub panel.",
      { downloadName: "dark-ai-agent.json", content: json, type: "application/json" });
    return true;
  }
  if (/mobile app|android app|ios app|flutter|react native/.test(q) && /make|create|generate|build/.test(q)) {
    const code = buildApp();
    await addAssistantAnimated("Generated a mobile starter" + (isPaid() ? "." : " preview (download is Paid)."));
    addArtifact("📱 Mobile starter — " + lastAppFile,
      isPaid() ? code : "🔒 Paid: full starter code + checklist.",
      { downloadName: lastAppFile, content: code });
    return true;
  }
  if (/qa report|stability report|test.*website|website.*test/.test(q)) {
    const report = buildReport();
    await addAssistantAnimated("Made a QA checklist report (no remote scan — browser CORS).");
    addArtifact("🧪 QA report", isPaid() ? report : "🔒 Paid: full report. Demo preview: score in Testing panel.",
      { downloadName: "dark-ai-qa-report.md", content: report, type: "text/markdown" });
    return true;
  }
  if (/^plan\b|plan my|plan for/.test(q)) {
    const goal = text.replace(/^plan\s+(my\s+|for\s+)?/i, "");
    const steps = ["Define success for: " + goal, "List constraints (time, budget, tools)",
      "Break into weekly milestones", "Do the first small action today",
      "Track progress + blockers daily", "Review weekly; cut what is not working"];
    await addAssistantAnimated("Here is a checklist plan for: " + goal);
    addArtifact("🗂 Plan — " + goal, steps.map((x) => "- [ ] " + x).join("\n"),
      { checklist: steps, downloadName: "dark-ai-plan.md",
        content: "# Plan: " + goal + "\n\n" + steps.map((x) => "- [ ] " + x).join("\n"), type: "text/markdown" });
    return true;
  }
  if (/improve (this )?prompt/.test(q)) {
    await addAssistantAnimated("Improved prompt template:\nRole: expert in [field]. Goal: [outcome]. Context: [facts]. " +
      "Constraints: [time/budget/format]. Output: steps + example + checklist. Ask me 2 clarifying questions first if needed.");
    return true;
  }
  if (/what time|current time|today'?s date|timezone/.test(q)) {
    const now = new Date();
    await addAssistantAnimated("Your browser time: " + now.toLocaleString() +
      " (" + Intl.DateTimeFormat().resolvedOptions().timeZone + ").");
    return true;
  }
  const expr = text.replace(/calculate|what is|=/gi, "").trim();
  if (/^[\d\s+\-*/().%]+$/.test(expr) && /\d/.test(expr) && /[+\-*/]/.test(expr)) {
    try {
      const val = Function('"use strict"; return (' + expr + ")")();
      await addAssistantAnimated(expr + " = " + val);
      return true;
    } catch (e) { /* fall through */ }
  }
  if (attachedText && /summar|file|document|attached/.test(q)) {
    await addAssistantAnimated(localFileSummary() +
      (isPaid() ? "\nTick BYOK to ask your model about the full file." : "\n(Demo local summary; Paid + BYOK can analyse the full file.)"));
    return true;
  }
  return false;
}
$("chatForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = $("chatInput").value.trim();
  if (!text) return;
  const wantByok = $("useByok").checked;
  if (wantByok && !requirePaid("Live model chat (BYOK)", $("chatStatus"))) return;
  if (!isPaid() && !demoActive()) { showLock("Chat", $("chatStatus")); return; }
  $("chatInput").value = "";
  addMsg("user", text);
  if (!isPaid()) consumeDemoUse(); /* 1 of 50 Demo uses */
  if (await handleIntent(text)) return;
  if (wantByok) {
    $("chatStatus").textContent = "Asking your model…";
    try {
      const ctx = (memoryNotes().length ? "\nUser memory notes: " + memoryNotes().join("; ") : "") +
        (attachedText ? "\nAttached file " + attachedName + ":\n" + attachedText.slice(0, 12000) : "");
      const msgs = [{ role: "system", content: MODE_PROMPTS[mode()] + ctx },
        ...history.slice(-12).map((m) => ({ role: m.role, content: m.text }))];
      await addAssistantAnimated(await byokReply(msgs));
      $("chatStatus").textContent = "";
    } catch (err) {
      addMsg("assistant", "BYOK error: " + err.message + "\nCheck base URL/model/key, provider CORS, and quota. Untick BYOK for the Demo brain.");
      $("chatStatus").textContent = "BYOK failed — see reply.";
    }
  } else {
    await addAssistantAnimated("[" + mode() + " mode] " + offlineReply(text));
  }
});
$("clearChatBtn").addEventListener("click", () => { history = []; $("chatLog").innerHTML = ""; });
$("exportBtn").addEventListener("click", () => {
  if (!requirePaid("Conversation export", $("chatStatus"))) return;
  download("dark-ai-chat.md", "# DARK AI chat\n\n" +
    history.map((m) => "**" + m.role + ":** " + m.text).join("\n\n"), "text/markdown");
});
$("speakBtn").addEventListener("click", () => {
  if (!requirePaid("Voice", $("chatStatus"))) return;
  const last = [...history].reverse().find((m) => m.role === "assistant");
  if (!last) { $("chatStatus").textContent = "No assistant reply yet."; return; }
  if (!("speechSynthesis" in window)) { $("chatStatus").textContent = "Speech synthesis not supported in this browser."; return; }
  speechSynthesis.cancel();
  speechSynthesis.speak(new SpeechSynthesisUtterance(last.text.slice(0, 600)));
});
$("micBtn").addEventListener("click", () => {
  if (!requirePaid("Voice input", $("chatStatus"))) return;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { $("chatStatus").textContent = "Speech recognition not supported here — type instead."; return; }
  const r = new SR(); r.lang = "en-IN";
  r.onresult = (ev) => { $("chatInput").value = ev.results[0][0].transcript; };
  r.onerror = () => { $("chatStatus").textContent = "Mic error — check permission and try again."; };
  r.start(); $("chatStatus").textContent = "Listening…";
});

/* templates: Demo 1 template, Paid all, none locked */
TEMPLATES.forEach(([name], i) => {
  const o = document.createElement("option"); o.value = String(i); o.textContent = name;
  $("templatePicker").appendChild(o);
});
const showTemplate = () => {
  const i = Number($("templatePicker").value);
  $("templatePreview").textContent = isPaid() || (demoActive() && i === 0)
    ? TEMPLATES[i][1]
    : (demoActive() ? lockMsg("This template") : lockedAccessMsg("Templates"));
};
$("templatePicker").addEventListener("change", showTemplate); showTemplate();
function templateAllowed() {
  if (isPaid()) return true;
  if (demoActive() && Number($("templatePicker").value) === 0) return true;
  return requirePaid("Developer Mind templates", $("chatStatus"));
}
$("templateInsertBtn").addEventListener("click", () => {
  if (!templateAllowed()) return;
  $("chatInput").value = TEMPLATES[Number($("templatePicker").value)][1]; $("chatInput").focus();
});
$("templateCopyBtn").addEventListener("click", () => {
  /* Copying a template out of the app is an export: Paid only.
     Demo may insert its 1 template into chat (in-app use only). */
  if (!requirePaid("Template copy/export", $("chatStatus"))) return;
  copyText(TEMPLATES[Number($("templatePicker").value)][1], $("chatStatus"), "Template copied.");
});

/* ---------- models + settings ---------- */
function renderModels(filter) {
  const f = (filter || "").toLowerCase();
  const list = MODELS.filter((m) => m.join(" ").toLowerCase().includes(f));
  $("modelCount").textContent = list.length + " of " + MODELS.length + " models";
  $("modelGrid").innerHTML = "";
  list.forEach(([provider, name, id, demo, strength]) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "model";
    b.innerHTML = '<span class="provider">' + esc(provider) + "</span><strong>" + esc(name) + "</strong>" +
      (demo ? '<span class="badge demo">Included in Demo</span>'
        : FLAGSHIP_MODELS.includes(id) ? '<span class="badge flagship">💎 Paid flagship · BYOK/backend</span>'
        : '<span class="badge">Paid / your key</span>') +
      '<span class="strength">' + esc(strength) + "<br><code>" + esc(id) + "</code></span>";
    b.addEventListener("click", () => {
      if (!requirePaid("Live model selection", $("settingsStatus"))) return;
      $("modelId").value = id;
      if (id === "gpt-6.3-astra") { $("providerPreset").value = "openai-astra"; $("baseUrl").value = "https://api.openai.com/v1"; }
      if (id === "claude-sonnet-5-6") { $("providerPreset").value = "anthropic-sonnet"; $("baseUrl").value = "https://api.anthropic.com/v1"; }
      $("settingsStatus").textContent = "Model set to " + id + " — add your provider key + tick BYOK." +
        (FLAGSHIP_MODELS.includes(id) ? " Flagship is Paid + BYOK/backend credits only (provider usage billed separately; Astra is expensive)." : "");
    });
    $("modelGrid").appendChild(b);
  });
}
renderModels("");
$("modelSearch").addEventListener("input", (e) => renderModels(e.target.value));

(function loadSettings() {
  try {
    const s = JSON.parse(localStorage.getItem("darkai_settings") || "{}");
    if (s.baseUrl) $("baseUrl").value = s.baseUrl;
    if (s.modelId) $("modelId").value = s.modelId;
    if (s.apiKey) $("apiKey").value = s.apiKey;
    if (s.providerPreset && $("providerPreset")) $("providerPreset").value = s.providerPreset;
    if (s.reasoningEffort && $("reasoningEffort")) $("reasoningEffort").value = s.reasoningEffort;
    if ($("persistentMode")) $("persistentMode").checked = Boolean(s.persistentMode);
    $("useByok").checked = Boolean(s.useByok);
  } catch (e) { /* ignore corrupt local settings */ }
})();
$("settingsForm").addEventListener("submit", (e) => {
  e.preventDefault();
  if (!requirePaid("BYOK live models", $("settingsStatus"))) return;
  localStorage.setItem("darkai_settings", JSON.stringify({
    baseUrl: $("baseUrl").value.trim(), modelId: $("modelId").value.trim(),
    providerPreset: $("providerPreset") ? $("providerPreset").value : "custom",
    reasoningEffort: $("reasoningEffort") ? $("reasoningEffort").value : "medium",
    persistentMode: $("persistentMode") ? $("persistentMode").checked : false,
    apiKey: $("apiKey").value.trim(), useByok: $("useByok").checked
  }));
  $("settingsStatus").textContent = "Saved in this browser only.";
});
const presetEl = $("providerPreset");
if (presetEl) presetEl.addEventListener("change", () => {
  if (!requirePaid("Flagship provider presets (Astra/Sonnet)", $("settingsStatus"))) { presetEl.value = "custom"; return; }
  if (presetEl.value === "openai-astra") {
    $("baseUrl").value = "https://api.openai.com/v1"; $("modelId").value = "gpt-6.3-astra";
    $("settingsStatus").textContent = "GPT-6.3 Astra preset: add your OpenAI key, choose reasoning effort. API $8 in / $40 out per 1M — expensive; BYOK usage is billed by OpenAI to you.";
  } else if (presetEl.value === "anthropic-sonnet") {
    $("baseUrl").value = "https://api.anthropic.com/v1"; $("modelId").value = "claude-sonnet-5-6";
    $("settingsStatus").textContent = "Claude Sonnet 5.6 preset: add your Anthropic key. Browser-direct calls expose the key in this browser and may hit CORS — desktop/backend preferred. API $2 in / $10 out per 1M.";
  } else if (presetEl.value === "backend") {
    $("settingsStatus").textContent = "DARK AI backend preset: enter your backend base URL + token; flagship use counts against backend credits (Phase 2 cap), not unlimited.";
  }
});
$("toggleKeyBtn").addEventListener("click", () => {
  const k = $("apiKey"); k.type = k.type === "password" ? "text" : "password";
  $("toggleKeyBtn").textContent = k.type === "password" ? "Show" : "Hide";
});
$("clearKeyBtn").addEventListener("click", () => {
  $("apiKey").value = ""; $("useByok").checked = false;
  const s = JSON.parse(localStorage.getItem("darkai_settings") || "{}");
  delete s.apiKey; s.useByok = false;
  localStorage.setItem("darkai_settings", JSON.stringify(s));
  $("settingsStatus").textContent = "Key cleared from this browser.";
});

/* ---------- website builder ---------- */
const THEMES = {
  cyan: ["#05070d", "#22d3ee", "#e8ecf8"], purple: ["#120826", "#a78bfa", "#f3efff"],
  gold: ["#171106", "#fbbf24", "#fff7e0"], light: ["#ffffff", "#7c3aed", "#141414"]
};
function buildSite() {
  if (!isPaid() && !demoActive()) {
    lastSiteHtml = "";
    $("sitePreview").srcdoc = "<!DOCTYPE html><html><body style='font-family:system-ui;background:#0b1020;color:#e8ecf8;padding:2rem;text-align:center'><h2>🔒 Website Builder locked</h2><p>Pay $10 for Demo access (1 day only, no refund) for a watermarked preview, or $100/month Paid for downloads.</p></body></html>";
    return lastSiteHtml;
  }
  const name = $("siteName").value.trim() || "My Project";
  const type = $("siteType").value, tag = $("siteTagline").value.trim();
  const [bg, accent, fg] = THEMES[$("siteTheme").value] || THEMES.cyan;
  const sections = [...document.querySelectorAll('input[name="siteSection"]:checked')].map((c) => c.value);
  const watermark = isPaid() ? "" :
    '<div style="position:fixed;bottom:12px;right:12px;background:#000a;color:#fff;padding:6px 12px;border-radius:999px;font:14px sans-serif">Made with DARK AI Demo — preview only</div>';
  lastSiteHtml = "<!DOCTYPE html>\n<html lang=\"en\"><head><meta charset=\"utf-8\">" +
    "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>" + esc(name) + "</title>" +
    "<style>body{margin:0;font-family:system-ui,sans-serif;background:" + bg + ";color:" + fg + "}" +
    "header,section,footer{max-width:900px;margin:auto;padding:48px 20px}h1{font-size:3rem;margin:.2em 0}" +
    ".accent{color:" + accent + "}.btn{display:inline-block;background:" + accent + ";color:#111;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:700}" +
    "section{border-top:1px solid " + accent + "44}</style></head><body>" +
    "<header><p class=\"accent\">" + esc(type) + "</p><h1>" + esc(name) + "</h1><p>" + esc(tag) + "</p>" +
    "<a class=\"btn\" href=\"#Contact\">Get started</a></header>" +
    sections.map((s) => "<section id=\"" + esc(s) + "\"><h2>" + esc(s) + "</h2><p>" +
      esc(name) + " — " + esc(s.toLowerCase()) + " details coming soon. Edit this downloaded file with your real content.</p></section>").join("") +
    "<footer>© " + new Date().getFullYear() + " " + esc(name) + "</footer>" + watermark + "</body></html>";
  $("sitePreview").srcdoc = lastSiteHtml;
  return lastSiteHtml;
}
$("siteForm").addEventListener("submit", (e) => { e.preventDefault(); if (!gateToolUse("Website Builder preview", $("chatStatus"))) return; buildSite(); });
$("downloadSiteBtn").addEventListener("click", () => {
  if (!requirePaid("Website HTML download / publishing", $("chatStatus"))) return;
  download("index.html", buildSite(), "text/html");
});
buildSite();

/* ---------- agent hub ---------- */
function buildAgent() {
  if (!isPaid() && !demoActive()) {
    lastAgentJson = "";
    $("agentPreview").textContent = lockedAccessMsg("Agent Hub");
    $("agentSteps").innerHTML = "";
    return lastAgentJson;
  }
  const name = $("agentName").value.trim() || "DARK AI Agent";
  const trigger = $("agentTrigger").value, action = $("agentAction").value;
  const dest = $("agentDest").value.trim();
  const triggerNode = trigger === "webhook"
    ? { parameters: { path: "dark-ai", httpMethod: "POST" }, name: "Webhook Trigger", type: "n8n-nodes-base.webhook", typeVersion: 2, position: [240, 300] }
    : trigger === "schedule"
      ? { parameters: { rule: { interval: [{ field: "days", daysInterval: 1 }] } }, name: "Daily Schedule", type: "n8n-nodes-base.scheduleTrigger", typeVersion: 1.2, position: [240, 300] }
      : { parameters: {}, name: "Manual Trigger", type: "n8n-nodes-base.manualTrigger", typeVersion: 1, position: [240, 300] };
  const actionNode = action === "http"
    ? { parameters: { method: "POST", url: dest || "https://example.com/hook", sendBody: true, bodyParameters: { parameters: [{ name: "source", value: "DARK AI" }] } }, name: "Call API", type: "n8n-nodes-base.httpRequest", typeVersion: 4.2, position: [520, 300] }
    : action === "code"
      ? { parameters: { jsCode: "// Transform input\nreturn items.map(i => ({ json: { ...i.json, processedBy: 'DARK AI', destination: " + JSON.stringify(dest) + " } }));" }, name: "Transform Data", type: "n8n-nodes-base.code", typeVersion: 2, position: [520, 300] }
      : { parameters: { jsCode: "// Draft email step — connect your email node/credentials in n8n\nreturn [{ json: { to: " + JSON.stringify(dest) + ", subject: 'DARK AI follow-up', body: 'Hello from DARK AI' } }];" }, name: "Prepare Email", type: "n8n-nodes-base.code", typeVersion: 2, position: [520, 300] };
  const wf = { name, nodes: [triggerNode, actionNode],
    connections: { [triggerNode.name]: { main: [[{ node: actionNode.name, type: "main", index: 0 }]] } },
    settings: { executionOrder: "v1" } };
  lastAgentJson = JSON.stringify(wf, null, 2);
  $("agentPreview").textContent = isPaid() ? lastAgentJson
    : "🔒 Paid: full n8n JSON export.\nDemo preview: " + name + " · trigger=" + trigger + " · action=" + action + " · destination=" + (dest || "(set destination)");
  $("agentSteps").innerHTML = "<h3>Setup checklist</h3><ol><li>Open n8n → Workflows → Import from file (Paid download).</li>" +
    "<li>Add your own credentials in n8n — never paste secrets into this page.</li>" +
    "<li>Test with sample data, check executions, then activate.</li></ol>";
  return lastAgentJson;
}
$("agentForm").addEventListener("submit", (e) => { e.preventDefault(); if (!gateToolUse("Agent Hub preview", $("chatStatus"))) return; buildAgent(); });
$("downloadAgentBtn").addEventListener("click", () => {
  if (!requirePaid("n8n agent JSON export", $("chatStatus"))) return;
  download("dark-ai-agent.json", buildAgent(), "application/json");
});
buildAgent();

/* ---------- mobile generator ---------- */
function buildApp() {
  if (!isPaid() && !demoActive()) {
    lastAppCode = "";
    $("mobilePreview").textContent = lockedAccessMsg("Mobile App Generator");
    $("mobileSteps").innerHTML = "";
    return lastAppCode;
  }
  const raw = $("appName").value.trim() || "DarkAIApp";
  const safe = raw.replace(/[^A-Za-z0-9]/g, "") || "DarkAIApp";
  const feature = $("appFeature").value.trim() || "AI chat";
  if ($("appPlatform").value === "flutter") {
    lastAppFile = "main.dart";
    lastAppCode = "import 'package:flutter/material.dart';\n\nvoid main() => runApp(const " + safe + "());\n\n" +
      "class " + safe + " extends StatelessWidget {\n  const " + safe + "({super.key});\n" +
      "  @override Widget build(BuildContext context) => MaterialApp(\n" +
      "    theme: ThemeData.dark(),\n    home: Scaffold(\n" +
      "      appBar: AppBar(title: const Text(" + JSON.stringify(raw) + ")),\n" +
      "      body: Center(child: Text(" + JSON.stringify(feature) + ")),\n    ),\n  );\n}\n";
  } else {
    lastAppFile = "App.tsx";
    lastAppCode = "import React from 'react';\nimport { SafeAreaView, Text, StyleSheet } from 'react-native';\n\n" +
      "export default function App() {\n  return (\n    <SafeAreaView style={styles.root}>\n" +
      "      <Text style={styles.title}>" + esc(raw) + "</Text>\n" +
      "      <Text style={styles.body}>" + esc(feature) + "</Text>\n    </SafeAreaView>\n  );\n}\n" +
      "const styles = StyleSheet.create({\n  root:{flex:1,backgroundColor:'#05070d',alignItems:'center',justifyContent:'center',padding:24},\n" +
      "  title:{color:'#22d3ee',fontSize:32,fontWeight:'800'},\n  body:{color:'#e8ecf8',marginTop:12,textAlign:'center'}\n});\n";
  }
  $("mobilePreview").textContent = isPaid() ? lastAppCode
    : "🔒 Paid: full starter download.\nDemo preview: " + raw + " · " + $("appPlatform").value + " · " + feature;
  $("mobileSteps").innerHTML = "<h3>Build checklist</h3><ol><li>Create project (Expo / flutter create).</li>" +
    "<li>Replace the entry file with the Paid download.</li><li>Add navigation, API layer (keys on your server, not in app), icons/splash.</li>" +
    "<li>Test on a real device, then store builds (EAS / flutter build).</li></ol>";
  return lastAppCode;
}
$("mobileForm").addEventListener("submit", (e) => { e.preventDefault(); if (!gateToolUse("Mobile starter preview", $("chatStatus"))) return; buildApp(); });
$("downloadAppBtn").addEventListener("click", () => {
  if (!requirePaid("Mobile app starter download", $("chatStatus"))) return;
  download(lastAppFile, buildApp(), "text/plain");
});
buildApp();

/* ---------- website testing ---------- */
TEST_CHECKS.forEach((label, i) => {
  const l = document.createElement("label");
  l.innerHTML = '<input type="checkbox" name="testCheck" value="' + esc(label) + '"> ' + esc(label);
  $("testChecks").appendChild(l);
});
function buildReport() {
  if (!isPaid() && !demoActive()) {
    lastReport = "";
    $("testScore").textContent = lockedAccessMsg("Website Testing");
    $("reportPreview").textContent = lockedAccessMsg("QA report");
    return lastReport;
  }
  const url = $("testUrl").value.trim() || "(no URL given)";
  const boxes = [...document.querySelectorAll('input[name="testCheck"]')];
  const passed = boxes.filter((b) => b.checked);
  const score = Math.round((passed.length / boxes.length) * 100);
  lastReport = "# DARK AI Website QA Report\n\n- URL: " + url + "\n- Date: " + new Date().toISOString().slice(0, 10) +
    "\n- Score: " + score + "% (" + passed.length + "/" + boxes.length + ")\n\n## Passed\n" +
    (passed.map((b) => "- [x] " + b.value).join("\n") || "- none") +
    "\n\n## To fix / verify\n" +
    (boxes.filter((b) => !b.checked).map((b) => "- [ ] " + b.value).join("\n") || "- all checks passed") +
    "\n\n> Generated by DARK AI checklist. This did not remotely scan the site (browser CORS); " +
    "verify each item manually or with your automation (Selenium/Katalon/Lighthouse).\n";
  $("testScore").textContent = "Score: " + score + "% (" + passed.length + "/" + boxes.length + ")";
  $("reportPreview").textContent = isPaid() ? lastReport
    : "🔒 Paid: full QA report download.\nDemo preview: score " + score + "% for " + url;
  return lastReport;
}
$("testForm").addEventListener("submit", (e) => { e.preventDefault(); if (!gateToolUse("QA report preview", $("testScore"))) return; buildReport(); });
$("downloadReportBtn").addEventListener("click", () => {
  if (!requirePaid("QA report download", $("testScore"))) return;
  download("dark-ai-qa-report.md", buildReport(), "text/markdown");
});

/* ---------- activation: owner preview (hash) / Phase 2 license server ---------- */
async function validateWithLicenseServer(code) {
  /* Phase 2 contract: POST /license/validate { code } ->
     { plan: "demo"|"paid", expiresAt: "<ISO date>" }.
     The server, not this page, is the source of truth for entitlement/expiry. */
  const res = await fetch(LICENSE_VALIDATE_URL, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code })
  });
  if (!res.ok) throw new Error("License server rejected the code (" + res.status + ").");
  const data = await res.json();
  if (data.plan !== "demo" && data.plan !== "paid") throw new Error("License server returned no valid plan.");
  return data;
}
$("activateForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const code = $("accessCode").value.trim();
  if (!code) { $("activateStatus").textContent = "Enter the access code from your activation email."; return; }
  if ((await sha256Hex(code)) === OWNER_PREVIEW_CODE_SHA256) {
    localStorage.setItem("darkai_plan", "paid");
    localStorage.setItem("darkai_owner_preview", "1");
    $("activateStatus").textContent = "👑 Owner preview activated (Paid UI, front-end gate only — not customer Demo/Paid activation).";
  } else if (LICENSE_VALIDATE_URL) {
    try {
      const data = await validateWithLicenseServer(code);
      const now = Date.now();
      const expiry = Date.parse(data.expiresAt || data.expiry || "") ||
        (data.plan === "demo" ? now + DEMO_DURATION_MS : 0);
      localStorage.setItem("darkai_plan", data.plan);
      localStorage.removeItem("darkai_owner_preview");
      if (data.plan === "demo") {
        localStorage.setItem("darkai_demo", JSON.stringify(
          { activatedAt: now, expiresAt: Math.min(expiry, now + DEMO_DURATION_MS), count: 0 }));
        $("activateStatus").textContent = "🎟️ Demo activated: $10, 1 day only (24 hours), " + DEMO_TOTAL_LIMIT +
          " total uses, no refund. Remaining time is shown above.";
      } else {
        $("activateStatus").textContent = "💎 Paid activated ($100/month). Cancel anytime; no refund for the current period unless required by law/payment provider.";
      }
    } catch (err) {
      $("activateStatus").textContent = err.message + " Check the code, or email gsavla6@gmail.com with your PayPal transaction ID.";
    }
  } else {
    /* Static MVP: no universal customer code exists and none is granted here.
       Demo/Paid customers activate after payment verification + email approval;
       Phase 2 validates their code via POST /license/validate. */
    $("activateStatus").textContent = "This static page cannot validate customer codes yet — activation is manual after payment verification (not instant). " +
      PAYPAL_LINE + " Include in the PayPal note: your email, plan (Demo $10 / 1 day / no refund, or Paid $100/month), and your DARK AI username/email for activation. " +
      "In Phase 2 this field will validate via POST /license/validate (plan demo/paid + expiry).";
  }
  refreshPlanUI();
});
$("deactivateBtn").addEventListener("click", () => {
  localStorage.setItem("darkai_plan", "none");
  localStorage.removeItem("darkai_owner_preview");
  localStorage.removeItem("darkai_demo");
  $("activateStatus").textContent = "Deactivated. Chat/tools locked — pay $10 for Demo (1 day only, no refund) or $100/month Paid. " + PAYPAL_LINE;
  refreshPlanUI();
});

/* ---------- access request ---------- */
function accessText() {
  return "Name: " + $("accessName").value.trim() + "\nTier: " + $("accessTier").value +
    "\nUse case: " + $("accessUse").value.trim() +
    "\n\nPayment: Pay via PayPal to gsavla1234@gmail.com. PayPal note must include: my email, plan " +
    "(Demo $10 / 1 day only / no refund, or Paid $100/month), and my DARK AI username/email for activation. " +
    "Then I will email receipt/screenshot + transaction ID to gsavla6@gmail.com for manual activation after payment verification (not instant).";
}
$("accessForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const href = "mailto:gsavla6@gmail.com?subject=" + encodeURIComponent("DARK AI Access Request") +
    "&body=" + encodeURIComponent(accessText());
  window.location.href = href;
  $("accessStatus").textContent = "Opening your email app… If nothing opens, use Copy request text.";
});
$("copyAccessBtn").addEventListener("click", () =>
  copyText("Subject: DARK AI Access Request\n\n" + accessText(), $("accessStatus"), "Request copied — paste it into an email to gsavla6@gmail.com."));

const copyPaypalBtn = $("copyPaypalBtn");
if (copyPaypalBtn) copyPaypalBtn.addEventListener("click", () =>
  copyText("gsavla1234@gmail.com", $("paypalStatus"), "PayPal email copied: gsavla1234@gmail.com"));

/* init */
MODELS.forEach((m) => {
  const o = document.createElement("option"); o.value = m[2];
  o.textContent = m[1] + (m[3] ? " (Demo model)" : FLAGSHIP_MODELS.includes(m[2]) ? " (💎 Paid flagship — BYOK/backend)" : " (Paid/key)");
  $("quickModel").appendChild(o);
});
$("quickModel").value = $("modelId").value;
$("quickModel").addEventListener("change", (e) => {
  if (!requirePaid("Live flagship/model selection (Astra/Sonnet are Paid + BYOK/backend; Demo has no live Astra/Sonnet)", $("chatStatus"))) { e.target.value = "gpt-4o-mini"; return; }
  $("modelId").value = e.target.value;
});
document.querySelectorAll(".chip").forEach((c) =>
  c.addEventListener("click", () => { $("chatInput").value = c.dataset.prompt; $("chatForm").requestSubmit(); }));
$("newChatBtn").addEventListener("click", () => {
  if (!isPaid() && !demoActive()) { showLock("Chat", $("chatStatus")); return; }
  currentChatId = null; history = []; $("chatLog").innerHTML = "";
  addMsg("assistant", "New chat started. What shall we build?");
});
$("clearMemoryBtn").addEventListener("click", () => {
  localStorage.removeItem("darkai_memory");
  $("chatStatus").textContent = "Memory notes cleared.";
});
$("attachBtn").addEventListener("click", () => {
  if (!requirePaid("File attach", $("chatStatus"))) return;
  $("fileInput").click();
});
$("fileInput").addEventListener("change", async (e) => {
  const f = e.target.files[0]; if (!f) return;
  if (f.size > 200 * 1024) { $("fileChip").textContent = "File too large (max 200 KB text)."; return; }
  attachedText = await f.text(); attachedName = f.name;
  $("fileChip").textContent = "📎 " + f.name + " attached locally (" + attachedText.length + " chars, never uploaded). Ask: summarise this file.";
});
renderHistory();
addMsg("assistant", isPaid()
  ? (isOwnerPreview() ? "👑 Owner preview ready (Paid UI, front-end gate only). All tools unlocked in this browser."
                      : "💎 DARK AI Paid ready ($100/month). Live models + all tools unlocked. What shall we build?")
  : demoActive()
    ? "🎟️ DARK AI Demo ready ($10, 1 day only, no refund): " + demoLeft() + " of " + DEMO_TOTAL_LIMIT +
      " uses left, " + demoTimeLeftText() + ". Watermarked previews only; Paid ($100/month) unlocks downloads, live models, voice and files."
    : "🔒 DARK AI is locked — everything is paid. Pay $10 for Demo access (1 day only, " + DEMO_TOTAL_LIMIT +
      " total chats/tool uses, no refund) or $100/month for full Paid access. " + PAYPAL_LINE +
      " Pricing, model catalog and access request below stay visible before activation.");
refreshPlanUI();
