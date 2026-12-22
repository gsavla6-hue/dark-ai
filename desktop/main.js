"use strict";
/* DARK AI Desktop — Electron main process.
   Security: contextIsolation, no nodeIntegration, sandboxed renderer,
   minimal IPC via preload, secrets encrypted with safeStorage when available,
   AI network calls made here so API keys never reach the renderer. */
const { app, BrowserWindow, ipcMain, dialog, shell, clipboard, safeStorage } = require("electron");
const path = require("path");
const fs = require("fs");
const { execFile } = require("child_process");

/* Pricing — everything is paid; there is no unpaid usage tier.
   Demo: $10 one-time, 1 day (24 hours from activation), 50 total
   chats/tool uses, preview only, no refund.
   Premium: $100/month, cancel anytime, no refund for the current period
   unless required by law or the payment provider.
   This desktop gate is front-end/local enforcement until the Phase 2
   backend license server enforces entitlements server-side. */
const DEMO_PRICE_LABEL = "$10 one-time";
const PAID_PRICE_LABEL = "$100/month";
const DEMO_USE_LIMIT = 50;
const DEMO_DURATION_MS = 24 * 60 * 60 * 1000; // 1 day only
const DEMO_MEMORY_LIMIT = 5;
const PAYPAL_EMAIL = "gsavla1234@gmail.com";
const SUPPORT_EMAIL = "gsavla6@gmail.com";
let win = null;

/* ---------------- persistent store (userData) ---------------- */
function storePath() { return path.join(app.getPath("userData"), "darkai-store.json"); }
let store = null;
function defaultStore() {
  return {
    plan: "none", licenseExpiresAt: null, licenseActivatedAt: null,
    workspacePath: null,
    demo: { activatedAt: null, expiresAt: null, used: 0, templateKind: null },
    memory: [],
    settings: {
      backendUrl: "", byokBaseUrl: "https://api.openai.com/v1", model: "gpt-4o-mini",
      providerPreset: "custom", reasoningEffort: "medium", persistentMode: false, imageModel: "gpt-image-1",
      ollamaUrl: "http://127.0.0.1:11434", ollamaModel: "llama3.1",
      localLlmUrl: "http://127.0.0.1:1234/v1", localLlmModel: "local-model",
      routing: "offline-first" // offline-first | cloud-first (Premium only; Demo is limited local)
    },
    secrets: {} // name -> base64(safeStorage-encrypted) or plain with warning flag
  };
}
function loadStore() {
  try { store = Object.assign(defaultStore(), JSON.parse(fs.readFileSync(storePath(), "utf8"))); }
  catch { store = defaultStore(); }
  store.settings = Object.assign(defaultStore().settings, store.settings || {});
  if (store.settings.routing === "demo-only") store.settings.routing = "offline-first";
  /* Migration: any legacy unpaid plan (including the old unpaid demo)
     becomes "none" — chat/tools stay locked until a paid Demo or
     Premium entitlement is activated. */
  if (!["none", "demo", "paid"].includes(store.plan)) store.plan = "none";
  const d = (store.demo && typeof store.demo === "object") ? store.demo : {};
  store.demo = {
    activatedAt: typeof d.activatedAt === "string" ? d.activatedAt : null,
    expiresAt: typeof d.expiresAt === "string" ? d.expiresAt : null,
    used: Number.isFinite(d.used) ? Math.max(0, Math.floor(d.used)) : 0,
    templateKind: typeof d.templateKind === "string" ? d.templateKind : null
  };
  if (!Array.isArray(store.memory)) store.memory = [];
  if (!store.secrets || typeof store.secrets !== "object") store.secrets = {};
  return store;
}
function saveStore() {
  try { fs.mkdirSync(path.dirname(storePath()), { recursive: true }); fs.writeFileSync(storePath(), JSON.stringify(store, null, 2)); } catch {}
}
function setSecret(name, value) {
  if (!value) { delete store.secrets[name]; saveStore(); return; }
  if (safeStorage.isEncryptionAvailable()) {
    store.secrets[name] = { enc: true, v: safeStorage.encryptString(value).toString("base64") };
  } else {
    store.secrets[name] = { enc: false, v: value }; // OS keychain unavailable; renderer is warned
  }
  saveStore();
}
function getSecret(name) {
  const s = store.secrets[name]; if (!s) return "";
  try { return s.enc ? safeStorage.decryptString(Buffer.from(s.v, "base64")) : s.v; } catch { return ""; }
}
function expiryMs(iso) {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(t) ? t : null;
}
function demoExpiresMs() {
  return expiryMs(store.demo.expiresAt) ?? expiryMs(store.licenseExpiresAt);
}
function demoExpired() {
  if (store.plan !== "demo") return false;
  const exp = demoExpiresMs();
  return exp === null || Date.now() >= exp;
}
function demoExhausted() {
  return store.plan === "demo" && store.demo.used >= DEMO_USE_LIMIT;
}
function paidExpired() {
  if (store.plan !== "paid") return false;
  const exp = expiryMs(store.licenseExpiresAt);
  return exp !== null && Date.now() >= exp;
}
/* Effective plan: "none" | "demo" | "paid". An expired/exhausted Demo
   and an expired Premium both lock back to "none". */
function effectivePlan() {
  if (store.plan === "paid") return paidExpired() ? "none" : "paid";
  if (store.plan === "demo") return (demoExpired() || demoExhausted()) ? "none" : "demo";
  return "none";
}
function isPaid() { return effectivePlan() === "paid"; }
function isDemo() { return effectivePlan() === "demo"; }
function demoRemaining() {
  return store.plan === "demo" ? Math.max(0, DEMO_USE_LIMIT - store.demo.used) : 0;
}
function demoMsRemaining() {
  const exp = demoExpiresMs();
  return (store.plan === "demo" && exp !== null) ? Math.max(0, exp - Date.now()) : 0;
}
function publicState() {
  const plan = effectivePlan();
  return {
    plan, storedPlan: store.plan,
    demoPrice: DEMO_PRICE_LABEL, paidPrice: PAID_PRICE_LABEL,
    price: PAID_PRICE_LABEL,
    demoUsed: store.plan === "demo" ? store.demo.used : 0,
    demoRemaining: demoRemaining(), demoLimit: DEMO_USE_LIMIT,
    demoActivatedAt: store.demo.activatedAt,
    demoExpiresAt: store.plan === "demo" ? (store.demo.expiresAt || store.licenseExpiresAt) : null,
    demoMsRemaining: demoMsRemaining(),
    demoExpired: demoExpired(), demoExhausted: demoExhausted(),
    demoTemplateKind: store.demo.templateKind,
    demoMemoryLimit: DEMO_MEMORY_LIMIT,
    paidExpired: paidExpired(),
    workspacePath: store.workspacePath, memory: store.memory,
    settings: store.settings,
    licenseExpiresAt: store.licenseExpiresAt,
    licenseActivatedAt: store.licenseActivatedAt,
    hasByokKey: !!getSecret("byokKey"), hasAnthropicKey: !!getSecret("anthropicKey"), hasBackendToken: !!getSecret("backendToken"),
    hasLicenseKey: !!getSecret("licenseKey"),
    secretsEncrypted: safeStorage.isEncryptionAvailable(),
    platform: process.platform, version: app.getVersion()
  };
}
function payPrompt() {
  return "Downloads are allowed only after payment. Download links are sent after payment verification. " +
    "Pay $10 for Demo access (1 day, 50 chats/tool uses, no refund) or " +
    PAID_PRICE_LABEL + " for Premium. Pay via PayPal to " + PAYPAL_EMAIL +
    ", then email the receipt/screenshot + transaction ID to " + SUPPORT_EMAIL +
    " for manual activation.";
}
function lockedError(feature) {
  let why = "";
  if (demoExpired()) why = "Your $10 Demo has expired (valid 1 day only, no refund). ";
  else if (demoExhausted()) why = "Your $10 Demo uses are finished (" + DEMO_USE_LIMIT + " total, no refund). ";
  else if (paidExpired()) why = "Your Premium period has ended. ";
  return { ok: false, locked: true, plan: effectivePlan(), state: publicState(),
    error: "🔒 " + why + feature + " is locked. " + payPrompt() };
}
function requirePaid(feature) {
  if (isPaid()) return null;
  if (isDemo()) return { ok: false, locked: true, plan: "demo", state: publicState(),
    error: "🔒 " + feature + " is Premium only (" + PAID_PRICE_LABEL +
      "; cancel anytime, no refund for the current period unless required by law/payment provider). " +
      "Your $10 Demo is preview-only (1 day, no refund) and does not include full exports/downloads, workspace writes, or the command runner." };
  return lockedError(feature);
}
function requireActive(feature) { // Demo or Premium
  return effectivePlan() === "none" ? lockedError(feature) : null;
}
/* Count one Demo chat/tool use. Enforces the 1-day expiry, the 50-use
   total, and the single included template (kind "tool:<template>"). */
function consumeDemoUse(kind) {
  if (isPaid()) return { ok: true, plan: "paid", state: publicState() };
  if (!isDemo()) return lockedError("Dark AI chat/tools");
  const k = String(kind || "chat");
  /* One-Stop Studio previews count toward the 50 Demo uses but are not
     the single generator template — Demo may preview every studio. */
  if (k.startsWith("studio:")) { /* preview only; counted below */ }
  else if (k.startsWith("tool:")) {
    const template = k.slice(5);
    if (store.demo.templateKind && store.demo.templateKind !== template) {
      return { ok: false, locked: true, plan: "demo", state: publicState(),
        error: "🔒 Your $10 Demo includes 1 template (" + store.demo.templateKind +
          ") preview only. Premium (" + PAID_PRICE_LABEL + ") unlocks every template with full save/export." };
    }
    store.demo.templateKind = template;
  }
  store.demo.used += 1;
  saveStore();
  return { ok: true, plan: "demo", demoRemaining: demoRemaining(),
    demoMsRemaining: demoMsRemaining(), state: publicState() };
}
/* ---------------- window ---------------- */
function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 860, minWidth: 900, minHeight: 620,
    backgroundColor: "#05070d", title: "DARK AI",
    icon: path.join(__dirname, "assets", "icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true, nodeIntegration: false, sandbox: true
    }
  });
  win.removeMenu();
  win.loadFile(path.join(__dirname, "renderer", "index.html"));
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^(https:|mailto:)/.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    if (!url.startsWith("file://")) { e.preventDefault(); if (/^(https:|mailto:)/.test(url)) shell.openExternal(url); }
  });
}
app.whenReady().then(() => { loadStore(); createWindow(); });
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });

/* ---------------- helpers ---------------- */
async function approve(title, message, detail) {
  const r = await dialog.showMessageBox(win, {
    type: "question", buttons: ["Cancel", "Approve"], defaultId: 0, cancelId: 0,
    title, message, detail: detail || ""
  });
  return r.response === 1;
}
function insideWorkspace(rel) {
  if (!store.workspacePath) return null;
  const root = path.resolve(store.workspacePath);
  const target = path.resolve(root, String(rel || ""));
  if (target !== root && !target.startsWith(root + path.sep)) return null;
  return target;
}
function isLocalUrl(u) {
  try { const x = new URL(u); return ["127.0.0.1", "localhost", "::1"].includes(x.hostname); } catch { return false; }
}
async function fetchJson(url, opts, timeoutMs) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs || 120000);
  try {
    const res = await fetch(url, Object.assign({}, opts, { signal: ctrl.signal }));
    const text = await res.text();
    let json = null; try { json = JSON.parse(text); } catch {}
    return { status: res.status, ok: res.ok, json, text: text.slice(0, 200000) };
  } finally { clearTimeout(t); }
}

/* OpenAI-compatible chat (BYOK cloud, Dark AI backend, or local LM Studio/llama.cpp).
   Streams via SSE when the endpoint supports it; chunks go to the renderer. */
async function chatCompletions({ baseUrl, apiKey, model, messages, streamId, extraBody }) {
  const url = baseUrl.replace(/\/$/, "") + "/chat/completions";
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 180000);
  try {
    const res = await fetch(url, {
      method: "POST", signal: ctrl.signal,
      headers: Object.assign({ "Content-Type": "application/json" },
        apiKey ? { Authorization: "Bearer " + apiKey } : {}),
      body: JSON.stringify(Object.assign({ model, messages, stream: true }, extraBody || {}))
    });
    if (!res.ok) {
      const txt = (await res.text()).slice(0, 600);
      return { ok: false, error: "Model endpoint returned " + res.status + ": " + txt };
    }
    const ctype = res.headers.get("content-type") || "";
    if (!ctype.includes("text/event-stream") || !res.body) {
      const j = await res.json().catch(() => null);
      const text = j && j.choices && j.choices[0] && j.choices[0].message ? j.choices[0].message.content : "";
      return text ? { ok: true, text } : { ok: false, error: "Empty response from model endpoint." };
    }
    const reader = res.body.getReader(); const dec = new TextDecoder();
    let buf = "", full = "";
    for (;;) {
      const { done, value } = await reader.read(); if (done) break;
      buf += dec.decode(value, { stream: true });
      const lines = buf.split("\n"); buf = lines.pop();
      for (const line of lines) {
        const s = line.trim(); if (!s.startsWith("data:")) continue;
        const data = s.slice(5).trim(); if (data === "[DONE]") continue;
        try {
          const j = JSON.parse(data);
          const delta = j.choices && j.choices[0] && j.choices[0].delta ? (j.choices[0].delta.content || "") : "";
          if (delta) { full += delta; if (win && streamId) win.webContents.send("chat:chunk", { streamId, delta }); }
        } catch {}
      }
    }
    return full ? { ok: true, text: full, streamed: true } : { ok: false, error: "Empty streamed response." };
  } catch (e) {
    return { ok: false, error: "Could not reach model endpoint (" + (e && e.message ? e.message : e) + "). Check URL/key/model and that the server is running." };
  } finally { clearTimeout(t); }
}
/* Anthropic Messages API (Claude Sonnet 5.6): format differs from
   OpenAI-compatible — POST /v1/messages, x-api-key + anthropic-version,
   system prompt separate, max_tokens required. Key stays in main process /
   OS keychain and is sent only to Anthropic, never to a Dark AI server. */
async function anthropicMessages({ apiKey, model, messages }) {
  try {
    const system = messages.filter(m => m.role === "system").map(m => m.content).join("\n");
    const msgs = messages.filter(m => m.role !== "system")
      .map(m => ({ role: m.role === "assistant" ? "assistant" : "user", content: m.content }));
    const r = await fetchJson("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": apiKey,
        "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: model || "claude-sonnet-5-6", max_tokens: 8192, system, messages: msgs })
    }, 300000);
    if (!r.ok) return { ok: false, error: "Anthropic returned " + r.status + ": " + r.text.slice(0, 400) +
      " (check Anthropic key, billing/credits and model access)" };
    const text = r.json && Array.isArray(r.json.content)
      ? r.json.content.filter(b => b.type === "text").map(b => b.text).join("") : "";
    return text ? { ok: true, text } : { ok: false, error: "Empty response from Anthropic." };
  } catch (e) { return { ok: false, error: "Could not reach Anthropic API (" + (e && e.message ? e.message : e) + ")." }; }
}
/* GPT-6.3 Astra Persistent / Long Task via OpenAI Responses API.
   Background jobs can run up to 24h; desktop starts the job and reports
   id/status. Polling/delivery across restarts belongs to the backend. */
async function openAiResponses({ apiKey, model, messages, reasoningEffort }) {
  try {
    const r = await fetchJson("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + apiKey },
      body: JSON.stringify({ model: model || "gpt-6.3-astra", input: messages,
        reasoning: { effort: reasoningEffort || "medium" }, background: true })
    }, 120000);
    if (!r.ok) return { ok: false, error: "OpenAI Responses returned " + r.status + ": " + r.text.slice(0, 400) };
    if (r.json && r.json.output_text) return { ok: true, text: r.json.output_text };
    return { ok: true, text: "Persistent GPT-6.3 Astra task started (id: " +
      ((r.json && r.json.id) || "unknown") + ", status: " + ((r.json && r.json.status) || "queued") +
      "). Long tasks up to 24h need backend polling to deliver the final result; keep this id safe." };
  } catch (e) { return { ok: false, error: "Could not reach OpenAI Responses API (" + (e && e.message ? e.message : e) + ")." }; }
}
/* Ollama native chat API. */
async function ollamaChat({ baseUrl, model, messages, streamId }) {
  const url = baseUrl.replace(/\/$/, "") + "/api/chat";
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 300000);
  try {
    const res = await fetch(url, {
      method: "POST", signal: ctrl.signal, headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model, messages, stream: true })
    });
    if (!res.ok) return { ok: false, error: "Ollama returned " + res.status + ": " + (await res.text()).slice(0, 400) + " (is the model pulled? e.g. ollama pull " + model + ")" };
    const reader = res.body.getReader(); const dec = new TextDecoder();
    let buf = "", full = "";
    for (;;) {
      const { done, value } = await reader.read(); if (done) break;
      buf += dec.decode(value, { stream: true });
      const lines = buf.split("\n"); buf = lines.pop();
      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const j = JSON.parse(line);
          const delta = j.message && j.message.content ? j.message.content : "";
          if (delta) { full += delta; if (win && streamId) win.webContents.send("chat:chunk", { streamId, delta }); }
        } catch {}
      }
    }
    return full ? { ok: true, text: full, streamed: true } : { ok: false, error: "Empty response from Ollama." };
  } catch (e) {
    return { ok: false, error: "Could not reach Ollama at " + baseUrl + " — is Ollama running? (" + (e && e.message ? e.message : e) + ")" };
  } finally { clearTimeout(t); }
}

/* ---------------- IPC ---------------- */
ipcMain.handle("state:get", () => publicState());

ipcMain.handle("settings:save", (_e, s) => {
  const allowed = ["backendUrl", "byokBaseUrl", "model", "providerPreset", "reasoningEffort", "ollamaUrl", "ollamaModel", "localLlmUrl", "localLlmModel", "routing", "imageModel"];
  for (const k of allowed) if (typeof s[k] === "string") store.settings[k] = s[k].trim();
  if (typeof s.persistentMode === "boolean") store.settings.persistentMode = s.persistentMode;
  if (typeof s.byokKey === "string" && s.byokKey) setSecret("byokKey", s.byokKey.trim());
  if (typeof s.anthropicKey === "string" && s.anthropicKey) setSecret("anthropicKey", s.anthropicKey.trim());
  if (typeof s.backendToken === "string" && s.backendToken) setSecret("backendToken", s.backendToken.trim());
  saveStore(); return { ok: true, state: publicState() };
});
ipcMain.handle("settings:clearSecrets", () => {
  setSecret("byokKey", ""); setSecret("anthropicKey", ""); setSecret("backendToken", ""); return { ok: true, state: publicState() };
});

/* Test a local model endpoint. Localhost only — this button must not become
   a generic network prober. */
ipcMain.handle("local:test", async (_e, kind) => {
  const s = store.settings;
  if (kind === "ollama") {
    if (!isLocalUrl(s.ollamaUrl)) return { ok: false, error: "Ollama URL must be localhost for the test button." };
    try {
      const r = await fetchJson(s.ollamaUrl.replace(/\/$/, "") + "/api/tags", {}, 5000);
      if (!r.ok) return { ok: false, error: "Ollama responded " + r.status };
      const models = (r.json && r.json.models ? r.json.models : []).map(m => m.name);
      return { ok: true, message: "Ollama running. Models: " + (models.join(", ") || "none pulled yet — run: ollama pull " + s.ollamaModel) };
    } catch { return { ok: false, error: "Ollama not reachable at " + s.ollamaUrl + ". Install/start Ollama, then: ollama pull " + s.ollamaModel }; }
  }
  if (!isLocalUrl(s.localLlmUrl)) return { ok: false, error: "Local LLM URL must be localhost for the test button." };
  try {
    const r = await fetchJson(s.localLlmUrl.replace(/\/$/, "") + "/models", {}, 5000);
    if (!r.ok) return { ok: false, error: "Local LLM responded " + r.status };
    const models = (r.json && r.json.data ? r.json.data : []).map(m => m.id);
    return { ok: true, message: "Local LLM server running. Models: " + (models.join(", ") || "(none listed)") };
  } catch { return { ok: false, error: "No local LLM server at " + s.localLlmUrl + ". Start LM Studio / llama.cpp server first." }; }
});

/* Test Connection for flagship BYOK keys. Premium only (Demo has no live
   Astra/Sonnet). Keys are read from OS-keychain storage in main process,
   sent only to the provider, and never logged or returned to renderer. */
ipcMain.handle("cloud:test", async (_e, kind) => {
  const gate = requirePaid("Flagship API connection test (GPT-6.3 Astra / Claude Sonnet 5.6)");
  if (gate) return gate;
  try {
    if (kind === "anthropic") {
      const key = getSecret("anthropicKey");
      if (!key) return { ok: false, error: "Paste your Anthropic API key first, Save settings, then Test Connection." };
      const r = await fetchJson("https://api.anthropic.com/v1/models", {
        headers: { "x-api-key": key, "anthropic-version": "2023-06-01" } }, 20000);
      if (!r.ok) return { ok: false, error: "Anthropic test failed (" + r.status + "): " + r.text.slice(0, 300) +
        " — check key, billing/credits and model access." };
      const ids = r.json && Array.isArray(r.json.data) ? r.json.data.map(m => m.id) : [];
      return { ok: true, message: "✅ Anthropic connected. Claude Sonnet 5.6 " +
        (ids.includes("claude-sonnet-5-6") ? "is available on your key." :
         "not listed for this key yet — check model access/billing. Models: " + (ids.slice(0, 8).join(", ") || "none listed")) };
    }
    const key = getSecret("byokKey");
    if (!key) return { ok: false, error: "Paste your OpenAI API key first, Save settings, then Test Connection." };
    const r = await fetchJson("https://api.openai.com/v1/models", {
      headers: { Authorization: "Bearer " + key } }, 20000);
    if (!r.ok) return { ok: false, error: "OpenAI test failed (" + r.status + "): " + r.text.slice(0, 300) +
      " — check key, billing/credits and model access." };
    const ids = r.json && Array.isArray(r.json.data) ? r.json.data.map(m => m.id) : [];
    return { ok: true, message: "✅ OpenAI connected. GPT-6.3 Astra " +
      (ids.includes("gpt-6.3-astra") ? "is available on your key. Remember: Astra API usage is expensive ($8/$40 per 1M)." :
       "not listed for this key yet — check model access/billing.") };
  } catch (e) { return { ok: false, error: "Connection test failed: " + (e && e.message ? e.message : e) }; }
});

ipcMain.handle("demo:consume", (_e, kind) => consumeDemoUse(kind));

/* Chat routing by plan:
   - none: locked (pricing/access/status/settings info only).
   - demo ($10, 1 day, no refund): counts 1 of 50 uses; limited local
     model only (localhost Ollama / LM Studio / llama.cpp). No BYOK and
     no Dark AI backend/cloud. If no local model answers, the renderer
     falls back to the labelled offline demo brain for that same use.
   - paid ($100/month): full routing — offline local model first
     (default), then Dark AI backend, then BYOK cloud, or cloud first. */
ipcMain.handle("chat:send", async (_e, req) => {
  const plan = effectivePlan();
  if (plan === "none") return lockedError("Dark AI chat");
  const messages = Array.isArray(req.messages) ? req.messages.slice(-40) : [];
  if (!messages.length) return { ok: false, error: "No messages." };
  const s = store.settings;
  const attempts = [];
  const offline = async () => {
    // Prefer Ollama; fall back to local OpenAI-compatible server.
    let r = await ollamaChat({ baseUrl: s.ollamaUrl, model: s.ollamaModel, messages, streamId: req.streamId });
    if (!r.ok) {
      const r2 = await chatCompletions({ baseUrl: s.localLlmUrl, apiKey: "", model: s.localLlmModel, messages, streamId: req.streamId });
      if (r2.ok) return Object.assign(r2, { source: "Local LLM (offline)" });
      r = { ok: false, error: r.error + " | Local LLM: " + r2.error };
    } else return Object.assign(r, { source: "Ollama local model (offline)" });
    return r;
  };
  const cloud = async () => {
    const preset = req.providerPreset || s.providerPreset || "custom";
    const model = req.model || s.model;
    const effort = req.reasoningEffort || s.reasoningEffort || "medium";
    const persistent = typeof req.persistentMode === "boolean" ? req.persistentMode : !!s.persistentMode;
    if (s.backendUrl && preset !== "openai-astra" && preset !== "anthropic-sonnet") {
      const r = await chatCompletions({ baseUrl: s.backendUrl, apiKey: getSecret("backendToken"), model, messages, streamId: req.streamId,
        extraBody: model === "gpt-6.3-astra" ? { reasoning_effort: effort } : {} });
      if (r.ok) return Object.assign(r, { source: "Dark AI backend (credits)" });
      attempts.push("Backend: " + r.error);
    }
    if (preset === "anthropic-sonnet" || String(model).indexOf("claude-") === 0) {
      if (!getSecret("anthropicKey")) return { ok: false, error: "Claude Sonnet 5.6 needs your Anthropic API key: Settings → paste Anthropic key → Save → Test Connection. Paid + BYOK/backend only." };
      const r = await anthropicMessages({ apiKey: getSecret("anthropicKey"), model: model || "claude-sonnet-5-6", messages });
      if (r.ok) return Object.assign(r, { source: "Claude Sonnet 5.6 (your Anthropic key)" });
      attempts.push("Anthropic: " + r.error);
      return { ok: false, error: attempts.join(" | ") };
    }
    if (getSecret("byokKey")) {
      if (persistent && model === "gpt-6.3-astra") {
        const r = await openAiResponses({ apiKey: getSecret("byokKey"), model, messages, reasoningEffort: effort });
        if (r.ok) return Object.assign(r, { source: "GPT-6.3 Astra Persistent (Responses API, your OpenAI key)" });
        attempts.push("Astra Persistent: " + r.error);
        return { ok: false, error: attempts.join(" | ") };
      }
      const r = await chatCompletions({ baseUrl: s.byokBaseUrl, apiKey: getSecret("byokKey"), model, messages, streamId: req.streamId,
        extraBody: model === "gpt-6.3-astra" ? { reasoning_effort: effort } : {} });
      if (r.ok) return Object.assign(r, { source: model === "gpt-6.3-astra" ? "GPT-6.3 Astra (your OpenAI key)" : "Cloud BYOK" });
      attempts.push("BYOK: " + r.error);
    }
    return { ok: false, error: attempts.join(" | ") || "No backend URL or BYOK key configured. Settings: paste OpenAI key for GPT-6.3 Astra or Anthropic key for Claude Sonnet 5.6, Save, Test Connection." };
  };
  if (plan === "demo") {
    const used = consumeDemoUse("chat");
    if (!used.ok) return used;
    if (!isLocalUrl(s.ollamaUrl) && !isLocalUrl(s.localLlmUrl)) {
      return { ok: false, demoFallback: true, state: publicState(),
        error: "Demo uses a limited local model only (localhost). No local model URL is set." };
    }
    /* Localhost only: a remote URL in Settings must not turn the Demo
       into cloud/BYOK/backend access. */
    const localOnly = async () => {
      if (isLocalUrl(s.ollamaUrl)) {
        const r = await ollamaChat({ baseUrl: s.ollamaUrl, model: s.ollamaModel, messages, streamId: req.streamId });
        if (r.ok) return Object.assign(r, { source: "Demo preview · limited local model (Ollama)" });
        attempts.push(r.error);
      }
      if (isLocalUrl(s.localLlmUrl)) {
        const r = await chatCompletions({ baseUrl: s.localLlmUrl, apiKey: "", model: s.localLlmModel, messages, streamId: req.streamId });
        if (r.ok) return Object.assign(r, { source: "Demo preview · limited local model" });
        attempts.push(r.error);
      }
      return { ok: false, error: attempts.join(" | ") };
    };
    const r = await localOnly();
    if (r.ok) return Object.assign(r, { plan: "demo", state: publicState() });
    return { ok: false, demoFallback: true, plan: "demo", state: publicState(),
      error: "No limited local model answered for the Demo. " + r.error };
  }
  const flagshipWanted = ["openai-astra", "anthropic-sonnet"].includes(req.providerPreset || s.providerPreset) ||
    ["gpt-6.3-astra", "claude-sonnet-5-6"].includes(req.model || s.model);
  const order = (flagshipWanted || s.routing === "cloud-first") ? [cloud, offline] : [offline, cloud];
  let last = null;
  for (const fn of order) { last = await fn(); if (last.ok) return last; attempts.push(last.error); }
  return { ok: false, error: "No AI source answered. " + attempts.join(" | ") };
});

/* License activation against the Phase 2 Dark AI server.
   Expected server contract: POST {backendUrl}/license/validate
   { licenseKey } -> { valid: true, plan: "demo" | "paid", expiresAt: "ISO" }
   Demo and Premium are separate entitlements. The returned expiry is
   cached locally; a Demo is additionally capped at 24 hours from first
   activation here, and an expired Demo locks. Until that backend is
   live, activation is manual after payment verification (PayPal to
   gsavla1234@gmail.com, receipt + transaction ID emailed to
   gsavla6@gmail.com) and this gate is front-end/local enforcement.
   There is no hardcoded activation code in this app. */
ipcMain.handle("license:activate", async (_e, key) => {
  key = String(key || "").trim();
  if (!key) return { ok: false, error: "Enter the license key you received after payment verification." };
  const base = store.settings.backendUrl;
  if (!base) return { ok: false, error: "No Dark AI server URL set yet (Phase 2 backend; add it in Settings when live). " +
    "Until then activation is manual: " + payPrompt() };
  try {
    const r = await fetchJson(base.replace(/\/$/, "") + "/license/validate", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ licenseKey: key })
    }, 30000);
    if (r.ok && r.json && r.json.valid && ["demo", "paid"].includes(r.json.plan)) {
      const now = Date.now();
      const serverExpiry = expiryMs(r.json.expiresAt);
      if (serverExpiry !== null && serverExpiry <= now) {
        return { ok: false, error: "That license has already expired. " + payPrompt() };
      }
      if (r.json.plan === "demo") {
        const sameDemo = store.plan === "demo" && store.demo.activatedAt &&
          expiryMs(store.demo.expiresAt) === serverExpiry;
        const activatedAt = sameDemo ? Date.parse(store.demo.activatedAt) : now;
        const cap = activatedAt + DEMO_DURATION_MS;
        const expires = Math.min(serverExpiry === null ? cap : serverExpiry, cap);
        store.plan = "demo";
        store.licenseActivatedAt = new Date(activatedAt).toISOString();
        store.licenseExpiresAt = new Date(expires).toISOString();
        store.demo = {
          activatedAt: new Date(activatedAt).toISOString(),
          expiresAt: new Date(expires).toISOString(),
          used: sameDemo ? store.demo.used : 0,
          templateKind: sameDemo ? store.demo.templateKind : null
        };
        setSecret("licenseKey", key); saveStore();
        return { ok: true, plan: "demo", state: publicState(),
          message: "Demo activated: $10 one-time, valid 1 day only (until " +
            new Date(expires).toLocaleString() + "), " + DEMO_USE_LIMIT +
            " total chats/tool uses, preview only, no refund." };
      }
      store.plan = "paid";
      store.licenseActivatedAt = new Date(now).toISOString();
      store.licenseExpiresAt = serverExpiry === null ? null : new Date(serverExpiry).toISOString();
      setSecret("licenseKey", key); saveStore();
      return { ok: true, plan: "paid", state: publicState(),
        message: "Premium activated (" + PAID_PRICE_LABEL + "). Cancel anytime; no refund for the current period unless required by law/payment provider. Thank you!" };
    }
    if (r.ok && r.json && r.json.valid) {
      return { ok: false, error: "License server did not return a Demo/Premium plan. Contact " + SUPPORT_EMAIL + "." };
    }
    return { ok: false, error: "License not accepted by server (" + r.status + "). Check the key or contact " + SUPPORT_EMAIL + "." };
  } catch (e) { return { ok: false, error: "Could not reach license server: " + (e && e.message ? e.message : e) }; }
});
/* Owner admin login: credentials go only to the configured license
   server (POST /admin/login), which checks them against its secret env
   vars and returns a signed Paid key. Password is never stored/logged. */
ipcMain.handle("license:admin-login", async (_e, username, password) => {
  const base = store.settings.backendUrl;
  if (!base) return { ok: false, error: "Set the Dark AI server URL in Settings first, then use Admin login." };
  try {
    const r = await fetchJson(base.replace(/\/$/, "") + "/admin/login", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: String(username || "").trim(), password: String(password || "") })
    }, 30000);
    if (r.ok && r.json && r.json.valid && r.json.plan === "paid" && r.json.licenseKey) {
      const now = Date.now();
      const serverExpiry = expiryMs(r.json.expiresAt);
      store.plan = "paid";
      store.licenseActivatedAt = new Date(now).toISOString();
      store.licenseExpiresAt = serverExpiry === null ? null : new Date(serverExpiry).toISOString();
      setSecret("licenseKey", r.json.licenseKey); saveStore();
      return { ok: true, plan: "paid", state: publicState(),
        message: "👑 Admin login successful — full Paid features unlocked" +
          (store.licenseExpiresAt ? " until " + new Date(store.licenseExpiresAt).toLocaleString() : "") + "." };
    }
    return { ok: false, error: (r.json && r.json.error) || ("Admin login failed (" + r.status + ").") };
  } catch (e) { return { ok: false, error: "Could not reach license server: " + (e && e.message ? e.message : e) }; }
});
ipcMain.handle("license:deactivate", () => {
  store.plan = "none"; store.licenseExpiresAt = null; store.licenseActivatedAt = null;
  store.demo = { activatedAt: null, expiresAt: null, used: 0, templateKind: null };
  setSecret("licenseKey", ""); saveStore();
  return { ok: true, state: publicState() };
});
/* Workspace files — chosen folder only, traversal-protected, writes approved. */
ipcMain.handle("workspace:choose", async () => {
  const gate = requirePaid("Workspace folder access"); if (gate) return gate;
  const r = await dialog.showOpenDialog(win, { properties: ["openDirectory"], title: "Choose Dark AI workspace folder" });
  if (r.canceled || !r.filePaths[0]) return { ok: false, error: "No folder chosen." };
  store.workspacePath = r.filePaths[0]; saveStore();
  return { ok: true, state: publicState() };
});
ipcMain.handle("workspace:list", () => {
  const gate = requirePaid("Workspace file listing"); if (gate) return gate;
  if (!store.workspacePath) return { ok: false, error: "Choose a workspace folder first." };
  try {
    const entries = fs.readdirSync(store.workspacePath, { withFileTypes: true })
      .slice(0, 300).map(d => ({ name: d.name, dir: d.isDirectory() }));
    return { ok: true, entries };
  } catch (e) { return { ok: false, error: String(e.message || e) }; }
});
ipcMain.handle("workspace:read", (_e, rel) => {
  const gate = requirePaid("Workspace file reading"); if (gate) return gate;
  const target = insideWorkspace(rel);
  if (!target) return { ok: false, error: "Path is outside the chosen workspace." };
  try {
    const st = fs.statSync(target);
    if (!st.isFile()) return { ok: false, error: "Not a file." };
    if (st.size > 512 * 1024) return { ok: false, error: "File too large (max 512 KB text)." };
    return { ok: true, text: fs.readFileSync(target, "utf8") };
  } catch (e) { return { ok: false, error: String(e.message || e) }; }
});
ipcMain.handle("workspace:write", async (_e, rel, content) => {
  const gate = requirePaid("Saving generated files"); if (gate) return gate;
  const target = insideWorkspace(rel);
  if (!target) return { ok: false, error: "Choose a workspace folder first; path must stay inside it." };
  const ok = await approve("Dark AI wants to write a file",
    "Allow Dark AI to write this file?", target + "\n\nSize: " + Buffer.byteLength(String(content || "")) + " bytes. Existing file will be overwritten.");
  if (!ok) return { ok: false, error: "You cancelled the file write." };
  try {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, String(content || ""));
    return { ok: true, path: target };
  } catch (e) { return { ok: false, error: String(e.message || e) }; }
});

/* Allowlisted commands only — no arbitrary shell. Premium, approved each time,
   runs in workspace, timeout + output cap. */
const COMMANDS = {
  "git-status": { label: "git status", file: "git", args: ["status", "--short", "--branch"] },
  "node-version": { label: "node --version", file: "node", args: ["--version"] },
  "npm-test": { label: "npm test", file: process.platform === "win32" ? "npm.cmd" : "npm", args: ["test"] },
  "npm-build": { label: "npm run build", file: process.platform === "win32" ? "npm.cmd" : "npm", args: ["run", "build"] },
  "ollama-list": { label: "ollama list", file: "ollama", args: ["list"] },
  "ffmpeg-version": { label: "ffmpeg -version", file: "ffmpeg", args: ["-version"] }
};
ipcMain.handle("command:run", async (_e, id) => {
  const gate = requirePaid("Command runner"); if (gate) return gate;
  const cmd = COMMANDS[id];
  if (!cmd) return { ok: false, error: "Command not in allowlist." };
  if (!store.workspacePath) return { ok: false, error: "Choose a workspace folder first." };
  const ok = await approve("Run command?",
    "Dark AI wants to run: " + cmd.label,
    "Folder: " + store.workspacePath + "\nAllowlisted commands only. Nothing else will run.");
  if (!ok) return { ok: false, error: "You cancelled the command." };
  return new Promise(resolve => {
    execFile(cmd.file, cmd.args, { cwd: store.workspacePath, timeout: 120000, maxBuffer: 512 * 1024, windowsHide: true },
      (err, stdout, stderr) => {
        const out = ((stdout || "") + (stderr ? "\n" + stderr : "")).slice(0, 50000);
        resolve({ ok: !err, output: out || (err ? String(err.message) : "(no output)") });
      });
  });
});

ipcMain.handle("memory:add", (_e, note) => {
  const gate = requireActive("Memory"); if (gate) return gate;
  note = String(note || "").trim().slice(0, 500);
  if (!note) return { ok: false, error: "Empty note." };
  if (isDemo() && store.memory.length >= DEMO_MEMORY_LIMIT) {
    return { ok: false, locked: true, plan: "demo", state: publicState(),
      error: "🔒 Your $10 Demo includes " + DEMO_MEMORY_LIMIT +
        " memory notes. Premium (" + PAID_PRICE_LABEL + ") has unlimited memory." };
  }
  store.memory.push(note); saveStore();
  return { ok: true, state: publicState() };
});
ipcMain.handle("memory:clear", () => { store.memory = []; saveStore(); return { ok: true, state: publicState() }; });

ipcMain.handle("export:save", async (_e, defaultName, content) => {
  const gate = requirePaid("Export / download"); if (gate) return gate;
  const r = await dialog.showSaveDialog(win, { defaultPath: String(defaultName || "dark-ai-export.txt") });
  if (r.canceled || !r.filePath) return { ok: false, error: "Save cancelled." };
  try { fs.writeFileSync(r.filePath, String(content || "")); return { ok: true, path: r.filePath }; }
  catch (e) { return { ok: false, error: String(e.message || e) }; }
});
ipcMain.handle("shell:open", (_e, url) => {
  url = String(url || "");
  if (!/^(https:|mailto:)/.test(url)) return { ok: false, error: "Only https/mailto links can be opened." };
  shell.openExternal(url); return { ok: true };
});
ipcMain.handle("clipboard:write", (_e, text) => { clipboard.writeText(String(text || "")); return { ok: true }; });

/* AI Image Studio — Premium only, BYOK OpenAI Images API.
   The OpenAI key is read from OS-keychain storage here in the main
   process, sent only to OpenAI, and never returned to the renderer
   or logged. Provider usage is billed to the user's key separately.
   Demo has no live image API. Approval dialog before every paid call. */
function imageModelName() {
  const m = String(store.settings.imageModel || "gpt-image-1").trim();
  return /^[\w.\-]{1,64}$/.test(m) ? m : "gpt-image-1";
}
function imageSizeName(size) {
  return ["1024x1024", "1536x1024", "1024x1536"].includes(size) ? size : "1024x1024";
}
async function imageApiResult(r, model) {
  if (!r.ok) {
    return { ok: false, error: "OpenAI Images API returned " + r.status + ": " +
      String(r.text || "").slice(0, 400) +
      " — check your OpenAI key, billing/credits, model access (" + model + ") and prompt policy." };
  }
  const item = r.json && Array.isArray(r.json.data) ? r.json.data[0] : null;
  if (item && item.b64_json) return { ok: true, model, dataUrl: "data:image/png;base64," + item.b64_json };
  if (item && item.url && /^https:\/\//.test(item.url)) {
    try {
      const res = await fetch(item.url);
      if (!res.ok) return { ok: false, error: "Image generated but download from provider failed (" + res.status + ")." };
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > 25 * 1024 * 1024) return { ok: false, error: "Generated image too large (max 25 MB)." };
      return { ok: true, model, dataUrl: "data:image/png;base64," + buf.toString("base64") };
    } catch (e) { return { ok: false, error: "Image generated but could not be fetched: " + (e && e.message ? e.message : e) }; }
  }
  return { ok: false, error: "Empty image response from provider. Try again or check model access (" + model + ")." };
}
ipcMain.handle("image:generate", async (_e, req) => {
  const gate = requirePaid("AI image generation (provider API)");
  if (gate) return gate;
  const prompt = String((req && req.prompt) || "").trim().slice(0, 4000);
  if (!prompt) return { ok: false, error: "Write an image prompt first." };
  const key = getSecret("byokKey");
  if (!key) return { ok: false, error: "AI image generation needs your OpenAI API key: Settings → paste OpenAI key → Save settings → Test OpenAI Connection. Premium + BYOK only; provider bills you separately." };
  const model = imageModelName(), size = imageSizeName(req && req.size);
  const ok = await approve("Generate AI image?",
    "Call the OpenAI Images API with your key?",
    "Model: " + model + " · Size: " + size + "\nPrompt: " + prompt.slice(0, 300) +
    "\n\nOpenAI will bill this image to your account. Dark AI never sees or logs your key.");
  if (!ok) return { ok: false, error: "You cancelled the AI image generation. No provider call was made." };
  try {
    const r = await fetchJson("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
      body: JSON.stringify({ model, prompt, size, n: 1 })
    }, 300000);
    return await imageApiResult(r, model);
  } catch (e) { return { ok: false, error: "Could not reach OpenAI Images API (" + (e && e.message ? e.message : e) + ")." }; }
});
ipcMain.handle("image:edit", async (_e, req) => {
  const gate = requirePaid("AI image editing (provider API)");
  if (gate) return gate;
  const prompt = String((req && req.prompt) || "").trim().slice(0, 4000);
  const b64 = String((req && req.imageBase64) || "");
  if (!prompt) return { ok: false, error: "Write an edit prompt first (what should change?)." };
  if (!/^[A-Za-z0-9+/=]+$/.test(b64) || b64.length > 20 * 1024 * 1024) {
    return { ok: false, error: "Current canvas image is missing or too large to edit (max ~15 MB PNG)." };
  }
  const key = getSecret("byokKey");
  if (!key) return { ok: false, error: "AI image editing needs your OpenAI API key: Settings → paste OpenAI key → Save settings → Test OpenAI Connection. Premium + BYOK only; provider bills you separately." };
  const model = imageModelName(), size = imageSizeName(req && req.size);
  const ok = await approve("Edit image with AI?",
    "Send the current canvas image to the OpenAI Images API with your key?",
    "Model: " + model + " · Size: " + size + "\nEdit prompt: " + prompt.slice(0, 300) +
    "\n\nThe image leaves this PC to OpenAI and OpenAI bills your account. Do not edit private images you would not send to a provider.");
  if (!ok) return { ok: false, error: "You cancelled the AI image edit. Nothing was sent." };
  try {
    const form = new FormData();
    form.append("model", model);
    form.append("prompt", prompt);
    form.append("size", size);
    form.append("image", new Blob([Buffer.from(b64, "base64")], { type: "image/png" }), "dark-ai-image.png");
    const r = await fetchJson("https://api.openai.com/v1/images/edits", {
      method: "POST", headers: { Authorization: "Bearer " + key }, body: form
    }, 300000);
    return await imageApiResult(r, model);
  } catch (e) { return { ok: false, error: "Could not reach OpenAI Images API (" + (e && e.message ? e.message : e) + ")." }; }
});
/* Binary exports (PNG) — Premium only, same approval/workspace rules. */
function decodeBase64Capped(b64) {
  const s = String(b64 || "");
  if (!/^[A-Za-z0-9+/=]+$/.test(s) || s.length > 36 * 1024 * 1024) return null;
  const buf = Buffer.from(s, "base64");
  return buf.length && buf.length <= 25 * 1024 * 1024 ? buf : null;
}
ipcMain.handle("workspace:writeBinary", async (_e, rel, base64) => {
  const gate = requirePaid("Saving generated files"); if (gate) return gate;
  const target = insideWorkspace(rel);
  if (!target) return { ok: false, error: "Choose a workspace folder first; path must stay inside it." };
  const buf = decodeBase64Capped(base64);
  if (!buf) return { ok: false, error: "Binary data missing or too large (max 25 MB)." };
  const ok = await approve("Dark AI wants to write a file",
    "Allow Dark AI to write this file?", target + "\n\nSize: " + buf.length + " bytes. Existing file will be overwritten.");
  if (!ok) return { ok: false, error: "You cancelled the file write." };
  try {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, buf);
    return { ok: true, path: target };
  } catch (e) { return { ok: false, error: String(e.message || e) }; }
});
ipcMain.handle("export:saveBinary", async (_e, defaultName, base64) => {
  const gate = requirePaid("Export / download"); if (gate) return gate;
  const buf = decodeBase64Capped(base64);
  if (!buf) return { ok: false, error: "Binary data missing or too large (max 25 MB)." };
  const r = await dialog.showSaveDialog(win, { defaultPath: String(defaultName || "dark-ai-export.png") });
  if (r.canceled || !r.filePath) return { ok: false, error: "Save cancelled." };
  try { fs.writeFileSync(r.filePath, buf); return { ok: true, path: r.filePath }; }
  catch (e) { return { ok: false, error: String(e.message || e) }; }
});
