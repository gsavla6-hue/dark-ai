#!/usr/bin/env node
"use strict";
/*
 * DARK AI MCP Server — offline-first, zero runtime dependencies.
 *
 * An MCP server is not itself an AI model: it exposes tools, prompts and
 * resources to MCP clients (Claude Desktop, Cursor, VS Code, DARK AI desktop).
 * Offline intelligence comes from a local model runtime (Ollama, LM Studio,
 * llama.cpp) when one is running; otherwise a clearly labelled rule-based
 * offline demo brain answers. No cloud calls are made by default.
 *
 * Transport: MCP stdio (newline-delimited JSON-RPC 2.0). Content-Length
 * framed input is also accepted for robustness. Stdout is protocol-only;
 * all logging goes to stderr.
 */
const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");

const VERSION = "1.0.0";
const SERVER_INFO = { name: "darkai-mcp", version: VERSION };
const SUPPORTED_PROTOCOLS = ["2025-06-18", "2025-03-26", "2024-11-05"];
const DEMO_CALL_LIMIT = 50;
const DEMO_MEMORY_LIMIT = 5;
const DEMO_DURATION_MS = 24 * 3600 * 1000; // 1 day only, from activation
const PAYPAL_EMAIL = "gsavla1234@gmail.com";
const ACTIVATION_EMAIL = "gsavla6@gmail.com";
const PAYMENT_TEXT = [
  "### 💳 How to pay (manual activation)",
  "1. Pay via **PayPal to " + PAYPAL_EMAIL + "** (or scan the official PayPal QR scanner shown in the Dark AI website/app payment section; check recipient name before paying) — Demo **$10 one-time** or Full Paid **$100/month**.",
  "2. In the PayPal note include: **your buyer email, the plan (Demo $10 or Paid $100/month), and your Dark AI username/email**.",
  "3. Email the **receipt/screenshot + PayPal transaction ID** to **" + ACTIVATION_EMAIL + "** for manual activation / license key issue.",
  "4. Activation is **manual, after payment verification** — it is not instant. " +
    "**Download links are sent after payment verification** (there are no public direct download links). " +
    "Automated checkout (Paddle/Razorpay), signed/private download URLs and the Phase 2 license server come later."
].join("\n");
const PRICE_TEXT = [
  "## ⬛ DARK AI — Pricing",
  "",
  "> **Everything is paid.** Without a valid Demo or Paid entitlement, all tools are locked except `darkai_status` diagnostics.",
  "",
  "### [ DEMO — $10 one-time ]",
  "- **Valid 1 day only** (24 hours from activation), **50 total** tool/chat calls in that day.",
  "- Use only, watermarked previews — **NO full downloads, no full exports, no file writes**.",
  "- Offline demo brain / limited local model, max " + DEMO_MEMORY_LIMIT + " memory notes. NO live GPT-6.3 Astra / Claude Sonnet 5.6, image or video APIs in Demo; one-stop tools are watermarked preview/in-app only.",
  "- **NO REFUND** on the Demo.",
  "",
  "### [ FULL PAID — $100/month ] ★ Premium",
  "- All tools, **all downloads and full exports**, local + configured cloud models, unlimited calls and memory.",
  "- 💎 Flagships unlocked: **GPT-6.3 Astra** (`gpt-6.3-astra`, 1.05M context, multimodal, reasoning low–max, persistent up to 24h via Responses API/backend, API $8/$40 per 1M — expensive) + **Claude Sonnet 5.6** (`claude-sonnet-5-6`, 1M context, adaptive thinking, API $2/$10 per 1M). Proprietary API models: not bundled, not offline, not unlimited — Paid + your OPENAI_API_KEY / ANTHROPIC_API_KEY (provider bills you) or backend credits.",
  "- File writes when `DARKAI_WORKSPACE` is set and `DARKAI_ALLOW_WRITE=1`.",
  "- One-stop tools: Code Studio (all major languages), reports, presentations, Image Studio, Video Studio plan, Integrations Hub, Exam Center, Personal Assistant (day plans/reminders/drafts), Appointments (booking request + calendar .ics), Deals Finder (shopping/hotel/flight/travel search plans) and Everyday Life Automation (home/family, money, health, education, work/business, travel, shopping, communication, documents, legal/admin, entertainment, personal). Physical presence, government/bank OTP/KYC and medical/legal/financial decisions remain with you/professionals. Image/video live generation needs your provider API key (BYOK, provider bills separately) or local tools (ffmpeg/Stable Diffusion); integrations need your keys/OAuth/webhooks/permissions. Actual appointment booking/sending/paying only via a connected service/API/OAuth with your approval — never booked until the provider confirms. Deals show no fabricated live prices; the live cheapest price needs a live search/API/backend/browser check at booking time.",
  "- Cancel anytime; **no refund for the current period** unless required by law or the payment provider.",
  "",
  PAYMENT_TEXT
].join("\n");
const DEMO_WATERMARK = "[⬛ DARK AI DEMO PREVIEW — $10 / 1 day / no refund. " +
  "Full downloads/exports and file writes need Full Paid $100/month. Pay via PayPal: " + PAYPAL_EMAIL + "]";

function log() {
  process.stderr.write("[darkai-mcp] " + Array.from(arguments).join(" ") + "\n");
}

/* ---------------- config & state ---------------- */
const CONFIG = {
  ollamaUrl: (process.env.DARKAI_OLLAMA_URL || "http://127.0.0.1:11434").replace(/\/+$/, ""),
  ollamaModel: process.env.DARKAI_MODEL || "llama3.2",
  localLlmUrl: (process.env.DARKAI_LOCAL_LLM_URL || "").replace(/\/+$/, ""),
  localLlmModel: process.env.DARKAI_LOCAL_LLM_MODEL || "local-model",
  localLlmKey: process.env.DARKAI_LOCAL_LLM_KEY || "",
  openaiApiKey: process.env.OPENAI_API_KEY || "",
  anthropicApiKey: process.env.ANTHROPIC_API_KEY || "",
  cloudProvider: process.env.DARKAI_CLOUD_PROVIDER || "", // openai | anthropic
  cloudModel: process.env.DARKAI_CLOUD_MODEL || "",
  reasoningEffort: process.env.DARKAI_REASONING_EFFORT || "medium",
  licenseServerUrl: (process.env.DARKAI_LICENSE_SERVER_URL || "").replace(/\/+$/, ""),
  licenseKey: process.env.DARKAI_LICENSE_KEY || "",
  workspace: process.env.DARKAI_WORKSPACE || "",
  allowWrite: process.env.DARKAI_ALLOW_WRITE === "1",
  stateDir: process.env.DARKAI_STATE_DIR || path.join(os.homedir(), ".darkai-mcp"),
  timeoutMs: Math.max(1000, parseInt(process.env.DARKAI_TIMEOUT_MS || "60000", 10) || 60000),
  probeTimeoutMs: Math.max(300, parseInt(process.env.DARKAI_PROBE_TIMEOUT_MS || "1500", 10) || 1500)
};

function statePath() { return path.join(CONFIG.stateDir, "state.json"); }
function today() { return new Date().toISOString().slice(0, 10); }
function loadState() {
  try {
    const s = JSON.parse(fs.readFileSync(statePath(), "utf8"));
    if (s && typeof s === "object") return normalizeState(s);
  } catch (e) { /* first run */ }
  return normalizeState({});
}
function normalizeState(s) {
  if (!s.usage || s.usage.date !== today()) s.usage = { date: today(), toolCalls: 0, chats: 0 };
  if (!Array.isArray(s.memories)) s.memories = [];
  if (!s.licenseCache || typeof s.licenseCache !== "object") s.licenseCache = null;
  // Demo usage is bound to one Demo entitlement (its effective expiry), so a
  // 24-hour Demo that crosses UTC midnight still gets exactly 50 calls total.
  if (!s.demoUsage || typeof s.demoUsage !== "object" ||
      typeof s.demoUsage.callsUsed !== "number" || !(s.demoUsage.callsUsed >= 0)) {
    s.demoUsage = { expiresAt: null, callsUsed: 0 };
  }
  return s;
}
let state = loadState();
function saveState() {
  try {
    fs.mkdirSync(CONFIG.stateDir, { recursive: true });
    const tmp = statePath() + ".tmp-" + process.pid;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), { mode: 0o600 });
    fs.renameSync(tmp, statePath());
  } catch (e) { log("state save failed:", e.message); }
}

/* ---------------- license / plan ----------------
 * Everything is paid. Entitlement comes only from the license server:
 *   POST {DARKAI_LICENSE_SERVER_URL}/license/validate
 *   body {licenseKey, product, version}
 *   -> {plan: "demo"|"paid", expiresAt}
 * There is no hardcoded unlock code. Without a valid demo/paid entitlement
 * every tool is locked except darkai_status diagnostics.
 * Demo: $10 one-time, 1 day only (24h from activation), 50 calls, no refund.
 * Paid: $100/month. Validation is cached: a Demo cache never extends past
 * the Demo expiry; a Paid cache is trusted offline for at most 24h. */
let licenseCheckedAt = 0;
function licenseKeyHash() {
  return crypto.createHash("sha256").update(String(CONFIG.licenseKey || "")).digest("hex");
}
function lockedNote(reason) {
  return "🔒 Locked — " + reason + " Everything is paid: Demo $10 one-time " +
    "(1 day only, 50 calls, NO REFUND) or Full Paid $100/month. " +
    "Pay via PayPal to " + PAYPAL_EMAIL + ", put your buyer email, plan and Dark AI " +
    "username/email in the PayPal note, then email the receipt/screenshot + transaction ID to " +
    ACTIVATION_EMAIL + " for manual activation (after verification, not instant). " +
    "After activation, set DARKAI_LICENSE_SERVER_URL and DARKAI_LICENSE_KEY in the MCP client config.";
}
function cacheEntitlement(cache, now) {
  // Returns a usable cached entitlement, or null. Cache is bound to the
  // current license key by hash, so swapping keys cannot reuse a cache.
  if (!cache || cache.valid !== true) return null;
  if (cache.plan !== "demo" && cache.plan !== "paid") return null;
  if (cache.licenseKeyHash !== licenseKeyHash()) return null;
  if (!cache.checkedAt || !(cache.checkedAt <= now)) return null;
  const expiresMs = cache.expiresAt ? Date.parse(cache.expiresAt) : NaN;
  if (cache.plan === "demo") {
    // Demo cache must not extend beyond expiry (and expiry is capped at
    // first-seen + 24h when stored), so it dies with the Demo itself.
    if (!isFinite(expiresMs) || expiresMs <= now) return null;
    return { plan: "demo", source: "license-cache", expiresAt: cache.expiresAt };
  }
  if (isFinite(expiresMs) && expiresMs <= now) return null;
  if (now - cache.checkedAt >= 24 * 3600 * 1000) return null; // Paid offline cache: 24h max
  return { plan: "paid", source: "license-cache", expiresAt: cache.expiresAt || null };
}
function syncDemoUsage(effectiveExpiresAt) {
  if (state.demoUsage.expiresAt !== effectiveExpiresAt) {
    state.demoUsage = { expiresAt: effectiveExpiresAt, callsUsed: 0 };
  }
}
async function checkLicense(force) {
  if (!CONFIG.licenseServerUrl || !CONFIG.licenseKey) {
    return { plan: "none", source: "no-license-configured", expiresAt: null,
      note: lockedNote("locked demo-mode: no license server/key configured, so there is no entitlement.") };
  }
  const now = Date.now();
  const cache = state.licenseCache;
  const cached = cacheEntitlement(cache, now);
  if (!force && cached && now - cache.checkedAt < 60000) {
    if (cached.plan === "demo") syncDemoUsage(cached.expiresAt);
    return cached;
  }
  if (!force && now - licenseCheckedAt < 60000 && cache &&
      cache.licenseKeyHash === licenseKeyHash() && cache.valid !== true) {
    return { plan: "none", source: cache.source || "license-invalid",
      expiredPlan: cache.expiredPlan || null, expiresAt: cache.expiresAt || null,
      note: lockedNote(cache.note || "the license server did not validate this key.") };
  }
  licenseCheckedAt = now;
  try {
    const res = await fetchWithTimeout(CONFIG.licenseServerUrl + "/license/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ licenseKey: CONFIG.licenseKey, product: "darkai-mcp", version: VERSION })
    }, 5000);
    const data = await res.json().catch(() => ({}));
    let plan = data && (data.plan === "demo" || data.plan === "paid") ? data.plan : null;
    if (!plan && res.ok && data && data.valid === true) plan = "paid"; // legacy server shape
    const serverExpiresAt = data && data.expiresAt ? String(data.expiresAt) : null;
    const serverExpiresMs = serverExpiresAt ? Date.parse(serverExpiresAt) : NaN;
    if (!res.ok || !plan) {
      const note = "the license server did not validate this key.";
      state.licenseCache = { valid: false, plan: "none", source: "license-invalid", note: note,
        checkedAt: now, expiresAt: null, licenseKeyHash: licenseKeyHash() };
      saveState();
      return { plan: "none", source: "license-invalid", expiresAt: null, note: lockedNote(note) };
    }
    if (plan === "demo" && !isFinite(serverExpiresMs)) {
      const note = "the Demo entitlement has no expiry, so it cannot be honoured (Demo is 1 day only).";
      state.licenseCache = { valid: false, plan: "none", source: "license-invalid", note: note,
        checkedAt: now, expiresAt: null, licenseKeyHash: licenseKeyHash() };
      saveState();
      return { plan: "none", source: "license-invalid", expiresAt: null, note: lockedNote(note) };
    }
    if (isFinite(serverExpiresMs) && serverExpiresMs <= now) {
      const note = plan === "demo"
        ? "your $10 Demo has expired (1 day only, no refund). Upgrade to Full Paid $100/month to continue."
        : "your Paid entitlement has expired. Renew Full Paid $100/month to continue.";
      state.licenseCache = { valid: false, plan: "none", expiredPlan: plan, source: "license-expired",
        note: note, checkedAt: now, expiresAt: serverExpiresAt, licenseKeyHash: licenseKeyHash() };
      saveState();
      return { plan: "none", expiredPlan: plan, source: "license-expired",
        expiresAt: serverExpiresAt, note: lockedNote(note) };
    }
    // Demo expiry is capped at 24h from when this entitlement was first seen,
    // even if a server ever returns a longer expiry.
    let effectiveExpiresAt = serverExpiresAt;
    let firstSeenAt = now;
    if (plan === "demo") {
      if (cache && cache.plan === "demo" && cache.serverExpiresAt === serverExpiresAt &&
          cache.licenseKeyHash === licenseKeyHash() && cache.firstSeenAt) {
        firstSeenAt = cache.firstSeenAt;
      }
      const effectiveMs = Math.min(serverExpiresMs, firstSeenAt + DEMO_DURATION_MS);
      if (effectiveMs <= now) {
        const note = "your $10 Demo has expired (1 day only, no refund). Upgrade to Full Paid $100/month to continue.";
        state.licenseCache = { valid: false, plan: "none", expiredPlan: "demo", source: "license-expired",
          note: note, checkedAt: now, expiresAt: new Date(effectiveMs).toISOString(),
          licenseKeyHash: licenseKeyHash() };
        saveState();
        return { plan: "none", expiredPlan: "demo", source: "license-expired",
          expiresAt: new Date(effectiveMs).toISOString(), note: lockedNote(note) };
      }
      effectiveExpiresAt = new Date(effectiveMs).toISOString();
      syncDemoUsage(effectiveExpiresAt);
    }
    state.licenseCache = { valid: true, plan: plan, source: "license-server", checkedAt: now,
      expiresAt: effectiveExpiresAt, serverExpiresAt: serverExpiresAt, firstSeenAt: firstSeenAt,
      licenseKeyHash: licenseKeyHash() };
    saveState();
    return { plan: plan, source: "license-server", expiresAt: effectiveExpiresAt };
  } catch (e) {
    if (cached) {
      if (cached.plan === "demo") syncDemoUsage(cached.expiresAt);
      return { plan: cached.plan, source: "license-cache-offline", expiresAt: cached.expiresAt,
        note: "License server unreachable; using cached validation (Demo cache ends at Demo expiry; Paid cache lasts at most 24h offline)." };
    }
    return { plan: "none", source: "license-unreachable", expiresAt: null,
      note: lockedNote("the license server is unreachable (" + e.message + ") and there is no valid cached entitlement.") };
  }
}
function demoCallsUsed(lic) {
  if (!lic || lic.plan !== "demo") return 0;
  if (state.demoUsage.expiresAt !== lic.expiresAt) return 0;
  return Math.min(DEMO_CALL_LIMIT, state.demoUsage.callsUsed);
}
async function planInfo() {
  const lic = await checkLicense(false);
  const used = demoCallsUsed(lic);
  return {
    plan: lic.plan, license: lic,
    locked: lic.plan === "none",
    expiresAt: lic.expiresAt || null,
    demoCallLimit: DEMO_CALL_LIMIT,
    demoCallsUsed: lic.plan === "demo" ? used : 0,
    remainingDemoCalls: lic.plan === "demo" ? Math.max(0, DEMO_CALL_LIMIT - used) : 0,
    toolCallsToday: state.usage.toolCalls
  };
}
function lockedMessage(lic) {
  return "## 🔒 DARK AI is locked\n\n" + (lic.note || lockedNote("no valid entitlement.")) +
    "\n\n" + PRICE_TEXT;
}
/* Gate every tool except darkai_status. Returns {lic} when entitled (Demo
 * calls are counted here, exactly once per tool/chat call), or {error}. */
async function enforceEntitlement(toolName) {
  if (toolName === "darkai_status") return { lic: await checkLicense(false) };
  const lic = await checkLicense(false);
  if (lic.plan === "none") return { lic: lic, error: lockedMessage(lic) };
  if (lic.plan === "demo") {
    syncDemoUsage(lic.expiresAt);
    if (state.demoUsage.callsUsed >= DEMO_CALL_LIMIT) {
      return { lic: lic, error: "## 🔒 Demo limit reached\n\nYour $10 Demo allows " +
        DEMO_CALL_LIMIT + " total tool/chat calls in its 1 day (24 hours from activation), and all " +
        DEMO_CALL_LIMIT + " are used. **NO REFUND** on the Demo. Upgrade to Full Paid $100/month to continue.\n\n" +
        PRICE_TEXT };
    }
    state.demoUsage.callsUsed += 1;
    state.usage.toolCalls += 1;
    saveState();
    return { lic: lic };
  }
  state.usage.toolCalls += 1;
  saveState();
  return { lic: lic }; // Paid: unlimited
}
function demoPreview(text) {
  const body = String(text);
  const limit = 1200;
  const shown = body.length > limit ? body.slice(0, limit) + "\n\n… [preview truncated]" : body;
  return DEMO_WATERMARK + "\n\n" + shown + "\n\n" + DEMO_WATERMARK +
    "\nFull download / export / file write: Full Paid $100/month only. Pay via PayPal to " + PAYPAL_EMAIL +
    " and email the receipt/screenshot + transaction ID to " + ACTIVATION_EMAIL +
    " for manual activation.";
}

/* ---------------- http helper ---------------- */
async function fetchWithTimeout(url, options, timeoutMs) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs || CONFIG.timeoutMs);
  try {
    return await fetch(url, Object.assign({}, options, { signal: ctrl.signal }));
  } finally { clearTimeout(timer); }
}
function isLocalUrl(u) {
  try {
    const h = new URL(u).hostname;
    return h === "127.0.0.1" || h === "localhost" || h === "::1" || h.endsWith(".local");
  } catch (e) { return false; }
}

/* ---------------- offline model bridge ---------------- */
const MODES = {
  general: "You are DARK AI, a premium AI agent assistant. Be direct, practical and honest about limits.",
  developer: "You are DARK AI Developer Mind. Give root cause, minimal fix, code and a regression test.",
  qa: "You are DARK AI QA Tester. Think test cases, edge cases, automation and stability reports.",
  business: "You are DARK AI Business advisor. Focus on customers, pricing, costs and next actions.",
  career: "You are DARK AI Career coach. Focus on roles, CV, applications and interview preparation.",
  "deep-research": "You are DARK AI Deep Research: multi-source synthesis, citations, uncertainty, structured report. Recommended: GPT-6.3 Astra (Paid).",
  "coding-agent": "You are DARK AI Coding Agent: plan, edit, test, iterate. Recommended: Claude Sonnet 5.6 (Paid), Astra for hardest bugs.",
  "document-office": "You are DARK AI Document/Office: summarise, draft, tables, slides, email. Recommended: Claude Sonnet 5.6 (Paid) or local Ollama offline.",
  "audio-video": "You are DARK AI Audio/Video Understanding: timestamps, key moments, action items. Recommended: GPT-6.3 Astra multimodal (Paid).",
  "long-task": "You are DARK AI Long Task: milestones, checkpoints, resumable steps. Recommended: GPT-6.3 Astra Persistent (Paid, Responses API/backend, up to 24h).",
  "qa-testing": "You are DARK AI QA/Testing: test plans, Selenium/Katalon/Xray, stability reports. Recommended: Claude Sonnet 5.6 (Paid)."
};
function systemPrompt(mode) {
  let p = MODES[mode] || MODES.general;
  if (state.memories.length) {
    p += "\nLocal memory notes:\n" + state.memories.slice(-20).map((m) => "- " + m.text).join("\n");
  }
  return p;
}
async function probeOllama() {
  try {
    const res = await fetchWithTimeout(CONFIG.ollamaUrl + "/api/tags", {}, CONFIG.probeTimeoutMs);
    if (!res.ok) return { running: false, url: CONFIG.ollamaUrl };
    const data = await res.json().catch(() => ({}));
    const models = Array.isArray(data.models) ? data.models.map((m) => m.name) : [];
    return { running: true, url: CONFIG.ollamaUrl, models: models,
      configuredModel: CONFIG.ollamaModel,
      configuredModelInstalled: models.some((m) => m === CONFIG.ollamaModel || m.indexOf(CONFIG.ollamaModel + ":") === 0) };
  } catch (e) { return { running: false, url: CONFIG.ollamaUrl, error: e.message }; }
}
async function probeLocalLlm() {
  if (!CONFIG.localLlmUrl) return { configured: false };
  try {
    const res = await fetchWithTimeout(CONFIG.localLlmUrl + "/v1/models",
      { headers: CONFIG.localLlmKey ? { Authorization: "Bearer " + CONFIG.localLlmKey } : {} },
      CONFIG.probeTimeoutMs);
    return { configured: true, running: res.ok, url: CONFIG.localLlmUrl, model: CONFIG.localLlmModel };
  } catch (e) {
    return { configured: true, running: false, url: CONFIG.localLlmUrl, model: CONFIG.localLlmModel, error: e.message };
  }
}
/* Flagship cloud chat (Paid only): GPT-6.3 Astra via OpenAI,
   Claude Sonnet 5.6 via Anthropic Messages API. Keys come from MCP client
   env (OPENAI_API_KEY / ANTHROPIC_API_KEY), are sent only to that provider,
   and are never logged. No key = clear error, never a fake live answer. */
async function chatWithFlagship(message, mode, args) {
  args = args || {};
  const provider = args.provider || CONFIG.cloudProvider ||
    (args.model === "claude-sonnet-5-6" ? "anthropic" : args.model === "gpt-6.3-astra" ? "openai" : "");
  const model = args.model || CONFIG.cloudModel ||
    (provider === "anthropic" ? "claude-sonnet-5-6" : provider === "openai" ? "gpt-6.3-astra" : "");
  if (!provider || !model) return null; // no flagship requested/configured
  const effort = ["low","medium","high","xhigh","max"].includes(args.reasoningEffort) ? args.reasoningEffort : CONFIG.reasoningEffort;
  if (provider === "anthropic" || model.indexOf("claude-") === 0) {
    if (!CONFIG.anthropicApiKey) return { error: "Claude Sonnet 5.6 is Paid + your Anthropic key: set ANTHROPIC_API_KEY in the MCP client env (and DARKAI_CLOUD_PROVIDER=anthropic), restart the client. No fake live answer was generated." };
    try {
      const res = await fetchWithTimeout("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-key": CONFIG.anthropicApiKey,
          "anthropic-version": "2023-06-01" },
        body: JSON.stringify({ model: model, max_tokens: 8192, system: systemPrompt(mode),
          messages: [{ role: "user", content: message }] })
      }, Math.max(CONFIG.timeoutMs, 120000));
      const data = await res.json().catch(() => ({}));
      const text = data && Array.isArray(data.content)
        ? data.content.filter((b) => b.type === "text").map((b) => b.text).join("") : "";
      if (res.ok && text) return { text: text, source: "claude-sonnet-5-6 (your Anthropic key)" };
      return { error: "Anthropic HTTP " + res.status + " — check ANTHROPIC_API_KEY, billing/credits and model access." };
    } catch (e) { return { error: "Could not reach Anthropic API: " + e.message }; }
  }
  if (!CONFIG.openaiApiKey) return { error: "GPT-6.3 Astra is Paid + your OpenAI key: set OPENAI_API_KEY in the MCP client env (and DARKAI_CLOUD_PROVIDER=openai), restart the client. Astra API usage is expensive ($8/$40 per 1M). No fake live answer was generated." };
  try {
    if (args.persistent && model === "gpt-6.3-astra") {
      const res = await fetchWithTimeout("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + CONFIG.openaiApiKey },
        body: JSON.stringify({ model: model, reasoning: { effort: effort }, background: true,
          input: [{ role: "system", content: systemPrompt(mode) }, { role: "user", content: message }] })
      }, Math.max(CONFIG.timeoutMs, 120000));
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.output_text) return { text: data.output_text, source: "gpt-6.3-astra persistent (your OpenAI key)" };
      if (res.ok) return { text: "Persistent GPT-6.3 Astra task started (id: " + (data.id || "unknown") +
        ", status: " + (data.status || "queued") + "). Up-to-24h jobs need backend polling for final delivery.",
        source: "gpt-6.3-astra persistent (Responses API)" };
      return { error: "OpenAI Responses HTTP " + res.status + " — check OPENAI_API_KEY, billing and model access." };
    }
    const payload = { model: model, stream: false, messages: [
      { role: "system", content: systemPrompt(mode) }, { role: "user", content: message }] };
    if (model === "gpt-6.3-astra") payload.reasoning_effort = effort;
    const res = await fetchWithTimeout("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + CONFIG.openaiApiKey },
      body: JSON.stringify(payload)
    }, Math.max(CONFIG.timeoutMs, 120000));
    const data = await res.json().catch(() => ({}));
    const text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    if (res.ok && text) return { text: text, source: model + " (your OpenAI key)" };
    return { error: "OpenAI HTTP " + res.status + " — check OPENAI_API_KEY, billing/credits and model access." };
  } catch (e) { return { error: "Could not reach OpenAI API: " + e.message }; }
}
async function chatWithLocalModel(message, mode, plan) {
  const messages = [
    { role: "system", content: systemPrompt(mode) },
    { role: "user", content: message }
  ];
  const errors = [];
  // Demo is limited to the offline demo brain / a local model on this machine.
  // Configured cloud model endpoints are a Full Paid feature.
  const demoLocalOnly = plan === "demo";
  if (CONFIG.localLlmUrl && !(demoLocalOnly && !isLocalUrl(CONFIG.localLlmUrl))) {
    try {
      const res = await fetchWithTimeout(CONFIG.localLlmUrl + "/v1/chat/completions", {
        method: "POST",
        headers: Object.assign({ "Content-Type": "application/json" },
          CONFIG.localLlmKey ? { Authorization: "Bearer " + CONFIG.localLlmKey } : {}),
        body: JSON.stringify({ model: CONFIG.localLlmModel, messages: messages, stream: false })
      }, CONFIG.timeoutMs);
      const data = await res.json().catch(() => ({}));
      const text = data && data.choices && data.choices[0] && data.choices[0].message &&
        data.choices[0].message.content;
      if (res.ok && text) return { text: text, source: "local-llm:" + CONFIG.localLlmModel };
      errors.push("local LLM HTTP " + res.status);
    } catch (e) { errors.push("local LLM: " + e.message); }
  } else if (CONFIG.localLlmUrl && demoLocalOnly) {
    errors.push("configured cloud model endpoint is Full Paid only; Demo uses a local model / offline demo brain");
  }
  if (demoLocalOnly && !isLocalUrl(CONFIG.ollamaUrl)) {
    errors.push("non-local Ollama endpoint is Full Paid only; Demo uses a local model / offline demo brain");
    return { text: null, source: "none", errors: errors };
  }
  try {
    const res = await fetchWithTimeout(CONFIG.ollamaUrl + "/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: CONFIG.ollamaModel, messages: messages, stream: false })
    }, CONFIG.timeoutMs);
    const data = await res.json().catch(() => ({}));
    const text = data && data.message && data.message.content;
    if (res.ok && text) return { text: text, source: "ollama:" + CONFIG.ollamaModel };
    errors.push("Ollama HTTP " + res.status + (data && data.error ? " " + data.error : ""));
  } catch (e) { errors.push("Ollama: " + e.message); }
  return { text: null, source: "none", errors: errors };
}

/* ---------------- built-in offline demo brain ---------------- */
function offlineBrain(message, mode) {
  const q = String(message || "").toLowerCase();
  const label = "[DARK AI offline demo brain — no local model running. " +
    "Install Ollama and run: ollama pull " + CONFIG.ollamaModel + " for real offline AI.]\n\n";
  if (/astra|sonnet|gpt-6|claude/.test(q)) return label +
    "Flagships are Full Paid ($100/month) + your provider key/backend credits — not bundled/offline/unlimited; Demo has no live Astra/Sonnet. " +
    "GPT-6.3 Astra (gpt-6.3-astra): hardest reasoning/multimodal/persistent, API $8/$40 per 1M. " +
    "Claude Sonnet 5.6 (claude-sonnet-5-6): fast coding/agents/office, API $2/$10 per 1M. " +
    "Paid MCP setup: set OPENAI_API_KEY or ANTHROPIC_API_KEY + DARKAI_CLOUD_PROVIDER in client env, restart, then darkai_chat with model/provider.";
  if (/price|pricing|cost|paid|demo|paypal|refund|100/.test(q)) return label + PRICE_TEXT;
  if (/selenium/.test(q)) return label + codeSnippet("selenium");
  if (/katalon|xray|jira/.test(q)) return label + codeSnippet("katalon-xray");
  if (/website|landing page|shop site/.test(q)) {
    return label + "Use the darkai_build_website tool with your business name, type and tagline — " +
      "it generates a single-file HTML website (watermarked preview on Demo with no download, full download/export on Full Paid).";
  }
  if (/n8n|agent|automation/.test(q)) {
    return label + "Use darkai_create_n8n_agent (name, trigger, action, destination) to generate an " +
      "importable n8n workflow JSON, then add your own credentials inside n8n — never in chat.";
  }
  if (/android|ios|mobile app|flutter|react native/.test(q)) {
    return label + "Use darkai_mobile_starter with app name, platform and main feature to get starter code plus a build checklist.";
  }
  if (/qa|test report|testing|stability/.test(q)) {
    return label + "Use darkai_qa_report with the URL and your check results to generate a Markdown QA/stability report.";
  }
  if (/dubai|job|career|interview/.test(q)) {
    return label + "Plan: 1) Fix CV to target role keywords. 2) Apply daily on LinkedIn/Bayt/GulfTalent/Naukri. " +
      "3) Prepare Selenium/API/SQL interview answers. 4) Track every application. Use darkai_plan for a checklist.";
  }
  if (/appointment|book.*(doctor|salon|service)|doctor|salon/.test(q)) return label +
    "Use darkai_create_appointment (type, provider, date, time, contact) for a booking request pack: call script, email draft, calendar .ics, reminders and a confirmation checklist. It is NOT booked until the provider confirms; actual booking/sending/paying needs a connected service/API/OAuth plus your approval. Demo preview only; Paid saves the .ics + request files.";
  if (/deal|cheapest|flight|hotel|travel|shopping|buy/.test(q)) return label +
    "Use darkai_find_deals (category shopping/hotel/flight/travel, product/destination, dates, budget, travellers) for a search plan with deep-link searches, a comparison table, total-cost checklist and price-alert tracker. No live prices are fabricated; the live cheapest price needs a live search at booking time. Demo preview only; Paid saves the plan/alerts.";
  if (/plan my day|day plan|to-do|todo|reminder|daily task/.test(q)) return label +
    "Use darkai_plan_day with your tasks/priorities for a day plan, to-do list, reminders and optional email/message drafts (drafts are not sent without your connected account + approval). Demo preview only; Paid saves the plan.";
  if (/everyday|daily life|grocery|budget|bill|study|homework|document|legal|health|family|chore/.test(q)) return label +
    "Use darkai_everyday_task with a category (home_family, money, health, education, work_business, travel, shopping, communication, documents, legal_admin, entertainment, personal) and your task for a step plan, ready template, access needed and an approval step before sending/booking/paying. Physical presence, government/bank OTP/KYC and medical/legal/financial decisions remain yours/professionals'. Demo preview only; Paid saves the plan.";
  if (/remember/.test(q)) return label + "Use darkai_remember to save a local memory note, darkai_recall to read notes back.";
  if (/hello|hi\b|hey/.test(q)) {
    return label + "Hello — DARK AI MCP is running offline. Ask me to plan, build a website, create an n8n agent, " +
      "generate a mobile starter, write a QA report, or give Selenium/Katalon code.";
  }
  const modeHint = mode && mode !== "general" ? " (mode: " + mode + ")" : "";
  return label + "I understood your request" + modeHint + ": \"" + String(message).slice(0, 300) + "\"\n\n" +
    "With a local model running I can answer this fully offline. Right now, try a specific tool: " +
    "darkai_plan, darkai_build_website, darkai_create_n8n_agent, darkai_mobile_starter, darkai_qa_report, " +
    "darkai_code_snippet, darkai_calculate, darkai_remember.";
}
function codeSnippet(topic) {
  const t = String(topic || "").toLowerCase();
  if (t.indexOf("katalon") >= 0 || t.indexOf("xray") >= 0) {
    return [
      "// Katalon Studio (Groovy) — map Tests under an Xray Test Execution created via API",
      "// Uses only Jira email + API token (no Xray client id/secret).",
      "import groovy.json.JsonSlurper",
      "def base = 'https://your-domain.atlassian.net'",
      "def auth = 'Basic ' + ('you@example.com:YOUR_JIRA_API_TOKEN'.bytes.encodeBase64().toString())",
      "// 1) Find the Test Execution issue key, 2) link each Test issue to it,",
      "// 3) verify with GET /rest/api/3/issue/{key}. Xray cloud GraphQL needs client credentials;",
      "//    without them, Jira issue links are the supported fallback — confirm in your Xray version.",
      "println 'Replace placeholders, run, and check the Test Execution issue links.'"
    ].join("\n");
  }
  if (t.indexOf("api") >= 0) {
    return [
      "// Java RestAssured API test skeleton",
      "import static io.restassured.RestAssured.*;",
      "import static org.hamcrest.Matchers.*;",
      "public class ApiTest {",
      "  @org.testng.annotations.Test public void health() {",
      "    given().baseUri(\"https://api.example.com\")",
      "      .when().get(\"/health\")",
      "      .then().statusCode(200).body(\"status\", equalTo(\"ok\"));",
      "  }",
      "}"
    ].join("\n");
  }
  return [
    "// Java Selenium + TestNG — explicit waits, no Thread.sleep",
    "import org.openqa.selenium.*;",
    "import org.openqa.selenium.chrome.ChromeDriver;",
    "import org.openqa.selenium.support.ui.*;",
    "import java.time.Duration;",
    "public class LoginTest {",
    "  @org.testng.annotations.Test public void login() {",
    "    WebDriver driver = new ChromeDriver();",
    "    try {",
    "      driver.get(\"https://example.com/login\");",
    "      WebDriverWait wait = new WebDriverWait(driver, Duration.ofSeconds(10));",
    "      wait.until(ExpectedConditions.visibilityOfElementLocated(By.id(\"username\")))",
    "          .sendKeys(\"demo\");",
    "      driver.findElement(By.id(\"password\")).sendKeys(\"demo\");",
    "      driver.findElement(By.cssSelector(\"button[type=submit]\")).click();",
    "      wait.until(ExpectedConditions.urlContains(\"/dashboard\"));",
    "    } finally { driver.quit(); }",
    "  }",
    "}"
  ].join("\n");
}

/* ---------------- generators ---------------- */
function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function slug(s) {
  return String(s || "darkai").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "darkai";
}
function buildWebsite(args) {
  const name = args.name || "My Business";
  const type = args.type || "business";
  const tagline = args.tagline || "Quality you can trust.";
  const theme = args.theme || "dark";
  const dark = theme !== "light";
  const bg = dark ? "#07090f" : "#f7f7fb";
  const fg = dark ? "#eef2ff" : "#141828";
  const accent = "#00f5ff";
  return "<!DOCTYPE html>\n<html lang=\"en\"><head><meta charset=\"utf-8\">" +
    "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">" +
    "<title>" + esc(name) + "</title><style>" +
    "body{margin:0;font-family:system-ui,sans-serif;background:" + bg + ";color:" + fg + "}" +
    "header{padding:64px 24px;text-align:center}h1{font-size:44px;margin:0 0 12px}" +
    ".tag{opacity:.85;font-size:19px}.btn{display:inline-block;margin-top:24px;padding:12px 22px;" +
    "border-radius:10px;background:" + accent + ";color:#001018;text-decoration:none;font-weight:700}" +
    "section{max-width:900px;margin:0 auto;padding:32px 24px}.grid{display:grid;" +
    "grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px}" +
    ".card{border:1px solid rgba(127,140,180,.35);border-radius:14px;padding:20px}" +
    "footer{text-align:center;padding:32px;opacity:.7}</style></head><body>" +
    "<header><h1>" + esc(name) + "</h1><p class=\"tag\">" + esc(tagline) + "</p>" +
    "<a class=\"btn\" href=\"#contact\">Get started</a></header>" +
    "<section><h2>About</h2><p>" + esc(name) + " is a " + esc(type) +
    " focused on fast, friendly, reliable service.</p></section>" +
    "<section><h2>Services</h2><div class=\"grid\">" +
    "<div class=\"card\"><h3>Service One</h3><p>Describe your first service here.</p></div>" +
    "<div class=\"card\"><h3>Service Two</h3><p>Describe your second service here.</p></div>" +
    "<div class=\"card\"><h3>Service Three</h3><p>Describe your third service here.</p></div>" +
    "</div></section>" +
    "<section id=\"contact\"><h2>Contact</h2><p>Email: hello@example.com<br>Phone: +91 00000 00000</p></section>" +
    "<footer>Built with DARK AI</footer></body></html>\n";
}
function buildN8n(args) {
  const name = args.name || "DARK AI Agent";
  const trigger = args.trigger || "webhook";
  const action = args.action || "process";
  const destination = args.destination || "";
  const triggerNode = trigger === "schedule"
    ? { parameters: { rule: { interval: [{ field: "hours", hoursInterval: 1 }] } },
        id: "trigger", name: "Schedule Trigger", type: "n8n-nodes-base.scheduleTrigger",
        typeVersion: 1.2, position: [240, 300] }
    : { parameters: { path: slug(name), httpMethod: "POST", responseMode: "onReceived" },
        id: "trigger", name: "Webhook", type: "n8n-nodes-base.webhook",
        typeVersion: 2, position: [240, 300], webhookId: slug(name) };
  const workflow = {
    name: name,
    nodes: [
      triggerNode,
      { parameters: { assignments: { assignments: [
          { id: "a1", name: "action", value: action, type: "string" },
          { id: "a2", name: "destination", value: destination, type: "string" },
          { id: "a3", name: "processedAt", value: "={{ $now.toISO() }}", type: "string" }
        ] } },
        id: "process", name: "DARK AI Process", type: "n8n-nodes-base.set",
        typeVersion: 3.4, position: [480, 300] },
      { parameters: { content: "Add your destination node here (email, Slack, Sheets, HTTP). " +
          "Destination: " + destination + ". Add credentials inside n8n only.",
          height: 120, width: 320 },
        id: "note", name: "Next step", type: "n8n-nodes-base.stickyNote",
        typeVersion: 1, position: [700, 180] }
    ],
    connections: {
      [triggerNode.name]: { main: [[{ node: "DARK AI Process", type: "main", index: 0 }]] }
    },
    settings: { executionOrder: "v1" },
    meta: { generatedBy: "darkai-mcp " + VERSION }
  };
  return JSON.stringify(workflow, null, 2);
}
function buildMobileStarter(args) {
  const appName = args.appName || "DarkApp";
  const platform = String(args.platform || "react-native").toLowerCase();
  const feature = args.feature || "main feature";
  if (platform.indexOf("flutter") >= 0) {
    return "// " + appName + " — Flutter starter (main.dart)\n" +
      "import 'package:flutter/material.dart';\n\n" +
      "void main() => runApp(const MyApp());\n\n" +
      "class MyApp extends StatelessWidget {\n  const MyApp({super.key});\n" +
      "  @override Widget build(BuildContext context) => MaterialApp(\n" +
      "    title: '" + appName.replace(/'/g, "") + "',\n" +
      "    theme: ThemeData.dark(),\n    home: const HomePage());\n}\n\n" +
      "class HomePage extends StatelessWidget {\n  const HomePage({super.key});\n" +
      "  @override Widget build(BuildContext context) => Scaffold(\n" +
      "    appBar: AppBar(title: const Text('" + appName.replace(/'/g, "") + "')),\n" +
      "    body: Center(child: Text('Feature: " + feature.replace(/'/g, "") + "')));\n}\n\n" +
      "// Checklist: flutter create, replace lib/main.dart, add navigation/API layer\n" +
      "// (keys on your server, never in the app), icons/splash, test on device, build release.\n";
  }
  return "// " + appName + " — React Native starter (App.tsx)\n" +
    "import React from 'react';\n" +
    "import { SafeAreaView, Text, View, StyleSheet } from 'react-native';\n\n" +
    "export default function App() {\n  return (\n    <SafeAreaView style={styles.root}>\n" +
    "      <View style={styles.box}>\n        <Text style={styles.title}>" + appName + "</Text>\n" +
    "        <Text style={styles.sub}>Feature: " + feature + "</Text>\n      </View>\n" +
    "    </SafeAreaView>\n  );\n}\n" +
    "const styles = StyleSheet.create({\n  root: { flex: 1, backgroundColor: '#07090f' },\n" +
    "  box: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },\n" +
    "  title: { color: '#fff', fontSize: 32, fontWeight: '700' },\n" +
    "  sub: { color: '#aab', marginTop: 8 }\n});\n\n" +
    "// Checklist: npx react-native init, replace App.tsx, add navigation/API layer\n" +
    "// (keys on your server, never in the app), icons/splash, test on device, build release.\n";
}
function buildQaReport(args) {
  const url = args.url || "https://example.com";
  const checks = Array.isArray(args.checks) ? args.checks : [
    { name: "Page loads", pass: true }, { name: "Mobile layout", pass: true },
    { name: "Forms submit", pass: false }, { name: "Console errors", pass: true }
  ];
  const passed = checks.filter((c) => c && c.pass).length;
  const score = checks.length ? Math.round((passed / checks.length) * 100) : 0;
  const lines = checks.map((c) => "| " + String(c.name || "check") + " | " +
    (c.pass ? "Pass" : "Fail") + " | " + String(c.note || "") + " |");
  return "# QA / Stability Report\n\n- URL: " + url + "\n- Date: " + new Date().toISOString() +
    "\n- Score: " + score + "% (" + passed + "/" + checks.length + " passed)\n\n" +
    "| Check | Result | Note |\n|---|---|---|\n" + lines.join("\n") + "\n\n" +
    "## Next steps\n- Fix failed checks first, retest on mobile + desktop.\n" +
    "- Add automated smoke tests (Selenium/Playwright) for critical flows.\n" +
    "- Note: this report structures your checks; it does not remotely scan the site.\n" +
    "\nGenerated by DARK AI MCP.\n";
}
function buildPlan(goal) {
  const g = String(goal || "your goal");
  return "# Plan: " + g + "\n\n" +
    "- [ ] Define done: what success looks like in one sentence\n" +
    "- [ ] List constraints: time, money, tools, people\n" +
    "- [ ] Break into 3-5 milestones with dates\n" +
    "- [ ] Do the smallest first step today (30 minutes)\n" +
    "- [ ] Daily check: progress, blocker, next action\n" +
    "- [ ] Review weekly; cut what is not working\n" +
    "- [ ] Ship / apply / publish, then improve from feedback\n\n" +
    "Generated offline by DARK AI MCP. Ask darkai_chat with a local model running for a detailed plan.\n";
}

/* ---------------- safe calculator (no eval) ---------------- */
function calculate(expr) {
  const s = String(expr || "");
  if (!s.trim()) throw new Error("expression is required");
  if (s.length > 500) throw new Error("expression too long");
  let i = 0;
  function peek() { return s[i]; }
  function skip() { while (i < s.length && /\s/.test(s[i])) i++; }
  function parseExpr() {
    let v = parseTerm();
    for (;;) { skip(); if (peek() === "+") { i++; v += parseTerm(); }
      else if (peek() === "-") { i++; v -= parseTerm(); } else return v; }
  }
  function parseTerm() {
    let v = parseFactor();
    for (;;) { skip(); if (peek() === "*") { i++; v *= parseFactor(); }
      else if (peek() === "/") { i++; const d = parseFactor(); if (d === 0) throw new Error("division by zero"); v /= d; }
      else if (peek() === "%") { i++; v %= parseFactor(); } else return v; }
  }
  function parseFactor() {
    skip();
    if (peek() === "-") { i++; return -parseFactor(); }
    if (peek() === "+") { i++; return parseFactor(); }
    let v = parsePrimary();
    skip();
    if (peek() === "^") { i++; v = Math.pow(v, parseFactor()); }
    return v;
  }
  function parsePrimary() {
    skip();
    if (peek() === "(") { i++; const v = parseExpr(); skip();
      if (peek() !== ")") throw new Error("missing closing parenthesis"); i++; return v; }
    const m = /^[0-9]*\.?[0-9]+([eE][+-]?[0-9]+)?/.exec(s.slice(i));
    if (m) { i += m[0].length; return parseFloat(m[0]); }
    const fn = /^(sqrt|abs|floor|ceil|round|pi|e)\b/.exec(s.slice(i));
    if (fn) {
      i += fn[0].length;
      if (fn[0] === "pi") return Math.PI;
      if (fn[0] === "e") return Math.E;
      skip(); if (peek() !== "(") throw new Error("expected ( after " + fn[0]);
      i++; const v = parseExpr(); skip();
      if (peek() !== ")") throw new Error("missing closing parenthesis"); i++;
      return Math[fn[0]](v);
    }
    throw new Error("unexpected character at position " + i + ": " + (peek() || "end"));
  }
  const result = parseExpr();
  skip();
  if (i < s.length) throw new Error("unexpected trailing input at position " + i);
  if (!isFinite(result)) throw new Error("result is not finite");
  return result;
}

/* ---------------- workspace file tools ---------------- */
function resolveInWorkspace(rel) {
  if (!CONFIG.workspace) throw new Error("DARKAI_WORKSPACE is not set in the MCP client config.");
  const root = fs.realpathSync(CONFIG.workspace);
  const target = path.resolve(root, String(rel || ""));
  if (target !== root && target.indexOf(root + path.sep) !== 0) {
    throw new Error("Path escapes DARKAI_WORKSPACE: " + rel);
  }
  return target;
}
function readWorkspaceFile(rel) {
  const target = resolveInWorkspace(rel);
  const real = fs.realpathSync(target);
  const root = fs.realpathSync(CONFIG.workspace);
  if (real !== root && real.indexOf(root + path.sep) !== 0) throw new Error("Symlink escapes workspace.");
  const stat = fs.statSync(real);
  if (!stat.isFile()) throw new Error("Not a file: " + rel);
  if (stat.size > 512 * 1024) throw new Error("File too large (max 512 KB).");
  return fs.readFileSync(real, "utf8");
}
function writeWorkspaceFile(rel, content) {
  if (!CONFIG.allowWrite) {
    throw new Error("File writing is disabled. Set DARKAI_ALLOW_WRITE=1 in the MCP client config to enable it.");
  }
  const target = resolveInWorkspace(rel);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  // Re-check after mkdir in case a symlink was involved.
  const realDir = fs.realpathSync(path.dirname(target));
  const root = fs.realpathSync(CONFIG.workspace);
  if (realDir !== root && realDir.indexOf(root + path.sep) !== 0) throw new Error("Path escapes workspace.");
  fs.writeFileSync(target, String(content == null ? "" : content), "utf8");
  return target;
}


/* ---------------- one-stop generators ---------------- */
const CODE_LANGUAGES = ["python","java","javascript","typescript","c","c++","c#","go","rust","php","ruby","kotlin","swift","dart","sql","html-css","groovy-katalon","selenium","shell","powershell","r","matlab","solidity"];
const CODE_TEMPLATES = {
  "python": "def main():\n    print('Hello from Dark AI')\n\nif __name__ == '__main__':\n    main()\n",
  "java": "public class Main {\n  public static void main(String[] args) {\n    System.out.println(\"Hello from Dark AI\");\n  }\n}\n",
  "javascript": "function main() { console.log('Hello from Dark AI'); }\nmain();\n",
  "typescript": "function main(): void { console.log('Hello from Dark AI'); }\nmain();\n",
  "c": "#include <stdio.h>\nint main(void){ printf(\"Hello from Dark AI\\n\"); return 0; }\n",
  "c++": "#include <iostream>\nint main(){ std::cout << \"Hello from Dark AI\\n\"; return 0; }\n",
  "c#": "using System;\nclass Program { static void Main(){ Console.WriteLine(\"Hello from Dark AI\"); } }\n",
  "go": "package main\nimport \"fmt\"\nfunc main(){ fmt.Println(\"Hello from Dark AI\") }\n",
  "rust": "fn main(){ println!(\"Hello from Dark AI\"); }\n",
  "php": "<?php\necho \"Hello from Dark AI\\n\";\n",
  "ruby": "puts 'Hello from Dark AI'\n",
  "kotlin": "fun main(){ println(\"Hello from Dark AI\") }\n",
  "swift": "print(\"Hello from Dark AI\")\n",
  "dart": "void main(){ print('Hello from Dark AI'); }\n",
  "sql": "-- Dark AI SQL starter\nSELECT 'Hello from Dark AI' AS message;\n",
  "html-css": "<!DOCTYPE html>\n<html><head><meta charset=\"utf-8\"><style>body{font-family:system-ui}</style></head><body><h1>Hello from Dark AI</h1></body></html>\n",
  "groovy-katalon": "// Katalon Studio (Groovy) starter\nprintln 'Hello from Dark AI'\n// Use WebUI keywords / CustomKeywords; keep Jira/Xray tokens in Katalon variables, never hardcode secrets.\n",
  "selenium": null, // filled from codeSnippet below at runtime
  "shell": "#!/usr/bin/env bash\nset -euo pipefail\necho \"Hello from Dark AI\"\n",
  "powershell": "Write-Host \"Hello from Dark AI\"\n",
  "r": "cat(\"Hello from Dark AI\\n\")\n",
  "matlab": "disp('Hello from Dark AI')\n",
  "solidity": "// SPDX-License-Identifier: MIT\npragma solidity ^0.8.20;\ncontract DarkAI { string public message = \"Hello from Dark AI\"; }\n"
};
function buildCodeStudio(args) {
  const language = String(args.language || "python").toLowerCase();
  const action = String(args.action || "generate").toLowerCase();
  const task = String(args.task || args.prompt || "starter program");
  const template = language === "selenium" ? codeSnippet("selenium") : (CODE_TEMPLATES[language] || CODE_TEMPLATES.python);
  const lines = ["# Dark AI Code Studio — " + language + " (" + action + ")", "", "Task: " + task, ""];
  if (action === "explain") lines.push("## Explanation guide", "- Read the entry point first, then data flow, inputs/outputs, and error paths.", "- Ask darkai_chat (Paid flagship/local model) for a line-by-line explanation of your pasted code.", "", "## Your code", "```", String(args.code || "(no code supplied)"), "```", "");
  else if (action === "debug") lines.push("## Debug checklist", "- Reproduce with the smallest input; capture the exact error + stack trace.", "- Check null/empty inputs, types, async timing, and environment/config.", "- Add one log/assert at a time; fix root cause, then add a regression test.", "", "## Your code / error", "```", String(args.code || "") + "\n" + String(args.error || ""), "```", "");
  else if (action === "convert") lines.push("Convert to: " + String(args.targetLanguage || "(set targetLanguage)"), "- Keep behaviour identical; translate types, error handling and libraries idiomatically.", "- Run the same tests before and after conversion.", "", "## Source code", "```", String(args.code || "(no code supplied)"), "```", "");
  else if (action === "test") lines.push("## Test scaffold guidance", "- Cover happy path, edge cases (empty, boundary, invalid), and failure paths.", "- Use the native test framework for " + language + " (pytest/JUnit/Jest/go test/cargo test/etc.).", "- Mock network/files; assert outputs and errors, not implementation details.", "");
  lines.push("## Starter template (" + language + ")", "```" + language, template, "```", "",
    "Next: describe the exact feature for full generation via darkai_chat with a Paid flagship/local model. Review and test generated code before production use; never hardcode secrets/API keys.");
  return lines.join("\n");
}
function asArray(v) { return Array.isArray(v) ? v : (v ? String(v).split(/\n|;/).map((x)=>x.trim()).filter(Boolean) : []); }
function buildReport(args) {
  const title = String(args.title || "Dark AI Report");
  const audience = String(args.audience || "general audience");
  const sections = asArray(args.sections).length ? asArray(args.sections) : ["Executive summary","Background","Findings","Analysis","Recommendations","Next steps"];
  const notes = String(args.notes || "");
  let out = "# " + title + "\n\n- Audience: " + audience + "\n- Date: " + new Date().toISOString().slice(0,10) + "\n- Prepared with Dark AI\n";
  if (notes) out += "\n## Source notes\n" + notes + "\n";
  sections.forEach((sec, i) => { out += "\n## " + (i+1) + ". " + sec + "\n\n" +
    (i === 0 ? "Summary for " + audience + ": state the purpose, key result, and decision needed in 3-5 lines.\n" :
     "- Key points for " + sec + " (add evidence, numbers, and sources).\n- Risks / unknowns and how they will be checked.\n"); });
  out += "\n## Appendix\n- Data sources, methods, and assumptions. Verify figures before sharing.\n";
  return out;
}
function buildPresentation(args) {
  const topic = String(args.topic || "Dark AI Presentation");
  const count = Math.max(1, Math.min(30, parseInt(args.slides || args.slideCount || 6, 10) || 6));
  const audience = String(args.audience || "general audience");
  const titles = [topic, "Why it matters", "Problem", "Solution", "How it works", "Benefits", "Demo / example", "Roadmap", "Risks & answers", "Call to action"];
  const slides = [];
  for (let i = 0; i < count; i++) {
    const t = i === count - 1 && count > 1 ? "Call to action" : (titles[i] || ("Point " + (i+1)));
    slides.push({ title: t, bullets: i === 0 ? ["For " + audience, "Presented with Dark AI"] :
      ["Key point about " + t.toLowerCase(), "Evidence / example", "So what for " + audience],
      notes: "Speaker notes: explain " + t + " in 30-60 seconds; invite questions." });
  }
  const outline = slides.map((s2,i)=> (i+1) + ". " + s2.title + " — " + s2.bullets.join("; ")).join("\n");
  const deck = "<!DOCTYPE html>\n<html lang=\"en\"><head><meta charset=\"utf-8\"><title>" + esc(topic) + "</title>" +
    "<style>body{margin:0;font-family:system-ui;background:#07090f;color:#eef2ff}.slide{display:none;min-height:100vh;padding:8vh 10vw;box-sizing:border-box}.slide.active{display:block}h1{font-size:48px}li{font-size:26px;margin:14px 0}.notes{opacity:.65;margin-top:40px;font-size:16px}.hint{position:fixed;bottom:16px;right:20px;opacity:.6}</style></head><body>" +
    slides.map((s2,i)=> "<section class=\"slide" + (i===0?" active":"") + "\"><h1>" + esc(s2.title) + "</h1><ul>" +
      s2.bullets.map((b)=>"<li>"+esc(b)+"</li>").join("") + "</ul><p class=\"notes\">" + esc(s2.notes) + "</p></section>").join("") +
    "<div class=\"hint\">Arrow keys / Space to navigate</div><script>let i=0;const s=[...document.querySelectorAll('.slide')];" +
    "addEventListener('keydown',e=>{if(['ArrowRight',' '].includes(e.key))i=Math.min(s.length-1,i+1);if(e.key==='ArrowLeft')i=Math.max(0,i-1);s.forEach((x,j)=>x.classList.toggle('active',j===i));});</script></body></html>\n";
  return { outline, deck, slides };
}
function buildImageStudio(args) {
  const prompt = String(args.prompt || "a premium product photo");
  const style = String(args.style || "photorealistic, high detail");
  const size = String(args.size || "1024x1024");
  const action = String(args.action || "generate");
  const config = { provider: String(args.provider || "openai-images"), action, model: String(args.model || "gpt-image-1"),
    prompt: prompt + ", " + style, negativePrompt: String(args.negativePrompt || "blurry, distorted, watermark"),
    size, editInstructions: action === "edit" ? String(args.editInstructions || "Describe the exact change; keep everything else unchanged; supply the source image to the provider.") : null };
  const text = "# Dark AI Image Studio\n\n## Prompt\n" + config.prompt + "\n\n## Provider request plan (honest)\n" +
    "- Live image create/edit needs Full Paid + your provider API key (e.g. OPENAI_API_KEY for OpenAI Images, BYOK — provider bills you separately) or a local Stable Diffusion setup. Demo has no live image API.\n" +
    "- Edit: upload the source image (+ mask if supported) to the provider with the edit instructions; Dark AI MCP does not fake an edited image.\n" +
    "- Check provider content policy, image rights, and cost per image before generating at scale.\n\n## Config JSON\n```json\n" +
    JSON.stringify(config, null, 2) + "\n```\n";
  return { config, text };
}
function srtTime(sec) { const h=String(Math.floor(sec/3600)).padStart(2,"0"), m=String(Math.floor(sec%3600/60)).padStart(2,"0"), s2=String(Math.floor(sec%60)).padStart(2,"0"); return h+":"+m+":"+s2+",000"; }
function buildVideoPlan(args) {
  const topic = String(args.topic || args.prompt || "Dark AI video");
  const duration = Math.max(5, Math.min(3600, parseInt(args.durationSeconds || 60, 10) || 60));
  const scenes = Math.max(2, Math.min(12, Math.round(duration / 10)));
  const per = Math.max(3, Math.floor(duration / scenes));
  let script = "# Dark AI Video Studio — " + topic + "\n\nDuration target: " + duration + "s\n\n## Script + storyboard + shot list\n";
  let srt = "";
  for (let i = 0; i < scenes; i++) {
    const start = i * per, end = i === scenes - 1 ? duration : (i + 1) * per;
    const line = i === 0 ? "Hook: " + topic : i === scenes - 1 ? "Call to action: try Dark AI Paid." : "Scene " + (i+1) + ": show " + topic + " step " + i + ".";
    script += "\n### Scene " + (i+1) + " (" + start + "s-" + end + "s)\n- Visual/shot: " + (i===0?"close-up hook":i===scenes-1?"logo + CTA":"screen/action shot") + "\n- Voiceover: " + line + "\n- On-screen text: " + topic + "\n";
    srt += (i+1) + "\n" + srtTime(start) + " --> " + srtTime(end) + "\n" + line + "\n\n";
  }
  const ffmpeg = ["# ffmpeg commands (install ffmpeg locally; run in your workspace)",
    "ffmpeg -i input.mp4 -ss 00:00:00 -to 00:00:" + String(Math.min(59,duration)).padStart(2,"0") + " -c copy trimmed.mp4  # trim",
    "ffmpeg -f concat -safe 0 -i list.txt -c copy merged.mp4  # merge (list.txt: file 'a.mp4' lines)",
    "ffmpeg -i input.mp4 -vf subtitles=captions.srt -c:a copy captioned.mp4  # burn captions",
    "ffmpeg -i input.mp4 -vf scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2 -c:a copy vertical.mp4  # resize 9:16",
    "ffmpeg -i input.mp4 -vf scale=1920:1080 -c:a copy horizontal.mp4  # resize 16:9"].join("\n");
  const text = script + "\n## SRT captions\n```srt\n" + srt + "```\n\n## Edit commands\n```bash\n" + ffmpeg + "\n```\n\n" +
    "Honest note: live AI video generation/editing needs Full Paid + a video provider API key (BYOK, provider bills separately, queues/limits apply) or local ffmpeg editing of your own footage. Demo has no live video API and no downloads. Provider presets: use the provider's text-to-video/image-to-video API with the script/storyboard above as the prompt pack.\n";
  return { text, srt, ffmpeg };
}
const INTEGRATIONS = {
  "rest-api": ["API key / OAuth2 / Bearer token", "Base URL + endpoints"],
  "webhooks": ["Shared signing secret", "Public HTTPS endpoint"],
  "n8n": ["n8n instance + credentials inside n8n", "Webhook URL"],
  "zapier-make": ["Zapier/Make account + app connections", "Webhook trigger"],
  "github": ["GitHub token / GitHub App (least privilege)", "Repo owner/name"],
  "google-sheets": ["Google OAuth2", "Spreadsheet ID"],
  "google-docs": ["Google OAuth2", "Document ID"],
  "google-drive": ["Google OAuth2", "Folder ID"],
  "slack": ["Slack bot token + signing secret", "Workspace/channel ID"],
  "discord": ["Discord bot token / webhook URL", "Guild/channel ID"],
  "telegram": ["Telegram bot token (BotFather)", "Chat ID"],
  "whatsapp-business": ["Meta WhatsApp Business API token + phone number ID", "Approved message templates"],
  "email": ["SMTP credentials or email API key", "Sender domain SPF/DKIM"],
  "sql-database": ["Database connection string (server-side only)", "Read-only user preferred"],
  "paypal": ["PayPal client ID/secret + webhook ID", "Business account"],
  "razorpay": ["Razorpay key ID/secret + webhook secret", "KYC-completed account"],
  "paddle": ["Paddle API key + webhook secret", "Merchant account"],
  "crm": ["CRM API key/OAuth (HubSpot/Salesforce/etc.)", "Pipeline/object IDs"],
  "custom-mcp": ["MCP server command/URL + env", "Client config (Claude/Cursor/VS Code)"]
};
function buildIntegration(args) {
  const service = String(args.service || "rest-api").toLowerCase();
  const info = INTEGRATIONS[service] || INTEGRATIONS["rest-api"];
  const config = { service, name: String(args.name || ("darkai-" + service)), authType: info[0],
    requiredFromYou: info, env: {}, webhook: { verifySignature: true, idempotencyKey: true },
    testSteps: ["Create the account/app on the official provider site", "Create least-privilege key/OAuth and store it in env/secret manager only",
      "Run a read-only test call", "Send a test webhook/event and verify signature", "Enable writes only after tests pass"],
    securityWarnings: ["Never paste secrets in chat, code, or git", "Use least-privilege scopes and rotate keys",
      "Verify webhook signatures; add rate limits, retries with backoff, and audit logs",
      "Integrations need your keys/OAuth/webhooks/permissions and provider approval; Dark AI cannot bypass them"] };
  config.env[service.toUpperCase().replace(/[^A-Z0-9]+/g,"_") + "_API_KEY"] = "<set in env/secret manager, never commit>";
  return "# Dark AI Integrations Hub — " + service + "\n\nAuth: " + info[0] + "\n\n```json\n" + JSON.stringify(config, null, 2) + "\n```\n";
}
function buildExam(args) {
  const subject = String(args.subject || "General Knowledge");
  const level = String(args.level || "intermediate");
  const count = Math.max(1, Math.min(100, parseInt(args.count || args.questionCount || 10, 10) || 10));
  const type = String(args.type || args.questionType || "mcq").toLowerCase();
  const duration = parseInt(args.durationMinutes || 60, 10) || 60;
  const pass = Math.max(1, Math.min(100, parseInt(args.passPercent || 40, 10) || 40));
  const topics = asArray(args.topics).length ? asArray(args.topics) : [subject + " fundamentals", subject + " key concepts", subject + " applications", subject + " problem solving"];
  const questions = [], key = [];
  for (let i = 0; i < count; i++) {
    const topic = topics[i % topics.length];
    if (type === "short-answer" || type === "short") {
      questions.push({ id: i+1, type: "short-answer", question: "Explain " + topic + " at " + level + " level with one example. (Q" + (i+1) + ")" });
      key.push({ id: i+1, answer: "Model answer: definition of " + topic + ", key points, correct example; award marks for accuracy + example." });
    } else {
      const correct = "Correct concept of " + topic;
      const options = [correct, "Common misconception about " + topic, "Unrelated concept", "Opposite of " + topic];
      // Rotate correct position deterministically so the key is not always A.
      const shift = i % 4; const rotated = options.slice(shift).concat(options.slice(0, shift));
      const letter = "ABCD"[rotated.indexOf(correct)];
      questions.push({ id: i+1, type: "mcq", question: "Q" + (i+1) + ". Which statement best describes " + topic + " (" + level + ")?",
        options: rotated.map((o,j)=> "ABCD"[j] + ". " + o) });
      key.push({ id: i+1, answer: letter, answerText: correct });
    }
  }
  const header = "# Exam: " + subject + " (" + level + ")\n\n- Questions: " + count + " (" + type + ")\n- Duration: " + duration + " minutes\n- Pass: " + pass + "%\n\n" +
    "## Instructions\n- Answer all questions. No books/phones/other people unless the teacher allows them.\n- Teacher: share only this exam file with students; keep the answer key separate.\n- Anti-cheat basics: timed session, one attempt, shuffled questions/options, random question bank, honour declaration. Camera proctoring needs explicit consent + a backend (future) and is not cheat-proof.\n";
  const examText = header + "\n## Questions\n" + questions.map((q)=> "\n" + q.question + (q.options ? "\n" + q.options.join("\n") : "\nAnswer: ________________________________________")).join("\n") + "\n";
  const keyText = "# Answer key — " + subject + " (teacher only, do not share with students)\n\n" +
    key.map((k)=> k.id + ". " + k.answer + (k.answerText ? " — " + k.answerText : "")).join("\n") + "\n\nPass mark: " + pass + "%\n";
  return { examText, keyText, questions, key, pass, subject, level };
}
function normalizeAnswer(v) { return String(v == null ? "" : (typeof v === "object" ? (v.answer ?? v.value ?? "") : v)).trim().toLowerCase().replace(/\s+/g, " "); }
function gradeExam(args) {
  const questions = Array.isArray(args.questions) ? args.questions : [];
  const keyArr = Array.isArray(args.answerKey) ? args.answerKey : (Array.isArray(args.answers) ? args.answers : []);
  const student = Array.isArray(args.studentAnswers) ? args.studentAnswers : [];
  const pass = Math.max(1, Math.min(100, parseInt(args.passPercent || 40, 10) || 40));
  const total = Math.max(questions.length, keyArr.length);
  if (!total) throw new Error("questions/answerKey are required for grading");
  let correct = 0; const lines = [];
  for (let i = 0; i < total; i++) {
    const expectedRaw = keyArr[i] !== undefined ? keyArr[i] : (questions[i] && (questions[i].answer ?? questions[i].correctAnswer));
    const expected = normalizeAnswer(expectedRaw);
    const expectedText = normalizeAnswer(expectedRaw && typeof expectedRaw === "object" ? (expectedRaw.answerText || "") : "");
    const got = normalizeAnswer(student[i]);
    const gotLetter = /^[a-d]$/.test(got) ? got : (/^([a-d])[.)]/.test(got) ? got[0] : "");
    const ok = !!got && (got === expected || (gotLetter && gotLetter === expected) || (expectedText && got === expectedText));
    if (ok) correct++;
    lines.push((i+1) + ". " + (ok ? "Correct" : "Incorrect") + " — your answer: " + (student[i] ?? "(blank)") +
      (ok ? "" : "; correct answer: " + (typeof expectedRaw === "object" ? (expectedRaw.answer + (expectedRaw.answerText ? " — " + expectedRaw.answerText : "")) : expectedRaw)));
  }
  const percent = Math.round((correct / total) * 100);
  const passedExam = percent >= pass;
  let out = "# Exam result" + (args.studentName ? " — " + args.studentName : "") + "\n\nScore: " + correct + "/" + total +
    " (" + percent + "%)\nPass mark: " + pass + "%\nResult: " + (passedExam ? "PASS" : "FAIL") + "\n\n## Per-question feedback\n" + lines.join("\n") + "\n";
  if (passedExam) out += "\n## Certificate\nThis certifies that " + String(args.studentName || "the student") +
    " passed " + String(args.subject || "the Dark AI exam") + " with " + percent + "% on " + new Date().toISOString().slice(0,10) + ". — Dark AI Exam Center\n";
  else out += "\nKeep practising the incorrect topics above and retake when your teacher allows.\n";
  return out;
}

/* ---------------- personal assistant / appointments / deals ----------------
 * Honesty rules: these tools prepare plans, drafts, booking requests and
 * deal-search plans. Actual booking, sending or paying happens only through
 * a connected service/API/OAuth account with the user's approval, and an
 * appointment is NOT booked until the provider confirms it. Deal output
 * contains no live prices or availability; finding the live cheapest price
 * needs a live search/API/backend/browser check at booking time. */
const ASSISTANT_SAFETY = "Access is per service (least privilege, OAuth/API key in settings/env only, never passwords/OTP in chat). " +
  "Dark AI must ask for your approval before sending, booking, paying or deleting anything, and keep an audit log of what was done, when, and with whose approval. " +
  "Your calendar, contacts, messages and location are private: share only what a task needs and revoke access any time.";
function taskList(v) {
  if (Array.isArray(v)) return v.map((t) => {
    if (t && typeof t === "object") return {
      title: String(t.title || t.task || t.name || "Task"),
      priority: String(t.priority || "normal").toLowerCase(),
      time: t.time ? String(t.time) : "", duration: t.duration ? String(t.duration) : "",
      notes: t.notes ? String(t.notes) : ""
    };
    return { title: String(t), priority: "normal", time: "", duration: "", notes: "" };
  }).filter((t) => t.title.trim());
  return asArray(v).map((t) => ({ title: t, priority: "normal", time: "", duration: "", notes: "" }));
}
function priorityRank(p) { return p === "high" || p === "urgent" ? 0 : p === "low" ? 2 : 1; }
function addMinutesToClock(clock, mins) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(clock || "09:00"));
  let total = (m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : 540) + mins;
  total = ((total % 1440) + 1440) % 1440;
  return String(Math.floor(total / 60)).padStart(2, "0") + ":" + String(total % 60).padStart(2, "0");
}
function buildDayPlan(args) {
  let tasks = taskList(args.tasks);
  const priorities = asArray(args.priorities);
  if (!tasks.length && priorities.length) tasks = taskList(priorities);
  if (!tasks.length) throw new Error("tasks are required (list your tasks for the day)");
  const date = String(args.date || new Date().toISOString().slice(0, 10));
  const startTime = String(args.startTime || "09:00");
  const sorted = tasks.slice().sort((a, b) => priorityRank(a.priority) - priorityRank(b.priority));
  const top = sorted.filter((t) => priorityRank(t.priority) === 0);
  let cursor = startTime;
  const schedule = sorted.map((t) => {
    const durMins = parseInt(t.duration, 10) || 60;
    const when = t.time || cursor;
    if (!t.time) cursor = addMinutesToClock(cursor, durMins + 15);
    return "- " + when + " — " + t.title + " (" + t.priority + " priority" +
      (t.duration ? ", " + t.duration : "") + ")" + (t.notes ? " — " + t.notes : "");
  });
  let out = "# Dark AI Personal Assistant — Day Plan (" + date + ")\n\n" +
    "## Top priorities\n" + (top.length ? top.map((t) => "- " + t.title).join("\n") :
      sorted.slice(0, 3).map((t) => "- " + t.title).join("\n")) + "\n\n" +
    "## Suggested schedule (adjust to your real timings)\n" + schedule.join("\n") + "\n\n" +
    "## To-do checklist\n" + sorted.map((t) => "- [ ] " + t.title + " (" + t.priority + ")").join("\n") + "\n\n" +
    "## Reminders to set\n" + sorted.map((t) => "- Reminder before: " + t.title +
      (t.time ? " (at " + addMinutesToClock(t.time, -30) + ", 30 minutes before " + t.time + ")" :
        " (set 30 minutes before its scheduled block)")).join("\n") + "\n";
  const draftRequests = asArray(args.draftRequests);
  if (args.includeDrafts || draftRequests.length) {
    const drafts = draftRequests.length ? draftRequests :
      sorted.slice(0, 3).map((t) => "update about: " + t.title);
    out += "\n## Email / message drafts (review before sending — nothing has been sent)\n" +
      drafts.map((d, i) => "\n### Draft " + (i + 1) + ": " + d + "\n" +
        "Subject: " + d + "\n\nHello,\n\nI am writing about " + d + ". " +
        "[Add the exact details, date/time and what you need from them.]\n\n" +
        "Please let me know if this works for you. Thank you.\n\nBest regards,\n[Your name]\n").join("") +
      "\nSending a draft needs your connected email/message account (OAuth/API) and your approval of the exact recipient and text. Dark AI never claims a message was sent without provider confirmation.\n";
  }
  if (args.notes) out += "\n## Notes\n" + String(args.notes) + "\n";
  out += "\n## Day-to-day help Dark AI can prepare\n- Day plans, to-do lists and reminder lists like this one\n" +
    "- Appointment booking requests, call scripts and calendar (.ics) files (darkai_create_appointment)\n" +
    "- Deal search plans for shopping, hotels, flights and travel (darkai_find_deals)\n" +
    "- Email/message drafts, summaries, reports and checklists\n\n" + ASSISTANT_SAFETY + "\n";
  return out;
}
function icsEscape(s) {
  return String(s == null ? "" : s).replace(/\\/g, "\\\\").replace(/;/g, "\\;")
    .replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}
function icsStamp(d) {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}
function buildAppointment(args) {
  const type = String(args.type || "other").toLowerCase();
  const provider = String(args.provider || "Provider");
  const date = String(args.date || "");
  const time = String(args.time || "");
  const contact = String(args.contact || "");
  const notes = String(args.notes || "");
  const name = String(args.name || "[Your name]");
  const duration = Math.max(5, Math.min(1440, parseInt(args.durationMinutes || 60, 10) || 60));
  const location = String(args.location || provider);
  const start = new Date(date + "T" + (time || "10:00") + ":00");
  const startOk = /^\d{4}-\d{2}-\d{2}$/.test(date) && !isNaN(start.getTime());
  const end = startOk ? new Date(start.getTime() + duration * 60000) : null;
  const summary = type + " appointment — " + provider;
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Dark AI//Appointment//EN",
    "BEGIN:VEVENT",
    "UID:" + slug(provider + "-" + type + "-" + date + "-" + time) + "@darkai",
    "DTSTAMP:" + icsStamp(new Date()),
    startOk ? "DTSTART:" + icsStamp(start) : "DTSTART;VALUE=DATE:" + date.replace(/-/g, ""),
    startOk ? "DTEND:" + icsStamp(end) : "DTEND;VALUE=DATE:" + date.replace(/-/g, ""),
    "SUMMARY:" + icsEscape(summary),
    "LOCATION:" + icsEscape(location),
    "DESCRIPTION:" + icsEscape("Booking request prepared by Dark AI. NOT booked until " + provider +
      " confirms. Contact: " + (contact || "to confirm") + ". Notes: " + (notes || "none")),
    "BEGIN:VALARM", "TRIGGER:-P1D", "ACTION:DISPLAY",
    "DESCRIPTION:" + icsEscape("Tomorrow: " + summary + " (check provider confirmation)"), "END:VALARM",
    "BEGIN:VALARM", "TRIGGER:-PT1H", "ACTION:DISPLAY",
    "DESCRIPTION:" + icsEscape("In 1 hour: " + summary), "END:VALARM",
    "END:VEVENT", "END:VCALENDAR", ""].join("\r\n");
  const text = "# Dark AI Appointment — booking request (" + type + ")\n\n" +
    "**Status: NOT BOOKED.** This is a booking request pack prepared for you. The appointment is booked only when " +
    provider + " confirms it (confirmation number / confirmed date-time). Dark AI never claims booked, sent or paid without that confirmation.\n\n" +
    "- Provider: " + provider + "\n- Type: " + type + "\n- Requested date/time: " + date + " " + time +
    " (" + duration + " minutes)\n- Contact: " + (contact || "[add provider phone/email]") +
    "\n- Location: " + location + "\n- Notes: " + (notes || "none") + "\n\n" +
    "## Call script\n\"Hello, I am " + name + ". I would like to book a " + type + " appointment" +
    (provider ? " with " + provider : "") + " on " + date + " at " + time + ". " +
    (notes ? "Note: " + notes + ". " : "") +
    "Is that time available? Please confirm the exact date, time, address, cost/fees and any preparation needed, " +
    "and share a confirmation number. Thank you.\"\n\n" +
    "## Email / message draft (review and approve before sending — nothing has been sent)\n" +
    "Subject: Appointment request — " + type + " on " + date + " at " + time + "\n\n" +
    "Hello " + provider + " team,\n\nI am " + name + ". I would like to request a " + type +
    " appointment on " + date + " at " + time + "." + (notes ? " Note: " + notes + "." : "") +
    "\nPlease confirm availability, exact time, address, fees and any preparation needed, with a confirmation number.\n\nThank you,\n" + name + "\n\n" +
    "## Calendar file (.ics content — Paid can save it as a file)\n```ics\n" + ics + "```\n" +
    "## Reminder plan\n- 1 day before: confirm the provider has confirmed; check address, fees and documents to carry.\n" +
    "- 1 hour before: leave-home / join-call reminder.\n- After: note the outcome and any follow-up date.\n\n" +
    "## Confirmation checklist (tick only after the provider confirms)\n" +
    "- [ ] Provider confirmed exact date and time\n- [ ] Confirmation number received: ______\n" +
    "- [ ] Address / call link confirmed\n- [ ] Fees / payment method confirmed (pay only after your approval)\n" +
    "- [ ] Preparation needed (documents, fasting, reports, etc.): ______\n- [ ] Calendar event added from the .ics file\n" +
    "- [ ] Cancellation / reschedule policy noted\n\n" +
    "Actual booking/sending/paying happens only via a connected service/API/OAuth account or you contacting the provider, always with your approval first. " +
    ASSISTANT_SAFETY + "\n";
  return { text, ics };
}
function searchLinks(category, q, args) {
  const enc = encodeURIComponent;
  const links = [];
  const dest = String(args.destination || "");
  const origin = String(args.origin || "");
  const adults = parseInt(args.travellers || args.travelers || 1, 10) || 1;
  const flightQuery = (origin ? origin + " to " : "") + (dest || q) +
    (args.departDate ? " " + args.departDate : "") + (args.returnDate ? " return " + args.returnDate : "");
  if (category === "flight" || category === "travel") {
    links.push(["Google Flights (search)", "https://www.google.com/travel/flights?q=" + enc("Flights " + flightQuery)]);
    links.push(["Skyscanner (search)", "https://www.skyscanner.com/transport/flights/?q=" + enc(flightQuery)]);
    links.push(["Expedia Flights (search)", "https://www.expedia.com/Flights-Search?mode=search&leg1=from:" +
      enc(origin || "") + ",to:" + enc(dest || q) + (args.departDate ? ",departure:" + enc(args.departDate) : "") +
      "&passengers=adults:" + adults]);
  }
  if (category === "hotel" || category === "travel") {
    let booking = "https://www.booking.com/searchresults.html?ss=" + enc(dest || q) + "&group_adults=" + adults;
    if (args.checkIn) booking += "&checkin=" + enc(args.checkIn);
    if (args.checkOut) booking += "&checkout=" + enc(args.checkOut);
    links.push(["Booking.com (search)", booking]);
    links.push(["Agoda (search)", "https://www.agoda.com/search?q=" + enc(dest || q) +
      (args.checkIn ? "&checkIn=" + enc(args.checkIn) : "") + (args.checkOut ? "&checkOut=" + enc(args.checkOut) : "") +
      "&adults=" + adults]);
    links.push(["Expedia Hotels (search)", "https://www.expedia.com/Hotel-Search?destination=" + enc(dest || q) +
      (args.checkIn ? "&startDate=" + enc(args.checkIn) : "") + (args.checkOut ? "&endDate=" + enc(args.checkOut) : "") +
      "&adults=" + adults]);
  }
  if (category === "shopping") {
    links.push(["Amazon India (search)", "https://www.amazon.in/s?k=" + enc(q)]);
    links.push(["Amazon.com (search)", "https://www.amazon.com/s?k=" + enc(q)]);
    links.push(["Flipkart (search)", "https://www.flipkart.com/search?q=" + enc(q)]);
  }
  return links;
}
function buildDeals(args) {
  const category = String(args.category || "shopping").toLowerCase();
  const product = String(args.product || "");
  const destination = String(args.destination || "");
  const q = product || destination || "deal";
  const budget = args.budget != null && args.budget !== "" ? String(args.budget) : "";
  const currency = String(args.currency || "");
  const travellers = parseInt(args.travellers || args.travelers || 1, 10) || 1;
  const dates = String(args.dates || [args.departDate || args.checkIn, args.returnDate || args.checkOut]
    .filter(Boolean).join(" to ") || "");
  const links = searchLinks(category, q, args);
  const alertTracker = {
    category, query: q, origin: String(args.origin || "") || null,
    destination: destination || null, dates: dates || null,
    budget: budget || null, currency: currency || null, travellers,
    targetTotalPrice: budget || null, checkEvery: "daily until booked/bought",
    observations: [{ checkedAt: null, source: null, headlinePrice: null, taxesFees: null,
      totalPrice: null, cancellation: null, link: null, notes: "Fill from live search results only" }],
    note: "No live prices are stored by Dark AI here. Record only prices you saw in a live search, with the time checked."
  };
  let out = "# Dark AI Deals Finder — " + category + " search plan\n\n" +
    "**No live prices or availability are shown here, and none are fabricated.** Prices change by the minute; " +
    "the live cheapest deal can only be found with a live search/API/backend/browser check at booking time. " +
    "Use the search links below, compare the final total, and approve before any booking or payment.\n\n" +
    "- Looking for: " + q + (args.origin ? "\n- From: " + args.origin : "") +
    (destination ? "\n- Destination: " + destination : "") + (dates ? "\n- Dates: " + dates : "") +
    (budget ? "\n- Budget: " + (currency ? currency + " " : "") + budget : "") +
    "\n- Travellers: " + travellers +
    (args.preferences ? "\n- Preferences: " + String(args.preferences) : "") + "\n\n" +
    "## Search plan (best and cheapest, honestly)\n" +
    "1. Open every search link below and note the final total price, not the headline price.\n" +
    "2. Try flexible dates/times and nearby airports/areas — one day can change the total a lot.\n" +
    "3. Compare like-for-like: same dates, travellers, room/flight class, baggage, cancellation terms.\n" +
    "4. Check the official airline/hotel/brand site too; sometimes direct booking is cheaper or safer.\n" +
    "5. Apply coupons, bank/card offers and loyalty points only on the official checkout page.\n" +
    "6. Screenshot the final total + cancellation terms before paying; re-check the total on the payment page.\n" +
    "7. Book/buy only after your approval. Dark AI never claims booked/paid without provider confirmation.\n\n" +
    "## Deep-link searches (open and confirm route, dates and travellers on the site)\n" +
    links.map((l) => "- " + l[0] + ": " + l[1]).join("\n") + "\n\n" +
    "## Comparison table (fill from live results)\n" +
    "| Source | Option | Headline price | Taxes/fees | Baggage/extras | Final total | Cancellation | Checked at | Link |\n" +
    "|---|---|---|---|---|---|---|---|---|\n|  |  |  |  |  |  |  |  |  |\n|  |  |  |  |  |  |  |  |  |\n|  |  |  |  |  |  |  |  |  |\n\n" +
    "## Total-cost checklist (the cheapest headline is often not the cheapest total)\n" +
    "- [ ] Taxes, service fees, resort/property fees and payment/convenience fees included\n" +
    "- [ ] Baggage: cabin + checked bags, seat selection, meals (flights)\n" +
    "- [ ] Cancellation / change / refund terms and deadline noted\n" +
    "- [ ] Check-in/check-out times, late-arrival policy, breakfast, parking, Wi-Fi (hotels)\n" +
    "- [ ] Delivery charges, installation, warranty, return window (shopping)\n" +
    "- [ ] Currency conversion and card foreign-transaction charges\n" +
    "- [ ] Seller/airline/hotel ratings and recent reviews checked\n" +
    "- [ ] Final total within budget" + (budget ? " (" + (currency ? currency + " " : "") + budget + ")" : "") + "\n\n" +
    "## Price-alert tracker (structure — Paid can save it as JSON)\n```json\n" +
    JSON.stringify(alertTracker, null, 2) + "\n```\n" +
    "Re-run the searches on your chosen schedule, record each live total with the time checked, and buy/book when the total hits your target — after your approval.\n";
  if (category === "travel") {
    out += "\n## Travel itinerary skeleton" + (destination ? " — " + destination : "") + "\n" +
      "- Before: passport/visa/ID, tickets, hotel confirmation, travel insurance, payment cards + some cash\n" +
      "- Day 0 (travel): reach airport/station early; keep confirmation numbers and hotel address offline\n" +
      "- Day 1: arrive, check in, light sightseeing near the hotel, early rest\n" +
      "- Middle days: one main sight + one backup per day; group nearby places; keep one flexible slot\n" +
      "- Last day: check out on time, baggage storage if needed, reach departure point with buffer\n" +
      "- Budget lines: transport, stay, food, local travel, activities, shopping, emergency buffer\n" +
      "- Documents checklist: ID/passport, tickets, hotel voucher, insurance, emergency contacts\n";
  }
  out += "\n" + ASSISTANT_SAFETY + "\n";
  return { text: out, alertTracker };
}

/* ---------------- everyday life automation ----------------
 * "Everything a normal person does manually" — prepared as step plans,
 * templates and drafts. Honest limits: physical presence, government/bank
 * OTP/KYC/biometric steps, and medical/legal/financial decisions remain
 * with the user and qualified professionals. */
const EVERYDAY_CATEGORIES = {
  home_family: { label: "Home & Family",
    examples: ["grocery list and weekly meal plan", "household chore rota", "school/activity reminders for kids", "home repair/service booking request", "family event planning"],
    access: "Calendar, contacts, shopping/notes apps you connect (per service, least privilege)",
    template: "Household plan for [task]: who does what, by when, shopping/items needed, reminders, backup plan if someone is busy." },
  money: { label: "Money",
    examples: ["monthly budget and expense tracker", "bill due-date reminders", "EMI/loan comparison sheet", "invoice and payment reminder drafts", "savings goal plan"],
    access: "Spreadsheet/notes you provide; bank/payment access only via official OAuth/API you approve — never OTP, PIN or password in chat",
    template: "Money plan for [task]: income, fixed costs, variable costs, due dates, target saving, weekly check. Amounts: [fill from your records].",
    disclaimer: "Money disclaimer: budgeting and comparison help only, not financial advice. Verify figures with your bank/statements and take advice from a qualified financial professional before investing, borrowing or signing." },
  health: { label: "Health",
    examples: ["doctor appointment request", "medicine reminder list", "health record summary to carry", "fitness and meal routine plan", "lab report questions for your doctor"],
    access: "Calendar and health notes you choose to share; health apps only via official OAuth/API you approve",
    template: "Health organiser for [task]: symptoms/history to tell the doctor, medicines list, reports to carry, questions to ask, follow-up date.",
    disclaimer: "Health disclaimer: organisation and reminders only, not medical advice, diagnosis or treatment. Medical decisions remain with you and your doctor; in an emergency contact local emergency services." },
  education: { label: "Education",
    examples: ["study timetable", "homework help plan", "exam revision checklist", "course/college application checklist", "notes summary and flashcards"],
    access: "Notes/documents you attach; school/college portals only with your own login on the official site",
    template: "Study plan for [task]: syllabus topics, daily timetable, revision rounds, mock tests, weak-topic list." },
  work_business: { label: "Work & Business",
    examples: ["daily work plan and meeting prep", "email/report/presentation drafts", "invoice and quotation drafts", "customer follow-up list", "job application tracker"],
    access: "Email, calendar, documents and CRM you connect per service with least privilege; employer systems only if your employer allows it",
    template: "Work plan for [task]: goal, stakeholders, deliverable, deadline, draft outline, follow-up date." },
  travel: { label: "Travel",
    examples: ["trip itinerary", "flight/hotel deal search plan", "packing and documents checklist", "local sightseeing plan", "travel budget tracker"],
    access: "Calendar and booking confirmations you share; booking sites only via your account with your approval before paying",
    template: "Travel plan for [task]: dates, route, stay, daily plan, documents, budget lines, emergency contacts." },
  shopping: { label: "Shopping",
    examples: ["product deal comparison", "grocery/household reorder list", "gift ideas within budget", "price-alert tracker", "return/exchange request draft"],
    access: "Shopping accounts you connect; payment only on the official checkout after your approval",
    template: "Shopping plan for [task]: must-have features, budget, options compared on final total, delivery/return terms." },
  communication: { label: "Communication",
    examples: ["email and message drafts", "complaint/request letters", "invitations and thank-you notes", "follow-up reminders", "translation and tone fixing"],
    access: "Email/message accounts you connect via OAuth/API; drafts are sent only after your approval of recipient and exact text",
    template: "Message draft for [task]: greeting, purpose in 2 lines, exact ask with date/time, polite closing. Recipient: [name]." },
  documents: { label: "Documents",
    examples: ["document summary and key dates", "form-filling checklist", "letter/application drafts", "file naming and folder organisation plan", "document renewal reminders"],
    access: "Files you attach or a workspace folder you choose; government portals only with your own login/OTP/KYC on the official site",
    template: "Document plan for [task]: documents needed, copies/photos, form fields, fees, submission route, tracking/reference number." },
  legal_admin: { label: "Legal & Admin",
    examples: ["agreement/notice summary in plain words", "questions to ask a lawyer/CA", "government service application checklist", "rent/utility admin tracker", "deadline and renewal reminders"],
    access: "Documents you attach; government/bank portals only with your own login/OTP/KYC/biometrics on the official site or in person",
    template: "Admin plan for [task]: authority/office, eligibility, documents, fees, steps, deadline, reference number, escalation contact.",
    disclaimer: "Legal/admin disclaimer: plain-words summaries and checklists only, not legal advice. Legal decisions remain with you and a qualified lawyer/CA; verify rules, fees and deadlines on the official government/bank source." },
  entertainment: { label: "Entertainment",
    examples: ["movie/music/book recommendations", "weekend outing plan", "party/game night plan", "playlist and watchlist organiser", "hobby learning plan"],
    access: "Streaming/ticket accounts you connect; ticket purchases only after your approval on the official site",
    template: "Fun plan for [task]: options, budget, timings, who is invited, booking needed, backup plan." },
  personal: { label: "Personal",
    examples: ["daily routine and habit tracker", "goal plan (fitness, learning, saving)", "journal and reflection prompts", "birthday/anniversary reminders", "personal checklist for a big day"],
    access: "Calendar, notes and reminders you choose to share; nothing else needed",
    template: "Personal plan for [task]: goal, small daily step, reminder time, weekly review, reward." }
};
function buildEverydayTask(args) {
  const category = String(args.category || "personal").toLowerCase();
  const info = EVERYDAY_CATEGORIES[category] || EVERYDAY_CATEGORIES.personal;
  const task = String(args.task || info.examples[0]);
  const details = String(args.details || "");
  let out = "# Dark AI Everyday Life Automation — " + info.label + "\n\n" +
    "Task: " + task + (details ? "\nDetails: " + details : "") + "\n\n" +
    "**Approval step:** Dark AI prepares the plan, template and drafts. Before anything is sent, booked, paid, submitted or deleted, you review the exact recipient, text, date/time and amount and approve it. Nothing is claimed done without confirmation from the connected service/provider.\n\n" +
    "## Step plan\n" +
    "1. Confirm the goal and deadline for: " + task + ".\n" +
    "2. Gather what is needed (details, documents, contacts, budget) — listed under Access below.\n" +
    "3. Fill the ready template/prompt below with your real details; check names, dates and amounts.\n" +
    "4. Review and approve the exact draft/request before any sending, booking, paying or submitting.\n" +
    "5. Do the approved action through the connected service/official site, or in person where physical presence is required.\n" +
    "6. Save the confirmation/reference number, set a follow-up reminder, and note the outcome in the audit log.\n\n" +
    "## Ready template / prompt (copy, fill the brackets, review)\n" +
    info.template.replace("[task]", task) + (details ? "\nYour details to include: " + details : "") + "\n\n" +
    "## Access / permission needed\n" + info.access + ".\n" +
    "Grant access per service with least privilege (official OAuth/API key in settings/env only). Never share passwords, OTPs, PINs or full card/bank details in chat; revoke access any time.\n\n" +
    "## Output you get\n- This step plan and filled template/draft\n" +
    "- Checklist with deadlines and reminders to set\n" +
    "- Confirmation/reference tracking and follow-up reminder\n" +
    "- Audit log entry: what was prepared, what you approved, what the service confirmed\n\n" +
    "## Examples in this category (" + info.label + ")\n" +
    info.examples.map((e) => "- " + e).join("\n") + "\n\n" +
    "## Honest limits\n" +
    "- Physical presence stays yours: visiting an office/doctor/shop, signing in person, biometrics, collecting/delivering items.\n" +
    "- Government/bank OTP, KYC and identity verification must be done by you on the official site/app or in person — Dark AI cannot and must not do them for you.\n" +
    "- Medical, legal and financial decisions remain with you and qualified professionals.\n" +
    (info.disclaimer ? "- " + info.disclaimer + "\n" : "") +
    "\n" + ASSISTANT_SAFETY + "\n";
  return out;
}

/* ---------------- MCP tools ---------------- */
const TOOLS = [
  { name: "darkai_chat", description: "[Demo $10/1 day or Paid $100/month] Chat with DARK AI: Paid = local + flagship cloud (GPT-6.3 Astra via OPENAI_API_KEY / Claude Sonnet 5.6 via ANTHROPIC_API_KEY, provider bills you) or backend credits; Demo = limited local model / labelled offline demo brain, NO live Astra/Sonnet. Locked without entitlement.",
    inputSchema: { type: "object", properties: {
      message: { type: "string", description: "User message" },
      mode: { type: "string", enum: ["general", "developer", "qa", "business", "career", "deep-research", "coding-agent", "document-office", "audio-video", "long-task", "qa-testing"], default: "general" },
      model: { type: "string", enum: ["gpt-6.3-astra", "claude-sonnet-5-6"], description: "Paid flagship model (requires matching provider key in env)" },
      provider: { type: "string", enum: ["openai", "anthropic"], description: "Paid flagship provider" },
      reasoningEffort: { type: "string", enum: ["low", "medium", "high", "xhigh", "max"], description: "GPT-6.3 Astra reasoning effort" },
      persistent: { type: "boolean", description: "GPT-6.3 Astra Persistent/Long Task via Responses API (backend polling for up to 24h jobs)" }
    }, required: ["message"] } },
  { name: "darkai_status", description: "[Diagnostics — available without entitlement] DARK AI MCP status: version, plan (none/demo/paid), expiry, remaining Demo calls, pricing (Demo $10 one-time / 1 day / no refund; Paid $100/month), PayPal payment + manual activation steps, local model runtime.",
    inputSchema: { type: "object", properties: {} } },
  { name: "darkai_plan", description: "[Demo preview / Paid full] Create a checklist plan (Markdown) for a goal.",
    inputSchema: { type: "object", properties: { goal: { type: "string" } }, required: ["goal"] } },
  { name: "darkai_build_website", description: "[Demo watermarked preview, no download / Paid full download+export] Generate a single-file HTML website. Paid only: optionally writes it inside DARKAI_WORKSPACE when outputPath is given, workspace is set and DARKAI_ALLOW_WRITE=1.",
    inputSchema: { type: "object", properties: {
      name: { type: "string" }, type: { type: "string" }, tagline: { type: "string" },
      theme: { type: "string", enum: ["dark", "light"], default: "dark" },
      outputPath: { type: "string", description: "Optional path inside DARKAI_WORKSPACE, e.g. site/index.html" }
    }, required: ["name"] } },
  { name: "darkai_create_n8n_agent", description: "[Demo watermarked preview, no download / Paid full download+export] Generate an n8n workflow JSON for an automation agent. File write is Paid only.",
    inputSchema: { type: "object", properties: {
      name: { type: "string" }, trigger: { type: "string", enum: ["webhook", "schedule"], default: "webhook" },
      action: { type: "string" }, destination: { type: "string" },
      outputPath: { type: "string" }
    }, required: ["name"] } },
  { name: "darkai_mobile_starter", description: "[Demo watermarked preview, no download / Paid full download+export] Generate React Native or Flutter starter code plus checklist. File write is Paid only.",
    inputSchema: { type: "object", properties: {
      appName: { type: "string" }, platform: { type: "string", enum: ["react-native", "flutter"], default: "react-native" },
      feature: { type: "string" }, outputPath: { type: "string" }
    }, required: ["appName"] } },
  { name: "darkai_qa_report", description: "[Demo watermarked preview, no download / Paid full download+export] Generate a Markdown QA/stability report from check results. File write is Paid only.",
    inputSchema: { type: "object", properties: {
      url: { type: "string" },
      checks: { type: "array", items: { type: "object", properties: {
        name: { type: "string" }, pass: { type: "boolean" }, note: { type: "string" }
      }, required: ["name", "pass"] } },
      outputPath: { type: "string" }
    }, required: ["url"] } },
  { name: "darkai_code_snippet", description: "[Demo watermarked preview / Paid full] Get a code snippet: selenium, katalon-xray, or api-test.",
    inputSchema: { type: "object", properties: {
      topic: { type: "string", enum: ["selenium", "katalon-xray", "api-test"], default: "selenium" }
    } } },
  { name: "darkai_remember", description: "[Demo max 5 notes / Paid unlimited] Save a local memory note (stored only on this machine).",
    inputSchema: { type: "object", properties: { note: { type: "string" } }, required: ["note"] } },
  { name: "darkai_recall", description: "[Demo/Paid] Read back local memory notes, optionally filtered by a query word.",
    inputSchema: { type: "object", properties: { query: { type: "string" } } } },
  { name: "darkai_calculate", description: "[Demo/Paid] Safely evaluate an arithmetic expression (no eval). Supports + - * / % ^ parentheses sqrt/abs/floor/ceil/round pi e.",
    inputSchema: { type: "object", properties: { expression: { type: "string" } }, required: ["expression"] } },
  { name: "darkai_read_file", description: "[Demo preview / Paid full] Read a text file inside DARKAI_WORKSPACE only (max 512 KB).",
    inputSchema: { type: "object", properties: { path: { type: "string" } }, required: ["path"] } },
  { name: "darkai_write_file", description: "[Paid $100/month only] Write a text file inside DARKAI_WORKSPACE only. Requires workspace set and DARKAI_ALLOW_WRITE=1. Demo cannot write files.",
    inputSchema: { type: "object", properties: {
      path: { type: "string" }, content: { type: "string" }
    }, required: ["path", "content"] } },
  { name: "darkai_code_studio", description: "[Demo watermarked preview, no file write / Paid full + optional file write] Code in all major languages: generate/explain/debug/convert/test with starter template. Languages: Python, Java, JavaScript, TypeScript, C, C++, C#, Go, Rust, PHP, Ruby, Kotlin, Swift, Dart, SQL, HTML/CSS, Groovy/Katalon, Selenium, Shell, PowerShell, R, MATLAB, Solidity.",
    inputSchema: { type: "object", properties: {
      language: { type: "string", enum: CODE_LANGUAGES, default: "python" },
      action: { type: "string", enum: ["generate","explain","debug","convert","test"], default: "generate" },
      task: { type: "string" }, code: { type: "string" }, error: { type: "string" },
      targetLanguage: { type: "string" }, outputPath: { type: "string" }
    }, required: ["language"] } },
  { name: "darkai_create_report", description: "[Demo watermarked preview, no download/write / Paid full Markdown report + optional .md write] Structured report from title, audience, sections and notes.",
    inputSchema: { type: "object", properties: { title: { type: "string" }, audience: { type: "string" },
      sections: { type: "array", items: { type: "string" } }, notes: { type: "string" }, outputPath: { type: "string" } },
      required: ["title"] } },
  { name: "darkai_create_presentation", description: "[Demo watermarked preview, no download/write / Paid full HTML deck + optional .html write] Slide outline + keyboard-nav HTML deck with speaker notes. Honest note: native PPTX export needs a backend/library; HTML deck opens in any browser.",
    inputSchema: { type: "object", properties: { topic: { type: "string" }, slides: { type: "number" },
      audience: { type: "string" }, outputPath: { type: "string" } }, required: ["topic"] } },
  { name: "darkai_image_studio", description: "[Demo prompt preview only, no live image API/write / Paid prompt+config, optional file write; live create/edit only Paid + provider key BYOK] AI image prompt builder + provider request plan (OpenAI Images) and edit instructions. No fake images.",
    inputSchema: { type: "object", properties: { prompt: { type: "string" }, style: { type: "string" },
      size: { type: "string" }, action: { type: "string", enum: ["generate","edit"], default: "generate" },
      editInstructions: { type: "string" }, negativePrompt: { type: "string" }, provider: { type: "string" },
      model: { type: "string" }, live: { type: "boolean", description: "Paid + OPENAI_API_KEY only: call provider image API" },
      outputPath: { type: "string" } }, required: ["prompt"] } },
  { name: "darkai_create_video_plan", description: "[Demo watermarked preview, no download/write / Paid full plan + optional file writes] Video script, storyboard, shot list, SRT captions and ffmpeg trim/merge/captions/resize commands. Live AI video needs Paid + provider API key or local ffmpeg.",
    inputSchema: { type: "object", properties: { topic: { type: "string" }, durationSeconds: { type: "number" },
      outputPath: { type: "string" } }, required: ["topic"] } },
  { name: "darkai_integration_config", description: "[Demo watermarked preview, no write / Paid full config + optional write] Integrations Hub config for REST, webhooks, n8n, Zapier/Make, GitHub, Google Sheets/Docs/Drive, Slack, Discord, Telegram, WhatsApp Business, email, SQL, PayPal/Razorpay/Paddle, CRM, custom MCP. Needs your keys/OAuth/webhooks/permissions.",
    inputSchema: { type: "object", properties: { service: { type: "string", enum: Object.keys(INTEGRATIONS), default: "rest-api" },
      name: { type: "string" }, outputPath: { type: "string" } }, required: ["service"] } },
  { name: "darkai_create_exam", description: "[Demo watermarked preview, no write / Paid full exam + separate answer key writes] Create an exam (MCQ with options or short answer), instructions and anti-cheat basics. Camera proctoring needs consent + backend (future), not cheat-proof.",
    inputSchema: { type: "object", properties: { subject: { type: "string" }, level: { type: "string" },
      count: { type: "number" }, type: { type: "string", enum: ["mcq","short-answer"], default: "mcq" },
      durationMinutes: { type: "number" }, passPercent: { type: "number" },
      topics: { type: "array", items: { type: "string" } }, outputPath: { type: "string" },
      answerKeyPath: { type: "string" } }, required: ["subject"] } },
  { name: "darkai_grade_exam", description: "[Demo preview / Paid full + optional write] Grade student answers against questions/answer key: score, pass/fail, per-question feedback, certificate text on pass.",
    inputSchema: { type: "object", properties: { subject: { type: "string" }, studentName: { type: "string" },
      questions: { type: "array", items: { type: "object" } },
      answerKey: { type: "array", items: {} }, answers: { type: "array", items: {} },
      studentAnswers: { type: "array", items: {} }, passPercent: { type: "number" },
      outputPath: { type: "string" } }, required: ["studentAnswers"] } },
  { name: "darkai_plan_day", description: "[Demo $10/1 day watermarked preview, no write / Paid $100/month full + optional file write] Personal Assistant day plan from tasks/priorities: schedule, to-do checklist, reminders list and optional email/message drafts. Drafts are not sent; sending needs your connected account (OAuth/API) + your approval.",
    inputSchema: { type: "object", properties: {
      tasks: { type: "array", items: {}, description: "Task strings, or objects {title, priority, time, duration, notes}" },
      priorities: { type: "array", items: { type: "string" } },
      date: { type: "string", description: "YYYY-MM-DD" }, startTime: { type: "string", description: "HH:MM, default 09:00" },
      includeDrafts: { type: "boolean" },
      draftRequests: { type: "array", items: { type: "string" }, description: "Topics for email/message drafts" },
      notes: { type: "string" }, outputPath: { type: "string" } }, required: ["tasks"] } },
  { name: "darkai_create_appointment", description: "[Demo $10/1 day watermarked preview, no write / Paid $100/month full + .ics and request file writes] Appointment booking request pack (doctor/salon/service/other): call script, email/message draft, calendar .ics content, reminder plan and confirmation checklist. NOT booked until the provider confirms; actual booking/sending/paying only via a connected service/API/OAuth with your approval.",
    inputSchema: { type: "object", properties: {
      type: { type: "string", enum: ["doctor", "salon", "service", "other"], default: "other" },
      provider: { type: "string" }, date: { type: "string", description: "YYYY-MM-DD" },
      time: { type: "string", description: "HH:MM (24h)" }, contact: { type: "string" },
      notes: { type: "string" }, name: { type: "string" }, location: { type: "string" },
      durationMinutes: { type: "number" }, outputPath: { type: "string", description: "Paid: booking-request .md path inside workspace" },
      icsPath: { type: "string", description: "Paid: .ics path inside workspace (default: derived from outputPath)" } },
      required: ["type", "provider", "date", "time"] } },
  { name: "darkai_find_deals", description: "[Demo $10/1 day watermarked preview, no write / Paid $100/month full + plan/alert file writes] Deals Finder for shopping/hotel/flight/travel: search plan, deep-link searches (Google Flights, Skyscanner, Booking.com, Agoda, Expedia, Amazon, Flipkart), comparison table, total-cost checklist (taxes/fees/baggage/cancellation), price-alert tracker and travel itinerary skeleton. No fabricated live prices/availability; live cheapest needs a live search/API/backend/browser check at booking time.",
    inputSchema: { type: "object", properties: {
      category: { type: "string", enum: ["shopping", "hotel", "flight", "travel"], default: "shopping" },
      product: { type: "string" }, destination: { type: "string" }, origin: { type: "string" },
      dates: { type: "string" }, checkIn: { type: "string", description: "YYYY-MM-DD" },
      checkOut: { type: "string", description: "YYYY-MM-DD" },
      departDate: { type: "string", description: "YYYY-MM-DD" },
      returnDate: { type: "string", description: "YYYY-MM-DD" },
      budget: { type: ["string", "number"] }, currency: { type: "string" },
      travellers: { type: "number" }, travelers: { type: "number" },
      preferences: { type: "string" }, outputPath: { type: "string", description: "Paid: deals plan .md path inside workspace" },
      alertsPath: { type: "string", description: "Paid: price-alert tracker .json path (default: derived from outputPath)" } },
      required: ["category"] } },
  { name: "darkai_everyday_task", description: "[Demo $10/1 day watermarked preview, no write / Paid $100/month full + optional plan write] Everyday Life Automation for normal daily tasks: home_family, money, health, education, work_business, travel, shopping, communication, documents, legal_admin, entertainment, personal. Returns a step plan, ready template/prompt, access/permission needed, approval step before sending/booking/paying/submitting, and expected output. Physical presence, government/bank OTP/KYC and medical/legal/financial decisions remain with the user/professionals.",
    inputSchema: { type: "object", properties: {
      category: { type: "string", enum: Object.keys(EVERYDAY_CATEGORIES), default: "personal" },
      task: { type: "string" }, details: { type: "string" },
      outputPath: { type: "string", description: "Paid: everyday task plan .md path inside workspace" } },
      required: ["category", "task"] } }
];

function textResult(text, isError) {
  return { content: [{ type: "text", text: String(text) }], isError: !!isError };
}
async function statusObject() {
  const plan = await planInfo();
  const ollama = await probeOllama();
  const localLlm = await probeLocalLlm();
  const badge = plan.plan === "paid" ? "[ FULL PAID — $100/month ] ★"
    : plan.plan === "demo" ? "[ DEMO — $10 one-time / 1 day / NO REFUND ]"
    : "[ LOCKED — no entitlement ]";
  return {
    server: SERVER_INFO, transport: "stdio",
    summary: "## ⬛ DARK AI MCP — " + badge + "\n\n" +
      "- **Plan:** " + plan.plan + (plan.locked ? " (locked demo-mode; only darkai_status diagnostics run)" : "") + "\n" +
      "- **Expires:** " + (plan.expiresAt || "—") + "\n" +
      "- **Remaining Demo calls:** " + plan.remainingDemoCalls + " of " + DEMO_CALL_LIMIT +
      (plan.plan === "paid" ? " (Paid calls are unlimited)" : "") + "\n" +
      "- **Pricing:** Demo $10 one-time / 1 day only / 50 calls / NO REFUND · Full Paid $100/month " +
      "(cancel anytime; no refund for the current period unless required by law or the payment provider)\n" +
      "- **Pay:** PayPal to " + PAYPAL_EMAIL + " (note: buyer email, plan, Dark AI username/email), then email " +
      "receipt/screenshot + transaction ID to " + ACTIVATION_EMAIL + " for manual activation after verification (not instant). " +
      "Download links are sent after payment verification — no public direct download links.\n" +
      "- **Flagships (Paid + BYOK/backend):** GPT-6.3 Astra (gpt-6.3-astra, $8/$40 per 1M) + Claude Sonnet 5.6 (claude-sonnet-5-6, $2/$10 per 1M); Demo has no live Astra/Sonnet.",
    plan: plan.plan, locked: plan.locked,
    mode: plan.plan === "none" ? "locked-demo-mode" : plan.plan,
    licenseSource: plan.license.source,
    licenseNote: plan.license.note || null,
    expiredPlan: plan.license.expiredPlan || null,
    expiresAt: plan.expiresAt,
    demo: {
      price: "$10 one-time", duration: "1 day only (24 hours from activation)",
      callLimit: DEMO_CALL_LIMIT, callsUsed: plan.demoCallsUsed,
      remainingCalls: plan.remainingDemoCalls, memoryLimit: DEMO_MEMORY_LIMIT,
      exports: "use only, watermarked previews; NO full downloads, no full exports, no file writes",
      model: "offline demo brain / limited local model",
      refund: "NO REFUND"
    },
    remainingDemoCalls: plan.remainingDemoCalls,
    paid: {
      price: "$100/month", calls: "unlimited", memory: "unlimited",
      exports: "all tools, all downloads and full exports; local + configured cloud models",
      fileWrites: "when DARKAI_WORKSPACE is set and DARKAI_ALLOW_WRITE=1",
      refund: "Cancel anytime; no refund for the current period unless required by law or the payment provider."
    },
    pricing: PRICE_TEXT,
    payment: {
      method: "PayPal (manual activation until Phase 2 license server; Paddle/Razorpay planned)",
      paypalEmail: PAYPAL_EMAIL, activationEmail: ACTIVATION_EMAIL,
      instructions: PAYMENT_TEXT,
      downloads: "Download links are sent after payment verification (manual PayPal today; signed/private URLs in Phase 2). Demo: no full downloads. Paid $100/month: all downloads/exports and file-write tools.",
      instant: false
    },
    toolCallsToday: plan.toolCallsToday,
    offlineModel: {
      ollama: ollama, localLlm: localLlm,
      activeBrain: localLlm.running ? "local-llm:" + CONFIG.localLlmModel
        : ollama.running ? "ollama:" + CONFIG.ollamaModel : "offline-demo-brain"
    },
    flagshipModels: {
      note: "Proprietary API models, Paid $100/month + BYOK/backend credits only; not bundled, not offline, not unlimited. Demo: no live Astra/Sonnet.",
      astra: { name: "GPT-6.3 Astra", model: "gpt-6.3-astra", context: "1.05M (922K in / 128K out)",
        input: "text/image/audio/video", reasoningEffort: ["low","medium","high","xhigh","max"],
        persistent: "up to 24h via Responses API/backend", apiPricePer1M: { input: 8, cachedInput: 0.40, output: 40 },
        bestFor: "hardest reasoning, long tasks, multimodal", keyConfigured: !!CONFIG.openaiApiKey,
        setup: "Set OPENAI_API_KEY + DARKAI_CLOUD_PROVIDER=openai in MCP client env, restart client" },
      sonnet: { name: "Claude Sonnet 5.6", model: "claude-sonnet-5-6", context: "1M", output: "128K",
        thinking: "adaptive, always on", apiPricePer1M: { input: 2, output: 10 },
        bestFor: "fast coding, agents, document/office", keyConfigured: !!CONFIG.anthropicApiKey,
        setup: "Set ANTHROPIC_API_KEY + DARKAI_CLOUD_PROVIDER=anthropic in MCP client env, restart client" },
      costExample: "100K input + 10K output ≈ Astra $1.20, Sonnet $0.30 (paid to provider on BYOK)",
      configuredProvider: CONFIG.cloudProvider || null, configuredModel: CONFIG.cloudModel || null
    },
    oneStopFeatures: {
      note: "Demo $10/1 day/no refund: watermarked preview/in-app only, no downloads/file writes, no live flagship/image/video APIs. Paid $100/month: full tools/downloads/file writes (workspace + DARKAI_ALLOW_WRITE=1); live image/video/flagship via BYOK provider keys (OPENAI_API_KEY/ANTHROPIC_API_KEY etc., provider bills separately) or local ffmpeg/Stable Diffusion/Ollama. Integrations need keys/OAuth/webhooks/permissions. Exam camera proctoring needs consent + backend (future), not cheat-proof. Personal Assistant/Appointments/Deals: actual booking, sending or paying only via a connected service/API/OAuth with user approval, never claimed booked/sent/paid without provider confirmation; deals contain no fabricated live prices/availability and the live cheapest price needs a live search/API/backend/browser check at booking time. Access is per service with approvals before send/book/pay/delete, an audit log, and privacy (share only what a task needs).",
      codeStudio: "darkai_code_studio — " + CODE_LANGUAGES.join(", "),
      reports: "darkai_create_report", presentations: "darkai_create_presentation (HTML deck; native PPTX needs backend/library)",
      imageStudio: "darkai_image_studio (prompt/config; live Paid+key only)",
      videoStudio: "darkai_create_video_plan (script/storyboard/SRT/ffmpeg; live provider BYOK)",
      integrationsHub: "darkai_integration_config — " + Object.keys(INTEGRATIONS).join(", "),
      examCenter: "darkai_create_exam + darkai_grade_exam",
      personalAssistant: "darkai_plan_day (day plan, to-do, reminders, email/message drafts; drafts not sent without connected account + approval)",
      appointments: "darkai_create_appointment (doctor/salon/service/other booking request, call script, draft, calendar .ics, confirmation checklist; NOT booked until provider confirms)",
      dealsFinder: "darkai_find_deals (shopping/hotel/flight search plan, deep-link searches, comparison table, total-cost checklist, price-alert tracker; no fabricated live prices)",
      travelPlanner: "darkai_find_deals category=travel (flight + hotel search links + itinerary skeleton)",
      everydayLifeAutomation: {
        tool: "darkai_everyday_task",
        note: "Step plan + ready template/prompt + access/permission needed + approval before sending/booking/paying/submitting. Physical presence, government/bank OTP/KYC/biometrics and medical/legal/financial decisions remain with the user and qualified professionals; money/health/legal output carries disclaimers and is not professional advice.",
        categories: Object.keys(EVERYDAY_CATEGORIES).reduce((acc, k) => {
          acc[k] = EVERYDAY_CATEGORIES[k].examples; return acc;
        }, {})
      },
      tools: TOOLS.map((t) => t.name)
    },
    workspace: CONFIG.workspace || null, allowWrite: CONFIG.allowWrite,
    stateDir: CONFIG.stateDir, memories: state.memories.length,
    localOnlyEndpoints: isLocalUrl(CONFIG.ollamaUrl) && (!CONFIG.localLlmUrl || isLocalUrl(CONFIG.localLlmUrl))
  };
}
async function callTool(name, args) {
  args = args || {};
  const gate = await enforceEntitlement(name);
  if (gate.error) return textResult(gate.error, true);
  const lic = gate.lic;
  const isDemo = lic.plan === "demo";
  // Generator helper: Paid gets the full export (and the file write when an
  // outputPath is given); Demo gets a watermarked preview and nothing is written.
  function exportResult(label, body, outputPath) {
    if (isDemo) {
      return textResult(demoPreview(body) + (outputPath
        ? "\n\n[Demo: file NOT written to " + outputPath + " — file writes are Full Paid only.]" : ""));
    }
    if (outputPath) {
      const written = writeWorkspaceFile(outputPath, body);
      return textResult(label + " written to " + written + "\n\n" + body);
    }
    return textResult(body);
  }
  switch (name) {
    case "darkai_status":
      return textResult(JSON.stringify(await statusObject(), null, 2));
    case "darkai_chat": {
      if (!args.message) return textResult("message is required", true);
      state.usage.chats += 1; saveState();
      const flagshipRequested = !!(args.model || args.provider || CONFIG.cloudProvider || CONFIG.cloudModel);
      if (flagshipRequested && isDemo) {
        return textResult("## 🔒 Flagship models are Full Paid only\n\nGPT-6.3 Astra and Claude Sonnet 5.6 need Full Paid $100/month + your OPENAI_API_KEY / ANTHROPIC_API_KEY or backend credits. The $10 Demo (1 day, no refund) has no live Astra/Sonnet — offline demo brain / limited local model only.\n\n" + PRICE_TEXT, true);
      }
      if (flagshipRequested && !isDemo) {
        const fr = await chatWithFlagship(String(args.message), args.mode || "general", args);
        if (fr && fr.text) return textResult(fr.text + "\n\n— via " + fr.source);
        if (fr && fr.error) return textResult("⚠ " + fr.error, true);
      }
      const r = await chatWithLocalModel(String(args.message), args.mode || "general", lic.plan);
      const demoTag = isDemo ? "\n\n" + DEMO_WATERMARK : "";
      if (r.text) return textResult(r.text + "\n\n— via " + r.source +
        (isLocalUrl(CONFIG.ollamaUrl) || isLocalUrl(CONFIG.localLlmUrl) ? " (offline, on this machine)" : "") + demoTag);
      return textResult(offlineBrain(String(args.message), args.mode || "general") +
        "\n(Local model not reachable: " + (r.errors || []).join("; ") + ")" + demoTag);
    }
    case "darkai_plan":
      if (!args.goal) return textResult("goal is required", true);
      return isDemo ? textResult(demoPreview(buildPlan(args.goal)))
                    : textResult(buildPlan(args.goal));
    case "darkai_build_website":
      return exportResult("Website", buildWebsite(args), args.outputPath);
    case "darkai_create_n8n_agent":
      return exportResult("n8n workflow", buildN8n(args), args.outputPath);
    case "darkai_mobile_starter":
      return exportResult("Mobile starter", buildMobileStarter(args), args.outputPath);
    case "darkai_qa_report":
      return exportResult("QA report", buildQaReport(args), args.outputPath);
    case "darkai_code_snippet": {
      const snippet = codeSnippet(args.topic || "selenium");
      return isDemo ? textResult(demoPreview(snippet)) : textResult(snippet);
    }
    case "darkai_remember": {
      if (!args.note) return textResult("note is required", true);
      if (isDemo && state.memories.length >= DEMO_MEMORY_LIMIT) {
        return textResult("## 🔒 Demo memory limit reached\n\nThe $10 Demo (1 day only, no refund) allows " +
          DEMO_MEMORY_LIMIT + " memory notes. Full Paid $100/month has unlimited memory.\n\n" + PRICE_TEXT, true);
      }
      state.memories.push({ text: String(args.note).slice(0, 1000), at: new Date().toISOString() });
      saveState();
      return textResult("Remembered locally (" + state.memories.length + " notes" +
        (isDemo ? ", Demo max " + DEMO_MEMORY_LIMIT : "") + ").");
    }
    case "darkai_recall": {
      const q = String(args.query || "").toLowerCase();
      let notes = state.memories.filter((m) => !q || m.text.toLowerCase().indexOf(q) >= 0);
      if (isDemo) notes = notes.slice(0, DEMO_MEMORY_LIMIT);
      if (!notes.length) return textResult("No local memory notes" + (q ? " matching \"" + q + "\"" : "") + ".");
      return textResult(notes.map((m, idx) => (idx + 1) + ". " + m.text + " (" + m.at + ")").join("\n"));
    }
    case "darkai_calculate": {
      const value = calculate(args.expression);
      return textResult(String(args.expression) + " = " + value);
    }
    case "darkai_read_file": {
      const body = readWorkspaceFile(args.path);
      return isDemo ? textResult(demoPreview(body)) : textResult(body);
    }
    case "darkai_write_file": {
      if (isDemo) {
        return textResult("## 🔒 File writes are Full Paid only\n\nThe $10 Demo (1 day only, no refund) " +
          "cannot download, write files or export in full. Upgrade to Full Paid $100/month, then set " +
          "DARKAI_WORKSPACE and DARKAI_ALLOW_WRITE=1.\n\n" + PRICE_TEXT, true);
      }
      const written = writeWorkspaceFile(args.path, args.content);
      return textResult("Written: " + written);
    }

    case "darkai_code_studio":
      return exportResult("Code Studio", buildCodeStudio(args), args.outputPath);
    case "darkai_create_report":
      return exportResult("Report", buildReport(args), args.outputPath);
    case "darkai_create_presentation": {
      const p = buildPresentation(args);
      const body = "# Presentation outline: " + String(args.topic || "") + "\n\n" + p.outline +
        "\n\nHonest note: this is an HTML deck (opens in any browser, arrow-key navigation, speaker notes on each slide). Native PPTX export needs a backend/library and is not faked here.\n\n## HTML deck\n" + p.deck;
      if (!isDemo && args.outputPath) {
        const written = writeWorkspaceFile(args.outputPath, p.deck);
        return textResult("Presentation HTML deck written to " + written + "\n\n" + body);
      }
      return exportResult("Presentation", body, null);
    }
    case "darkai_image_studio": {
      const img = buildImageStudio(args);
      if (args.live) {
        if (isDemo) return textResult("## 🔒 Live image generation is Full Paid only\n\nDemo ($10/1 day/no refund) has no live image/video APIs and no downloads. Paid + your OPENAI_API_KEY (BYOK, provider bills you) enables live image create/edit.\n\n" + img.text, true);
        if (!CONFIG.openaiApiKey) return textResult("⚠ Live image generation needs your provider key: set OPENAI_API_KEY in the MCP client env (Paid BYOK, provider bills you separately), restart the client. No fake image was generated.\n\n" + img.text, true);
        try {
          const res = await fetchWithTimeout("https://api.openai.com/v1/images/generations", {
            method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + CONFIG.openaiApiKey },
            body: JSON.stringify({ model: img.config.model, prompt: img.config.prompt, size: img.config.size, n: 1 })
          }, Math.max(CONFIG.timeoutMs, 120000));
          const data = await res.json().catch(() => ({}));
          const item = data && Array.isArray(data.data) && data.data[0];
          if (res.ok && item && (item.url || item.b64_json)) {
            return textResult(img.text + "\n\n## Live result (your OpenAI key)\n" +
              (item.url ? "Image URL: " + item.url : "Image returned as base64 (" + item.b64_json.length + " chars) by the provider; save it via your client/backend — not printed in full here."));
          }
          return textResult("⚠ OpenAI Images HTTP " + res.status + " — check OPENAI_API_KEY, billing/credits, model access and prompt policy. No fake image was generated.\n\n" + img.text, true);
        } catch (e) { return textResult("⚠ Could not reach OpenAI Images API: " + e.message + ". No fake image was generated.\n\n" + img.text, true); }
      }
      return exportResult("Image Studio prompt/config", img.text, args.outputPath);
    }
    case "darkai_create_video_plan": {
      const v = buildVideoPlan(args);
      if (!isDemo && args.outputPath) {
        const written = writeWorkspaceFile(args.outputPath, v.text);
        const srtPath = String(args.outputPath).replace(/\.[^.]+$/, "") + ".srt";
        const writtenSrt = writeWorkspaceFile(srtPath, v.srt);
        return textResult("Video plan written to " + written + " and captions to " + writtenSrt + "\n\n" + v.text);
      }
      return exportResult("Video plan", v.text, isDemo ? args.outputPath : null);
    }
    case "darkai_integration_config":
      return exportResult("Integration config", buildIntegration(args), args.outputPath);
    case "darkai_create_exam": {
      const ex = buildExam(args);
      if (isDemo) return textResult(demoPreview(ex.examText + "\n(Answer key is separate and teacher-only; Demo preview only, no file writes.)" +
        (args.outputPath ? "\n\n[Demo: file NOT written to " + args.outputPath + " — file writes are Full Paid only.]" : "")));
      if (args.outputPath) {
        const written = writeWorkspaceFile(args.outputPath, ex.examText);
        const keyPath = args.answerKeyPath || String(args.outputPath).replace(/\.[^.]+$/, "") + "-answer-key.md";
        const writtenKey = writeWorkspaceFile(keyPath, ex.keyText);
        return textResult("Exam written to " + written + "; answer key (teacher only) written to " + writtenKey +
          "\n\n" + ex.examText + "\n\n---\n" + ex.keyText);
      }
      return textResult(ex.examText + "\n\n---\n" + ex.keyText);
    }
    case "darkai_grade_exam":
      return exportResult("Exam result", gradeExam(args), args.outputPath);
    case "darkai_plan_day":
      return exportResult("Day plan", buildDayPlan(args), args.outputPath);
    case "darkai_create_appointment": {
      const appt = buildAppointment(args);
      if (isDemo) return textResult(demoPreview(appt.text) +
        (args.outputPath ? "\n\n[Demo: file NOT written to " + args.outputPath + " — file writes are Full Paid only.]" : ""));
      if (args.outputPath) {
        const written = writeWorkspaceFile(args.outputPath, appt.text);
        const icsPath = args.icsPath || String(args.outputPath).replace(/\.[^.]+$/, "") + ".ics";
        const writtenIcs = writeWorkspaceFile(icsPath, appt.ics);
        return textResult("Appointment booking request written to " + written +
          "; calendar .ics written to " + writtenIcs + " (NOT booked until the provider confirms)\n\n" + appt.text);
      }
      if (args.icsPath) {
        const writtenIcs = writeWorkspaceFile(args.icsPath, appt.ics);
        return textResult("Calendar .ics written to " + writtenIcs +
          " (NOT booked until the provider confirms)\n\n" + appt.text);
      }
      return textResult(appt.text);
    }
    case "darkai_find_deals": {
      const deals = buildDeals(args);
      if (isDemo) return textResult(demoPreview(deals.text) +
        (args.outputPath ? "\n\n[Demo: file NOT written to " + args.outputPath + " — file writes are Full Paid only.]" : ""));
      if (args.outputPath) {
        const written = writeWorkspaceFile(args.outputPath, deals.text);
        const alertsPath = args.alertsPath || String(args.outputPath).replace(/\.[^.]+$/, "") + "-alerts.json";
        const writtenAlerts = writeWorkspaceFile(alertsPath, JSON.stringify(deals.alertTracker, null, 2) + "\n");
        return textResult("Deals search plan written to " + written +
          "; price-alert tracker written to " + writtenAlerts + "\n\n" + deals.text);
      }
      if (args.alertsPath) {
        const writtenAlerts = writeWorkspaceFile(args.alertsPath, JSON.stringify(deals.alertTracker, null, 2) + "\n");
        return textResult("Price-alert tracker written to " + writtenAlerts + "\n\n" + deals.text);
      }
      return textResult(deals.text);
    }
    case "darkai_everyday_task":
      return exportResult("Everyday task plan", buildEverydayTask(args), args.outputPath);
    default:
      return null; // unknown tool -> JSON-RPC error by caller
  }
}

/* ---------------- prompts & resources ---------------- */
const PROMPTS = [
  { name: "darkai_developer", description: "Developer Mind: root cause, minimal fix, code, regression test. Tool use needs Demo $10/1 day or Paid $100/month entitlement.",
    arguments: [{ name: "problem", description: "Bug or coding task", required: true }] },
  { name: "darkai_qa_tester", description: "QA Tester: test cases, automation plan, stability checks. Tool use needs Demo $10/1 day or Paid $100/month entitlement.",
    arguments: [{ name: "feature", description: "Feature or URL to test", required: true }] },
  { name: "darkai_business", description: "Business advisor: customers, pricing, costs, next actions. Tool use needs Demo $10/1 day or Paid $100/month entitlement.",
    arguments: [{ name: "idea", description: "Business idea or product", required: true }] }
];
function getPrompt(name, args) {
  args = args || {};
  const map = {
    darkai_developer: "You are DARK AI Developer Mind. Problem: " + (args.problem || "") +
      "\nGive: root cause, minimal fix with code, regression test, risks.",
    darkai_qa_tester: "You are DARK AI QA Tester. Feature/URL: " + (args.feature || "") +
      "\nGive: test cases (happy, edge, negative), automation plan, stability checklist.",
    darkai_business: "You are DARK AI Business advisor. Idea: " + (args.idea || "") +
      "\nGive: target customer, pricing, costs, first 10 customers plan, risks."
  };
  if (!map[name]) return null;
  return { description: name, messages: [{ role: "user", content: { type: "text", text: map[name] } }] };
}
const RESOURCES = [
  { uri: "darkai://pricing", name: "DARK AI pricing", mimeType: "text/plain",
    description: "Demo $10 one-time / 1 day / 50 calls / no refund vs Full Paid $100/month; PayPal payment + manual activation" },
  { uri: "darkai://status", name: "DARK AI status", mimeType: "application/json",
    description: "Plan (none/demo/paid), expiry, remaining Demo calls, pricing, local model runtime" },
  { uri: "darkai://tools-guide", name: "DARK AI tools guide", mimeType: "text/plain",
    description: "What each MCP tool does" }
];
async function readResource(uri) {
  if (uri === "darkai://pricing") return PRICE_TEXT;
  if (uri === "darkai://status") return JSON.stringify(await statusObject(), null, 2);
  if (uri === "darkai://tools-guide") {
    return TOOLS.map((t) => t.name + " — " + t.description).join("\n");
  }
  return null;
}

/* ---------------- JSON-RPC / MCP dispatch ---------------- */
function send(obj) {
  process.stdout.write(JSON.stringify(obj) + "\n");
}
function sendResult(id, result) { send({ jsonrpc: "2.0", id: id, result: result }); }
function sendError(id, code, message) {
  send({ jsonrpc: "2.0", id: id === undefined ? null : id, error: { code: code, message: message } });
}
async function handleMessage(msg) {
  if (!msg || typeof msg !== "object" || Array.isArray(msg)) {
    sendError(null, -32600, "Invalid Request");
    return;
  }
  const isNotification = msg.id === undefined || msg.id === null;
  const id = msg.id;
  const method = msg.method;
  const params = msg.params || {};
  try {
    switch (method) {
      case "initialize": {
        const requested = params.protocolVersion;
        const negotiated = SUPPORTED_PROTOCOLS.indexOf(requested) >= 0 ? requested : SUPPORTED_PROTOCOLS[0];
        sendResult(id, {
          protocolVersion: negotiated,
          capabilities: {
            tools: { listChanged: false },
            prompts: { listChanged: false },
            resources: { subscribe: false, listChanged: false }
          },
          serverInfo: SERVER_INFO,
          instructions: "DARK AI MCP (offline-first). Use darkai_status first. " + PRICE_TEXT
        });
        return;
      }
      case "notifications/initialized":
      case "notifications/cancelled":
        return; // notifications: no response
      case "ping":
        if (!isNotification) sendResult(id, {});
        return;
      case "tools/list":
        sendResult(id, { tools: TOOLS });
        return;
      case "tools/call": {
        const name = params.name;
        if (!TOOLS.some((t) => t.name === name)) {
          sendError(id, -32602, "Unknown tool: " + name);
          return;
        }
        try {
          const result = await callTool(name, params.arguments || {});
          sendResult(id, result);
        } catch (e) {
          sendResult(id, textResult("Tool error: " + e.message, true));
        }
        return;
      }
      case "prompts/list":
        sendResult(id, { prompts: PROMPTS });
        return;
      case "prompts/get": {
        const prompt = getPrompt(params.name, params.arguments || {});
        if (!prompt) { sendError(id, -32602, "Unknown prompt: " + params.name); return; }
        sendResult(id, prompt);
        return;
      }
      case "resources/list":
        sendResult(id, { resources: RESOURCES });
        return;
      case "resources/read": {
        const text = await readResource(params.uri);
        if (text === null) { sendError(id, -32602, "Unknown resource: " + params.uri); return; }
        const meta = RESOURCES.find((r) => r.uri === params.uri);
        sendResult(id, { contents: [{ uri: params.uri, mimeType: meta ? meta.mimeType : "text/plain", text: text }] });
        return;
      }
      default:
        if (!isNotification) sendError(id, -32601, "Method not found: " + method);
        return;
    }
  } catch (e) {
    log("handler error:", e && e.stack || e);
    if (!isNotification) sendError(id, -32603, "Internal error: " + e.message);
  }
}

/* ---------------- stdio transport ----------------
 * MCP stdio = newline-delimited JSON. Also accept Content-Length framing.
 * Messages are processed sequentially to keep state/limits consistent. */
let buffer = Buffer.alloc(0);
let queue = Promise.resolve();
function enqueue(text) {
  let msg;
  try { msg = JSON.parse(text); }
  catch (e) { sendError(null, -32700, "Parse error"); return; }
  queue = queue.then(() => handleMessage(msg)).catch((e) => log("queue error:", e.message));
}
function drainBuffer() {
  for (;;) {
    if (!buffer.length) return;
    const head = buffer.slice(0, Math.min(buffer.length, 64)).toString("utf8");
    if (/^Content-Length:/i.test(head)) {
      const headerEnd = buffer.indexOf("\r\n\r\n");
      const headerEndLf = buffer.indexOf("\n\n");
      let sep = -1, sepLen = 0;
      if (headerEnd >= 0 && (headerEndLf < 0 || headerEnd < headerEndLf)) { sep = headerEnd; sepLen = 4; }
      else if (headerEndLf >= 0) { sep = headerEndLf; sepLen = 2; }
      if (sep < 0) return; // wait for full header
      const header = buffer.slice(0, sep).toString("utf8");
      const m = /Content-Length:\s*(\d+)/i.exec(header);
      if (!m) { buffer = buffer.slice(sep + sepLen); continue; }
      const len = parseInt(m[1], 10);
      if (buffer.length < sep + sepLen + len) return; // wait for body
      const body = buffer.slice(sep + sepLen, sep + sepLen + len).toString("utf8");
      buffer = buffer.slice(sep + sepLen + len);
      enqueue(body);
      continue;
    }
    const nl = buffer.indexOf("\n");
    if (nl < 0) return; // wait for full line
    const line = buffer.slice(0, nl).toString("utf8").trim();
    buffer = buffer.slice(nl + 1);
    if (line) enqueue(line);
  }
}
process.stdin.on("data", (chunk) => {
  buffer = Buffer.concat([buffer, chunk]);
  if (buffer.length > 10 * 1024 * 1024) {
    log("input buffer too large, resetting");
    buffer = Buffer.alloc(0);
    sendError(null, -32600, "Message too large");
    return;
  }
  drainBuffer();
});
process.stdin.on("end", () => { queue.then(() => process.exit(0)); });
process.on("SIGINT", () => process.exit(0));
process.on("SIGTERM", () => process.exit(0));

if (process.argv.indexOf("--version") >= 0 || process.argv.indexOf("-v") >= 0) {
  process.stderr.write("darkai-mcp " + VERSION + "\n");
  process.exit(0);
}
log("DARK AI MCP server " + VERSION + " ready on stdio (offline-first). " +
  "Ollama: " + CONFIG.ollamaUrl + " model " + CONFIG.ollamaModel +
  (CONFIG.localLlmUrl ? "; local LLM: " + CONFIG.localLlmUrl : "") +
  "; workspace: " + (CONFIG.workspace || "(none)") +
  "; write: " + (CONFIG.allowWrite ? "enabled" : "disabled"));
