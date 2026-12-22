"use strict";
/* DARK AI Desktop — Electron main process.
   Security: contextIsolation, no nodeIntegration, sandboxed renderer,
   minimal IPC via preload, secrets encrypted with safeStorage when available,
   AI network calls made here so API keys never reach the renderer. */
const { app, BrowserWindow, ipcMain, dialog, shell, clipboard, safeStorage } = require("electron");
const path = require("path");
const fs = require("fs");
const { execFile } = require("child_process");

const DEMO_DAILY_LIMIT = 5;
const PRICE_LABEL = "$100/month";
let win = null;
let previewPaid = false; // session-only UI preview, never persisted

/* ---------------- persistent store (userData) ---------------- */
function storePath() { return path.join(app.getPath("userData"), "darkai-store.json"); }
let store = null;
function defaultStore() {
  return {
    plan: "free", licenseExpiresAt: null, workspacePath: null,
    demo: { date: "", count: 0 }, memory: [],
    settings: {
      backendUrl: "", byokBaseUrl: "https://api.openai.com/v1", model: "gpt-4o-mini",
      ollamaUrl: "http://127.0.0.1:11434", ollamaModel: "llama3.1",
      localLlmUrl: "http://127.0.0.1:1234/v1", localLlmModel: "local-model",
      routing: "offline-first" // offline-first | cloud-first | demo-only
    },
    secrets: {} // name -> base64(safeStorage-encrypted) or plain with warning flag
  };
}
function loadStore() {
  try { store = Object.assign(defaultStore(), JSON.parse(fs.readFileSync(storePath(), "utf8"))); }
  catch { store = defaultStore(); }
  store.settings = Object.assign(defaultStore().settings, store.settings || {});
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
function isPaid() {
  if (previewPaid) return true;
  if (store.plan !== "paid") return false;
  if (store.licenseExpiresAt && Date.now() > Date.parse(store.licenseExpiresAt)) return false;
  return true;
}
function demoLeft() {
  const today = new Date().toISOString().slice(0, 10);
  if (store.demo.date !== today) { store.demo = { date: today, count: 0 }; saveStore(); }
  return Math.max(0, DEMO_DAILY_LIMIT - store.demo.count);
}
function publicState() {
  return {
    plan: isPaid() ? "paid" : "free", previewPaid, price: PRICE_LABEL,
    demoLeft: demoLeft(), demoLimit: DEMO_DAILY_LIMIT,
    workspacePath: store.workspacePath, memory: store.memory,
    settings: store.settings, licenseExpiresAt: store.licenseExpiresAt,
    hasByokKey: !!getSecret("byokKey"), hasBackendToken: !!getSecret("backendToken"),
    hasLicenseKey: !!getSecret("licenseKey"),
    secretsEncrypted: safeStorage.isEncryptionAvailable(),
    platform: process.platform, version: app.getVersion()
  };
}
function requirePaid(feature) {
  if (isPaid()) return null;
  return { ok: false, error: feature + " is a Paid feature (" + PRICE_LABEL + "). Free is a very limited demo. Activate Paid or request access: gsavla6@gmail.com" };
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
async function chatCompletions({ baseUrl, apiKey, model, messages, streamId }) {
  const url = baseUrl.replace(/\/$/, "") + "/chat/completions";
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 180000);
  try {
    const res = await fetch(url, {
      method: "POST", signal: ctrl.signal,
      headers: Object.assign({ "Content-Type": "application/json" },
        apiKey ? { Authorization: "Bearer " + apiKey } : {}),
      body: JSON.stringify({ model, messages, stream: true })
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
  const allowed = ["backendUrl", "byokBaseUrl", "model", "ollamaUrl", "ollamaModel", "localLlmUrl", "localLlmModel", "routing"];
  for (const k of allowed) if (typeof s[k] === "string") store.settings[k] = s[k].trim();
  if (typeof s.byokKey === "string" && s.byokKey) setSecret("byokKey", s.byokKey.trim());
  if (typeof s.backendToken === "string" && s.backendToken) setSecret("backendToken", s.backendToken.trim());
  saveStore(); return { ok: true, state: publicState() };
});
ipcMain.handle("settings:clearSecrets", () => {
  setSecret("byokKey", ""); setSecret("backendToken", ""); return { ok: true, state: publicState() };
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

ipcMain.handle("demo:use", () => {
  if (isPaid()) return { ok: true, demoLeft: demoLeft() };
  if (demoLeft() <= 0) return { ok: false, error: "Free demo limit reached (" + DEMO_DAILY_LIMIT + "/day). It resets tomorrow — or activate Paid (" + PRICE_LABEL + ") for the full AI.", demoLeft: 0 };
  store.demo.count += 1; saveStore();
  return { ok: true, demoLeft: demoLeft() };
});

/* Live AI chat. Paid only. Routing: offline local model first (default),
   then Dark AI backend, then BYOK cloud — or cloud first if user chose it. */
ipcMain.handle("chat:send", async (_e, req) => {
  const gate = requirePaid("Live AI chat"); if (gate) return gate;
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
    if (s.backendUrl) {
      const r = await chatCompletions({ baseUrl: s.backendUrl, apiKey: getSecret("backendToken"), model: s.model, messages, streamId: req.streamId });
      if (r.ok) return Object.assign(r, { source: "Dark AI backend" });
      attempts.push("Backend: " + r.error);
    }
    if (getSecret("byokKey")) {
      const r = await chatCompletions({ baseUrl: s.byokBaseUrl, apiKey: getSecret("byokKey"), model: s.model, messages, streamId: req.streamId });
      if (r.ok) return Object.assign(r, { source: "Cloud BYOK" });
      attempts.push("BYOK: " + r.error);
    }
    return { ok: false, error: attempts.join(" | ") || "No backend URL or BYOK key configured in Settings." };
  };
  const order = s.routing === "cloud-first" ? [cloud, offline] : [offline, cloud];
  let last = null;
  for (const fn of order) { last = await fn(); if (last.ok) return last; attempts.push(last.error); }
  return { ok: false, error: "No AI source answered. " + attempts.join(" | ") };
});

/* License activation against the Phase 2 Dark AI server.
   Expected server contract: POST {backendUrl}/license/validate
   { licenseKey } -> { valid: true, plan: "paid", expiresAt: "ISO" } */
ipcMain.handle("license:activate", async (_e, key) => {
  key = String(key || "").trim();
  if (!key) return { ok: false, error: "Enter your license key." };
  if (key === "PREVIEW") { // session-only UI preview, clearly not a license
    previewPaid = true;
    return { ok: true, preview: true, message: "Paid UI preview for this session only (not a license, not saved). Real Paid needs a license key from the Dark AI server.", state: publicState() };
  }
  const base = store.settings.backendUrl;
  if (!base) return { ok: false, error: "No Dark AI server URL set. Add it in Settings (Phase 2 backend), or request access: gsavla6@gmail.com — Paid is " + PRICE_LABEL + "." };
  try {
    const r = await fetchJson(base.replace(/\/$/, "") + "/license/validate", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ licenseKey: key })
    }, 30000);
    if (r.ok && r.json && r.json.valid) {
      store.plan = "paid"; store.licenseExpiresAt = r.json.expiresAt || null;
      setSecret("licenseKey", key); saveStore();
      return { ok: true, message: "Paid activated (" + PRICE_LABEL + "). Thank you!", state: publicState() };
    }
    return { ok: false, error: "License not accepted by server (" + r.status + "). Check the key or contact gsavla6@gmail.com." };
  } catch (e) { return { ok: false, error: "Could not reach license server: " + (e && e.message ? e.message : e) }; }
});
ipcMain.handle("license:deactivate", () => {
  previewPaid = false; store.plan = "free"; store.licenseExpiresAt = null;
  setSecret("licenseKey", ""); saveStore();
  return { ok: true, state: publicState() };
});

/* Workspace files — chosen folder only, traversal-protected, writes approved. */
ipcMain.handle("workspace:choose", async () => {
  const r = await dialog.showOpenDialog(win, { properties: ["openDirectory"], title: "Choose Dark AI workspace folder" });
  if (r.canceled || !r.filePaths[0]) return { ok: false, error: "No folder chosen." };
  store.workspacePath = r.filePaths[0]; saveStore();
  return { ok: true, state: publicState() };
});
ipcMain.handle("workspace:list", () => {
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

/* Allowlisted commands only — no arbitrary shell. Paid, approved each time,
   runs in workspace, timeout + output cap. */
const COMMANDS = {
  "git-status": { label: "git status", file: "git", args: ["status", "--short", "--branch"] },
  "node-version": { label: "node --version", file: "node", args: ["--version"] },
  "npm-test": { label: "npm test", file: process.platform === "win32" ? "npm.cmd" : "npm", args: ["test"] },
  "npm-build": { label: "npm run build", file: process.platform === "win32" ? "npm.cmd" : "npm", args: ["run", "build"] },
  "ollama-list": { label: "ollama list", file: "ollama", args: ["list"] }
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
  note = String(note || "").trim().slice(0, 500);
  if (!note) return { ok: false, error: "Empty note." };
  if (!isPaid() && store.memory.length >= 1) return requirePaid("More memory notes");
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
