"use strict";
const $ = (id) => document.getElementById(id);
const api = window.darkai;
let state = null;
let chats = JSON.parse(localStorage.getItem("darkai_chats") || "[]");
let currentId = chats.length ? chats[0].id : null;
let attachedText = "", attachedName = "", lastReply = "";

function saveChats() { localStorage.setItem("darkai_chats", JSON.stringify(chats.slice(0, 50))); }
function currentChat() {
  let c = chats.find(x => x.id === currentId);
  if (!c) { c = { id: Date.now(), title: "New chat", messages: [] }; chats.unshift(c); currentId = c.id; saveChats(); }
  return c;
}
function esc(s) { return String(s).replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m])); }

function renderChatList() {
  $("chatList").innerHTML = "";
  chats.slice(0, 30).forEach(c => {
    const b = document.createElement("button");
    b.textContent = c.title; b.className = c.id === currentId ? "active" : "";
    b.onclick = () => { currentId = c.id; renderChatList(); renderMessages(); };
    $("chatList").appendChild(b);
  });
}
function renderMessages() {
  const box = $("messages"); box.innerHTML = "";
  currentChat().messages.forEach(m => addBubble(m.role, m.content, m.source, false));
  box.scrollTop = box.scrollHeight;
}
function addBubble(role, text, source, save = true) {
  const d = document.createElement("div");
  d.className = "msg " + role; d.textContent = text;
  if (source) { const s = document.createElement("span"); s.className = "src"; s.textContent = source; d.appendChild(s); }
  $("messages").appendChild(d); $("messages").scrollTop = $("messages").scrollHeight;
  if (save) {
    const c = currentChat(); c.messages.push({ role, content: text, source });
    if (role === "user" && c.title === "New chat") c.title = text.slice(0, 42);
    saveChats(); renderChatList();
  }
  return d;
}
const PAYPAL_EMAIL = "gsavla1234@gmail.com";
const SUPPORT_EMAIL = "gsavla6@gmail.com";
const LOCK_TEXT = "Downloads are allowed only after payment — download links are sent after payment verification. " +
  "Pay $10 for Demo access (1 day, 50 chats/tool uses, no refund) or $100/month for Premium. " +
  "Pay via PayPal to " + PAYPAL_EMAIL + ", then email the receipt/screenshot + transaction ID to " +
  SUPPORT_EMAIL + " for manual activation.";
function plan() { return state ? state.plan : "none"; }
function fmtLeft(ms) {
  if (!ms || ms <= 0) return "0m";
  const mins = Math.ceil(ms / 60000), h = Math.floor(mins / 60), m = mins % 60;
  return h > 0 ? h + "h " + m + "m" : m + "m";
}
function fmtWhen(iso) { return iso ? new Date(iso).toLocaleString() : ""; }
function showPanel(name) {
  document.querySelectorAll(".nav").forEach(x => x.classList.toggle("active", x.dataset.panel === name));
  document.querySelectorAll(".panel").forEach(x => x.classList.toggle("active", x.id === "panel-" + name));
}
function applyState(s) {
  state = s;
  const badge = $("planBadge");
  if (s.plan === "paid") {
    badge.textContent = "💎 Premium $100/month";
    badge.className = "badge paid";
    $("demoInfo").textContent = "Premium active" +
      (s.licenseExpiresAt ? " until " + fmtWhen(s.licenseExpiresAt) : "") +
      ". All tools, exports, local + cloud AI unlocked. Cancel anytime; no refund for the current period unless required by law/payment provider.";
    $("aiStatus").textContent = s.settings.routing === "cloud-first"
      ? "Cloud BYOK / Dark AI backend → offline fallback"
      : "Local model ready check in Settings · offline-first";
  } else if (s.plan === "demo") {
    badge.textContent = "🎟 Demo $10 · " + s.demoRemaining + "/" + s.demoLimit + " left · " + fmtLeft(s.demoMsRemaining);
    badge.className = "badge demo";
    $("demoInfo").textContent = "Demo active: " + s.demoRemaining + "/" + s.demoLimit +
      " chats/tool uses left · expires in " + fmtLeft(s.demoMsRemaining) +
      (s.demoExpiresAt ? " (" + fmtWhen(s.demoExpiresAt) + ")" : "") +
      " · 1 day only, preview only, no refund. Premium $100/month unlocks everything.";
    $("aiStatus").textContent = "Demo preview · offline demo brain / limited local model only";
  } else {
    badge.textContent = "🔒 No access — Demo $10 / Premium $100/mo";
    badge.className = "badge locked";
    $("demoInfo").textContent = (s.demoExpired
        ? "Your $10 Demo expired (valid 1 day only, no refund). "
        : s.demoExhausted ? "Your $10 Demo uses are finished (50 total, no refund). "
        : s.paidExpired ? "Your Premium period has ended. " : "") + LOCK_TEXT;
    $("aiStatus").textContent = "Locked — pay for Demo or Premium access";
  }
  const lockHtml = s.plan === "paid" ? "" : s.plan === "demo"
    ? "🎟 <strong>Demo preview</strong> — " + s.demoRemaining + "/" + s.demoLimit + " uses left, expires in " +
      fmtLeft(s.demoMsRemaining) + " (1 day only, no refund). Watermarked previews only; full exports, workspace writes, commands, attach and voice are Premium ($100/month)."
    : "🔒 <strong>Locked.</strong> " + LOCK_TEXT;
  for (const id of ["chatLock", "toolsLock"]) {
    $(id).innerHTML = lockHtml;
    $(id).className = "lock-banner" + (lockHtml ? " show" : "") + (s.plan === "demo" ? " demo-note" : "");
  }
  $("workspacePath").textContent = s.workspacePath || "No folder chosen";
  $("memoryList").textContent = (s.memory.length ? s.memory.map((m, i) => (i + 1) + ". " + m).join("\n") : "No memory notes yet.") +
    (s.plan === "demo" ? "\nDemo memory: " + s.memory.length + "/" + s.demoMemoryLimit + " notes." : "");
  for (const k of ["backendUrl", "byokBaseUrl", "model", "providerPreset", "reasoningEffort", "ollamaUrl", "ollamaModel", "localLlmUrl", "localLlmModel", "routing"]) {
    if ($(k)) $(k).value = s.settings[k] || "";
  }
  if ($("persistentMode")) $("persistentMode").checked = !!s.settings.persistentMode;
  $("secretInfo").textContent =
    (s.hasByokKey ? "OpenAI key saved. " : "No OpenAI key saved. ") +
    (s.hasAnthropicKey ? "Anthropic key saved. " : "No Anthropic key saved. ") +
    (s.hasBackendToken ? "Backend token saved. " : "") +
    (s.secretsEncrypted ? "Secrets encrypted by your OS keychain." : "⚠ OS encryption unavailable on this machine — saved keys are stored locally unencrypted.");
}
/* ---------- offline demo brain (paid Demo preview, rule-based, labelled) ---------- */
function demoBrain(q) {
  const s = q.toLowerCase();
  if (/price|pricing|cost|paid|demo|refund|paypal/.test(s))
    return "Everything is paid. Demo = $10 one-time, valid 1 day only (24 hours), 50 total chats/tool uses, watermarked previews in the app only (no file downloads), 1 template, 5 memory notes, no refund. Download links are sent after payment verification. Premium = $100/month: offline local-model AI (Ollama/LM Studio), cloud AI, desktop tools, workspace files, website/n8n/mobile/QA generation, MCP server bundle, unlimited memory, file attach, voice and exports; cancel anytime, no refund for the current period unless required by law/payment provider. Pay via PayPal to " + PAYPAL_EMAIL + " (note: buyer email, plan, Dark AI username/email), then email receipt/screenshot + transaction ID to " + SUPPORT_EMAIL + " for manual activation.";
  if (/selenium/.test(s))
    return "Java Selenium sketch:\nWebDriverWait wait = new WebDriverWait(driver, Duration.ofSeconds(10));\nwait.until(ExpectedConditions.elementToBeClickable(By.id(\"login\"))).click();\nUse explicit waits, page objects, TestNG assertions — no Thread.sleep. Premium Developer mode writes full tests.";
  if (/katalon|xray|jira/.test(s))
    return "Katalon (Groovy) + Xray: create Test Execution via API, then map Tests under it with your Jira email + API token. Premium generates the full script for your project keys.";
  if (/website|shop|business/.test(s))
    return "I can generate a single-file website for your shop. The $10 Demo shows a watermarked preview (Tools → Generate → Website HTML, 1 template); Premium saves the real HTML into your workspace.";
  if (/n8n|agent|automation/.test(s))
    return "Agent plan: Trigger → AI step (local model via Ollama or cloud) → action → destination, with error handling. Premium exports importable n8n JSON (Tools → n8n agent JSON). The Dark AI MCP server also exposes these tools to Claude/Cursor offline.";
  if (/qa|test|report/.test(s))
    return "QA checklist: smoke, login, forms, payments, mobile layout, performance, accessibility, error states. Premium generates a scored Markdown report into your workspace.";
  if (/dubai|job|career|resume|cv/.test(s))
    return "Dubai job plan: 1) Target QA/AI roles 2) Tailor CV with Selenium/Katalon/AI projects incl. Dark AI 3) Apply daily on Bayt/GulfTalent/LinkedIn 4) Track replies 5) Interview prep. Premium Career mode builds the full tracker + cover letters.";
  if (/astra|sonnet|gpt-6|claude/.test(s))
    return "Flagships are Premium ($100/month) + your own provider key or backend credits — not bundled/offline/unlimited, and Demo has no live Astra/Sonnet. GPT-6.3 Astra: hardest reasoning/multimodal/persistent, API $8/$40 per 1M (expensive). Claude Sonnet 5.6: fast coding/agents/office, API $2/$10 per 1M. Premium setup: Settings → paste OpenAI or Anthropic key → model auto-fills → Save → Test Connection.";
  if (/mcp|offline|ollama|local model/.test(s))
    return "Dark AI works offline with a local model: install Ollama, run `ollama pull llama3.1`, then Settings → Offline AI → Test connection. The darkai-mcp server exe exposes Dark AI tools to Claude Desktop/Cursor using that same local model. Premium unlocks full local-model chat in this app; the Demo is limited local model / demo brain only.";
  if (/remember/.test(s)) return "Use Tools → Memory to save notes (Demo: 5 notes, Premium: unlimited). Premium AI uses your memory in every chat.";
  const calc = q.match(/^[\d\s+\-*/().%]+$/);
  if (calc && /\d/.test(q) && /[+\-*/]/.test(q)) {
    try { return "Answer: " + Function('"use strict";return(' + q.replace(/[^0-9+\-*/().%\s]/g, "") + ")")(); } catch {}
  }
  return "Offline demo brain here — I can help with pricing, Selenium/Katalon, websites, n8n agents, QA, jobs, MCP/offline setup and simple maths. For proper AI answers, activate Premium ($100/month): then I answer with your offline local model first, or cloud AI. (Paid Demo preview, rule-based — not the full model.)";
}

/* ---------- generators (content built here, saved via approved IPC) ---------- */
function genContent(kind, name) {
  const n = name || "My Business";
  if (kind === "website") return { file: "website/index.html", text:
`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(n)}</title><style>body{font-family:system-ui;margin:0;background:#05070d;color:#e8eefc}header,section{padding:48px 24px;max-width:900px;margin:auto}h1{font-size:44px}.btn{background:#00a2ff;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none}</style></head>
<body><header><h1>${esc(n)}</h1><p>Welcome to ${esc(n)} — quality, service and trust.</p><a class="btn" href="#contact">Contact us</a></header>
<section><h2>Services</h2><p>Describe your services here.</p></section>
<section id="contact"><h2>Contact</h2><p>Add phone / WhatsApp / email here.</p></section>
<footer style="padding:24px;text-align:center;color:#93a4c4">Built with DARK AI</footer></body></html>` };
  if (kind === "n8n") return { file: "agents/dark-ai-agent.json", text: JSON.stringify({
    name: n + " Agent",
    nodes: [
      { parameters: {}, name: "Manual Trigger", type: "n8n-nodes-base.manualTrigger", typeVersion: 1, position: [240, 300] },
      { parameters: { method: "POST", url: "http://127.0.0.1:11434/api/chat",
          sendBody: true, contentType: "json",
          body: JSON.stringify({ model: "llama3.1", stream: false, messages: [{ role: "user", content: "={{ $json.prompt }}" }] }) },
        name: "Dark AI Local Model (Ollama)", type: "n8n-nodes-base.httpRequest", typeVersion: 4, position: [480, 300] }
    ],
    connections: { "Manual Trigger": { main: [[{ node: "Dark AI Local Model (Ollama)", type: "main", index: 0 }]] } }
  }, null, 2) };
  if (kind === "mobile") return { file: "mobile/App.js", text:
`// ${n} — React Native starter (generated by DARK AI)
import React from "react";
import { SafeAreaView, Text, StyleSheet } from "react-native";
export default function App() {
  return (<SafeAreaView style={styles.c}><Text style={styles.t}>${n}</Text>
  <Text>Main feature goes here. Keep API keys on your server, never in the app.</Text></SafeAreaView>);
}
const styles = StyleSheet.create({ c:{flex:1,alignItems:"center",justifyContent:"center",padding:24}, t:{fontSize:28,fontWeight:"800"} });
` };
  if (kind === "qa") return { file: "qa/qa-report.md", text:
`# QA Report — ${n}\nGenerated by DARK AI\n\n## Checklist\n- [ ] Smoke: app opens, no console errors\n- [ ] Login / signup / logout\n- [ ] Forms: validation + error messages\n- [ ] Payments / checkout (test mode)\n- [ ] Mobile layout (360px) + desktop\n- [ ] Performance: load < 3s on 4G\n- [ ] Accessibility: labels, contrast, keyboard\n- [ ] Error states: offline, 404, empty data\n\n## Bugs found\n| # | Severity | Steps | Expected | Actual |\n|---|----------|-------|----------|--------|\n\n## Verdict\nShip / Fix first: \n` };
  return { file: "plan/task-plan.md", text:
`# Plan — ${n}\nGenerated by DARK AI\n\n- [ ] Define goal + success measure\n- [ ] List resources / budget / deadline\n- [ ] Break into weekly tasks\n- [ ] Daily top-3 actions\n- [ ] Review progress every Sunday\n- [ ] Risks + backup plan\n` };
}

/* ---------- chat send ---------- */
let streamBubble = null, streamText = "";
api.onChatChunk(({ delta }) => {
  if (!streamBubble) return;
  streamText += delta; streamBubble.textContent = streamText;
  $("messages").scrollTop = $("messages").scrollHeight;
});

function demoWatermark(text) {
  return "⬛ DARK AI DEMO PREVIEW — $10 Demo (1 day, no refund), preview only. Premium $100/month unlocks the full AI.\n\n" + text;
}
async function send() {
  const text = $("input").value.trim(); if (!text) return;
  $("input").value = "";
  addBubble("user", text);
  if (plan() === "none") {
    addBubble("assistant", "🔒 Chat is locked. " + LOCK_TEXT, "Locked — Pricing & Access");
    applyState(await api.getState());
    return;
  }
  const brainSel = $("brain").value;
  if ((brainSel === "openai-astra" || brainSel === "anthropic-sonnet") && plan() !== "paid") {
    addBubble("assistant", "🔒 " + (brainSel === "openai-astra" ? "GPT-6.3 Astra" : "Claude Sonnet 5.6") +
      " is Premium only ($100/month) + your provider key/backend credits. Demo ($10/1 day) has no live Astra/Sonnet. " + LOCK_TEXT, "Locked flagship");
    return;
  }
  const useBrain = brainSel === "demo-brain";
  if (useBrain) {
    if (plan() === "demo") {
      const r = await api.consumeDemoUse("chat");
      if (r.state) applyState(r.state);
      if (!r.ok) { addBubble("assistant", r.error, "Demo locked"); return; }
      const reply = demoBrain(text); lastReply = reply;
      addBubble("assistant", demoWatermark(reply),
        "Demo preview · offline demo brain · " + state.demoRemaining + "/" + state.demoLimit + " left");
      return;
    }
    const reply = demoBrain(text); lastReply = reply;
    addBubble("assistant", reply, "Offline demo brain (rule-based)");
    return;
  }
  /* Auto: Demo = limited local model only (main counts the use and
     refuses BYOK/backend/cloud); Premium = full routing. */
  const mode = $("mode").value;
  const system = "You are DARK AI, a premium AI agent by Gaurav Savla. Mode: " + mode +
    ". Be direct, practical and complete. You can generate websites, n8n agents, mobile apps, QA reports, code and plans. " +
    "Mode routing: Deep Research/Long Task/Audio-Video = GPT-6.3 Astra (Paid); Coding Agent/Document-Office/QA-Testing = Claude Sonnet 5.6 (Paid); private offline = local Ollama." +
    (state.memory.length ? "\nUser memory notes:\n- " + state.memory.join("\n- ") : "") +
    (plan() === "paid" && attachedText ? "\nAttached file (" + attachedName + "):\n" + attachedText.slice(0, 30000) : "");
  const history = currentChat().messages.slice(-20).map(m => ({ role: m.role, content: m.content }));
  streamText = ""; streamBubble = addBubble("assistant", "⏳ Dark AI is thinking…", null, false);
  const r = await api.sendChat({ streamId: "s1",
    providerPreset: brainSel === "openai-astra" || brainSel === "anthropic-sonnet" ? brainSel : undefined,
    model: brainSel === "openai-astra" ? "gpt-6.3-astra" : brainSel === "anthropic-sonnet" ? "claude-sonnet-5-6" : undefined,
    reasoningEffort: $("reasoningEffort") ? $("reasoningEffort").value : undefined,
    persistentMode: $("persistentMode") ? $("persistentMode").checked : undefined,
    messages: [{ role: "system", content: system }].concat(history) });
  streamBubble.remove(); streamBubble = null;
  if (r.state) applyState(r.state);
  if (r.ok) {
    lastReply = r.text;
    addBubble("assistant", plan() === "demo" || r.plan === "demo" ? demoWatermark(r.text) : r.text, r.source || "Dark AI");
  } else if (r.demoFallback) {
    const reply = demoBrain(text); lastReply = reply;
    addBubble("assistant", demoWatermark(reply),
      "Demo preview · offline demo brain (no limited local model answered) · " +
      state.demoRemaining + "/" + state.demoLimit + " left");
  } else if (r.locked) {
    addBubble("assistant", r.error, "Locked — Pricing & Access");
  } else {
    addBubble("assistant", "⚠ " + r.error + "\n\nTip: Settings → Offline AI → Test Ollama connection, or add a cloud key (Premium).", "No AI source answered");
  }
}
/* ---------- wiring ---------- */
document.querySelectorAll(".nav").forEach(b => b.onclick = () => showPanel(b.dataset.panel));
$("send").onclick = send;
$("input").addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } });
$("newChat").onclick = () => { currentId = null; currentChat(); renderChatList(); renderMessages(); };
document.querySelectorAll("#chips button").forEach(b => b.onclick = () => { $("input").value = b.textContent; send(); });
$("fileInput").onchange = async (e) => {
  const f = e.target.files[0]; if (!f) return;
  if (plan() !== "paid") { $("attachInfo").textContent = "🔒 File attach is Premium only ($100/month). The $10 Demo is preview-only. " + LOCK_TEXT; e.target.value = ""; return; }
  if (f.size > 512 * 1024) { $("attachInfo").textContent = "File too large (max 512 KB text)."; return; }
  attachedText = await f.text(); attachedName = f.name;
  $("attachInfo").textContent = "Attached: " + f.name + " (" + attachedText.split(/\s+/).length + " words) — sent with your next Premium message.";
};
$("voiceBtn").onclick = () => {
  if (plan() !== "paid") { addBubble("assistant", "🔒 Voice input is Premium only ($100/month). The $10 Demo is preview-only. " + LOCK_TEXT, "Locked"); return; }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { addBubble("assistant", "Voice input is not available in this build/browser engine. You can still type — and 🔊 Speak reads replies aloud.", "Voice"); return; }
  const rec = new SR(); rec.lang = "en-IN";
  rec.onresult = (e) => { $("input").value = e.results[0][0].transcript; };
  rec.start();
};
$("speakLast").onclick = () => {
  if (plan() !== "paid") { addBubble("assistant", "🔒 Voice playback is Premium only ($100/month). " + LOCK_TEXT, "Locked"); return; }
  if (!lastReply) return;
  const u = new SpeechSynthesisUtterance(lastReply.slice(0, 600)); speechSynthesis.speak(u);
};
$("exportChat").onclick = async () => {
  if (plan() !== "paid") { addBubble("assistant", "🔒 Downloads/exports unlock only after payment: Export/download is Premium only ($100/month). The $10 Demo is in-app watermarked preview only, no refund, no file downloads. " + LOCK_TEXT, "Locked"); return; }
  const md = "# Dark AI chat\n\n" + currentChat().messages.map(m => "**" + m.role + ":** " + m.content).join("\n\n");
  const r = await api.saveExport("dark-ai-chat.md", md);
  addBubble("assistant", r.ok ? "Saved: " + r.path : "🔒 " + r.error, "Export");
};
$("chooseWorkspace").onclick = async () => { const r = await api.chooseWorkspace(); if (r.state) applyState(r.state); $("toolStatus").textContent = r.ok ? "Workspace set." : r.error; };
$("listWorkspace").onclick = async () => {
  const r = await api.listWorkspace();
  if (r.state) applyState(r.state);
  $("workspaceList").textContent = r.ok ? r.entries.map(e => (e.dir ? "📁 " : "📄 ") + e.name).join("\n") : r.error;
};
document.querySelectorAll(".gen").forEach(b => b.onclick = async () => {
  const kind = b.dataset.kind;
  const g = genContent(kind, $("genName").value.trim());
  if (plan() === "none") {
    $("toolPreview").textContent = "";
    $("toolStatus").textContent = "🔒 Tools are locked. " + LOCK_TEXT;
    return;
  }
  if (plan() === "demo") {
    const r = await api.consumeDemoUse("tool:" + kind);
    if (r.state) applyState(r.state);
    if (!r.ok) { $("toolStatus").textContent = r.error; return; }
    const preview = g.text.slice(0, 1200);
    $("toolPreview").textContent =
      "⬛ DARK AI DEMO PREVIEW — watermarked, truncated, preview only.\n" +
      "No save/export/download in the $10 Demo (1 day, no refund). Premium $100/month saves the full file.\n" +
      "File (Premium): " + g.file + "\n----------------------------------------\n" +
      preview + (g.text.length > preview.length ? "\n… [preview truncated]" : "");
    $("toolStatus").textContent = "🎟 Demo preview shown · " + state.demoRemaining + "/" + state.demoLimit +
      " uses left · expires in " + fmtLeft(state.demoMsRemaining) + ".";
    return;
  }
  $("toolPreview").textContent = "";
  const r = await api.writeWorkspaceFile(g.file, g.text);
  if (r.state) applyState(r.state);
  $("toolStatus").textContent = r.ok ? "✅ Saved: " + r.path : r.error;
});
document.querySelectorAll(".cmd").forEach(b => b.onclick = async () => {
  $("cmdOutput").textContent = "Running (approval dialog)…";
  const r = await api.runCommand(b.dataset.cmd);
  if (r.state) applyState(r.state);
  $("cmdOutput").textContent = r.output || r.error || "";
});
$("addMemory").onclick = async () => {
  const r = await api.addMemory($("memoryInput").value);
  if (r.state) applyState(r.state);
  $("memoryInput").value = ""; if (!r.ok) $("memoryList").textContent = "🔒 " + r.error;
};
$("clearMemory").onclick = async () => { const r = await api.clearMemory(); if (r.state) applyState(r.state); };

const MCP_CONFIG = JSON.stringify({
  mcpServers: {
    "dark-ai": {
      command: "C:\\Program Files\\DARK AI\\darkai-mcp.exe",
      args: [],
      env: { DARKAI_OLLAMA_URL: "http://127.0.0.1:11434", DARKAI_OLLAMA_MODEL: "llama3.1",
        OPENAI_API_KEY: "YOUR_OPENAI_API_KEY", ANTHROPIC_API_KEY: "YOUR_ANTHROPIC_API_KEY",
        DARKAI_CLOUD_PROVIDER: "anthropic", DARKAI_CLOUD_MODEL: "claude-sonnet-5-6" }
    }
  }
}, null, 2);
$("mcpConfig").textContent = MCP_CONFIG;
$("copyMcp").onclick = async () => {
  if (plan() !== "paid") { $("mcpStatus").textContent = "🔒 The MCP server bundle is Premium only ($100/month). " + LOCK_TEXT; return; }
  await api.copyText(MCP_CONFIG);
  $("mcpStatus").textContent = "Copied. Paste into Claude Desktop / Cursor MCP settings, fix the exe path, restart that app.";
};

$("saveSettings").onclick = async () => {
  const r = await api.saveSettings({
    backendUrl: $("backendUrl").value, backendToken: $("backendToken").value,
    byokBaseUrl: $("byokBaseUrl").value, byokKey: $("byokKey").value, anthropicKey: $("anthropicKey").value,
    model: $("model").value, providerPreset: $("providerPreset").value,
    reasoningEffort: $("reasoningEffort").value, persistentMode: $("persistentMode").checked,
    ollamaUrl: $("ollamaUrl").value, ollamaModel: $("ollamaModel").value,
    localLlmUrl: $("localLlmUrl").value, localLlmModel: $("localLlmModel").value,
    routing: $("routing").value
  });
  $("byokKey").value = ""; $("anthropicKey").value = ""; $("backendToken").value = "";
  if (r.state) applyState(r.state);
  $("settingsStatus").textContent = "Saved.";
};
function applyPreset(preset) {
  $("providerPreset").value = preset;
  if (preset === "openai-astra") { $("byokBaseUrl").value = "https://api.openai.com/v1"; $("model").value = "gpt-6.3-astra";
    $("cloudStatus").textContent = "GPT-6.3 Astra auto-filled. Paste OpenAI key → Save settings → Test OpenAI Connection. Astra API usage is expensive ($8/$40 per 1M), billed by OpenAI to you."; }
  if (preset === "anthropic-sonnet") { $("model").value = "claude-sonnet-5-6";
    $("cloudStatus").textContent = "Claude Sonnet 5.6 auto-filled. Paste Anthropic key → Save settings → Test Anthropic Connection. API $2/$10 per 1M, billed by Anthropic to you."; }
}
$("providerPreset").onchange = () => applyPreset($("providerPreset").value);
$("byokKey").addEventListener("input", () => { if ($("byokKey").value.trim().length > 10) applyPreset("openai-astra"); });
$("anthropicKey").addEventListener("input", () => { if ($("anthropicKey").value.trim().length > 10) applyPreset("anthropic-sonnet"); });
$("testOpenAI").onclick = async () => { await $("saveSettings").onclick();
  const r = await api.testCloud("openai"); $("cloudStatus").textContent = (r.ok ? "" : "⚠ ") + (r.message || r.error); };
$("testAnthropic").onclick = async () => { await $("saveSettings").onclick();
  const r = await api.testCloud("anthropic"); $("cloudStatus").textContent = (r.ok ? "" : "⚠ ") + (r.message || r.error); };
$("clearSecrets").onclick = async () => { const r = await api.clearSecrets(); if (r.state) applyState(r.state); $("settingsStatus").textContent = "Saved keys cleared."; };
$("testOllama").onclick = async () => {
  await $("saveSettings").onclick();
  const r = await api.testLocal("ollama");
  $("localStatus").textContent = (r.ok ? "✅ " : "⚠ ") + (r.message || r.error);
  if (r.ok) $("aiStatus").textContent = "Local model ready (Ollama, offline)";
};
$("testLocal").onclick = async () => {
  await $("saveSettings").onclick();
  const r = await api.testLocal("local");
  $("localStatus").textContent = (r.ok ? "✅ " : "⚠ ") + (r.message || r.error);
  if (r.ok) $("aiStatus").textContent = "Local model ready (LM Studio/llama.cpp, offline)";
};
$("activate").onclick = async () => {
  const r = await api.activateLicense($("licenseKey").value);
  $("licenseStatus").textContent = r.message || r.error;
  if (r.state) applyState(r.state);
};
$("deactivate").onclick = async () => { const r = await api.deactivateLicense(); if (r.state) applyState(r.state); $("licenseStatus").textContent = "Deactivated. Chat and tools are locked. " + LOCK_TEXT; };
$("copyPaypal").onclick = async () => {
  await api.copyText(PAYPAL_EMAIL);
  $("paypalStatus").textContent = "Copied: " + PAYPAL_EMAIL + " — send $10 (Demo, 1 day, no refund) or $100 (Premium first month), " +
    "put your buyer email + plan + Dark AI username/email in the PayPal note, then email receipt/screenshot + transaction ID to " + SUPPORT_EMAIL + ".";
};
$("requestAccess").onclick = () => api.openExternal(
  "mailto:gsavla6@gmail.com?subject=" + encodeURIComponent("DARK AI Access Request") +
  "&body=" + encodeURIComponent("Name:\nUse case:\nPlan: Demo $10 one-time (1 day, no refund) / Premium $100/month\n" +
    "I will pay via PayPal to " + PAYPAL_EMAIL + " and email the receipt/screenshot + transaction ID for manual activation.\n"));

(async () => {
  applyState(await api.getState());
  currentChat(); renderChatList(); renderMessages();
  if (!currentChat().messages.length)
    addBubble("assistant", state.plan === "paid"
      ? "⬛ DARK AI Premium ready ($100/month).\nOffline local-model AI + cloud AI + desktop tools + MCP bundle unlocked.\nFirst-run offline setup: install Ollama → `ollama pull llama3.1` → Settings → Test Ollama connection."
      : state.plan === "demo"
      ? "⬛ DARK AI Demo active ($10, 1 day only, no refund).\n" + state.demoRemaining + "/" + state.demoLimit +
        " chats/tool uses left · expires in " + fmtLeft(state.demoMsRemaining) +
        ". Watermarked previews only. Premium ($100/month) unlocks everything."
      : "⬛ DARK AI desktop — everything is paid.\n🔒 Chat and tools are locked until activation.\n" + LOCK_TEXT +
        "\nSee Pricing & Access for the $10 Demo (1 day, no refund) vs $100/month Premium comparison.",
      "DARK AI");
})();
