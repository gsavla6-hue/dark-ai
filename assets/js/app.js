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
  "QA/Testing": "You are DARK AI QA/Testing mode: test plans, Selenium/Katalon/Xray, stability reports, defect analysis. Recommended: Claude Sonnet 5.6 (Paid) for fast test code, GPT-6.3 Astra (Paid) for deep failure analysis.",
  "Code Studio": "You are DARK AI Code Studio: complete working code in the requested language, explanation and tests. Recommended: Claude Sonnet 5.6 (Paid) fast coding, GPT-6.3 Astra (Paid) hardest architecture.",
  "Report Writer": "You are DARK AI Report Writer: executive summary, findings, tables, recommendations, honest about missing data.",
  "Presentation Maker": "You are DARK AI Presentation Maker: slide outline, bullets, speaker notes, clear call to action.",
  "Image Studio": "You are DARK AI Image Studio: strong image prompts and edit instructions. Generation needs a provider API/local Stable Diffusion (Paid BYOK/backend).",
  "Video Studio": "You are DARK AI Video Studio: script, storyboard, shot list, captions, ffmpeg. Rendering needs a provider API/backend or local tools.",
  "Integrations": "You are DARK AI Integrations mode: API/OAuth/webhook design, least-privilege scopes, secret handling, test plans. Never ask for real secrets in chat.",
  "Exam Center": "You are DARK AI Exam Center: fair questions, answer key, explanations, grading rubric. Not cheat-proof; proctoring needs consent + backend.",
  "Personal Assistant": "You are DARK AI Personal Assistant: tasks, reminders, drafts, appointment requests. Never claim booked/sent without provider confirmation; approvals before send/book/pay/delete.",
  "Deals Finder": "You are DARK AI Deals Finder: cheapest-first shopping/hotel/flight search plans and total-cost comparison. Never fabricate live prices/availability.",
  "Travel Planner": "You are DARK AI Travel Planner: itinerary, budget split, booking checklist; verify live prices before booking."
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
    "(website, code, report, presentation, image, video, integrations, exam, assistant/deals/travel, n8n, mobile, QA, plan, chat, templates), live models/image/video APIs, voice or file attach. Download links are sent after payment verification. " +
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
  if (typeof refreshStudios === "function" && $("codeStudioPreview")) refreshStudios();
  if (typeof renderEveryday === "function" && $("everydayGrid")) { renderEveryday(); if (lastEverydayTemplate) selectEverydayTemplate(lastEverydayTemplate, false); }
  if (typeof renderAssistantTasks === "function" && $("assistantTodoList")) {
    renderAssistantTasks(); renderDealAlerts();
    if (paid || demoActive()) { buildAppointment(); buildDeals(); buildTravel(); }
  }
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
  if (/everyday|grocer|bills?|medicine|homework|resume|agreement|journal|habit|invoice|budget/.test(q)) return "Everyday Life Automation hub below: 36 ready templates (home, money, health, education, work, travel, shopping, communication, documents, legal/admin, entertainment, personal). Click one to load its prompt. Approval before send/book/pay; OTP/KYC and medical/legal decisions stay with you/professional." + tail;
  if (/exam|quiz|test paper/.test(q)) return "Exam Center below: subject, level, count, MCQ/short, duration, pass % → generate, timed take-exam, auto-grade MCQs, answer key + certificate. Demo: 5 questions in-app; Paid: full exam + downloads. Not cheat-proof; camera proctoring needs consent + backend." + tail;
  if (/image|photo|picture|logo/.test(q)) return "Image Studio below: prompt builder + local editor (filters/crop/rotate/text). AI generation/edit needs a provider API (Paid BYOK/backend) or local Stable Diffusion; Demo has no live image API or PNG download." + tail;
  if (/video|reel|storyboard|caption/.test(q)) return "Video Studio below: script, storyboard/shot list, SRT captions and ffmpeg commands. AI rendering needs a provider API/backend or local ffmpeg/Stable Diffusion; Paid downloads storyboard/SRT/script." + tail;
  if (/integrat|webhook|slack|discord|telegram|whatsapp|crm|mcp/.test(q)) return "Integrations Hub below: REST, webhooks, n8n, Zapier/Make, GitHub, Google, Slack, Discord, Telegram, WhatsApp Business, email, SQL, payments, CRM, custom MCP. Needs your API key/OAuth/webhook access — cannot integrate without permission." + tail;
  if (/appointment|book.*doctor|salon|reminder|to-?do|day to day|assistant/.test(q)) return "Personal Assistant below: tasks/reminders, email/message drafts, appointment booking request + call script + calendar invite. Never booked without provider confirmation; connected booking/sending needs OAuth/API access + your approval." + tail;
  if (/cheapest|deal|flight|hotel|shopping|buy/.test(q)) return "Deals Finder below: cheapest-first search links (Google Flights, Skyscanner, Booking.com, Agoda, Expedia, Amazon, Flipkart) + total-cost comparison. Live cheapest needs live search at booking time — no fabricated prices." + tail;
  if (/presentation|slides|ppt/.test(q)) return "Presentation Generator below: outline + HTML slide deck with speaker notes. Demo first slides watermarked; Paid full deck download. Native PPTX: import into PowerPoint/Google Slides." + tail;
  if (/report/.test(q)) return "Report Generator below: executive summary, findings, table, recommendations. Demo watermarked preview; Paid .md/.html download." + tail;
  if (/code|python|java|javascript|program/.test(q)) return "Code Studio below: Python, Java, JS/TS, C/C++/C#, Go, Rust, PHP, Ruby, Kotlin, Swift, Dart/Flutter, SQL, HTML/CSS, Groovy/Katalon, Selenium, Shell, R, MATLAB, Solidity. Demo preview; Paid file download + Astra/Sonnet/local BYOK." + tail;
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

  /* One-stop studios + assistant/deals/travel intent routing */
  const studioArtifact = async (title, body, downloadName, type, note) => {
    await addAssistantAnimated(note);
    addArtifact(title, isPaid() ? body : body.slice(0, 1200) + "\n… [Demo preview]" + STUDIO_WATERMARK,
      { downloadName, content: body, type: type || "text/plain" });
    return true;
  };

  if (/everyday|grocer|bills?|medicine|homework|resume|cv\b|agreement|journal|habit|invoice|budget|expense|social media|translate|meal plan|fitness|packing|gift|letter|tax checklist/.test(q)) {
    const t = EVERYDAY_TEMPLATES.find((x) => x[1].toLowerCase().split(/[^a-z]+/).some((w) => w.length > 3 && q.includes(w)))
      || EVERYDAY_TEMPLATES[0];
    selectEverydayTemplate(t, false);
    $("chatInput").value = t[5];
    return studioArtifact("🌍 Everyday Life — " + t[1], lastEverydayPack,
      slugify(t[1], "everyday") + "-workflow.md", "text/markdown",
      "Loaded the “" + t[1] + "” everyday workflow below and put its prompt in the chat box — press Send to run it. Access: " + t[3] +
      ". Approval before sending/booking/paying; OTP/KYC and medical/legal decisions stay with you/professional.");
  }
  if (/exam|quiz|question paper|test paper/.test(q) && /create|make|generate|conduct|start|take/.test(q)) {
    const subj = text.replace(/.*(?:exam|quiz)(?: on| for)?\s*/i, "").trim();
    if (subj && subj.length < 60) $("examSubject").value = subj;
    buildExam();
    return studioArtifact("🎓 Exam — " + $("examSubject").value, examPaperText(false),
      slugify($("examSubject").value, "exam") + "-exam.md", "text/markdown",
      "Created your exam in Exam Center below" + (isPaid() ? " — press Start exam for the timer." : " (Demo: up to 5 questions in-app, downloads Paid).") + " Not cheat-proof; camera proctoring needs consent + backend.");
  }
  if (/presentation|slides|ppt|deck/.test(q) && /create|make|generate|build/.test(q)) {
    const topic = text.replace(/.*(?:presentation|slides|deck)(?: on| about| for)?\s*/i, "").trim();
    if (topic && topic.length < 80) $("presentationTopic").value = topic;
    buildPresentation();
    return studioArtifact("📊 Presentation — " + $("presentationTopic").value, lastDeckOutline,
      slugify($("presentationTopic").value, "presentation") + "-outline.md", "text/markdown",
      "Built your presentation outline + HTML deck below" + (isPaid() ? "." : " (Demo: first slides watermarked, full deck Paid).") + " Native PPTX: import into PowerPoint/Google Slides.");
  }
  if (/report/.test(q) && /create|make|generate|write/.test(q) && !/qa|stability/.test(q)) {
    const topic = text.replace(/.*report(?: on| about| for)?\s*/i, "").trim();
    if (topic && topic.length < 80) $("reportTitle").value = topic.charAt(0).toUpperCase() + topic.slice(1) + " Report";
    buildReportStudio();
    return studioArtifact("📄 Report — " + $("reportTitle").value, lastStudioReportMd,
      slugify($("reportTitle").value, "report") + ".md", "text/markdown",
      "Generated your structured report below" + (isPaid() ? " — download .md/.html." : " (Demo watermarked preview, downloads Paid)."));
  }
  if (/image|picture|photo|logo|poster/.test(q) && /create|make|generate|edit|draw|design/.test(q)) {
    const subj = text.replace(/.*(?:image|picture|photo|logo|poster)(?: of| for)?\s*/i, "").trim();
    if (subj && subj.length < 100) $("imageSubject").value = subj;
    buildImagePrompt(); drawImageEditor();
    await addAssistantAnimated("Built your image prompt in Image Studio below. " +
      (isPaid() ? "Generate/edit via OpenAI Images BYOK (provider bills you) or use the local editor + PNG download."
                : "Demo: prompt + local editor preview only — no live image API, no PNG download. Paid $100/month unlocks BYOK generation/edit."));
    addArtifact("🎨 Image prompt", isPaid() ? lastImagePrompt : lastImagePrompt + STUDIO_WATERMARK, {});
    return true;
  }
  if (/video|reel|storyboard|shorts/.test(q) && /create|make|generate|edit|plan/.test(q)) {
    const topic = text.replace(/.*(?:video|reel|storyboard)(?: for| on| about)?\s*/i, "").trim();
    if (topic && topic.length < 80) $("videoTopic").value = topic;
    buildVideoStudio();
    return studioArtifact("🎬 Video storyboard — " + $("videoTopic").value, lastStoryboard,
      slugify($("videoTopic").value, "video") + "-storyboard.md", "text/markdown",
      "Built script/storyboard, SRT captions and ffmpeg commands below. AI rendering needs a provider API/backend or local ffmpeg/Stable Diffusion" + (isPaid() ? "." : " (Demo preview, downloads Paid)."));
  }
  if (/integrat|connect|webhook/.test(q) && /slack|discord|telegram|whatsapp|github|google|crm|n8n|zapier|make|api|mcp|email|sql|paypal|razorpay|paddle|sheet|drive/.test(q)) {
    const svc = INTEGRATIONS.find(([n]) => q.includes(n.toLowerCase().split(" ")[0].toLowerCase()));
    if (svc) $("integrationService").value = svc[0];
    $("integrationUseCase").value = text.slice(0, 90);
    buildIntegration();
    return studioArtifact("🔌 Integration — " + $("integrationService").value, lastIntegrationJson,
      slugify($("integrationService").value, "integration") + "-config.json", "application/json",
      "Generated the integration config + test plan below. It needs your API key/OAuth/webhook access and approval — DARK AI cannot integrate without permission, and secrets stay in your backend/secret manager.");
  }
  if (/appointment|book (a |an )?(doctor|salon|clinic|service|table)|schedule (a |an )?meeting/.test(q)) {
    if (/doctor|clinic/.test(q)) $("appointmentType").value = "Doctor / clinic";
    if (/salon|spa/.test(q)) $("appointmentType").value = "Salon / spa";
    $("appointmentReason").value = text.slice(0, 90);
    buildAppointment();
    return studioArtifact("📅 Appointment booking request", lastAppointmentPack,
      "dark-ai-booking-pack.md", "text/markdown",
      "Prepared your booking request, call script and calendar invite below — NOT booked yet. Confirm with the provider (or connected booking API with your approval) before relying on it.");
  }
  if (/remind|to-?do|task list|day plan|daily tasks/.test(q)) {
    $("assistantTaskTitle").value = text.replace(/remind me( to)?\s*/i, "").slice(0, 90) || "Task";
    const tasks = assistantTasks();
    tasks.unshift({ title: $("assistantTaskTitle").value, when: "", priority: "Medium", remindMins: 60, done: false });
    saveAssistantTasks(tasks); renderAssistantTasks();
    await addAssistantAnimated("Added to your Personal Assistant to-do list below with a 60-minute reminder note. Connected calendar reminders need Google/Outlook OAuth in the backend.");
    return true;
  }
  if (/draft|write (an? )?(email|message|whatsapp)/.test(q)) {
    $("assistantDraftPurpose").value = text.slice(0, 90);
    if (/whatsapp/.test(q)) $("assistantDraftChannel").value = "WhatsApp";
    buildAssistantDraft();
    return studioArtifact("✉️ Draft", lastAssistantDraft, "dark-ai-draft.md", "text/markdown",
      "Draft ready below — review and approve before sending. Nothing has been sent.");
  }
  if (/cheapest|best deal|flight|hotel|shopping|buy/.test(q) && /find|search|book|cheapest|best|deal|flight|hotel|buy|price/.test(q)) {
    if (/hotel|stay|room/.test(q)) $("dealsCategory").value = "hotel";
    else if (/buy|shopping|phone|laptop|product|price of/.test(q) && !/flight|hotel/.test(q)) $("dealsCategory").value = "shopping";
    else $("dealsCategory").value = "flight";
    const route = text.match(/from\s+(.+?)\s+to\s+(.+)/i) || text.match(/(.+?)\s+to\s+(.+)/i);
    if (route && $("dealsCategory").value === "flight") {
      $("dealsFrom").value = route[1].replace(/.*flight\s*/i, "").trim().slice(0, 40);
      $("dealsTo").value = route[2].trim().slice(0, 40);
      $("dealsQuery").value = $("dealsFrom").value + " to " + $("dealsTo").value;
    } else {
      $("dealsQuery").value = text.replace(/find|search|cheapest|best deal|for/gi, "").trim().slice(0, 70) || $("dealsQuery").value;
      if ($("dealsCategory").value === "hotel") $("dealsTo").value = $("dealsQuery").value;
    }
    buildDeals();
    return studioArtifact("🏷️ Deals Finder — " + $("dealsQuery").value, lastDealsPack,
      "dark-ai-deals-pack.md", "text/markdown",
      "Built cheapest-first search links + total-cost comparison below. Live prices/availability need a live check at booking time — compare taxes, fees, baggage and cancellation, not just base price.");
  }
  if (/trip|itinerary|travel|holiday|vacation/.test(q) && /plan|trip|itinerary|travel/.test(q)) {
    const dest = text.match(/(?:trip|travel|holiday|vacation)(?: to)?\s+([A-Za-z ]+?)(?: for| in|$)/i);
    if (dest) $("travelDestination").value = dest[1].trim().slice(0, 40);
    const days = text.match(/(\d+)\s*days?/i);
    if (days) $("travelDays").value = days[1];
    buildTravel();
    return studioArtifact("✈️ Itinerary — " + $("travelDestination").value, lastItinerary,
      slugify($("travelDestination").value, "trip") + "-itinerary.md", "text/markdown",
      "Built your day-by-day itinerary + budget split below. Verify live flight/hotel totals in Deals Finder before booking.");
  }
  if (/code|program|script|function|debug|convert/.test(q) && /write|create|generate|make|debug|explain|convert|code/.test(q)) {
    const lang = CODE_LANGUAGES.find(([n]) => q.includes(n.toLowerCase().split("/")[0].toLowerCase()));
    if (lang) $("codeLanguage").value = lang[0];
    if (/debug/.test(q)) $("codeAction").value = "debug";
    else if (/explain/.test(q)) $("codeAction").value = "explain";
    else if (/convert/.test(q)) $("codeAction").value = "convert";
    else if (/test/.test(q)) $("codeAction").value = "test";
    $("codeTask").value = text.slice(0, 200);
    buildCodeStudio();
    return studioArtifact("💻 Code — " + $("codeLanguage").value, lastCode, lastCodeFile, "text/plain",
      "Generated " + $("codeLanguage").value + " code in Code Studio below" + (isPaid() ? " — download " + lastCodeFile + ", or Ask Astra/Sonnet/local BYOK for a full AI answer." : " (Demo watermarked preview; file download + live Astra/Sonnet are Paid)."));
  }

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


/* ---------- One-Stop Studios: Code / Report / Presentation / Image / Video / Integrations / Exam ----------
   Pricing locks: Demo ($10/1 day/no refund) = watermarked in-app previews only,
   no downloads, no live flagship/image/video APIs. Paid ($100/month) = full
   generators + downloads; AI APIs via BYOK/backend, provider costs separate.
   Honesty: image/video generation needs a provider API or local tools
   (ffmpeg/Stable Diffusion); integrations need user API keys/OAuth/webhooks;
   exam camera proctoring needs consent + backend and is not cheat-proof. */
const STUDIO_WATERMARK = "\n\n— DARK AI Demo preview (watermarked, in-app only). Paid $100/month unlocks the full file/download. Demo $10/1 day/no refund.";
function studioLocked(feature, previewEl, statusEl) {
  const m = lockedAccessMsg(feature);
  if (previewEl) previewEl.textContent = m;
  if (statusEl) statusEl.textContent = m;
  return "";
}
function studioGate(feature, previewEl, statusEl) {
  if (isPaid() || demoActive()) return true;
  studioLocked(feature, previewEl, statusEl);
  return false;
}
function downloadBlob(name, blob) {
  if (!isPaid()) { showLock("Downloads", $("chatStatus")); return false; }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  return true;
}
const slugify = (s, fallback) => (String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || fallback || "dark-ai");
const linesOf = (s) => String(s || "").split(/\n+/).map((x) => x.trim()).filter(Boolean);
function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/* ----- 1. Code Studio ----- */
const CODE_LANGUAGES = [
  ["Python", "main.py", "python"], ["Java", "Main.java", "java"], ["JavaScript", "main.js", "javascript"],
  ["TypeScript", "main.ts", "typescript"], ["C", "main.c", "c"], ["C++", "main.cpp", "cpp"],
  ["C#", "Program.cs", "csharp"], ["Go", "main.go", "go"], ["Rust", "main.rs", "rust"],
  ["PHP", "index.php", "php"], ["Ruby", "main.rb", "ruby"], ["Kotlin", "Main.kt", "kotlin"],
  ["Swift", "main.swift", "swift"], ["Dart/Flutter", "main.dart", "dart"], ["SQL", "query.sql", "sql"],
  ["HTML/CSS", "index.html", "html"], ["Groovy/Katalon", "TestCase.groovy", "groovy"],
  ["Selenium", "LoginTest.java", "java"], ["Shell/PowerShell", "script.sh", "shell"],
  ["R", "analysis.R", "r"], ["MATLAB", "main.m", "matlab"], ["Solidity", "Contract.sol", "solidity"]
];
const CODE_TEMPLATES = {
  "Python": "def solve(task_input):\n    \"\"\"TODO: implement — TASK\"\"\"\n    return task_input\n\nif __name__ == \"__main__\":\n    print(solve(\"example\"))\n    assert solve(\"example\") == \"example\"\n",
  "Java": "public class Main {\n    // TASK\n    public static void main(String[] args) {\n        System.out.println(solve(\"example\"));\n    }\n    static String solve(String input) { return input; }\n}\n",
  "JavaScript": "// TASK\nfunction solve(input) {\n  return input;\n}\nconsole.log(solve(\"example\"));\nconsole.assert(solve(\"example\") === \"example\");\n",
  "TypeScript": "// TASK\nfunction solve(input: string): string {\n  return input;\n}\nconsole.log(solve(\"example\"));\n",
  "C": "#include <stdio.h>\n/* TASK */\nint main(void) {\n    printf(\"example\\n\");\n    return 0;\n}\n",
  "C++": "#include <iostream>\n#include <string>\n// TASK\nstd::string solve(const std::string& input) { return input; }\nint main() { std::cout << solve(\"example\") << '\\n'; }\n",
  "C#": "using System;\n// TASK\nclass Program {\n    static string Solve(string input) => input;\n    static void Main() => Console.WriteLine(Solve(\"example\"));\n}\n",
  "Go": "package main\n\nimport \"fmt\"\n\n// TASK\nfunc solve(input string) string { return input }\nfunc main() { fmt.Println(solve(\"example\")) }\n",
  "Rust": "// TASK\nfn solve(input: &str) -> &str { input }\nfn main() { println!(\"{}\", solve(\"example\")); }\n",
  "PHP": "<?php\n// TASK\nfunction solve(string $input): string { return $input; }\necho solve(\"example\") . PHP_EOL;\n",
  "Ruby": "# TASK\ndef solve(input)\n  input\nend\nputs solve(\"example\")\n",
  "Kotlin": "// TASK\nfun solve(input: String): String = input\nfun main() { println(solve(\"example\")) }\n",
  "Swift": "// TASK\nfunc solve(_ input: String) -> String { input }\nprint(solve(\"example\"))\n",
  "Dart/Flutter": "import 'package:flutter/material.dart';\n// TASK\nvoid main() => runApp(const MaterialApp(home: Scaffold(body: Center(child: Text('DARK AI')))));\n",
  "SQL": "-- TASK\nSELECT *\nFROM your_table\nWHERE created_at >= CURRENT_DATE - INTERVAL '30 days'\nORDER BY created_at DESC\nLIMIT 100;\n",
  "HTML/CSS": "<!DOCTYPE html>\n<html lang=\"en\"><head><meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<title>TASK</title><style>body{font-family:system-ui;margin:2rem}</style></head>\n<body><h1>Hello from DARK AI</h1><p>TASK</p></body></html>\n",
  "Groovy/Katalon": "// Katalon Studio (Groovy) — TASK\n// Jira/Xray note: with only Jira email + API token, use Jira REST issue links;\n// Xray Test Plan/Test Execution tables normally need Xray API auth.\nimport com.kms.katalon.core.webui.keyword.WebUiBuiltInKeywords as WebUI\nWebUI.openBrowser('')\nWebUI.navigateToUrl('https://example.com')\nWebUI.closeBrowser()\n",
  "Selenium": "import org.openqa.selenium.*;\nimport org.openqa.selenium.chrome.ChromeDriver;\nimport org.openqa.selenium.support.ui.*;\nimport java.time.Duration;\n// TASK — explicit waits, page objects, never Thread.sleep\npublic class LoginTest {\n    public static void main(String[] args) {\n        WebDriver driver = new ChromeDriver();\n        try {\n            driver.get(\"https://example.com/login\");\n            new WebDriverWait(driver, Duration.ofSeconds(10))\n                .until(ExpectedConditions.visibilityOfElementLocated(By.id(\"email\")));\n        } finally { driver.quit(); }\n    }\n}\n",
  "Shell/PowerShell": "#!/usr/bin/env bash\nset -euo pipefail\n# TASK (PowerShell: $ErrorActionPreference = 'Stop')\necho \"example\"\n",
  "R": "# TASK\nsolve <- function(input) input\nprint(solve(\"example\"))\n",
  "MATLAB": "% TASK\nfunction out = solve(input)\n    out = input;\nend\ndisp(solve(\"example\"));\n",
  "Solidity": "// SPDX-License-Identifier: MIT\npragma solidity ^0.8.24;\n/// @notice TASK\ncontract DarkAIExample {\n    string public message = \"example\";\n    function setMessage(string calldata next) external { message = next; }\n}\n"
};
let lastCode = "", lastCodeFile = "main.py", lastCodePrompt = "";
function codeLanguageEntry(name) { return CODE_LANGUAGES.find((l) => l[0] === name) || CODE_LANGUAGES[0]; }
function buildCodeStudio() {
  if (!studioGate("Code Studio", $("codeStudioPreview"), $("codeStudioStatus"))) { lastCode = ""; return ""; }
  const lang = $("codeLanguage").value, action = $("codeAction").value;
  const task = $("codeTask").value.trim() || "Write a small, well-tested program";
  const existing = $("codeExisting").value.trim();
  const target = $("codeTargetLanguage").value;
  const [name, file] = codeLanguageEntry(lang);
  lastCodeFile = file;
  const template = (CODE_TEMPLATES[name] || CODE_TEMPLATES.Python).replace(/TASK/g, task.replace(/\n/g, " "));
  let body;
  if (action === "explain") body = "# Explain (" + name + ")\nTask: " + task + "\n\nCode under review:\n" + (existing || template) +
    "\n\nWalkthrough: 1) Entry point and inputs. 2) Core logic step by step. 3) Outputs/side effects. 4) Edge cases + how to test.\nAsk Paid BYOK (Astra/Sonnet/local) for a line-by-line explanation.";
  else if (action === "debug") body = "# Debug plan (" + name + ")\nTask/error: " + task + "\n\n" + (existing || template) +
    "\n\nChecklist: reproduce first → read the first stack frame in your code → check null/empty/boundary inputs → add logging at the failing branch → minimal fix → regression test for this exact case.";
  else if (action === "convert") body = "# Convert " + name + " → " + target + "\nTask: " + task + "\n\nSource:\n" + (existing || template) +
    "\n\n" + target + " starter:\n" + (CODE_TEMPLATES[target] || "").replace(/TASK/g, task.replace(/\n/g, " ")) +
    "\nConversion notes: map types/collections, error handling and async model first; keep behaviour identical, then add the same tests in " + target + ".";
  else if (action === "test") body = "# Tests (" + name + ")\nTask: " + task + "\n\n" + template +
    "\nTest cases: happy path, empty input, boundary values, invalid input/error path, and one regression case. Assert exact outputs, not just \"no crash\".";
  else body = template;
  lastCode = body;
  lastCodePrompt = "You are a senior " + name + " engineer. Action: " + action +
    (action === "convert" ? " to " + target : "") + ". Task: " + task +
    (existing ? "\nExisting code/error:\n" + existing : "") +
    "\nReturn complete working code with brief explanation and tests. Never include secrets.";
  $("codeStudioPreview").textContent = isPaid() ? body
    : body.slice(0, 900) + "\n… [Demo preview truncated]" + STUDIO_WATERMARK;
  $("codeStudioStatus").textContent = isPaid()
    ? "Code Studio ready: " + name + " · " + action + " · download " + file + " (Paid). Full AI answer: Ask Astra/Sonnet/local (BYOK)."
    : "Demo preview (watermarked). Paid $100/month unlocks the full code file download + live Astra/Sonnet/local BYOK.";
  return body;
}

/* ----- 2. Report generator ----- */
let lastStudioReportMd = "", lastStudioReportHtml = "";
function buildReportStudio() {
  if (!studioGate("Report Generator", $("reportStudioPreview"), $("reportStudioStatus"))) return "";
  const title = $("reportTitle").value.trim() || "DARK AI Report";
  const audience = $("reportAudience").value.trim() || "General audience";
  const sections = linesOf($("reportSections").value);
  const notes = linesOf($("reportNotes").value);
  const secs = sections.length ? sections : ["Overview", "Key findings", "Recommendations"];
  const date = new Date().toISOString().slice(0, 10);
  let md = "# " + title + "\n\n- Audience: " + audience + "\n- Date: " + date + "\n- Prepared with DARK AI\n\n" +
    "## Executive summary\n\n" + (notes[0] || "Summary of the key points for " + audience + ".") +
    " This report covers " + secs.join(", ").toLowerCase() + " and ends with clear recommendations.\n\n";
  secs.forEach((s, i) => {
    md += "## " + s + "\n\n" + (notes[i] || notes[notes.length - 1] || "Add evidence, numbers and examples for " + s + ".") +
      "\n\n- Key point for " + audience + "\n- Evidence / metric to verify\n- Owner + next action\n\n";
  });
  md += "## Findings table\n\n| Area | Finding | Impact | Next step |\n|---|---|---|---|\n" +
    secs.map((s) => "| " + s + " | " + (notes[0] || "See notes") + " | Medium | Review with " + audience + " |").join("\n") +
    "\n\n## Recommendations\n\n1. Act on the highest-impact finding first.\n2. Assign an owner and date to every next step.\n3. Re-measure in 30 days and update this report.\n";
  lastStudioReportMd = md;
  lastStudioReportHtml = "<!DOCTYPE html><html lang=\"en\"><head><meta charset=\"utf-8\"><title>" + esc(title) +
    "</title><style>body{font-family:system-ui,sans-serif;max-width:860px;margin:2rem auto;padding:0 1rem;line-height:1.6;color:#141414}table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:.4rem .6rem}</style></head><body>" +
    md.split(/\n/).map((l) => l.startsWith("# ") ? "<h1>" + esc(l.slice(2)) + "</h1>"
      : l.startsWith("## ") ? "<h2>" + esc(l.slice(3)) + "</h2>"
      : l.startsWith("- ") ? "<p>• " + esc(l.slice(2)) + "</p>"
      : l.startsWith("|") ? "<p><code>" + esc(l) + "</code></p>"
      : l.trim() ? "<p>" + esc(l) + "</p>" : "").join("\n") + "</body></html>";
  $("reportStudioPreview").textContent = isPaid() ? md : md.slice(0, 1100) + "\n… [Demo preview truncated]" + STUDIO_WATERMARK;
  $("reportStudioStatus").textContent = isPaid() ? "Report ready — download .md or .html (Paid)."
    : "Demo watermarked preview. Paid $100/month unlocks .md/.html downloads.";
  return md;
}

/* ----- 3. Presentation generator ----- */
let lastDeckHtml = "", lastDeckOutline = "";
function buildPresentation() {
  if (!studioGate("Presentation Generator", $("presentationPreview"), $("presentationStatus"))) return "";
  const topic = $("presentationTopic").value.trim() || "DARK AI Presentation";
  const count = Math.min(20, Math.max(3, Number($("presentationSlides").value) || 8));
  const audience = $("presentationAudience").value.trim() || "General audience";
  const points = linesOf($("presentationNotes").value.replace(/,/g, "\n"));
  const flow = ["Why this matters", "The problem", "Key idea", "How it works", "Example", "Benefits", "Plan / roadmap", "Risks + answers", "Call to action"];
  const slides = [{ title: topic, bullets: ["For " + audience, "Presented with DARK AI"], notes: "Welcome everyone; state the one outcome of this talk." }];
  for (let i = 1; i < count - 1; i++) {
    const t = flow[(i - 1) % flow.length];
    slides.push({ title: t, bullets: [points[(i - 1) % Math.max(1, points.length)] || t + " — main point for " + audience,
      "Evidence / example", "What " + audience + " should do next"], notes: "Speaker notes: explain " + t.toLowerCase() + " in 60 seconds, then give one real example." });
  }
  slides.push({ title: "Thank you — Questions?", bullets: ["Summary: " + topic, "Next step: start today"], notes: "Invite questions; repeat the call to action." });
  lastDeckOutline = "# " + topic + "\nAudience: " + audience + "\n\n" +
    slides.map((s, i) => "## Slide " + (i + 1) + ": " + s.title + "\n" +
      s.bullets.map((b) => "- " + b).join("\n") + "\n\n> Speaker notes: " + s.notes).join("\n\n") +
    "\n\nPPTX note: import this outline / the HTML deck into PowerPoint or Google Slides for a native .pptx.\n";
  const slideHtml = slides.map((s, i) => "<section class=\"slide" + (i === 0 ? " active" : "") + "\"><p class=\"n\">" +
    (i + 1) + " / " + slides.length + "</p><h2>" + esc(s.title) + "</h2><ul>" +
    s.bullets.map((b) => "<li>" + esc(b) + "</li>").join("") + "</ul><aside>" + esc(s.notes) + "</aside></section>").join("\n");
  lastDeckHtml = "<!DOCTYPE html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>" +
    esc(topic) + "</title><style>body{margin:0;font-family:system-ui;background:#05070d;color:#e8ecf8}.slide{display:none;min-height:100vh;padding:8vh 10vw;box-sizing:border-box}.slide.active{display:block}h2{font-size:clamp(2rem,6vw,4rem);color:#22d3ee}li{font-size:clamp(1.1rem,3vw,1.7rem);margin:.6em 0}aside{color:#b3c0de;border-top:1px solid #24305c;margin-top:2rem;padding-top:1rem}.n{color:#a78bfa}</style></head><body>" +
    slideHtml + "<script>let i=0;const s=[...document.querySelectorAll('.slide')];addEventListener('keydown',e=>{if(e.key==='ArrowRight'||e.key===' ')i=Math.min(s.length-1,i+1);if(e.key==='ArrowLeft')i=Math.max(0,i-1);s.forEach((x,j)=>x.classList.toggle('active',j===i))});<\/script></body></html>";
  const previewSlides = isPaid() ? slides : slides.slice(0, 3);
  $("presentationPreview").textContent = (isPaid() ? lastDeckOutline
    : "# " + topic + " (Demo: first " + previewSlides.length + " of " + slides.length + " slides)\n\n" +
      previewSlides.map((s, i) => "## Slide " + (i + 1) + ": " + s.title + "\n" + s.bullets.map((b) => "- " + b).join("\n")).join("\n\n") +
      STUDIO_WATERMARK);
  $("presentationFrame").srcdoc = isPaid() ? lastDeckHtml
    : lastDeckHtml.replace("</body>", "<div style='position:fixed;bottom:12px;right:12px;background:#000a;color:#fff;padding:6px 12px;border-radius:999px;font:14px sans-serif'>DARK AI Demo preview — Paid unlocks full deck</div></body>");
  $("presentationStatus").textContent = isPaid()
    ? slides.length + " slides ready — arrow keys navigate the HTML deck; download deck/outline (Paid). Native PPTX: import into PowerPoint/Google Slides."
    : "Demo preview: first slides watermarked. Paid $100/month unlocks the full HTML deck + outline downloads.";
  return lastDeckOutline;
}

/* ----- 4. Image Studio ----- */
let lastImagePrompt = "", imageSource = null, imageSourceName = "";
function buildImagePrompt() {
  if (!studioGate("Image Studio", $("imagePromptPreview"), $("imageStudioStatus"))) return "";
  const subject = $("imageSubject").value.trim() || "A striking DARK AI visual";
  lastImagePrompt = subject + ". Style: " + $("imageStyle").value + ". " + $("imageDetails").value.trim() +
    " Composition: clear focal point, balanced lighting, high detail, no watermark, no distorted text.";
  $("imagePromptPreview").textContent = (isPaid() ? lastImagePrompt : lastImagePrompt + STUDIO_WATERMARK) +
    "\n\nAI generation/editing needs a provider API or local Stable Diffusion. Paid BYOK below; Demo has no live image API.";
  $("imageStudioStatus").textContent = isPaid() ? "Prompt ready. Generate/edit via OpenAI Images BYOK (provider bills you; backend preferred) or use the local editor."
    : "Demo prompt preview only — no live image API and no PNG download. Paid $100/month unlocks BYOK generation/edit + PNG download.";
  return lastImagePrompt;
}
function drawImageEditor() {
  const canvas = $("imageCanvas"); if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const crop = $("imageCrop").value, rotate = Number($("imageRotate").value) || 0;
  const filterName = $("imageFilter").value;
  const bright = Number($("imageBrightness").value) || 100, contrast = Number($("imageContrast").value) || 100;
  $("imageBrightnessVal").textContent = bright + "%"; $("imageContrastVal").textContent = contrast + "%";
  let w = imageSource ? imageSource.naturalWidth : 960, h = imageSource ? imageSource.naturalHeight : 600;
  const scale = Math.min(1, 1280 / Math.max(w, h)); w = Math.round(w * scale); h = Math.round(h * scale);
  let cw = w, ch = h;
  if (crop === "square") { cw = ch = Math.min(w, h); }
  if (crop === "wide") { cw = w; ch = Math.min(h, Math.round(w * 9 / 16)); }
  if (crop === "photo") { cw = w; ch = Math.min(h, Math.round(w * 3 / 4)); }
  const swap = rotate === 90 || rotate === 270;
  canvas.width = swap ? ch : cw; canvas.height = swap ? cw : ch;
  ctx.save();
  ctx.filter = "brightness(" + bright + "%) contrast(" + contrast + "%)" +
    (filterName === "grayscale" ? " grayscale(100%)" : filterName === "sepia" ? " sepia(80%)" : filterName === "vivid" ? " saturate(160%)" : "");
  ctx.translate(canvas.width / 2, canvas.height / 2); ctx.rotate(rotate * Math.PI / 180);
  if (imageSource) {
    const sx = (imageSource.naturalWidth - imageSource.naturalWidth * cw / w) / 2;
    const sy = (imageSource.naturalHeight - imageSource.naturalHeight * ch / h) / 2;
    ctx.drawImage(imageSource, sx, sy, imageSource.naturalWidth * cw / w, imageSource.naturalHeight * ch / h, -cw / 2, -ch / 2, cw, ch);
  } else {
    const g = ctx.createLinearGradient(-cw / 2, -ch / 2, cw / 2, ch / 2);
    g.addColorStop(0, "#120826"); g.addColorStop(1, "#07304a");
    ctx.fillStyle = g; ctx.fillRect(-cw / 2, -ch / 2, cw, ch);
    ctx.fillStyle = "#22d3ee"; ctx.font = "bold " + Math.max(28, cw / 14) + "px system-ui"; ctx.textAlign = "center";
    ctx.fillText("DARK AI Image Studio", 0, 0);
    ctx.fillStyle = "#e8ecf8"; ctx.font = Math.max(16, cw / 34) + "px system-ui";
    ctx.fillText("Upload an image to edit it locally", 0, Math.max(34, cw / 16));
  }
  ctx.restore();
  const overlay = $("imageOverlayText").value.trim();
  if (overlay) {
    ctx.fillStyle = "rgba(0,0,0,.55)"; ctx.fillRect(0, canvas.height - 64, canvas.width, 64);
    ctx.fillStyle = "#fff"; ctx.font = "bold 30px system-ui"; ctx.textAlign = "center";
    ctx.fillText(overlay, canvas.width / 2, canvas.height - 22);
  }
  if (!isPaid()) {
    ctx.fillStyle = "rgba(0,0,0,.65)"; ctx.fillRect(canvas.width - 330, 12, 318, 34);
    ctx.fillStyle = "#fde68a"; ctx.font = "15px system-ui"; ctx.textAlign = "center";
    ctx.fillText("DARK AI Demo preview — Paid for PNG", canvas.width - 171, 34);
  }
}
async function imageApiCall(edit) {
  if (!requirePaid("AI image " + (edit ? "edit" : "generation") + " (BYOK/backend)", $("imageStudioStatus"))) return;
  const key = $("apiKey").value.trim();
  if (!key) { $("imageStudioStatus").textContent = "Add your OpenAI API key in Model Router first (Paid BYOK). Backend/desktop is preferred — browser-direct exposes the key in this browser and may hit CORS."; return; }
  if (edit && !$("imageUpload").files[0]) { $("imageStudioStatus").textContent = "Upload an image first, then Edit via API."; return; }
  buildImagePrompt();
  $("imageStudioStatus").textContent = "Calling OpenAI Images API with your key (provider bills you)…";
  try {
    let res;
    if (edit) {
      const form = new FormData();
      form.append("model", $("imageModel").value.trim() || "gpt-image-1");
      form.append("image", $("imageUpload").files[0]);
      form.append("prompt", lastImagePrompt);
      form.append("size", $("imageAspect").value);
      res = await fetch("https://api.openai.com/v1/images/edits", { method: "POST", headers: { "Authorization": "Bearer " + key }, body: form });
    } else {
      res = await fetch("https://api.openai.com/v1/images/generations", {
        method: "POST", headers: { "Content-Type": "application/json", "Authorization": "Bearer " + key },
        body: JSON.stringify({ model: $("imageModel").value.trim() || "gpt-image-1", prompt: lastImagePrompt, size: $("imageAspect").value })
      });
    }
    if (!res.ok) throw new Error("Images API error " + res.status + ": " + (await res.text()).slice(0, 300));
    const data = await res.json();
    const item = data && data.data && data.data[0];
    const src = item && (item.url || (item.b64_json ? "data:image/png;base64," + item.b64_json : ""));
    if (!src) throw new Error("Images API returned no image.");
    const img = document.createElement("img");
    img.src = src; img.alt = "AI generated image"; img.className = "generated-image";
    $("imageResultWrap").innerHTML = ""; $("imageResultWrap").appendChild(img);
    const a = document.createElement("a"); a.href = src; a.download = "dark-ai-image.png"; a.className = "btn primary"; a.textContent = "⬇ Download generated image (Paid)";
    $("imageResultWrap").appendChild(a);
    $("imageStudioStatus").textContent = "Image ready (Paid BYOK — provider usage billed to your key).";
  } catch (err) {
    $("imageStudioStatus").textContent = "Image API failed: " + err.message + " Check key/billing/model access, or use backend/local Stable Diffusion. Local editor still works.";
  }
}

/* ----- 5. Video Studio ----- */
let lastStoryboard = "", lastSrt = "", lastFfmpeg = "";
const srtTime = (sec) => {
  const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = Math.floor(sec % 60);
  return [h, m, s].map((x) => String(x).padStart(2, "0")).join(",").replace(/,/g, ":") + ",000";
};
function buildVideoStudio() {
  if (!studioGate("Video Studio", $("videoStudioPreview"), $("videoStudioStatus"))) return "";
  const topic = $("videoTopic").value.trim() || "DARK AI video";
  const duration = Math.min(600, Math.max(5, Number($("videoDuration").value) || 60));
  const style = $("videoStyle").value, provider = $("videoProvider").value;
  const scenes = linesOf($("videoScript").value);
  const lines = scenes.length ? scenes : ["Hook: " + topic, "Show the benefit", "Call to action"];
  const per = duration / lines.length;
  lastSrt = lines.map((l, i) => (i + 1) + "\n" + srtTime(i * per) + " --> " + srtTime((i + 1) * per) + "\n" + l + "\n").join("\n");
  const input = $("videoInputFile").value.trim() || "input.mp4";
  const op = $("videoFfmpegOp").value;
  const start = Number($("videoTrimStart").value) || 0, end = Math.max(start + 1, Number($("videoTrimEnd").value) || 30);
  lastFfmpeg = op === "merge"
    ? "# Put clip names in list.txt, one per line: file 'clip1.mp4'\nffmpeg -f concat -safe 0 -i list.txt -c copy merged.mp4\n"
    : op === "captions"
      ? "ffmpeg -i " + input + " -vf \"subtitles=captions.srt\" -c:a copy captioned.mp4\n"
      : op === "resize"
        ? "ffmpeg -i " + input + " -vf \"scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2\" -c:a copy vertical.mp4\n"
        : "ffmpeg -ss " + start + " -to " + end + " -i " + input + " -c copy trimmed.mp4\n";
  lastStoryboard = "# " + topic + " — storyboard\n\n- Style: " + style + "\n- Duration: " + duration + "s\n- AI video provider: " + provider +
    " (needs your API key/OAuth + provider billing, or local ffmpeg/Stable Diffusion; this page does not render video)\n\n" +
    "| Scene | Time | Visual / shot | Voiceover / on-screen text | Camera |\n|---|---|---|---|---|\n" +
    lines.map((l, i) => "| " + (i + 1) + " | " + Math.round(i * per) + "–" + Math.round((i + 1) * per) + "s | " +
      (i === 0 ? "Hook visual for " + topic : "Supporting visual / screen demo") + " | " + l + " | " +
      (i === 0 ? "Fast push-in" : "Steady / slow pan") + " |").join("\n") +
    "\n\n## Captions (SRT)\n\n```srt\n" + lastSrt + "```\n\n## ffmpeg\n\n```bash\n" + lastFfmpeg + "```\n";
  $("videoStudioPreview").textContent = isPaid() ? lastStoryboard : lastStoryboard.slice(0, 1300) + "\n… [Demo preview truncated]" + STUDIO_WATERMARK;
  $("videoStudioStatus").textContent = isPaid()
    ? "Storyboard, SRT and ffmpeg script ready to download (Paid). AI rendering: " + provider + "."
    : "Demo watermarked preview. Paid $100/month unlocks storyboard/SRT/ffmpeg downloads; AI video APIs are Paid BYOK/backend only.";
  return lastStoryboard;
}

/* ----- 6. Integrations Hub ----- */
const INTEGRATIONS = [
  ["REST API", "Any HTTP service with docs + your API key"], ["Webhooks", "Receive/send signed events"],
  ["n8n", "Self-hosted/cloud automation workflows"], ["Zapier / Make", "No-code automation connectors"],
  ["GitHub", "Repos, issues, PRs (OAuth/PAT scopes)"], ["Google Sheets", "Rows as a simple database (OAuth)"],
  ["Google Docs / Drive", "Documents + files (OAuth)"], ["Slack", "Messages + alerts (bot token/OAuth)"],
  ["Discord", "Bot/webhook messages"], ["Telegram", "Bot API messages"],
  ["WhatsApp Business", "Official WhatsApp Business Platform only"], ["Email (SMTP/IMAP)", "Send/read with app passwords/OAuth"],
  ["SQL Databases", "Postgres/MySQL/SQLite via backend"], ["PayPal / Razorpay / Paddle", "Payments + webhooks (merchant account)"],
  ["CRM (HubSpot/Salesforce/Zoho)", "Leads + deals (OAuth/API key)"], ["Custom MCP Server", "Your own tools for AI agents"]
];
let lastIntegrationJson = "", lastIntegrationEnv = "";
function buildIntegration() {
  if (!studioGate("Integrations Hub", $("integrationPreview"), $("integrationStatus"))) return "";
  const service = $("integrationService").value, auth = $("integrationAuth").value;
  const useCase = $("integrationUseCase").value.trim() || "Automate a workflow";
  const envName = slugify(service, "service").toUpperCase().replace(/-/g, "_");
  const authField = auth === "oauth" ? { clientIdEnv: envName + "_CLIENT_ID", clientSecretEnv: envName + "_CLIENT_SECRET", redirectUri: "https://your-backend.example.com/oauth/callback", scopes: ["least-privilege-scope-only"] }
    : auth === "webhook-secret" ? { webhookSecretEnv: envName + "_WEBHOOK_SECRET", signatureHeader: "X-Signature", verifyBeforeProcessing: true }
    : { apiKeyEnv: envName + "_API_KEY", header: "Authorization: Bearer <from secret manager>" };
  const config = { name: "DARK AI × " + service, service, useCase, authType: auth, auth: authField,
    endpoint: "https://api.example.com/v1", trigger: "webhook-or-schedule", action: useCase,
    testPlan: ["Create a sandbox/test account or test mode key", "Store secrets in backend/n8n/secret manager — never in browser code or chat",
      "Send one test event/request and check status + logs", "Verify webhook signature / OAuth scope before going live",
      "Add retry + error alert (Slack/email) and rate-limit handling"],
    security: ["Least-privilege scopes only", "Rotate keys if exposed", "Follow the service's terms, privacy and consent rules",
      "Integration needs your account access/permissions — DARK AI cannot bypass logins, paywalls or platform rules"] };
  lastIntegrationJson = JSON.stringify(config, null, 2);
  lastIntegrationEnv = "# " + service + " — fill in your backend/n8n secret manager, never commit real values\n" +
    (auth === "oauth" ? envName + "_CLIENT_ID=\n" + envName + "_CLIENT_SECRET=\n" + envName + "_REDIRECT_URI=https://your-backend.example.com/oauth/callback\n"
      : auth === "webhook-secret" ? envName + "_WEBHOOK_SECRET=\n" : envName + "_API_KEY=\n") +
    envName + "_BASE_URL=https://api.example.com/v1\n";
  $("integrationPreview").textContent = isPaid() ? lastIntegrationJson + "\n\n" + lastIntegrationEnv
    : lastIntegrationJson.slice(0, 1000) + "\n… [Demo preview truncated]" + STUDIO_WATERMARK;
  $("integrationStatus").textContent = isPaid()
    ? "Config + .env template ready (Paid download). Test in sandbox first; keep secrets server-side."
    : "Demo preview only. Paid $100/month unlocks config/.env downloads. Integrations need your API key/OAuth/webhook access.";
  return lastIntegrationJson;
}

/* ----- 7. Exam Center ----- */
let examQuestions = [], examMeta = null, examTimerId = null, examEndsAt = 0, examTabSwitches = 0, examStarted = false, examResults = "";
function buildExam() {
  if (!studioGate("Exam Center", $("examPreview"), $("examStatus"))) { examQuestions = []; return []; }
  const subject = $("examSubject").value.trim() || "General Knowledge";
  const level = $("examLevel").value, type = $("examType").value;
  let count = Math.min(50, Math.max(1, Number($("examCount").value) || 10));
  const demoCapped = !isPaid() && count > 5;
  if (demoCapped) count = 5;
  const concepts = linesOf($("examNotes").value);
  const pool = concepts.length ? concepts : [subject + " core concept", subject + " key term", subject + " common mistake"];
  examMeta = { subject, level, type, duration: Math.min(300, Math.max(1, Number($("examDuration").value) || 15)),
    pass: Math.min(100, Math.max(1, Number($("examPass").value) || 60)), demoCapped };
  examQuestions = [];
  for (let i = 0; i < count; i++) {
    const concept = pool[i % pool.length];
    const isShort = type === "short" || (type === "mixed" && i % 3 === 2);
    if (isShort) {
      examQuestions.push({ kind: "short", question: "Explain in your own words: " + concept + " (" + subject + ", " + level + ").",
        answer: concept, explanation: "Teacher marks against: " + concept });
    } else {
      const correct = concept;
      const wrong = shuffle(pool.filter((c) => c !== concept)).slice(0, 3);
      while (wrong.length < 3) wrong.push("None of the above (" + (wrong.length + 1) + ")");
      const options = shuffle([correct, ...wrong]);
      examQuestions.push({ kind: "mcq",
        question: "Which statement is correct about " + subject + "? (" + level + ")",
        options, answerIndex: options.indexOf(correct), answer: correct,
        explanation: "Correct: " + correct });
    }
  }
  examQuestions = shuffle(examQuestions);
  examStarted = false; examTabSwitches = 0; examResults = "";
  renderExamPaper(false);
  $("examTimer").textContent = "";
  $("examPreview").textContent = (isPaid() ? examPaperText(false) : examPaperText(false) + STUDIO_WATERMARK) +
    "\n\nPaid model prompt for richer questions: \"Create " + count + " " + level + " " + type + " questions on " + subject +
    " from these notes, with answer key + explanations: " + pool.join("; ") + "\" (Astra/Sonnet BYOK, Paid only).";
  $("examStatus").textContent = examQuestions.length + " questions generated" +
    (demoCapped ? " (Demo capped at 5 in-app; Paid unlocks full exam + downloads)" : "") +
    ". Press Start exam for the timer. Anti-cheat basics: shuffle + timer + tab-switch warnings; not cheat-proof, no camera proctoring in this static page.";
  return examQuestions;
}
function examPaperText(withKey) {
  if (!examMeta) return "";
  return "# " + examMeta.subject + " Exam (" + examMeta.level + ")\nDuration: " + examMeta.duration +
    " minutes · Pass: " + examMeta.pass + "% · One attempt recommended\n\n" +
    examQuestions.map((q, i) => (i + 1) + ". " + q.question +
      (q.kind === "mcq" ? "\n" + q.options.map((o, j) => "   " + "ABCD"[j] + ". " + o).join("\n") : "\n   Answer: ____________________") +
      (withKey ? "\n   ✅ Answer: " + q.answer + "\n   " + q.explanation : "")).join("\n\n") + "\n";
}
function renderExamPaper(withKey) {
  const box = $("examPaper"); box.innerHTML = "";
  examQuestions.forEach((q, i) => {
    const div = document.createElement("div"); div.className = "exam-q";
    const p = document.createElement("p"); p.innerHTML = "<strong>" + (i + 1) + ".</strong> " + esc(q.question); div.appendChild(p);
    if (q.kind === "mcq") {
      q.options.forEach((o, j) => {
        const l = document.createElement("label"); l.className = "exam-option";
        const r = document.createElement("input"); r.type = "radio"; r.name = "examQ" + i; r.value = String(j);
        l.append(r, document.createTextNode(" " + "ABCD"[j] + ". " + o)); div.appendChild(l);
      });
    } else {
      const t = document.createElement("textarea"); t.id = "examShort" + i; t.rows = 3; t.placeholder = "Your answer"; div.appendChild(t);
    }
    if (withKey) { const k = document.createElement("p"); k.className = "hint"; k.textContent = "✅ Answer: " + q.answer + " — " + q.explanation; div.appendChild(k); }
    box.appendChild(div);
  });
}
function gradeExam(auto) {
  if (!examQuestions.length) { $("examStatus").textContent = "Generate an exam first."; return ""; }
  if (examTimerId) { clearInterval(examTimerId); examTimerId = null; }
  let mcqTotal = 0, mcqCorrect = 0;
  const rows = examQuestions.map((q, i) => {
    if (q.kind === "mcq") {
      mcqTotal++;
      const picked = document.querySelector('input[name="examQ' + i + '"]:checked');
      const ok = picked && Number(picked.value) === q.answerIndex;
      if (ok) mcqCorrect++;
      return (i + 1) + ". " + (ok ? "✅ Correct" : "❌ Wrong") + " — correct answer: " + q.answer;
    }
    const el = $("examShort" + i);
    return (i + 1) + ". 📝 Short answer (teacher marks): " + (el && el.value.trim() ? el.value.trim() : "(blank)") +
      " | Expected: " + q.answer;
  });
  const pct = mcqTotal ? Math.round(mcqCorrect / mcqTotal * 100) : 0;
  const passed = mcqTotal ? pct >= examMeta.pass : false;
  const student = $("examStudentName").value.trim() || "Student";
  examResults = "# " + examMeta.subject + " — Results\n\n- Student: " + student + "\n- MCQ score: " + mcqCorrect + "/" + mcqTotal +
    " (" + pct + "%)\n- Pass mark: " + examMeta.pass + "% → " + (mcqTotal ? (passed ? "PASS ✅" : "FAIL ❌") : "Teacher marking required") +
    "\n- Tab-switch warnings: " + examTabSwitches + (auto ? "\n- Auto-submitted: time up" : "") +
    "\n\n" + rows.join("\n") +
    "\n\n## Certificate\n\nThis certifies that " + student + " " + (passed ? "passed" : "completed") + " the " +
    examMeta.subject + " exam (" + examMeta.level + ") with " + pct + "% on " + new Date().toISOString().slice(0, 10) +
    " via DARK AI Exam Center.\n";
  $("examPreview").textContent = isPaid() ? examResults : examResults + STUDIO_WATERMARK;
  $("examStatus").textContent = "Graded: " + mcqCorrect + "/" + mcqTotal + " MCQ (" + pct + "%) — " +
    (mcqTotal ? (passed ? "PASS" : "FAIL") : "short answers need teacher marking") +
    ". Tab-switch warnings: " + examTabSwitches + "." + (isPaid() ? " Download results + certificate (Paid)." : " Demo: in-app only, downloads are Paid.");
  $("examTimer").textContent = "";
  return examResults;
}
document.addEventListener("visibilitychange", () => {
  if (examStarted && document.hidden) {
    examTabSwitches++;
    $("examStatus").textContent = "⚠ Tab-switch warning #" + examTabSwitches + " recorded. Stay on the exam tab (basic anti-cheat only — not cheat-proof).";
  }
});

/* ----- studio wiring ----- */
function refreshStudios() {
  if ($("codeStudioPreview")) buildCodeStudio();
  if ($("reportStudioPreview")) buildReportStudio();
  if ($("presentationPreview")) buildPresentation();
  if ($("imagePromptPreview")) { buildImagePrompt(); drawImageEditor(); }
  if ($("videoStudioPreview")) buildVideoStudio();
  if ($("integrationPreview")) buildIntegration();
  if ($("examPreview") && !examStarted) buildExam();
}
(function initStudios() {
  if (!$("codeLanguage")) return;
  CODE_LANGUAGES.forEach(([name]) => {
    [$("codeLanguage"), $("codeTargetLanguage")].forEach((sel) => {
      const o = document.createElement("option"); o.value = name; o.textContent = name; sel.appendChild(o);
    });
  });
  $("codeTargetLanguage").value = "JavaScript";
  INTEGRATIONS.forEach(([name, desc]) => {
    const o = document.createElement("option"); o.value = name; o.textContent = name; $("integrationService").appendChild(o);
    const card = document.createElement("button"); card.type = "button"; card.className = "studio-card";
    card.innerHTML = "<strong>" + esc(name) + "</strong><span>" + esc(desc) + "</span>";
    card.addEventListener("click", () => { $("integrationService").value = name; buildIntegration(); });
    $("integrationCatalog").appendChild(card);
  });
  $("codeStudioForm").addEventListener("submit", (e) => { e.preventDefault(); if (!gateToolUse("Code Studio preview", $("codeStudioStatus"))) return; buildCodeStudio(); });
  $("codeDownloadBtn").addEventListener("click", () => { if (!requirePaid("Code file download", $("codeStudioStatus"))) return; download(lastCodeFile, buildCodeStudio(), "text/plain"); });
  $("codeAskModelBtn").addEventListener("click", async () => {
    if (!requirePaid("Live Astra/Sonnet/local code answer (BYOK/backend)", $("codeStudioStatus"))) return;
    buildCodeStudio();
    if (!$("useByok").checked) { $("codeStudioStatus").textContent = "Tick BYOK + add your provider key in Model Router (Astra gpt-6.3-astra / Sonnet claude-sonnet-5-6 / local endpoint), then ask again. Prompt ready in preview."; return; }
    $("codeStudioStatus").textContent = "Asking your model…";
    try {
      const reply = await byokReply([{ role: "system", content: MODE_PROMPTS["Coding Agent"] }, { role: "user", content: lastCodePrompt }]);
      lastCode = reply; $("codeStudioPreview").textContent = reply;
      $("codeStudioStatus").textContent = "Model answer ready — download as " + lastCodeFile + " (Paid). Provider usage billed to your key/backend credits.";
    } catch (err) { $("codeStudioStatus").textContent = "BYOK error: " + err.message; }
  });
  $("reportStudioForm").addEventListener("submit", (e) => { e.preventDefault(); if (!gateToolUse("Report preview", $("reportStudioStatus"))) return; buildReportStudio(); });
  $("reportDownloadMdBtn").addEventListener("click", () => { if (!requirePaid("Report download", $("reportStudioStatus"))) return; buildReportStudio(); download(slugify($("reportTitle").value, "report") + ".md", lastStudioReportMd, "text/markdown"); });
  $("reportDownloadHtmlBtn").addEventListener("click", () => { if (!requirePaid("Report download", $("reportStudioStatus"))) return; buildReportStudio(); download(slugify($("reportTitle").value, "report") + ".html", lastStudioReportHtml, "text/html"); });
  $("presentationForm").addEventListener("submit", (e) => { e.preventDefault(); if (!gateToolUse("Presentation preview", $("presentationStatus"))) return; buildPresentation(); });
  $("presentationDownloadHtmlBtn").addEventListener("click", () => { if (!requirePaid("Presentation deck download", $("presentationStatus"))) return; buildPresentation(); download(slugify($("presentationTopic").value, "presentation") + ".html", lastDeckHtml, "text/html"); });
  $("presentationDownloadOutlineBtn").addEventListener("click", () => { if (!requirePaid("Presentation outline download", $("presentationStatus"))) return; buildPresentation(); download(slugify($("presentationTopic").value, "presentation") + "-outline.md", lastDeckOutline, "text/markdown"); });
  $("imagePromptForm").addEventListener("submit", (e) => { e.preventDefault(); if (!gateToolUse("Image prompt preview", $("imageStudioStatus"))) return; buildImagePrompt(); });
  $("imageGenerateBtn").addEventListener("click", () => imageApiCall(false));
  $("imageEditBtn").addEventListener("click", () => imageApiCall(true));
  $("imageUpload").addEventListener("change", () => {
    const f = $("imageUpload").files[0]; if (!f) return;
    imageSourceName = f.name;
    const img = new Image();
    img.onload = () => { imageSource = img; drawImageEditor(); $("imageStudioStatus").textContent = "Loaded " + f.name + " locally (never uploaded by DARK AI). Adjust filters/crop/text, then Apply."; };
    img.src = URL.createObjectURL(f);
  });
  ["imageCrop", "imageRotate", "imageFilter", "imageBrightness", "imageContrast", "imageOverlayText"].forEach((id) =>
    $(id).addEventListener("input", drawImageEditor));
  $("imageApplyBtn").addEventListener("click", () => { if (!gateToolUse("Image editor preview", $("imageStudioStatus"))) return; drawImageEditor(); $("imageStudioStatus").textContent = isPaid() ? "Edits applied — download PNG (Paid)." : "Demo preview applied (watermarked). PNG download is Paid $100/month."; });
  $("imageDownloadBtn").addEventListener("click", () => {
    if (!requirePaid("Edited image PNG download", $("imageStudioStatus"))) return;
    drawImageEditor();
    $("imageCanvas").toBlob((blob) => { if (blob) downloadBlob("dark-ai-edited.png", blob); }, "image/png");
  });
  $("videoStudioForm").addEventListener("submit", (e) => { e.preventDefault(); if (!gateToolUse("Video Studio preview", $("videoStudioStatus"))) return; buildVideoStudio(); });
  $("videoDownloadStoryboardBtn").addEventListener("click", () => { if (!requirePaid("Storyboard download", $("videoStudioStatus"))) return; buildVideoStudio(); download(slugify($("videoTopic").value, "video") + "-storyboard.md", lastStoryboard, "text/markdown"); });
  $("videoDownloadSrtBtn").addEventListener("click", () => { if (!requirePaid("Captions download", $("videoStudioStatus"))) return; buildVideoStudio(); download("captions.srt", lastSrt, "text/plain"); });
  $("videoDownloadFfmpegBtn").addEventListener("click", () => { if (!requirePaid("ffmpeg script download", $("videoStudioStatus"))) return; buildVideoStudio(); download("dark-ai-ffmpeg.sh", "#!/usr/bin/env bash\nset -e\n" + lastFfmpeg, "text/plain"); });
  $("integrationForm").addEventListener("submit", (e) => { e.preventDefault(); if (!gateToolUse("Integration config preview", $("integrationStatus"))) return; buildIntegration(); });
  $("integrationDownloadBtn").addEventListener("click", () => { if (!requirePaid("Integration config download", $("integrationStatus"))) return; buildIntegration(); download(slugify($("integrationService").value, "integration") + "-config.json", lastIntegrationJson, "application/json"); });
  $("integrationDownloadEnvBtn").addEventListener("click", () => { if (!requirePaid("Integration .env template download", $("integrationStatus"))) return; buildIntegration(); download(slugify($("integrationService").value, "integration") + ".env.example", lastIntegrationEnv, "text/plain"); });
  $("examCreateForm").addEventListener("submit", (e) => { e.preventDefault(); if (!gateToolUse("Exam generation", $("examStatus"))) return; buildExam(); });
  $("examStartBtn").addEventListener("click", () => {
    if (!gateToolUse("Conduct exam", $("examStatus"))) return;
    if (!examQuestions.length) buildExam();
    examStarted = true; examTabSwitches = 0;
    examEndsAt = Date.now() + examMeta.duration * 60000;
    if (examTimerId) clearInterval(examTimerId);
    const tick = () => {
      const left = Math.max(0, examEndsAt - Date.now());
      const m = Math.floor(left / 60000), s = Math.floor(left % 60000 / 1000);
      $("examTimer").textContent = "⏱ Time left: " + m + ":" + String(s).padStart(2, "0") + " · Tab-switch warnings: " + examTabSwitches;
      if (left <= 0) { examStarted = false; gradeExam(true); }
    };
    tick(); examTimerId = setInterval(tick, 1000);
    $("examStatus").textContent = "Exam started — one attempt, timer running. Tab switches are counted (basic anti-cheat, not cheat-proof).";
  });
  $("examSubmitBtn").addEventListener("click", () => { examStarted = false; gradeExam(false); });
  $("examTeacherBtn").addEventListener("click", () => {
    if (!examQuestions.length) buildExam();
    renderExamPaper(true);
    $("examPreview").textContent = isPaid() ? examPaperText(true) : examPaperText(true) + STUDIO_WATERMARK;
    $("examStatus").textContent = "Teacher answer key shown" + (isPaid() ? " — download available (Paid)." : " in-app (Demo); download is Paid.");
  });
  $("examDownloadBtn").addEventListener("click", () => { if (!requirePaid("Exam download", $("examStatus"))) return; if (!examQuestions.length) buildExam(); download(slugify(examMeta.subject, "exam") + "-exam.md", examPaperText(false), "text/markdown"); });
  $("examDownloadKeyBtn").addEventListener("click", () => { if (!requirePaid("Answer key download", $("examStatus"))) return; if (!examQuestions.length) buildExam(); download(slugify(examMeta.subject, "exam") + "-answer-key.md", examPaperText(true), "text/markdown"); });
  $("examDownloadResultsBtn").addEventListener("click", () => { if (!requirePaid("Exam results/certificate download", $("examStatus"))) return; download(slugify(examMeta ? examMeta.subject : "exam", "exam") + "-results.md", examResults || gradeExam(false), "text/markdown"); });
  refreshStudios();
})();


/* ----- 8. Personal Assistant: tasks, reminders, drafts, appointments -----
   Honest booking: never claim booked without provider confirmation. Actual
   booking/sending needs a connected service/API/OAuth in the backend or the
   user completing it; approvals before send/book/pay/delete + audit log. */
let lastAssistantDraft = "", lastAppointmentPack = "", lastAppointmentIcs = "";
const assistantTasks = () => { try { return JSON.parse(localStorage.getItem("darkai_tasks") || "[]"); } catch (e) { return []; } };
function saveAssistantTasks(tasks) { localStorage.setItem("darkai_tasks", JSON.stringify(tasks.slice(0, 100))); }
function renderAssistantTasks() {
  const box = $("assistantTodoList"); if (!box) return;
  const tasks = assistantTasks();
  box.innerHTML = tasks.length ? "" : '<span class="hint">No tasks yet — add your first day-to-day task above.</span>';
  tasks.forEach((t, i) => {
    const row = document.createElement("label"); row.className = "todo-item";
    const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = Boolean(t.done);
    cb.addEventListener("change", () => { const cur = assistantTasks(); cur[i].done = cb.checked; saveAssistantTasks(cur); renderAssistantTasks(); });
    const span = document.createElement("span");
    span.textContent = (t.done ? "✅ " : "⬜ ") + t.title + " · " + t.priority +
      (t.when ? " · " + new Date(t.when).toLocaleString() : "") +
      (t.remindMins ? " · remind " + t.remindMins + " min before" : "");
    row.append(cb, span); box.appendChild(row);
  });
}
function assistantDayPlan() {
  const tasks = assistantTasks();
  return "# DARK AI Day Plan\n\n" + (tasks.length
    ? tasks.map((t) => "- [" + (t.done ? "x" : " ") + "] " + t.title + " (" + t.priority + ")" +
        (t.when ? " — " + new Date(t.when).toLocaleString() : "") +
        (t.remindMins ? " — reminder " + t.remindMins + " min before" : "")).join("\n")
    : "- No tasks yet") +
    "\n\nAccess model: connect Google Calendar/Gmail, Outlook or WhatsApp/Telegram via OAuth/API in the DARK AI backend. " +
    "DARK AI asks approval before sending, booking, paying or deleting, and keeps an audit log. Nothing is booked/sent without confirmation.\n";
}
function buildAssistantDraft() {
  if (!studioGate("Email/message draft generator", $("assistantPreview"), $("assistantTaskStatus"))) return "";
  const channel = $("assistantDraftChannel").value, to = $("assistantDraftTo").value.trim() || "there";
  const purpose = $("assistantDraftPurpose").value.trim() || "follow up";
  const tone = $("assistantDraftTone").value;
  const greeting = tone === "Formal" ? "Dear " + to + "," : tone === "Short" ? "Hi " + to + "," : "Hello " + to + ",";
  lastAssistantDraft = (channel === "Email" ? "Subject: " + purpose + "\n\n" : "") + greeting + "\n\n" +
    "I would like to " + purpose.charAt(0).toLowerCase() + purpose.slice(1) + ". " +
    "Please let me know the available options and the next step. Thank you for your time.\n\n" +
    (tone === "Formal" ? "Kind regards" : "Thanks") + "\n[Your name]\n\n" +
    "— Draft only: review and approve before sending. Connected " + channel +
    " sending needs your OAuth/API access in the DARK AI backend; nothing has been sent.";
  $("assistantPreview").textContent = isPaid() ? lastAssistantDraft : lastAssistantDraft + STUDIO_WATERMARK;
  return lastAssistantDraft;
}
function icsEscape(s) { return String(s || "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n"); }
function icsDate(d) { return d.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z"; }
function buildAppointment() {
  if (!studioGate("Appointment booking workflow", $("assistantPreview"), $("appointmentStatus"))) return "";
  const type = $("appointmentType").value, provider = $("appointmentProvider").value.trim() || "Provider";
  const name = $("appointmentName").value.trim() || "[Your name]";
  const phone = $("appointmentPhone").value.trim() || "[Your phone]";
  const whenRaw = $("appointmentWhen").value;
  const when = whenRaw ? new Date(whenRaw) : new Date(Date.now() + 86400000);
  const alt = $("appointmentAlt").value.trim() || "flexible — please suggest options";
  const reason = $("appointmentReason").value.trim() || "appointment";
  const end = new Date(when.getTime() + 60 * 60000);
  lastAppointmentIcs = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//DARK AI//Assistant//EN\r\nBEGIN:VEVENT\r\n" +
    "UID:" + Date.now() + "@dark-ai\r\nDTSTAMP:" + icsDate(new Date()) + "\r\nDTSTART:" + icsDate(when) +
    "\r\nDTEND:" + icsDate(end) + "\r\nSUMMARY:" + icsEscape(type + " — " + provider) +
    "\r\nDESCRIPTION:" + icsEscape(reason + " for " + name + ". Confirm with provider before relying on this invite.") +
    "\r\nLOCATION:" + icsEscape(provider) + "\r\nBEGIN:VALARM\r\nTRIGGER:-PT60M\r\nACTION:DISPLAY\r\nDESCRIPTION:Appointment reminder\r\nEND:VALARM\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n";
  lastAppointmentPack = "# Appointment booking request — " + type + "\n\n" +
    "- Provider: " + provider + "\n- Name: " + name + "\n- Phone: " + phone +
    "\n- Preferred: " + when.toLocaleString() + "\n- Alternate: " + alt + "\n- Reason/service: " + reason +
    "\n\n## Booking request (email/message)\n\nHello " + provider + ", I would like to book a " + type.toLowerCase() +
    " appointment for " + reason + " on " + when.toLocaleString() + " (alternate: " + alt + "). " +
    "Name: " + name + ", phone: " + phone + ". Please confirm availability, charges and anything I should bring. Thank you.\n" +
    "\n## Call script\n\n\"Hello, this is " + name + ". I want to book " + reason + " on " + when.toLocaleString() +
    ". Is that slot available? What are the charges? What should I bring? Please confirm my booking and send an SMS/WhatsApp confirmation.\"\n" +
    "\n## Checklist\n\n- [ ] Provider confirmed date/time (do not treat as booked until confirmed)\n" +
    "- [ ] Charges + cancellation policy noted\n- [ ] Calendar invite added (.ics, Paid download)\n- [ ] Reminder set (1 hour before)\n- [ ] Documents/items to carry ready\n" +
    "\nHonest status: NOT booked yet. Actual booking happens only via a connected booking service/API/OAuth in the backend (with your approval) or by you confirming with the provider. DARK AI keeps an audit log concept: request created → approval → provider confirmation.\n";
  $("assistantPreview").textContent = isPaid() ? lastAppointmentPack : lastAppointmentPack.slice(0, 1400) + "\n… [Demo preview truncated]" + STUDIO_WATERMARK;
  $("appointmentStatus").textContent = "Booking request + call script ready — NOT booked yet. Confirm with " + provider +
    (isPaid() ? ", then download the .ics invite + booking pack (Paid)." : ". Demo preview only; .ics/pack downloads are Paid $100/month.");
  return lastAppointmentPack;
}

/* ----- 9. Deals Finder: shopping / hotels / flights (search links only) -----
   Live cheapest prices/availability require live search/API/backend/browser
   at booking time. No fabricated prices: links + comparison template only. */
let lastDealsPack = "";
function dealsLinks() {
  const cat = $("dealsCategory").value, q = $("dealsQuery").value.trim();
  const from = $("dealsFrom").value.trim(), to = $("dealsTo").value.trim() || q;
  const dep = $("dealsDepart").value, ret = $("dealsReturn").value;
  const enc = encodeURIComponent;
  if (cat === "flight") return [
    ["Google Flights", "https://www.google.com/travel/flights?q=" + enc("Flights from " + from + " to " + to + (dep ? " on " + dep : "") + (ret ? " returning " + ret : ""))],
    ["Skyscanner", "https://www.skyscanner.co.in/transport/flights/?adultsv2=" + enc($("dealsTravellers").value) + "&query=" + enc(from + " to " + to)],
    ["Expedia Flights", "https://www.expedia.co.in/Flights-Search?trip=roundtrip&leg1=from:" + enc(from) + ",to:" + enc(to) + (dep ? ",departure:" + dep : "")],
    ["MakeMyTrip", "https://www.makemytrip.com/flight/search?itinerary=" + enc(from + "-" + to) + (dep ? "&departure=" + dep : "")]
  ];
  if (cat === "hotel") return [
    ["Booking.com", "https://www.booking.com/searchresults.html?ss=" + enc(to) + (dep ? "&checkin=" + dep : "") + (ret ? "&checkout=" + ret : "")],
    ["Agoda", "https://www.agoda.com/search?city=" + enc(to) + (dep ? "&checkIn=" + dep : "") + (ret ? "&checkOut=" + ret : "")],
    ["Expedia Hotels", "https://www.expedia.co.in/Hotel-Search?destination=" + enc(to) + (dep ? "&startDate=" + dep : "") + (ret ? "&endDate=" + ret : "")],
    ["Google Hotels", "https://www.google.com/travel/hotels?q=" + enc("Hotels in " + to)]
  ];
  return [
    ["Amazon", "https://www.amazon.in/s?k=" + enc(q)],
    ["Flipkart", "https://www.flipkart.com/search?q=" + enc(q)],
    ["Google Shopping", "https://www.google.com/search?tbm=shop&q=" + enc(q)],
    ["Croma", "https://www.croma.com/searchB?q=" + enc(q)]
  ];
}
function buildDeals() {
  if (!studioGate("Deals Finder", $("dealsPreview"), $("dealsStatus"))) return "";
  const cat = $("dealsCategory").value, q = $("dealsQuery").value.trim() || "deal";
  const budget = $("dealsBudget").value.trim() || "best total price";
  const links = dealsLinks();
  $("dealsLinks").innerHTML = "";
  links.forEach(([name, url]) => {
    const a = document.createElement("a"); a.className = "studio-card"; a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer";
    a.innerHTML = "<strong>🔎 " + esc(name) + "</strong><span>Search live prices (opens in new tab)</span>";
    $("dealsLinks").appendChild(a);
  });
  lastDealsPack = "# Deals Finder — " + cat + ": " + q + "\n\n- Budget: " + budget +
    "\n- Travellers/qty: " + $("dealsTravellers").value +
    ($("dealsDepart").value ? "\n- Depart/check-in: " + $("dealsDepart").value : "") +
    ($("dealsReturn").value ? "\n- Return/check-out: " + $("dealsReturn").value : "") +
    "\n\n## Search live (cheapest needs live check at booking time)\n\n" +
    links.map(([n, u]) => "- " + n + ": " + u).join("\n") +
    "\n\n## Comparison table (fill from live results — DARK AI does not fabricate prices)\n\n" +
    "| Option | Base price | Taxes/fees | Baggage/extras | Cancellation | TOTAL | Link |\n|---|---|---|---|---|---|---|\n" +
    links.map(([n]) => "| " + n + " |  |  |  |  |  |  |").join("\n") +
    "\n\n## Total-cost checklist\n\n- [ ] Taxes + convenience/payment fees included\n- [ ] Baggage (cabin/check-in) for flights\n- [ ] Cancellation/refund + date-change rules\n- [ ] Hotel: breakfast, parking, resort/city tax, check-in time\n- [ ] Shopping: delivery, warranty, return window, EMI interest\n- [ ] Screenshot the final total before paying; re-check price at payment\n" +
    "\nCheapest-first tips: flexible dates ±3 days, nearby airports, incognito comparison, price alerts, book direct vs aggregator total, avoid peak weekends.\n";
  $("dealsPreview").textContent = isPaid() ? lastDealsPack : lastDealsPack.slice(0, 1400) + "\n… [Demo preview truncated]" + STUDIO_WATERMARK;
  $("dealsStatus").textContent = "Search links ready — open each, compare TOTAL cost against " + budget +
    ". Live prices change; nothing is booked/held by this page." + (isPaid() ? " Save a price alert or download the pack (Paid)." : " Demo preview; alerts/downloads are Paid.");
  renderDealAlerts();
  return lastDealsPack;
}
const dealAlerts = () => { try { return JSON.parse(localStorage.getItem("darkai_deal_alerts") || "[]"); } catch (e) { return []; } };
function renderDealAlerts() {
  const box = $("dealsAlerts"); if (!box) return;
  const alerts = dealAlerts();
  box.innerHTML = alerts.length ? "<h3>🔔 Saved price alerts (this browser)</h3>" : "";
  alerts.forEach((a) => {
    const d = document.createElement("div"); d.className = "todo-item";
    d.textContent = "🔔 " + a.category + ": " + a.query + " · target " + a.budget + " · saved " + a.saved;
    box.appendChild(d);
  });
}

/* ----- 10. Travel planner ----- */
let lastItinerary = "";
function buildTravel() {
  if (!studioGate("Travel Planner", $("travelPreview"), $("travelStatus"))) return "";
  const dest = $("travelDestination").value.trim() || "Destination";
  const days = Math.min(30, Math.max(1, Number($("travelDays").value) || 4));
  const people = Math.min(20, Math.max(1, Number($("travelPeople").value) || 2));
  const budget = Math.max(1000, Number($("travelBudget").value) || 25000);
  const style = $("travelStyle").value, interests = $("travelInterests").value.trim() || "sightseeing, food";
  const split = [["Flights/transport", .35], ["Hotel/stay", .30], ["Food", .15], ["Activities/local travel", .12], ["Buffer/shopping", .08]];
  const dayPlan = ["Arrive, check in, easy evening near the stay", "Top sights + local food walk",
    "Day trip / main activity (" + interests + ")", "Relaxed morning, shopping, sunset spot",
    "Hidden gems + cafe time", "Buffer day / repeat favourite", "Pack, check out, return journey"];
  lastItinerary = "# " + dest + " Trip — " + days + " days, " + people + " people (" + style + ")\n\n" +
    "## Budget split (planning estimate — verify live prices in Deals Finder)\n\n" +
    split.map(([k, f]) => "- " + k + ": ₹" + Math.round(budget * f).toLocaleString("en-IN")).join("\n") +
    "\n- **Total: ₹" + budget.toLocaleString("en-IN") + "** (₹" + Math.round(budget / people).toLocaleString("en-IN") + " per person)\n\n" +
    "## Day-by-day\n\n" +
    Array.from({ length: days }, (_, i) => "### Day " + (i + 1) + "\n- Morning: " + (i === 0 ? "travel + check-in" : "breakfast + " + interests.split(",")[0].trim()) +
      "\n- Afternoon: " + dayPlan[Math.min(i, dayPlan.length - 1)] +
      "\n- Evening: dinner + plan tomorrow; keep receipts for budget tracking").join("\n\n") +
    "\n\n## Booking checklist\n\n- [ ] Compare flights (total incl. baggage) in Deals Finder\n- [ ] Compare hotels (total incl. taxes, cancellation) in Deals Finder\n- [ ] Book only after final total + cancellation check\n- [ ] IDs, tickets, hotel confirmation saved offline\n- [ ] Local transport + emergency contacts noted\n";
  $("travelPreview").textContent = isPaid() ? lastItinerary : lastItinerary.slice(0, 1400) + "\n… [Demo preview truncated]" + STUDIO_WATERMARK;
  $("travelStatus").textContent = days + "-day " + dest + " itinerary ready" +
    (isPaid() ? " — download .md (Paid)." : " (Demo preview; download is Paid $100/month).") +
    " Verify live flight/hotel totals before booking.";
  return lastItinerary;
}

(function initAssistant() {
  if (!$("assistantTaskForm")) return;
  $("assistantTaskForm").addEventListener("submit", (e) => {
    e.preventDefault();
    if (!gateToolUse("Task planner", $("assistantTaskStatus"))) return;
    const tasks = assistantTasks();
    tasks.unshift({ title: $("assistantTaskTitle").value.trim() || "Task", when: $("assistantTaskWhen").value,
      priority: $("assistantTaskPriority").value, remindMins: Number($("assistantReminderMins").value) || 0, done: false });
    saveAssistantTasks(tasks); renderAssistantTasks();
    $("assistantPreview").textContent = isPaid() ? assistantDayPlan() : assistantDayPlan() + STUDIO_WATERMARK;
    $("assistantTaskStatus").textContent = "Task + reminder saved in this browser. Connected calendar reminders need Google/Outlook OAuth in the backend.";
  });
  $("assistantClearTasksBtn").addEventListener("click", () => {
    saveAssistantTasks(assistantTasks().filter((t) => !t.done)); renderAssistantTasks();
  });
  $("assistantDownloadPlanBtn").addEventListener("click", () => {
    if (!requirePaid("Day plan download", $("assistantTaskStatus"))) return;
    download("dark-ai-day-plan.md", assistantDayPlan(), "text/markdown");
  });
  $("assistantDraftForm").addEventListener("submit", (e) => { e.preventDefault(); if (!gateToolUse("Draft generator", $("assistantTaskStatus"))) return; buildAssistantDraft(); });
  $("assistantDownloadDraftBtn").addEventListener("click", () => {
    if (!requirePaid("Draft download", $("assistantTaskStatus"))) return;
    download("dark-ai-draft.md", lastAssistantDraft || buildAssistantDraft(), "text/markdown");
  });
  $("appointmentForm").addEventListener("submit", (e) => { e.preventDefault(); if (!gateToolUse("Appointment booking workflow", $("appointmentStatus"))) return; buildAppointment(); });
  $("appointmentDownloadIcsBtn").addEventListener("click", () => {
    if (!requirePaid("Calendar invite (.ics) download", $("appointmentStatus"))) return;
    buildAppointment(); download("dark-ai-appointment.ics", lastAppointmentIcs, "text/calendar");
  });
  $("appointmentDownloadBtn").addEventListener("click", () => {
    if (!requirePaid("Booking pack download", $("appointmentStatus"))) return;
    download("dark-ai-booking-pack.md", lastAppointmentPack || buildAppointment(), "text/markdown");
  });
  $("dealsForm").addEventListener("submit", (e) => { e.preventDefault(); if (!gateToolUse("Deals Finder", $("dealsStatus"))) return; buildDeals(); });
  $("dealsAlertBtn").addEventListener("click", () => {
    if (!requirePaid("Price alerts", $("dealsStatus"))) return;
    const alerts = dealAlerts();
    alerts.unshift({ category: $("dealsCategory").value, query: $("dealsQuery").value.trim(),
      budget: $("dealsBudget").value.trim(), saved: new Date().toISOString().slice(0, 10) });
    localStorage.setItem("darkai_deal_alerts", JSON.stringify(alerts.slice(0, 30)));
    renderDealAlerts();
    $("dealsStatus").textContent = "Price alert saved in this browser (Paid). Live price monitoring needs backend/API checks — re-open search links to verify current totals.";
  });
  $("dealsDownloadBtn").addEventListener("click", () => {
    if (!requirePaid("Deals comparison pack download", $("dealsStatus"))) return;
    download("dark-ai-deals-pack.md", lastDealsPack || buildDeals(), "text/markdown");
  });
  $("travelForm").addEventListener("submit", (e) => { e.preventDefault(); if (!gateToolUse("Travel Planner", $("travelStatus"))) return; buildTravel(); });
  $("travelDownloadBtn").addEventListener("click", () => {
    if (!requirePaid("Itinerary download", $("travelStatus"))) return;
    download(slugify($("travelDestination").value, "trip") + "-itinerary.md", lastItinerary || buildTravel(), "text/markdown");
  });
  renderAssistantTasks(); renderDealAlerts();
  if (isPaid() || demoActive()) { buildAppointment(); buildDeals(); buildTravel(); }
  else {
    $("assistantPreview").textContent = lockedAccessMsg("Personal Assistant");
    $("dealsPreview").textContent = lockedAccessMsg("Deals Finder");
    $("travelPreview").textContent = lockedAccessMsg("Travel Planner");
  }
})();



/* ----- 11. Everyday Life Automation hub -----
   Templates for manual everyday tasks. Honest limits: physical presence,
   government/bank OTP/KYC and medical/legal decisions stay with the user /
   qualified professional. Approval before sending/booking/paying/deleting. */
const EVERYDAY_TEMPLATES = [
  ["Home & Family","Grocery list + weekly meal shopping","Builds a grocery list from meals, family size and budget; groups by store section","None to draft; shopping app/account only if you connect it","Grocery list + estimated budget","Make my weekly grocery list for a family of 4, vegetarian, budget ₹3,000, with a 7-day meal plan."],
  ["Home & Family","Bills + payment reminders","Tracks due dates, reminds before bills/rent/EMI, drafts payment checklist","Calendar access optional; bank/payment stays with you (OTP/KYC yours)","Reminder plan + bill checklist","Create reminders for my monthly bills: rent, electricity, mobile, broadband and EMI, 3 days before due dates."],
  ["Home & Family","Home maintenance planner","Schedules AC service, plumbing, cleaning, repairs; drafts messages to service providers","Provider contact/booking access only with approval","Maintenance calendar + booking drafts","Plan home maintenance for the year: AC service, water purifier, deep cleaning and pest control, with reminders."],
  ["Money","Monthly budget planner","Splits income into rent, food, transport, savings, fun; finds cuts","Numbers you share; no bank login needed to draft","Budget table + savings plan","Make a monthly budget from my income and expenses and show where I can save. This is general education, not regulated financial advice."],
  ["Money","Expense tracker","Categorises expenses, weekly totals, overspend alerts","Manual entry or connected sheet/bank export you approve","Expense table + weekly summary","Track my expenses this week and categorise them: food, travel, shopping, bills. Show totals and overspending."],
  ["Money","Invoice generator","Creates a clean invoice with items, tax fields and payment note","Your business details; payment gateway only if connected","Invoice draft (Paid download)","Create an invoice for my client with services, amount, GST fields and payment terms."],
  ["Money","Tax documents checklist","Lists documents to collect and deadlines to verify with a CA","Your documents; filing/OTP stays with you/CA","Tax checklist","Make a tax documents checklist for a salaried person in India. Remind me to verify with a CA; no regulated advice guarantee."],
  ["Health","Doctor appointment + reminders","Booking request, call script, calendar invite, follow-up reminders","Provider confirmation; connected calendar optional","Booking pack + .ics (Paid)","Book a doctor appointment, prepare the request and reminder. Do not diagnose me."],
  ["Health","Medicine reminder schedule","Daily medicine timetable with refill reminders","Prescription details you share; medical decisions stay with your doctor","Medicine schedule + reminders","Make a daily medicine reminder schedule from my prescription timings and a refill reminder."],
  ["Health","Fitness + meal plan","Weekly workout and meal plan by goal, time and food preference","None to draft; check with a doctor for medical conditions","7-day fitness + meal plan","Make a 7-day beginner fitness and vegetarian meal plan for weight loss. Not medical diagnosis or treatment."],
  ["Education","Study plan","Day-by-day study timetable with revision and mock tests","Syllabus/exam date you share","Study timetable","Make a 30-day study plan for my exam with daily topics, revision and mock tests."],
  ["Education","Homework helper","Explains concepts step by step with practice questions","None","Explanation + practice set","Explain this homework topic step by step and give me 5 practice questions with answers hidden."],
  ["Education","Exam creator","Generates MCQ/short exams, timer, grading, answer key","None locally; Paid model for richer questions","Exam + answer key (Paid)","Create an exam on my subject with answer key and explanations."],
  ["Work & Business","Email writer","Professional emails for clients, boss, follow-ups, complaints","Gmail/Outlook OAuth only if you connect it; approval before send","Email draft","Write a polite follow-up email to my client about the pending payment."],
  ["Work & Business","Meeting notes + actions","Turns notes/transcript into decisions, owners and deadlines","Calendar/meeting access optional","Minutes + action list","Turn my meeting notes into decisions, action items, owners and deadlines."],
  ["Work & Business","Report / presentation maker","Structured reports and slide decks from your notes","None locally; Paid BYOK for richer content","Report/deck download (Paid)","Create a report and presentation from my notes for management."],
  ["Work & Business","Social media posts","Captions, hashtags and a 7-day content calendar for your business","Social account access only with approval before posting","Content calendar + captions","Make 7 days of Instagram captions and hashtags for my shop."],
  ["Travel","Trip planner","Itinerary, budget split, booking checklist","Live prices verified in Deals Finder; booking approval yours","Itinerary (Paid download)","Plan my trip with flights, hotel, activities and total budget."],
  ["Travel","Flight/hotel cheapest search","Cheapest-first search links + total-cost comparison","Live search at booking time; payment approval yours","Comparison pack (Paid)","Find the cheapest flight and hotel for my dates and compare total cost including taxes and baggage."],
  ["Travel","Packing list","Packing checklist by destination, weather and trip type","None","Packing checklist","Make a packing list for a 4-day Goa trip in December for 2 people."],
  ["Shopping","Best deal comparison","Compares product options, total price, warranty and returns","Live prices via search links; buying approval yours","Comparison table (Paid)","Compare the best deals for this product including delivery, warranty and returns."],
  ["Shopping","Gift finder","Gift ideas by person, occasion and budget with search links","None to draft; buying approval yours","Gift shortlist","Suggest gift ideas under ₹2,000 for my wife's birthday and where to search."],
  ["Shopping","Price-drop alerts","Saves target-price alerts to re-check live prices","Paid alerts; live monitoring needs backend/API","Saved alerts (Paid)","Save a price alert for this product and tell me when to re-check live prices."],
  ["Communication","Message writer","WhatsApp/Telegram/SMS drafts for any situation","Messaging access only if connected; approval before send","Message draft","Write a polite WhatsApp message to reschedule our meeting to tomorrow."],
  ["Communication","Translation","Translates text/messages keeping tone, with simple explanation","None locally; Paid model for long documents","Translated text","Translate this message into Hindi/Gujarati/English keeping the same polite tone."],
  ["Communication","Long chat / document summary","Summarises long chats, PDFs and articles into key points + actions","File/text you share; private data stays local unless BYOK","Summary + action list","Summarise this long document into key points, decisions and next actions."],
  ["Documents","Letter / application writer","Leave letters, complaints, applications, requests in proper format","None to draft; submitting stays with you","Letter draft (Paid download)","Write a formal leave application letter for 3 days for a family function."],
  ["Documents","Resume builder","ATS-friendly resume from your experience + job description match","Your details; job-portal login stays with you","Resume draft (Paid download)","Build my resume for this job description using my experience."],
  ["Documents","Form-filling helper","Explains form fields and prepares answers to copy","Govt/bank OTP, KYC and final submit stay with you","Field-by-field answer sheet","Help me understand and prepare answers for this form, field by field. I will enter OTP/KYC and submit myself."],
  ["Legal & Admin","Agreement draft","Simple agreement/contract draft with key clauses checklist","Lawyer review required before signing; not legal advice","Draft + lawyer checklist","Draft a simple rent/service agreement and list clauses a lawyer should check. This is not legal advice."],
  ["Legal & Admin","Document checklist (admin)","Checklist for passport, licence, bank, school or office paperwork","Official portals/OTP/KYC stay with you","Documents checklist","Make a documents checklist for renewing my passport/licence and steps to verify on the official site."],
  ["Entertainment","Movie / music / book picks","Recommendations by mood, language and time available","Streaming account only if connected","Watch/listen list","Suggest movies and songs for a family weekend, Hindi + English, feel-good mood."],
  ["Entertainment","Party / event planner","Guest list, menu, budget, decoration and timeline plan","Booking vendors needs your approval","Event plan + budget","Plan a birthday party for 30 guests under ₹15,000 with menu and timeline."],
  ["Personal","Habit tracker","Daily habit plan with streaks and gentle reminders","None locally","Habit plan + tracker","Make a 21-day habit plan for waking up early, exercise and reading, with daily check-ins."],
  ["Personal","Journal + reflection","Daily journal prompts and weekly reflection summary","Private/local by default","Journal template","Give me today's journal prompts and a weekly reflection template."],
  ["Personal","Goal planner","Breaks a big goal into weekly steps and daily actions","None","Goal roadmap + checklist","Break my goal into a 90-day plan with weekly milestones and today's first action."]
];
let lastEverydayTemplate = null, lastEverydayPack = "";
function everydayPack(t) {
  return "# Everyday Life Automation — " + t[1] + "\n\n- Category: " + t[0] +
    "\n- What DARK AI does: " + t[2] +
    "\n- Access/permission needed: " + t[3] +
    "\n- Approval rule: DARK AI asks your approval before sending, booking, paying or deleting anything." +
    "\n- Output: " + t[4] + " (full download Paid $100/month; Demo watermarked preview)" +
    "\n\n## Prompt / workflow\n\n" + t[5] +
    "\n\n## Steps\n\n1. Share the details DARK AI asks for (never OTPs, passwords or bank PINs).\n" +
    "2. Review the draft/plan and approve changes.\n3. DARK AI prepares the output; connected actions (send/book/pay) happen only via your connected service/API with approval, or by you.\n" +
    "4. Save/download the result (Paid) and set reminders.\n" +
    "\nHonest limits: physical presence, government/bank OTP/KYC, and medical/legal/financial decisions remain with you or a qualified professional.\n";
}
function selectEverydayTemplate(t, loadChat) {
  lastEverydayTemplate = t;
  lastEverydayPack = everydayPack(t);
  if (!studioGate("Everyday Life Automation", $("everydayPreview"), $("everydayStatus"))) return;
  $("everydayPreview").textContent = isPaid() ? lastEverydayPack
    : lastEverydayPack.slice(0, 1100) + "\n… [Demo preview truncated]" + STUDIO_WATERMARK;
  $("everydayStatus").textContent = "Selected: " + t[1] + " (" + t[0] + "). Access: " + t[3] +
    ". Approval before sending/booking/paying." + (isPaid() ? " Download the workflow pack (Paid)." : " Demo preview; pack download is Paid.");
  if (loadChat) {
    $("chatInput").value = t[5];
    if ($("modeSelect")) $("modeSelect").value = "Personal Assistant";
    $("assistantTaskTitle").value = t[1];
    $("chatInput").focus();
    document.getElementById("app").scrollIntoView({ behavior: "smooth" });
  }
}
function renderEveryday() {
  const grid = $("everydayGrid"); if (!grid) return;
  const q = ($("everydaySearch").value || "").toLowerCase();
  const cat = $("everydayCategory").value;
  const list = EVERYDAY_TEMPLATES.filter((t) =>
    (!cat || t[0] === cat) && (!q || t.join(" ").toLowerCase().includes(q)));
  $("everydayCount").textContent = list.length + " of " + EVERYDAY_TEMPLATES.length + " everyday templates";
  grid.innerHTML = "";
  list.forEach((t) => {
    const card = document.createElement("button");
    card.type = "button"; card.className = "studio-card everyday-card";
    card.innerHTML = "<strong>" + esc(t[1]) + "</strong><span>" + esc(t[0]) + " · " + esc(t[2]) +
      "<br>Access: " + esc(t[3]) + "<br>Output: " + esc(t[4]) + " · Approval before send/book/pay</span>";
    card.addEventListener("click", () => {
      if (!gateToolUse("Everyday template", $("everydayStatus"))) return;
      selectEverydayTemplate(t, true);
    });
    grid.appendChild(card);
  });
  if (!list.length) grid.innerHTML = '<span class="hint">No templates match — try groceries, invoice, resume, medicine, homework…</span>';
}
(function initEveryday() {
  if (!$("everydayGrid")) return;
  [...new Set(EVERYDAY_TEMPLATES.map((t) => t[0]))].forEach((c) => {
    const o = document.createElement("option"); o.value = c; o.textContent = c;
    $("everydayCategory").appendChild(o);
  });
  $("everydaySearch").addEventListener("input", renderEveryday);
  $("everydayCategory").addEventListener("change", renderEveryday);
  $("everydayDownloadBtn").addEventListener("click", () => {
    if (!requirePaid("Everyday workflow pack download", $("everydayStatus"))) return;
    if (!lastEverydayTemplate) selectEverydayTemplate(EVERYDAY_TEMPLATES[0], false);
    download(slugify(lastEverydayTemplate[1], "everyday") + "-workflow.md", lastEverydayPack, "text/markdown");
  });
  $("everydayUseInChatBtn").addEventListener("click", () => {
    if (!gateToolUse("Everyday template", $("everydayStatus"))) return;
    selectEverydayTemplate(lastEverydayTemplate || EVERYDAY_TEMPLATES[0], true);
  });
  renderEveryday();
  selectEverydayTemplate(EVERYDAY_TEMPLATES[0], false);
})();



/* ----- UI polish: feature search/filter + success/error toasts ----- */
function showToast(message, kind) {
  const box = $("toastBox"); if (!box || !message) return;
  const t = document.createElement("div");
  t.className = "toast " + (kind || "");
  t.textContent = String(message).slice(0, 220);
  box.appendChild(t);
  setTimeout(() => t.classList.add("show"), 20);
  setTimeout(() => { t.classList.remove("show"); setTimeout(() => { if (t.remove) t.remove(); }, 350); }, 4200);
  while (box.children.length > 3 && box.firstChild) { if (box.firstChild.remove) box.firstChild.remove(); else break; }
}
(function initUiPolish() {
  const search = $("featureSearch"), grid = $("featureGrid");
  if (search && grid) {
    const cards = grid.querySelectorAll ? [...grid.querySelectorAll(".studio-card")] : [];
    const apply = () => {
      const q = search.value.trim().toLowerCase();
      let shown = 0;
      cards.forEach((c) => {
        const hit = !q || c.textContent.toLowerCase().includes(q);
        c.style.display = hit ? "" : "none";
        if (hit) shown++;
      });
      /* Also filter everyday templates with the same words. */
      if ($("everydaySearch") && q) { $("everydaySearch").value = q; renderEveryday(); }
      $("featureCount").textContent = shown + " feature(s) shown" +
        (shown === 0 ? " — try code, exam, flight, hotel, groceries, resume, appointment." : ". Tap a card to open it.");
    };
    search.addEventListener("input", apply); apply();
  }
  /* Turn status updates into friendly toasts (success/error), without
     changing any IDs, pricing or download locks. */
  if ("MutationObserver" in window) {
    const seen = new WeakMap();
    document.querySelectorAll(".status").forEach((el) => {
      new MutationObserver(() => {
        const text = el.textContent.trim();
        if (!text || seen.get(el) === text) return;
        seen.set(el, text);
        showToast(text, /🔒|failed|error|locked|not booked|warning/i.test(text) ? "warn" : "ok");
      }).observe(el, { childList: true, characterData: true, subtree: true });
    });
  }
})();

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
$("adminLoginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const status = $("adminLoginStatus");
  if (!LICENSE_VALIDATE_URL) { status.textContent = "Admin login server is not configured yet — it unlocks once the license server URL is set."; return; }
  const base = LICENSE_VALIDATE_URL.replace(/\/license\/validate\/?$/, "");
  try {
    const res = await fetch(base + "/admin/login", { method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: $("adminUsername").value.trim(), password: $("adminPassword").value }) });
    $("adminPassword").value = "";
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.licenseKey) throw new Error(data.error || ("Admin login failed (" + res.status + ")."));
    localStorage.setItem("darkai_plan", "paid");
    localStorage.setItem("darkai_license_key", data.licenseKey);
    localStorage.setItem("darkai_license_expires_at", data.expiresAt || "");
    localStorage.removeItem("darkai_owner_preview");
    localStorage.removeItem("darkai_demo");
    status.textContent = "👑 Admin login successful — full Paid features unlocked until " + (data.expiresAt || "expiry") + ".";
  } catch (err) { status.textContent = err.message; }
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
