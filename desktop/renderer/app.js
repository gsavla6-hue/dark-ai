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
  for (const id of ["chatLock", "toolsLock", "studiosLock"]) {
    $(id).innerHTML = lockHtml;
    $(id).className = "lock-banner" + (lockHtml ? " show" : "") + (s.plan === "demo" ? " demo-note" : "");
  }
  $("workspacePath").textContent = s.workspacePath || "No folder chosen";
  $("memoryList").textContent = (s.memory.length ? s.memory.map((m, i) => (i + 1) + ". " + m).join("\n") : "No memory notes yet.") +
    (s.plan === "demo" ? "\nDemo memory: " + s.memory.length + "/" + s.demoMemoryLimit + " notes." : "");
  for (const k of ["backendUrl", "byokBaseUrl", "model", "providerPreset", "reasoningEffort", "ollamaUrl", "ollamaModel", "localLlmUrl", "localLlmModel", "routing", "imageModel"]) {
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
  if (/code|python|java|javascript|selenium|report|presentation|slides|image|video|integrat|exam|appointment|deal|flight|hotel|shopping|grocery|budget|resume|everyday/.test(s))
    return "One-Stop Studios (🚀 in the sidebar): Code Studio (22 languages), Reports, Presentations, Image Studio, Video Studio, Integrations Hub, Exam Center, Personal Assistant/appointments, Deals Finder (flights/hotels/shopping), Travel Planner and Everyday Life Automation. Demo ($10/1 day) = in-app previews only, no downloads and no live image/video/flagship APIs. Premium ($100/month) = full generators, save/download, BYOK provider APIs (costs separate). Appointments/deals are confirmed live with the provider — Dark AI never fakes a booking or a live price.";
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
  if (routeIntent(text)) return;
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
    "Mode routing: Deep Research/Long Task/Audio-Video = GPT-6.3 Astra (Paid); Coding Agent/Document-Office/QA-Testing = Claude Sonnet 5.6 (Paid); private offline = local Ollama. " +
    "One-Stop Studios exist in the app: Code (22 languages), Reports, Presentations, Image/Video, Integrations, Exams, Personal Assistant/appointments, Deals Finder, Travel, Everyday Life. Never claim an appointment/order is booked or a live price without provider confirmation; approvals before sending/booking/paying." +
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
    routing: $("routing").value, imageModel: $("imageModel").value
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
$("adminLogin").onclick = async () => {
  const r = await api.adminLogin($("adminUsername").value, $("adminPassword").value);
  $("adminPassword").value = "";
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


/* ---------- One-Stop Studios: Code / Report / Presentation / Image /
   Video / Integrations / Exam. Demo ($10/1 day, no refund) = in-app
   watermarked previews only: no downloads/exports/file writes and no
   live flagship/image/video APIs. Premium ($100/month) = full
   generators, workspace writes/downloads (approval in main process),
   BYOK/backend provider APIs billed separately by the provider. ---- */
let toastTimer = null;
function showToast(msg, isError) {
  const t = $("toast"); if (!t) return;
  t.textContent = msg; t.className = "show" + (isError ? " error" : "");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = ""; }, 4200);
}
function slug(s) {
  return String(s || "dark-ai").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "dark-ai";
}
function linesOf(id) {
  return $(id).value.split(/\n+/).map(x => x.trim()).filter(Boolean);
}
function demoPreview(text, limit) {
  const t = String(text || "");
  if (plan() !== "demo") return t;
  const cut = t.slice(0, limit || 1600);
  return "⬛ DARK AI DEMO PREVIEW — $10 Demo (1 day, no refund), in-app preview only, truncated.\n" +
    "Premium $100/month unlocks the full generator + save/download. No file was written.\n" +
    "----------------------------------------\n" + cut + (t.length > cut.length ? "\n… [preview truncated]" : "");
}
async function studioGate(statusId, kind) {
  if (plan() === "none") { $(statusId).textContent = "🔒 Locked. " + LOCK_TEXT; return false; }
  if (plan() === "demo") {
    const r = await api.consumeDemoUse("studio:" + kind);
    if (r.state) applyState(r.state);
    if (!r.ok) { $(statusId).textContent = r.error; return false; }
    $(statusId).textContent = "🎟 Demo preview · " + state.demoRemaining + "/" + state.demoLimit +
      " uses left · expires in " + fmtLeft(state.demoMsRemaining) + " (1 day, no refund).";
  }
  return true;
}
function paidOnly(statusId, feature) {
  if (plan() === "paid") return true;
  showToast("🔒 " + feature + " is Premium only ($100/month). Demo is preview only.", true);
  $(statusId).textContent = "🔒 " + feature + " is Premium only ($100/month). " +
    "The $10 Demo (1 day, no refund) is in-app preview only — no downloads/exports/file writes. " + LOCK_TEXT;
  return false;
}
async function saveStudioFile(statusId, rel, text) {
  if (!paidOnly(statusId, "Saving files")) return false;
  const r = await api.writeWorkspaceFile(rel, text);
  if (r.state) applyState(r.state);
  $(statusId).textContent = r.ok ? "✅ Saved: " + r.path :
    "⚠ " + r.error + " (Tools → Workspace folder → Choose folder first, Premium.)";
  showToast(r.ok ? "✅ Saved: " + r.path : "⚠ " + r.error, !r.ok);
  return r.ok;
}
async function downloadStudioFile(statusId, name, text) {
  if (!paidOnly(statusId, "Downloads/exports")) return false;
  const r = await api.saveExport(name, text);
  if (r.state) applyState(r.state);
  $(statusId).textContent = r.ok ? "✅ Downloaded/saved: " + r.path : "⚠ " + r.error;
  showToast(r.ok ? "✅ Downloaded: " + r.path : "⚠ " + r.error, !r.ok);
  return r.ok;
}
async function copyStudio(statusId, text) {
  if (!paidOnly(statusId, "Copying generated output")) return;
  if (!text) { $(statusId).textContent = "Generate something first."; return; }
  await api.copyText(text);
  $(statusId).textContent = "Copied.";
}
let bypassIntent = false;
function askAiStudio(prompt, mode) {
  if (plan() === "none") { addBubble("assistant", "🔒 Chat is locked. " + LOCK_TEXT, "Locked"); showPanel("chat"); return; }
  if (mode && [...$("mode").options].some(o => o.value === mode || o.textContent === mode)) $("mode").value = mode;
  showPanel("chat");
  $("input").value = prompt;
  bypassIntent = true;
  send();
}
document.querySelectorAll(".studio-jump").forEach(b => b.onclick = () => {
  const el = $(b.dataset.target);
  if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
});

/* ----- 1. Code Studio ----- */
const CODE_LANGS = [
  ["python", "Python", "py", "# {name}\n# TODO: {prompt}\n\ndef main():\n    print('Hello from DARK AI')\n\nif __name__ == '__main__':\n    main()\n"],
  ["java", "Java", "java", "// {name}\n// TODO: {prompt}\npublic class Main {\n    public static void main(String[] args) {\n        System.out.println(\"Hello from DARK AI\");\n    }\n}\n"],
  ["javascript", "JavaScript", "js", "// {name}\n// TODO: {prompt}\nfunction main() {\n  console.log('Hello from DARK AI');\n}\nmain();\n"],
  ["typescript", "TypeScript", "ts", "// {name}\n// TODO: {prompt}\nfunction main(): void {\n  console.log('Hello from DARK AI');\n}\nmain();\n"],
  ["c", "C", "c", "/* {name} — TODO: {prompt} */\n#include <stdio.h>\nint main(void) {\n    printf(\"Hello from DARK AI\\n\");\n    return 0;\n}\n"],
  ["cpp", "C++", "cpp", "// {name}\n// TODO: {prompt}\n#include <iostream>\nint main() {\n    std::cout << \"Hello from DARK AI\\n\";\n    return 0;\n}\n"],
  ["csharp", "C#", "cs", "// {name}\n// TODO: {prompt}\nusing System;\nclass Program {\n    static void Main() => Console.WriteLine(\"Hello from DARK AI\");\n}\n"],
  ["go", "Go", "go", "// {name}\n// TODO: {prompt}\npackage main\n\nimport \"fmt\"\n\nfunc main() { fmt.Println(\"Hello from DARK AI\") }\n"],
  ["rust", "Rust", "rs", "// {name}\n// TODO: {prompt}\nfn main() {\n    println!(\"Hello from DARK AI\");\n}\n"],
  ["php", "PHP", "php", "<?php\n// {name}\n// TODO: {prompt}\necho \"Hello from DARK AI\\n\";\n"],
  ["ruby", "Ruby", "rb", "# {name}\n# TODO: {prompt}\nputs 'Hello from DARK AI'\n"],
  ["kotlin", "Kotlin", "kt", "// {name}\n// TODO: {prompt}\nfun main() {\n    println(\"Hello from DARK AI\")\n}\n"],
  ["swift", "Swift", "swift", "// {name}\n// TODO: {prompt}\nprint(\"Hello from DARK AI\")\n"],
  ["dart", "Dart / Flutter", "dart", "// {name} (Flutter starter)\n// TODO: {prompt}\nimport 'package:flutter/material.dart';\nvoid main() => runApp(const MaterialApp(home: Scaffold(body: Center(child: Text('Hello from DARK AI')))));\n"],
  ["sql", "SQL", "sql", "-- {name}\n-- TODO: {prompt}\nSELECT * FROM users LIMIT 10;\n"],
  ["html", "HTML/CSS", "html", "<!DOCTYPE html>\n<html lang=\"en\"><head><meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<title>{name}</title><style>body{font-family:system-ui;background:#05070d;color:#eef3ff;padding:40px}</style></head>\n<body><h1>{name}</h1><p>{prompt}</p></body></html>\n"],
  ["groovy", "Groovy / Katalon", "groovy", "// {name} — Katalon/Groovy starter\n// TODO: {prompt}\n// Jira/Xray: use Jira email + API token only; never hardcode the token.\nprintln 'Hello from DARK AI'\n"],
  ["selenium", "Selenium (Java)", "java", "// {name} — Selenium starter\n// TODO: {prompt}\nWebDriverWait wait = new WebDriverWait(driver, Duration.ofSeconds(10));\nwait.until(ExpectedConditions.elementToBeClickable(By.id(\"login\"))).click();\n// Use explicit waits + Page Objects. No Thread.sleep.\n"],
  ["shell", "Shell / PowerShell", "sh", "#!/usr/bin/env bash\n# {name} — TODO: {prompt}\n# PowerShell equivalent: Write-Host \"Hello from DARK AI\"\nset -euo pipefail\necho \"Hello from DARK AI\"\n"],
  ["r", "R", "R", "# {name}\n# TODO: {prompt}\nprint('Hello from DARK AI')\n"],
  ["matlab", "MATLAB", "m", "% {name}\n% TODO: {prompt}\ndisp('Hello from DARK AI');\n"],
  ["solidity", "Solidity", "sol", "// SPDX-License-Identifier: MIT\n// {name} — TODO: {prompt}\npragma solidity ^0.8.20;\ncontract DarkAI {\n    string public message = \"Hello from DARK AI\";\n}\n"]
];
function fillLangSelect(id, selected) {
  const sel = $(id); sel.innerHTML = "";
  CODE_LANGS.forEach(([v, label]) => {
    const o = document.createElement("option"); o.value = v; o.textContent = label; sel.appendChild(o);
  });
  sel.value = selected;
}
fillLangSelect("codeLang", "python");
fillLangSelect("codeTargetLang", "javascript");
function langOf(v) { return CODE_LANGS.find(l => l[0] === v) || CODE_LANGS[0]; }
let codeResult = null;
function codeTemplateText(langValue, name, prompt) {
  const l = langOf(langValue);
  return l[3].replaceAll("{name}", name || "Dark AI Code")
    .replaceAll("{prompt}", (prompt || "describe the task").replace(/\*\//g, "* /").slice(0, 300));
}
async function buildCode(useTemplateOnly) {
  if (!(await studioGate("codeStatus", "code"))) return;
  const lang = langOf($("codeLang").value), target = langOf($("codeTargetLang").value);
  const action = useTemplateOnly ? "generate" : $("codeAction").value;
  const name = $("codeName").value.trim() || "dark-ai-code";
  const prompt = $("codePrompt").value.trim();
  const existing = $("codeInput").value.trim();
  const ext = action === "convert" ? target[2] : lang[2];
  let text = "";
  if (useTemplateOnly || action === "generate") {
    text = codeTemplateText(lang[0], name, prompt) +
      "\n/* DARK AI plan (" + lang[1] + "):\n" +
      "1. Requirement: " + (prompt || "define inputs, outputs and edge cases") + "\n" +
      "2. Structure: small functions/classes, validation, error handling, logging (no secrets in code).\n" +
      "3. Implement the TODOs, then Ask AI (Paid model/local) for the full production version.\n" +
      "4. Test: happy path, empty/invalid input, boundary values. */\n";
  } else if (action === "explain") {
    const n = existing ? existing.split("\n").length : 0;
    text = "# Explanation — " + lang[1] + " (" + n + " lines)\n\n" +
      "## What it does\n" + (prompt || "Summarise the purpose, inputs, outputs and side effects.") + "\n\n" +
      "## Walkthrough\n- Entry point and control flow\n- Data structures and state changes\n- External calls (APIs/files/DB) and error paths\n- Time/space complexity and bottlenecks\n\n" +
      "## Risks to check\n- Null/empty input, injection, hardcoded secrets, missing timeouts/retries.\n\n" +
      "## Code reviewed\n```" + lang[0] + "\n" + (existing || "(paste code in Existing code, then Generate)") + "\n```\n" +
      "\nTip: Ask AI for a line-by-line explanation with your Paid model/local model.";
  } else if (action === "debug") {
    text = "# Debug report — " + lang[1] + "\n\n## Symptom\n" + (prompt || "Describe the error, expected vs actual, and steps to reproduce.") +
      "\n\n## Checklist\n- [ ] Exact error + stack trace line\n- [ ] Reproduce with smallest input\n- [ ] Check null/undefined, types, async timing, config/env\n- [ ] Check versions/dependencies and recent changes\n- [ ] Add a failing test first, fix, re-run all tests\n\n" +
      "## Code under debug\n```" + lang[0] + "\n" + (existing || "(paste code + error in Existing code)") + "\n```\n" +
      "\nTip: Ask AI for the corrected code with your Paid model/local model; review every diff before running.";
  } else if (action === "convert") {
    text = codeTemplateText(target[0], name, "Converted from " + lang[1] + ": " + prompt) +
      "\n/* Conversion notes " + lang[1] + " -> " + target[1] + ":\n" +
      "- Map types, null handling, async model, libraries and error handling idiomatically.\n" +
      "- Keep behaviour identical; port the tests first.\n" +
      "- Ask AI (Paid model/local) for the full converted implementation.\n\n" +
      "Original " + lang[1] + ":\n" + (existing || "(paste original code)") + "\n*/\n";
  } else { // test
    text = "# Tests — " + lang[1] + "\n# Requirement: " + (prompt || "cover the main behaviour") + "\n\n" +
      "Test cases:\n1. Happy path: valid input -> expected output\n" +
      "2. Empty/null input -> clear error, no crash\n3. Boundary values (0, max, negative)\n" +
      "4. Invalid types / malformed data\n5. External dependency failure (mock API/DB, timeout)\n" +
      "6. Regression: the original bug stays fixed\n\n" +
      "Starter:\n" + codeTemplateText(lang[0], name + " tests", "assert the cases above; use your framework (pytest/JUnit/Jest/TestNG/Katalon)") +
      "\nTip: Ask AI for runnable framework tests with your Paid model/local model.";
  }
  codeResult = { file: "code/" + slug(name) + "." + ext, text };
  $("codeOutput").textContent = demoPreview(text);
  if (plan() === "paid") $("codeStatus").textContent = "✅ " + lang[1] + " " + action +
    " ready. Save writes " + codeResult.file + " (approval dialog). Ask AI for the full model-written version.";
}
$("codeGenerate").onclick = () => buildCode(false);
$("codeTemplate").onclick = () => buildCode(true);
$("codeSave").onclick = async () => {
  if (!codeResult) { $("codeStatus").textContent = "Generate code first."; return; }
  await saveStudioFile("codeStatus", codeResult.file, codeResult.text);
};
$("codeCopy").onclick = () => copyStudio("codeStatus", codeResult && codeResult.text);
$("codeAskAi").onclick = () => {
  const lang = langOf($("codeLang").value), target = langOf($("codeTargetLang").value);
  askAiStudio("Code Studio — Language: " + lang[1] + ". Action: " + $("codeAction").value +
    ($("codeAction").value === "convert" ? " to " + target[1] : "") +
    ". Task: " + ($("codePrompt").value.trim() || "write clean, complete, runnable code") +
    "\nExisting code:\n" + ($("codeInput").value.trim() || "(none)") +
    "\nReturn complete code, brief explanation, how to run it, and tests. No secrets in code.", "Coding Agent");
};

/* ----- 2. Report Generator ----- */
let reportResult = null;
function mdToHtml(md) {
  const out = []; let inList = false;
  for (const raw of String(md).split("\n")) {
    const line = raw.trim();
    const closeList = () => { if (inList) { out.push("</ul>"); inList = false; } };
    if (!line) { closeList(); continue; }
    if (line.startsWith("### ")) { closeList(); out.push("<h4>" + esc(line.slice(4)) + "</h4>"); }
    else if (line.startsWith("## ")) { closeList(); out.push("<h3>" + esc(line.slice(3)) + "</h3>"); }
    else if (line.startsWith("# ")) { closeList(); out.push("<h2>" + esc(line.slice(2)) + "</h2>"); }
    else if (line.startsWith("- ") || line.startsWith("* ")) {
      if (!inList) { out.push("<ul>"); inList = true; }
      out.push("<li>" + esc(line.slice(2)) + "</li>");
    } else { closeList(); out.push("<p>" + esc(line) + "</p>"); }
  }
  if (inList) out.push("</ul>");
  return out.join("\n");
}
$("reportGenerate").onclick = async () => {
  if (!(await studioGate("reportStatus", "report"))) return;
  const title = $("reportTitle").value.trim() || "Dark AI Report";
  const points = linesOf("reportPoints");
  const body = points.length ? points : ["Add your key points/data, then regenerate for a fuller report."];
  const md = "# " + title + "\n\n" +
    "**Type:** " + $("reportType").value + "  \n**Audience:** " + ($("reportAudience").value.trim() || "General") +
    "  \n**Tone:** " + $("reportTone").value + "  \n**Date:** " + new Date().toLocaleDateString() +
    "  \n**Generated by:** DARK AI\n\n## Executive summary\n" + body[0] + "\n\n## Key findings\n" +
    body.map(p => "- " + p).join("\n") +
    "\n\n## Analysis\n- What the data/points above mean, compared with the previous period or target.\n" +
    "- Risks, blockers and assumptions to verify before acting.\n\n## Recommendations\n" +
    "- Priority 1: act on the most important finding first, with an owner and date.\n" +
    "- Priority 2: measure the result and report back.\n\n## Next steps\n- [ ] Owner + deadline for each recommendation\n" +
    "- [ ] Follow-up review date\n\n---\nAsk AI (Paid model/local) to expand this draft with your full data. Verify all numbers before sharing.";
  const html = "<!DOCTYPE html><html lang=\"en\"><head><meta charset=\"utf-8\"><title>" + esc(title) +
    "</title><style>body{font-family:system-ui;max-width:860px;margin:40px auto;padding:0 20px;line-height:1.6;color:#14213d}" +
    "h2{color:#0b2a5b}h3{color:#123a7a}</style></head><body>" + mdToHtml(md) + "</body></html>";
  reportResult = { title, md, html };
  $("reportOutput").textContent = demoPreview(md);
  $("reportPreview").innerHTML = mdToHtml(plan() === "demo" ? md.split("\n").slice(0, 14).join("\n") +
    "\n\n## Demo preview\n- Premium $100/month unlocks the full report + save/download." : md);
  if (plan() === "paid") $("reportStatus").textContent = "✅ Report ready — save Markdown to workspace or download HTML.";
};
$("reportSave").onclick = async () => {
  if (!reportResult) { $("reportStatus").textContent = "Generate the report first."; return; }
  await saveStudioFile("reportStatus", "reports/" + slug(reportResult.title) + ".md", reportResult.md);
};
$("reportDownload").onclick = async () => {
  if (!reportResult) { $("reportStatus").textContent = "Generate the report first."; return; }
  await downloadStudioFile("reportStatus", slug(reportResult.title) + ".html", reportResult.html);
};
$("reportAskAi").onclick = () => askAiStudio(
  "Write a complete " + $("reportType").value + " report titled \"" + $("reportTitle").value +
  "\" for " + $("reportAudience").value + " in a " + $("reportTone").value +
  " tone. Key points/data:\n" + ($("reportPoints").value.trim() || "(ask me for the data)") +
  "\nStructure: executive summary, key findings, analysis, recommendations, next steps with owners/dates. Markdown.", "Document/Office");

/* ----- 3. Presentation Generator ----- */
let presResult = null, presIndex = 0;
function renderSlide() {
  if (!presResult) { $("presPreview").textContent = ""; $("presCounter").textContent = ""; $("presNotes").textContent = ""; return; }
  const slides = plan() === "demo" ? presResult.slides.slice(0, 3) : presResult.slides;
  presIndex = Math.max(0, Math.min(presIndex, slides.length - 1));
  const s = slides[presIndex];
  $("presPreview").innerHTML = "<div class=\"slide-kicker\">" + esc(presResult.topic) + "</div><h3>" + esc(s.title) +
    "</h3><ul>" + s.bullets.map(b => "<li>" + esc(b) + "</li>").join("") + "</ul>" +
    (plan() === "demo" ? "<div class=\"slide-demo\">⬛ DEMO PREVIEW — first 3 slides only · Premium $100/month for the full deck + save/download</div>" : "");
  $("presCounter").textContent = "Slide " + (presIndex + 1) + " / " + slides.length +
    (plan() === "demo" ? " (demo preview of " + presResult.slides.length + ")" : "");
  $("presNotes").textContent = "🎤 Speaker notes: " + s.notes;
}
$("presGenerate").onclick = async () => {
  if (!(await studioGate("presStatus", "presentation"))) return;
  const topic = $("presTopic").value.trim() || "Dark AI";
  const count = Math.max(3, Math.min(30, Number($("presSlides").value) || 8));
  const audience = $("presAudience").value.trim() || "General audience";
  const points = linesOf("presPoints");
  const fallback = ["The problem", "The solution", "How it works", "Key features", "Demo / example",
    "Pricing & value", "Roadmap", "Risks & honesty", "Call to action"];
  const titles = [];
  for (let i = 0; i < count - 2; i++) titles.push(points[i] || fallback[i % fallback.length]);
  const slides = [{ title: topic, bullets: ["For: " + audience, "Style: " + $("presStyle").value, "Presented with DARK AI"],
      notes: "Welcome everyone. One sentence: what this talk promises." },
    { title: "Agenda", bullets: titles.slice(0, 6), notes: "Walk the agenda quickly; set expectations and time." }];
  titles.forEach((t, i) => slides.push({
    title: t,
    bullets: [points[i] ? "Key point: " + points[i] : "Explain " + t.toLowerCase() + " in one clear sentence.",
      "Evidence/example your audience (" + audience + ") will believe.",
      "So what: the decision or action this slide supports."],
    notes: "Tell a short story/example for \"" + t + "\", then land the takeaway before moving on."
  }));
  slides.push({ title: "Thank you — Questions?", bullets: ["Summary: " + topic, "Next step: agree one action + owner + date", "Contact / follow-up"],
    notes: "Repeat the one takeaway, invite questions, confirm the next step." });
  const outline = "# " + topic + " — outline (" + slides.length + " slides, " + audience + ")\n\n" +
    slides.map((s, i) => (i + 1) + ". " + s.title + "\n" + s.bullets.map(b => "   - " + b).join("\n") +
      "\n   Speaker notes: " + s.notes).join("\n\n") +
    "\n\nPPTX note: native .pptx export is a future backend phase. Premium saves this HTML deck " +
    "(browser + print-to-PDF) and this outline pastes cleanly into PowerPoint/Google Slides.";
  const deckHtml = "<!DOCTYPE html><html lang=\"en\"><head><meta charset=\"utf-8\"><title>" + esc(topic) +
    "</title><style>body{margin:0;font-family:system-ui;background:#05070d;color:#eef3ff}" +
    ".slide{display:none;min-height:100vh;padding:8vh 10vw;box-sizing:border-box}.slide.on{display:block}" +
    "h1{font-size:44px}li{font-size:24px;margin:14px 0}.n{position:fixed;bottom:18px;right:24px;color:#93a4c4}" +
    ".notes{color:#93a4c4;font-size:15px;margin-top:40px}</style></head><body>" +
    slides.map((s, i) => "<section class=\"slide" + (i === 0 ? " on" : "") + "\"><h1>" + esc(s.title) + "</h1><ul>" +
      s.bullets.map(b => "<li>" + esc(b) + "</li>").join("") + "</ul><p class=\"notes\">Speaker notes: " +
      esc(s.notes) + "</p></section>").join("") +
    "<div class=\"n\" id=\"n\"></div><script>let i=0;const s=[...document.querySelectorAll('.slide')];" +
    "function show(){s.forEach((x,j)=>x.classList.toggle('on',j===i));document.getElementById('n').textContent=(i+1)+' / '+s.length}" +
    "addEventListener('keydown',e=>{if(e.key==='ArrowRight'||e.key===' ')i=Math.min(s.length-1,i+1);" +
    "if(e.key==='ArrowLeft')i=Math.max(0,i-1);show()});show();<\/script></body></html>";
  presResult = { topic, slides, outline, html: deckHtml };
  presIndex = 0; renderSlide();
  $("presOutline").textContent = demoPreview(outline);
  if (plan() === "paid") $("presStatus").textContent = "✅ Deck ready (" + slides.length +
    " slides). ←/→ keys navigate the preview. Save/download the HTML deck (PPTX: see note).";
};
$("presPrev").onclick = () => { presIndex--; renderSlide(); };
$("presNext").onclick = () => { presIndex++; renderSlide(); };
document.addEventListener("keydown", (e) => {
  if (!$("panel-studios").classList.contains("active") || !presResult) return;
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
  if (e.key === "ArrowRight") { presIndex++; renderSlide(); }
  if (e.key === "ArrowLeft") { presIndex--; renderSlide(); }
});
$("presSave").onclick = async () => {
  if (!presResult) { $("presStatus").textContent = "Generate the deck first."; return; }
  await saveStudioFile("presStatus", "presentations/" + slug(presResult.topic) + ".html", presResult.html);
};
$("presDownload").onclick = async () => {
  if (!presResult) { $("presStatus").textContent = "Generate the deck first."; return; }
  await downloadStudioFile("presStatus", slug(presResult.topic) + "-deck.html", presResult.html);
};
$("presAskAi").onclick = () => askAiStudio(
  "Create a " + $("presSlides").value + "-slide presentation outline on \"" + $("presTopic").value +
  "\" for " + $("presAudience").value + " (" + $("presStyle").value + " style). Key points:\n" +
  ($("presPoints").value.trim() || "(suggest the key points)") +
  "\nFor each slide: title, 3 bullets max, speaker notes, and a visual suggestion. End with a call to action.", "Document/Office");

/* ----- 4. Image Studio ----- */
let imgState = { image: null, rotation: 0 };
function builtImagePrompt() {
  const p = $("imgPrompt").value.trim() || "A premium dark AI mascot";
  return p + ", " + $("imgStyle").value.toLowerCase() + " style, high detail, sharp focus, " +
    "balanced composition, premium lighting, no watermark, no distorted text";
}
function drawImageCanvas() {
  const canvas = $("imgCanvas"), ctx = canvas.getContext("2d");
  const crop = $("imgCrop").value;
  let src = imgState.image;
  let sw = src ? src.naturalWidth : 1024, sh = src ? src.naturalHeight : 1024, sx = 0, sy = 0;
  if (crop !== "none" && src) {
    const [aw, ah] = crop.split(":").map(Number), want = aw / ah, have = sw / sh;
    if (have > want) { const w = sh * want; sx = (sw - w) / 2; sw = w; }
    else { const h = sw / want; sy = (sh - h) / 2; sh = h; }
  }
  const rot = ((imgState.rotation % 360) + 360) % 360;
  const swap = rot === 90 || rot === 270;
  canvas.width = Math.round(swap ? sh : sw); canvas.height = Math.round(swap ? sw : sh);
  const filters = { none: "", grayscale: "grayscale(1)", sepia: "sepia(.8)",
    vivid: "saturate(1.6) contrast(1.15)", cool: "hue-rotate(18deg) saturate(1.1)",
    warm: "sepia(.35) saturate(1.25)" };
  ctx.filter = [filters[$("imgFilter").value] || "",
    "brightness(" + $("imgBrightness").value + "%)",
    "contrast(" + $("imgContrast").value + "%)",
    "saturate(" + $("imgSaturation").value + "%)"].join(" ");
  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(rot * Math.PI / 180);
  if (src) ctx.drawImage(src, sx, sy, sw, sh, -sw / 2, -sh / 2, sw, sh);
  else {
    const g = ctx.createLinearGradient(-512, -512, 512, 512);
    g.addColorStop(0, "#071426"); g.addColorStop(.55, "#123a7a"); g.addColorStop(1, "#3b1160");
    ctx.fillStyle = g; ctx.fillRect(-512, -512, 1024, 1024);
    ctx.fillStyle = "#eef3ff"; ctx.font = "800 54px system-ui"; ctx.textAlign = "center";
    ctx.fillText("⬛ DARK AI", 0, -20);
    ctx.font = "30px system-ui"; ctx.fillStyle = "#b3c2e2";
    ctx.fillText("Upload an image or AI-generate one (Premium)", 0, 40);
  }
  ctx.restore();
  ctx.filter = "none";
  const text = $("imgText").value.trim();
  if (text) {
    ctx.font = "800 " + Math.max(28, canvas.width / 18) + "px system-ui";
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(0,0,0,.55)";
    ctx.fillRect(0, canvas.height - canvas.width / 9, canvas.width, canvas.width / 9);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(text.slice(0, 80), canvas.width / 2, canvas.height - canvas.width / 28);
  }
  if (plan() === "demo") {
    ctx.font = "700 " + Math.max(20, canvas.width / 34) + "px system-ui";
    ctx.textAlign = "right"; ctx.fillStyle = "rgba(255,255,255,.85)";
    ctx.fillText("DARK AI DEMO PREVIEW", canvas.width - 18, 40);
  }
}
drawImageCanvas();
$("imgBuildPrompt").onclick = async () => {
  if (!(await studioGate("imgStatus", "image"))) return;
  $("imgPromptOutput").textContent = demoPreview(builtImagePrompt(), 600);
  if (plan() === "paid") $("imgStatus").textContent = "Prompt ready. AI Generate uses your OpenAI key (provider bills you).";
};
$("imgUpload").onchange = async (e) => {
  const f = e.target.files[0]; if (!f) return;
  if (!(await studioGate("imgStatus", "image"))) { e.target.value = ""; return; }
  if (f.size > 15 * 1024 * 1024) { $("imgStatus").textContent = "Image too large (max 15 MB)."; return; }
  const img = new Image();
  img.onload = () => { imgState.image = img; imgState.rotation = 0; drawImageCanvas();
    $("imgStatus").textContent = "Loaded " + f.name + " (" + img.naturalWidth + "×" + img.naturalHeight + "). Edit in-app" +
      (plan() === "demo" ? " — Demo preview only, PNG save/download is Premium." : ", then save/download PNG."); };
  img.onerror = () => { $("imgStatus").textContent = "Could not load that image file."; };
  img.src = URL.createObjectURL(f);
};
$("imgApply").onclick = async () => {
  if (!(await studioGate("imgStatus", "image"))) return;
  drawImageCanvas();
  if (plan() === "paid") $("imgStatus").textContent = "Editor changes applied.";
};
$("imgRotate").onclick = async () => {
  if (!(await studioGate("imgStatus", "image"))) return;
  imgState.rotation = (imgState.rotation + 90) % 360; drawImageCanvas();
};
$("imgReset").onclick = () => {
  imgState.rotation = 0; $("imgFilter").value = "none"; $("imgCrop").value = "none";
  $("imgBrightness").value = 100; $("imgContrast").value = 100; $("imgSaturation").value = 100;
  $("imgText").value = ""; drawImageCanvas();
  $("imgStatus").textContent = "Editor reset.";
};
async function aiImage(edit) {
  if (!paidOnly("imgStatus", "AI image " + (edit ? "edit" : "generation") +
      " (provider API; Demo has no live image API)")) return;
  const prompt = builtImagePrompt();
  $("imgPromptOutput").textContent = prompt;
  $("imgStatus").textContent = "⏳ Calling OpenAI Images API with your saved key (approval dialog; provider cost applies)…";
  let r;
  if (edit) {
    drawImageCanvas();
    const b64 = $("imgCanvas").toDataURL("image/png").split(",")[1];
    r = await api.editImage({ prompt, size: $("imgSize").value, imageBase64: b64 });
  } else {
    r = await api.generateImage({ prompt, size: $("imgSize").value });
  }
  if (r.state) applyState(r.state);
  if (!r.ok) { $("imgStatus").textContent = "⚠ " + r.error; return; }
  const img = new Image();
  img.onload = () => { imgState.image = img; imgState.rotation = 0; drawImageCanvas();
    $("imgStatus").textContent = "✅ AI image ready (" + (r.model || "provider model") +
      "). Edit it here, then Save/Download PNG (Premium). Provider usage was billed to your key."; };
  img.onerror = () => { $("imgStatus").textContent = "⚠ Provider returned an image that could not be displayed."; };
  img.src = r.dataUrl;
}
$("imgGenerateAi").onclick = () => aiImage(false);
$("imgEditAi").onclick = () => aiImage(true);
function canvasPngBase64() { drawImageCanvas(); return $("imgCanvas").toDataURL("image/png").split(",")[1]; }
$("imgSavePng").onclick = async () => {
  if (!paidOnly("imgStatus", "Saving PNG files")) return;
  const r = await api.writeWorkspaceBinary("images/dark-ai-image.png", canvasPngBase64());
  if (r.state) applyState(r.state);
  $("imgStatus").textContent = r.ok ? "✅ Saved: " + r.path :
    "⚠ " + r.error + " (Tools → Workspace folder → Choose folder first, Premium.)";
};
$("imgDownloadPng").onclick = async () => {
  if (!paidOnly("imgStatus", "PNG downloads")) return;
  const r = await api.saveExportBinary("dark-ai-image.png", canvasPngBase64());
  if (r.state) applyState(r.state);
  $("imgStatus").textContent = r.ok ? "✅ Downloaded/saved: " + r.path : "⚠ " + r.error;
};

/* ----- 5. Video Studio ----- */
let vidResult = null;
function srtTime(sec) {
  const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60),
    s = Math.floor(sec % 60), ms = Math.round((sec % 1) * 1000);
  const p = (n, w) => String(n).padStart(w, "0");
  return p(h, 2) + ":" + p(m, 2) + ":" + p(s, 2) + "," + p(ms, 3);
}
function buildSrt(cues, totalSec) {
  const list = cues.length ? cues : ["Welcome to Dark AI."];
  const each = Math.max(1.5, (totalSec || list.length * 4) / list.length);
  return list.map((c, i) => (i + 1) + "\n" + srtTime(i * each) + " --> " +
    srtTime((i + 1) * each - 0.1) + "\n" + c + "\n").join("\n");
}
$("vidGenerate").onclick = async () => {
  if (!(await studioGate("vidStatus", "video"))) return;
  const topic = $("vidTopic").value.trim() || "Dark AI video";
  const dur = Math.max(5, Math.min(3600, Number($("vidDuration").value) || 60));
  const points = linesOf("vidPoints");
  const scenes = points.length ? points :
    ["Hook: the problem in 3 seconds", "Introduce: " + topic, "Show the main benefit with proof",
     "Second benefit / demo", "Pricing & honesty", "Call to action"];
  const per = Math.max(2, Math.round(dur / scenes.length));
  const storyboard = scenes.map((s, i) =>
    "Scene " + (i + 1) + " (" + (i * per) + "–" + Math.min(dur, (i + 1) * per) + "s)\n" +
    "  Visual: " + $("vidStyle").value + " shot for " + $("vidPlatform").value + " — " + s + "\n" +
    "  Narration: \"" + s + "\"\n  On-screen text: " + s.slice(0, 60) + "\n" +
    "  Camera: " + ["Wide establishing", "Close-up", "Screen capture / demo", "Over-shoulder", "Cutaway detail", "Final hero shot"][i % 6] +
    " · Audio: voice + low background music").join("\n\n");
  const script = "# Video script — " + topic + "\nPlatform: " + $("vidPlatform").value +
    " · Style: " + $("vidStyle").value + " · Target: " + dur + "s\nProvider preset: " + $("vidProvider").value +
    "\n\n## Shot list / storyboard\n" + storyboard +
    "\n\n## Production checklist\n- [ ] Record/generate visuals (provider API = your key/account, billed separately; local = ffmpeg/Stable Video Diffusion on your PC)\n" +
    "- [ ] Voiceover + music licence checked\n- [ ] Captions: generate SRT below, review timing/text\n" +
    "- [ ] Export size for " + $("vidPlatform").value + ", thumbnail, title, description, tags\n" +
    "- [ ] Review before publishing — AI video can contain errors/artifacts.";
  const srt = buildSrt(scenes, dur);
  vidResult = { topic, script, srt };
  $("vidOutput").textContent = demoPreview(script);
  $("vidSrtOutput").textContent = demoPreview(srt, 900);
  if (plan() === "paid") $("vidStatus").textContent = "✅ Script, storyboard, shot list and SRT ready. Save them (Premium), then render with your provider/local ffmpeg.";
};
$("vidSrtGenerate").onclick = async () => {
  if (!(await studioGate("vidStatus", "video"))) return;
  const cues = linesOf("vidPoints");
  const dur = Math.max(5, Math.min(3600, Number($("vidDuration").value) || 60));
  const srt = buildSrt(cues, dur);
  vidResult = Object.assign({}, vidResult || { topic: $("vidTopic").value.trim() || "dark-ai-video", script: "" }, { srt });
  $("vidSrtOutput").textContent = demoPreview(srt, 1200);
  if (plan() === "paid") $("vidStatus").textContent = "✅ SRT captions ready — review timing, then Save SRT.";
};
$("vidSaveScript").onclick = async () => {
  if (!vidResult || !vidResult.script) { $("vidStatus").textContent = "Generate the script/storyboard first."; return; }
  await saveStudioFile("vidStatus", "video/" + slug(vidResult.topic) + "-script.md", vidResult.script);
};
$("vidSaveSrt").onclick = async () => {
  if (!vidResult || !vidResult.srt) { $("vidStatus").textContent = "Generate SRT captions first."; return; }
  await saveStudioFile("vidStatus", "video/" + slug(vidResult.topic) + ".srt", vidResult.srt);
};
$("vidAskAi").onclick = () => askAiStudio(
  "Write a " + $("vidDuration").value + "-second " + $("vidStyle").value + " video script for " +
  $("vidPlatform").value + " on \"" + $("vidTopic").value + "\". Key points:\n" +
  ($("vidPoints").value.trim() || "(suggest them)") +
  "\nInclude: hook, scene-by-scene storyboard, shot list, exact narration, on-screen text, " +
  "AI-video provider prompts per scene, captions plan, title/description/tags.", "Audio/Video Understanding");
function shellQuote(p) { return "\"" + String(p || "").replace(/"/g, "") + "\""; }
let ffmpegCommand = "";
$("vidFfmpegBuild").onclick = async () => {
  if (!(await studioGate("vidStatus", "video"))) return;
  const op = $("vidFfmpegOp").value;
  const inp = shellQuote($("vidFfmpegInput").value.trim() || "input.mp4");
  const second = shellQuote($("vidFfmpegSecond").value.trim() || "captions.srt");
  const out = shellQuote($("vidFfmpegOutput").value.trim() || "output.mp4");
  if (op === "trim") ffmpegCommand = "ffmpeg -ss " + ($("vidFfmpegStart").value.trim() || "00:00:05") +
    " -to " + ($("vidFfmpegEnd").value.trim() || "00:00:30") + " -i " + inp + " -c copy " + out;
  else if (op === "merge") ffmpegCommand = "# list.txt contains lines like: file 'clip1.mp4'\n" +
    "ffmpeg -f concat -safe 0 -i " + second + " -c copy " + out;
  else if (op === "captions") ffmpegCommand = "ffmpeg -i " + inp + " -vf \"subtitles=" +
    ($("vidFfmpegSecond").value.trim() || "captions.srt").replace(/["\\:]/g, "") + "\" -c:a copy " + out;
  else ffmpegCommand = "ffmpeg -i " + inp + " -vf \"scale=" +
    (Number($("vidFfmpegWidth").value) || 1080) + ":" + (Number($("vidFfmpegHeight").value) || 1920) +
    ":force_original_aspect_ratio=decrease,pad=" + (Number($("vidFfmpegWidth").value) || 1080) + ":" +
    (Number($("vidFfmpegHeight").value) || 1920) + ":(ow-iw)/2:(oh-ih)/2\" -c:a copy " + out;
  $("vidFfmpegOutputText").textContent = demoPreview(
    "# Review every path/flag. Install ffmpeg yourself; Dark AI does not run generated commands.\n" +
    "# Allowlisted Tools commands (approval each run) can check your setup, e.g. ffmpeg -version.\n" +
    ffmpegCommand, 900);
  if (plan() === "paid") $("vidStatus").textContent = "ffmpeg command built for your review — nothing was executed.";
};
$("vidFfmpegCopy").onclick = () => copyStudio("vidStatus", ffmpegCommand);

/* ----- 6. Integrations Hub ----- */
const INTEGRATIONS = [
  ["REST API", "Any HTTP API: GET/POST, headers, JSON"],
  ["Webhooks", "Receive events; verify HMAC signatures"],
  ["n8n", "Self-hosted/cloud automation workflows"],
  ["Zapier / Make", "No-code automation connectors"],
  ["GitHub", "Repos, issues, PRs, Actions (OAuth/token)"],
  ["Google", "Calendar, Gmail, Drive, Sheets (OAuth)"],
  ["Slack", "Bot messages, slash commands (OAuth)"],
  ["Discord", "Bot/webhook messages"],
  ["Telegram", "Bot API messages"],
  ["WhatsApp Business", "Official Business API + templates"],
  ["Email (SMTP/IMAP)", "Send/receive mail via your provider"],
  ["SQL Database", "Postgres/MySQL/SQLite queries"],
  ["PayPal", "Payments/webhooks — sandbox first"],
  ["Razorpay", "India payments/webhooks — test mode first"],
  ["Paddle", "Global checkout/tax — sandbox first"],
  ["CRM", "HubSpot/Salesforce/Zoho-style contacts & deals"],
  ["Custom MCP", "Your own MCP server tools for AI clients"]
];
$("intCatalog").innerHTML = INTEGRATIONS.map(([name, desc], i) =>
  "<button class=\"catalog-card\" data-int=\"" + i + "\"><strong>" + esc(name) + "</strong><span>" + esc(desc) + "</span></button>").join("");
const intSel = $("intType");
INTEGRATIONS.forEach(([name]) => {
  const o = document.createElement("option"); o.value = name; o.textContent = name; intSel.appendChild(o);
});
document.querySelectorAll(".catalog-card").forEach(b => b.onclick = () => {
  intSel.value = INTEGRATIONS[Number(b.dataset.int)][0];
  $("intStatus").textContent = "Selected: " + intSel.value + " — fill the config below. Your keys/OAuth/permissions are required.";
});
let intResult = null;
$("intGenerate").onclick = async () => {
  if (!(await studioGate("intStatus", "integrations"))) return;
  const type = intSel.value, name = slug($("intName").value);
  const envName = name.toUpperCase().replace(/-/g, "_");
  const config = {
    name, type, auth: $("intAuth").value,
    baseUrl: $("intBaseUrl").value.trim() || "https://api.example.com/v1",
    triggerEvent: $("intEvent").value.trim() || "event",
    purpose: $("intNotes").value.trim() || "Describe the workflow",
    credentials: "PLACEHOLDER ONLY — put real keys in OS keychain / secret manager / .env (never commit)",
    envVars: [envName + "_API_KEY", envName + "_WEBHOOK_SECRET", envName + "_BASE_URL"],
    steps: [
      "Create the app/key in the provider dashboard with least-privilege scopes.",
      "OAuth: complete the provider consent screen yourself; Dark AI cannot grant access.",
      "Test in sandbox/test mode with a harmless event first.",
      "Webhooks: expose an HTTPS endpoint (backend/tunnel), verify signatures, handle retries/idempotency.",
      "Log status codes (never log secrets); add alerts for failures."
    ],
    testGuidance: "Send one test event, check the provider dashboard + your logs, confirm the destination received it, then go live.",
    security: ["Rotate keys regularly", "Separate test/live keys", "Verify webhook HMAC signatures",
      "Never share/commit real secrets", "Revoke access you no longer use"]
  };
  const json = JSON.stringify(config, null, 2);
  const env = "# " + type + " — example only, fill locally, never commit real secrets\n" +
    envName + "_BASE_URL=" + config.baseUrl + "\n" + envName + "_API_KEY=YOUR_KEY_HERE\n" +
    envName + "_WEBHOOK_SECRET=YOUR_WEBHOOK_SECRET_HERE\n";
  intResult = { name, json, env };
  $("intOutput").textContent = demoPreview(json + "\n\n--- .env.example ---\n" + env);
  if (plan() === "paid") $("intStatus").textContent = "✅ " + type + " config ready. Save JSON / .env.example (placeholders only).";
};
$("intSave").onclick = async () => {
  if (!intResult) { $("intStatus").textContent = "Generate the config first."; return; }
  await saveStudioFile("intStatus", "integrations/" + intResult.name + ".json", intResult.json);
};
$("intSaveEnv").onclick = async () => {
  if (!intResult) { $("intStatus").textContent = "Generate the config first."; return; }
  await saveStudioFile("intStatus", "integrations/" + intResult.name + ".env.example", intResult.env);
};
$("intCopy").onclick = () => copyStudio("intStatus", intResult && intResult.json);
$("intAskAi").onclick = () => askAiStudio(
  "Integration plan: connect " + intSel.value + " (" + $("intAuth").value + ", base URL " +
  ($("intBaseUrl").value.trim() || "TBD") + ", trigger " + $("intEvent").value + "). Goal: " +
  ($("intNotes").value.trim() || "automate my workflow") +
  "\nGive: architecture, exact auth/OAuth steps, sample request/webhook payload (placeholders only, no real secrets), " +
  "error handling, testing checklist, security checklist, and n8n/Zapier alternative if easier.", "Agent Builder");

/* ----- 7. Exam Center ----- */
let examState = null, examTimerId = null;
function shuffleArr(a) {
  const x = a.slice();
  for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; }
  return x;
}
function examQuestions(subject, level, count, type, notesText, shuffle) {
  const facts = String(notesText || "").split(/\n+/).map(s => s.trim()).filter(s => s.length > 12);
  const terms = [];
  facts.forEach(f => f.split(/\W+/).filter(w => w.length > 5).forEach(w => { if (!terms.includes(w)) terms.push(w); }));
  const generic = [
    ["Which best describes a core idea in " + subject + " at " + level + " level?",
      "Apply the main concepts correctly to real problems",
      ["Memorise names without understanding", "Skip practice and testing", "Ignore errors and feedback"]],
    ["What is the best first step when solving a " + subject + " problem?",
      "Understand the requirement and break it into small steps",
      ["Copy a random answer", "Change everything at once", "Avoid checking the result"]],
    ["Which habit most improves " + subject + " skill?",
      "Regular practice with feedback and correction",
      ["Studying only the night before", "Never reviewing mistakes", "Avoiding difficult topics"]],
    ["When your " + subject + " answer/output is wrong, you should first:",
      "Find the exact cause, fix it, and re-test",
      ["Hide the error", "Blame the tool without checking", "Submit it anyway"]],
    ["A good " + subject + " solution is mainly judged by:",
      "Correctness, clarity and handling of edge cases",
      ["Length alone", "How complicated it looks", "Copying someone else's work"]]
  ];
  const qs = [];
  for (let i = 0; i < count; i++) {
    const wantShort = type === "short" || (type === "mixed" && i % 3 === 2);
    if (facts.length) {
      const fact = facts[i % facts.length];
      const term = fact.split(/\W+/).filter(w => w.length > 5)[0] || subject;
      if (wantShort) {
        qs.push({ kind: "short", q: "Explain in your own words: " + fact, answer: fact });
      } else {
        const distract = shuffleArr(terms.filter(t => t.toLowerCase() !== term.toLowerCase())).slice(0, 3);
        while (distract.length < 3) distract.push(["None of these", "Random guess", "Skip this"][distract.length]);
        const options = shuffle ? shuffleArr([term].concat(distract)) : [term].concat(distract);
        qs.push({ kind: "mcq", q: "Fill in the blank: " + fact.replace(term, "_____"),
          options, answer: term });
      }
    } else if (wantShort) {
      qs.push({ kind: "short",
        q: "Short answer (" + level + "): Explain a key concept of " + subject + " with a real example.",
        answer: "A clear definition, a correct example, and why it matters in " + subject + "." });
    } else {
      const g = generic[i % generic.length];
      const options = shuffle ? shuffleArr([g[1]].concat(g[2])) : [g[1]].concat(g[2]);
      qs.push({ kind: "mcq", q: g[0], options, answer: g[1] });
    }
  }
  return shuffle ? shuffleArr(qs) : qs;
}
$("examGenerate").onclick = async () => {
  if (!(await studioGate("examStatus", "exam"))) return;
  const subject = $("examSubject").value.trim() || "General Knowledge";
  let count = Math.max(1, Math.min(50, Number($("examCount").value) || 10));
  if (plan() === "demo") count = Math.min(5, count);
  const questions = examQuestions(subject, $("examLevel").value, count,
    $("examType").value, $("examNotes").value, $("examShuffle").checked);
  examState = { subject, level: $("examLevel").value, questions,
    durationMin: Math.max(1, Number($("examDuration").value) || 15),
    passPct: Math.max(1, Math.min(100, Number($("examPass").value) || 60)),
    started: false, submitted: false, tabSwitches: 0, resultsText: "", certificate: "" };
  $("examTake").innerHTML = "<p class=\"hint\">✅ Exam ready: " + questions.length + " question(s), " +
    examState.durationMin + " min, pass " + examState.passPct + "%. " +
    (plan() === "demo" ? "Demo 5-question preview (in-app only, no saves). " : "") +
    "Press <strong>Start exam</strong> — one attempt, timer starts, tab switches are counted as warnings.</p>" +
    (plan() === "demo" ? "<ol>" + questions.map(q => "<li>" + esc(q.q) + "</li>").join("") + "</ol>" : "");
  $("examResults").innerHTML = ""; $("examCertificate").textContent = ""; $("examTimer").textContent = "";
  if (plan() === "paid") $("examStatus").textContent = "✅ Exam generated. Start when ready, or save the exam/answer key first.";
};
function examPaperText(withKey) {
  if (!examState) return "";
  return "# Exam — " + examState.subject + " (" + examState.level + ")\n" +
    "Questions: " + examState.questions.length + " · Duration: " + examState.durationMin +
    " min · Pass: " + examState.passPct + "%\nGenerated by DARK AI\n\n" +
    examState.questions.map((q, i) => "Q" + (i + 1) + ". " + q.q +
      (q.kind === "mcq" ? "\n" + q.options.map((o, j) => "   " + "ABCD"[j] + ". " + o).join("\n") : "\n   (short answer)") +
      (withKey ? "\n   ANSWER: " + q.answer : "")).join("\n\n") + "\n";
}
$("examStart").onclick = () => {
  if (!examState) { $("examStatus").textContent = "Generate an exam first."; return; }
  if (examState.started) { $("examStatus").textContent = "⚠ One attempt only — this exam was already started. Generate a new exam for another attempt."; return; }
  examState.started = true;
  $("examTake").innerHTML = examState.questions.map((q, i) =>
    "<div class=\"exam-q\"><strong>Q" + (i + 1) + ".</strong> " + esc(q.q) +
    (q.kind === "mcq"
      ? q.options.map((o, j) => "<label class=\"exam-opt\"><input type=\"radio\" name=\"exam-q" + i +
          "\" value=\"" + esc(o) + "\"> " + "ABCD"[j] + ". " + esc(o) + "</label>").join("")
      : "<textarea id=\"exam-short-" + i + "\" rows=\"3\" placeholder=\"Your answer\"></textarea>") +
    "</div>").join("");
  let left = examState.durationMin * 60;
  const tick = () => {
    $("examTimer").textContent = "⏱ Time left: " + Math.floor(left / 60) + ":" +
      String(left % 60).padStart(2, "0") + " · Tab-switch warnings: " + examState.tabSwitches;
    if (left <= 0) { clearInterval(examTimerId); submitExam(true); return; }
    left--;
  };
  tick(); examTimerId = setInterval(tick, 1000);
  $("examStatus").textContent = "▶ Exam started. One attempt. Camera proctoring is a future consent+backend phase — this is not cheat-proof.";
};
document.addEventListener("visibilitychange", () => {
  if (document.hidden && examState && examState.started && !examState.submitted) {
    examState.tabSwitches++;
    $("examStatus").textContent = "⚠ Tab-switch warning " + examState.tabSwitches +
      " — please stay on the exam. (Honesty aid only, not cheat-proof.)";
  }
});
function submitExam(auto) {
  if (!examState || !examState.started) { $("examStatus").textContent = "Start the exam first."; return; }
  if (examState.submitted) { $("examStatus").textContent = "Already submitted (one attempt)."; return; }
  examState.submitted = true;
  clearInterval(examTimerId);
  let mcqTotal = 0, mcqRight = 0;
  const rows = examState.questions.map((q, i) => {
    if (q.kind === "mcq") {
      mcqTotal++;
      const picked = document.querySelector("input[name=\"exam-q" + i + "\"]:checked");
      const yours = picked ? picked.value : "(no answer)";
      const ok = yours === q.answer; if (ok) mcqRight++;
      return "Q" + (i + 1) + ": " + (ok ? "✅ Correct" : "❌ Wrong") + " — Your answer: " + yours +
        " · Correct: " + q.answer;
    }
    const el = $("exam-short-" + i);
    return "Q" + (i + 1) + " (short answer, self-check): Your answer: " +
      ((el && el.value.trim()) || "(blank)") + " · Model answer: " + q.answer;
  });
  document.querySelectorAll("#examTake input, #examTake textarea").forEach(el => { el.disabled = true; });
  const pct = mcqTotal ? Math.round(mcqRight / mcqTotal * 100) : 100;
  const passed = pct >= examState.passPct;
  const candidate = $("examCandidate").value.trim() || "Candidate";
  examState.resultsText = "# Exam results — " + examState.subject + " (" + examState.level + ")\n" +
    "Candidate: " + candidate + "\nMCQ score: " + mcqRight + "/" + mcqTotal + " (" + pct + "%) · Pass mark: " +
    examState.passPct + "% · Result: " + (passed ? "PASS 🎉" : "NOT YET — practise and retry with a new exam") +
    "\nTab-switch warnings: " + examState.tabSwitches + (auto ? "\nAuto-submitted: time finished." : "") +
    "\n\n" + rows.join("\n") + "\n";
  examState.certificate = passed
    ? "🏆 CERTIFICATE OF ACHIEVEMENT\n\nThis is to certify that " + candidate +
      "\nhas successfully passed the " + examState.subject + " exam (" + examState.level + ")" +
      "\nwith a score of " + pct + "% on " + new Date().toLocaleDateString() + ".\n\nDARK AI Exam Center\n" +
      "(Self-generated certificate text — not an accredited qualification.)"
    : "Certificate unlocks when you pass (" + examState.passPct + "%). You scored " + pct +
      "% — review the answer key, practise, and generate a new exam.";
  $("examTimer").textContent = "";
  $("examResults").innerHTML = mdToHtml(examState.resultsText);
  $("examCertificate").textContent = plan() === "demo" ? demoPreview(examState.certificate, 700) : examState.certificate;
  $("examStatus").textContent = (auto ? "⏱ Time finished — auto-submitted. " : "✅ Submitted. ") +
    "Score " + pct + "% — " + (passed ? "PASS 🎉" : "not yet") + "." +
    (plan() === "demo" ? " Demo preview only; saving results/certificate is Premium." : " Save results + certificate below.");
}
$("examSubmit").onclick = () => submitExam(false);
$("examSave").onclick = async () => {
  if (!examState) { $("examStatus").textContent = "Generate an exam first."; return; }
  await saveStudioFile("examStatus", "exams/" + slug(examState.subject) + "-exam.md", examPaperText(false));
};
$("examSaveKey").onclick = async () => {
  if (!examState) { $("examStatus").textContent = "Generate an exam first."; return; }
  await saveStudioFile("examStatus", "exams/" + slug(examState.subject) + "-answer-key.md", examPaperText(true));
};
$("examSaveResults").onclick = async () => {
  if (!examState || !examState.resultsText) { $("examStatus").textContent = "Take and submit the exam first."; return; }
  await saveStudioFile("examStatus", "exams/" + slug(examState.subject) + "-results.md",
    examState.resultsText + "\n\n" + examState.certificate + "\n");
};
$("examAskAi").onclick = () => askAiStudio(
  "Create a " + $("examLevel").value + " exam on " + $("examSubject").value + ": " +
  $("examCount").value + " " + $("examType").value + " questions, " + $("examDuration").value +
  " minutes, pass mark " + $("examPass").value + "%. Base it on these notes if given:\n" +
  ($("examNotes").value.trim() || "(no notes — cover the core syllabus)") +
  "\nGive questions first WITHOUT answers, then a separate answer key with explanations. " +
  "Shuffle correct-option positions. No trick questions.", "QA/Testing");

/* ----- 8. Personal Assistant / Day-to-Day ----- */
const auditEntries = [];
function logAudit(action) {
  auditEntries.push(new Date().toLocaleString() + " — " + action);
  $("auditLog").textContent = "🧾 Audit log (local; connected-account actions must also log server-side):\n" +
    auditEntries.slice(-12).join("\n");
}
logAudit("Assistant opened. No connected account action taken.");
let asstPlanText = "", draftText = "", apptResult = null, calIcsText = "";
const todoItems = [];
function icsEscape(s) {
  return String(s || "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
}
function icsDate(dateStr, timeStr, addMinutes) {
  const d = new Date((dateStr || new Date().toISOString().slice(0, 10)) + "T" + (timeStr || "09:00") + ":00");
  if (isNaN(d)) return "";
  d.setMinutes(d.getMinutes() + (addMinutes || 0));
  const p = n => String(n).padStart(2, "0");
  return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + "T" +
    p(d.getHours()) + p(d.getMinutes()) + "00";
}
function buildIcs(title, dateStr, timeStr, durationMin, location, notes) {
  const start = icsDate(dateStr, timeStr, 0);
  const end = icsDate(dateStr, timeStr, Math.max(5, Number(durationMin) || 60));
  return "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//DARK AI//Assistant//EN\r\nBEGIN:VEVENT\r\n" +
    "UID:" + Date.now() + "@dark-ai\r\nDTSTAMP:" + icsDate(new Date().toISOString().slice(0, 10),
      new Date().toTimeString().slice(0, 5), 0) + "\r\n" +
    "DTSTART:" + start + "\r\nDTEND:" + end + "\r\n" +
    "SUMMARY:" + icsEscape(title) + "\r\n" +
    (location ? "LOCATION:" + icsEscape(location) + "\r\n" : "") +
    "DESCRIPTION:" + icsEscape(notes || "Created with DARK AI. Confirm the booking with the provider.") + "\r\n" +
    "BEGIN:VALARM\r\nTRIGGER:-PT60M\r\nACTION:DISPLAY\r\nDESCRIPTION:" + icsEscape(title) + "\r\nEND:VALARM\r\n" +
    "END:VEVENT\r\nEND:VCALENDAR\r\n";
}
$("asstPlan").onclick = async () => {
  if (!(await studioGate("asstStatus", "assistant"))) return;
  const tasks = linesOf("asstTasks");
  const list = tasks.length ? tasks : ["Add your tasks (one per line) and regenerate."];
  asstPlanText = "# Day plan — " + ($("asstGoal").value.trim() || "My day") +
    ($("asstDate").value ? " (" + $("asstDate").value + ")" : "") + "\n\n## Schedule\n" +
    list.map((t, i) => "- [ ] " + t + (/\d{1,2}:\d{2}/.test(t) ? "" : "  (suggested slot " + (i + 1) + ")")).join("\n") +
    "\n\n## Assistant rules\n- Top 3 priorities first; batch small tasks together.\n" +
    "- Bookings/messages/payments: Dark AI prepares, you approve, provider confirms — never assume booked/sent.\n" +
    "- Connected Google/Outlook/WhatsApp/Telegram actions need OAuth/API access + approval + audit log (backend phase).\n" +
    "- Add important items to your calendar (.ics below) for reliable reminders.";
  $("asstOutput").textContent = demoPreview(asstPlanText);
  logAudit("Day plan generated (preview only, nothing sent/booked).");
  if (plan() === "paid") $("asstStatus").textContent = "✅ Day plan ready — save it or add to-dos/reminders.";
};
$("asstSavePlan").onclick = async () => {
  if (!asstPlanText) { $("asstStatus").textContent = "Generate the day plan first."; return; }
  if (await saveStudioFile("asstStatus", "assistant/day-plan.md", asstPlanText)) logAudit("Day plan saved to workspace.");
};
$("asstAskAi").onclick = () => askAiStudio(
  "Plan my day. Goal: " + $("asstGoal").value + ". Date: " + ($("asstDate").value || "today") +
  ". Tasks:\n" + ($("asstTasks").value.trim() || "(suggest a balanced day)") +
  "\nGive a timed schedule, top 3 priorities, reminders to set, and drafts for any messages/bookings needed. " +
  "Do not claim anything is booked or sent — list what needs my approval/confirmation.", "General");
function renderTodos() {
  $("todoList").innerHTML = todoItems.length ? todoItems.map((t, i) =>
    "<label class=\"todo-item\"><input type=\"checkbox\" data-todo=\"" + i + "\"" + (t.done ? " checked" : "") +
    "> " + esc(t.text) + (t.when ? " <span class=\"fine\">⏰ " + esc(t.when) + "</span>" : "") + "</label>").join("")
    : "<span class=\"fine\">No to-dos yet.</span>";
  document.querySelectorAll("[data-todo]").forEach(cb => cb.onchange = () => {
    todoItems[Number(cb.dataset.todo)].done = cb.checked; renderTodos();
  });
}
renderTodos();
$("todoAdd").onclick = async () => {
  if (!(await studioGate("asstStatus", "assistant"))) return;
  const text = $("todoInput").value.trim();
  if (!text) { $("asstStatus").textContent = "Type a to-do first."; return; }
  const when = $("todoWhen").value;
  todoItems.push({ text, when: when ? new Date(when).toLocaleString() : "", done: false });
  $("todoInput").value = ""; renderTodos();
  logAudit("To-do added: " + text + (when ? " (reminder " + when + ")" : ""));
  if (when) {
    const ms = new Date(when).getTime() - Date.now();
    if (ms > 0 && ms < 7 * 24 * 3600 * 1000) {
      setTimeout(() => { $("asstStatus").textContent = "⏰ Reminder: " + text; logAudit("Reminder fired: " + text); }, ms);
      $("asstStatus").textContent = "⏰ Reminder set in-app for " + new Date(when).toLocaleString() +
        " (keep Dark AI open; use .ics/calendar for reliable alerts).";
    } else $("asstStatus").textContent = "To-do added. Reminder time is past/too far for in-app timer — use the .ics calendar invite.";
  } else if (plan() === "paid") $("asstStatus").textContent = "✅ To-do added.";
};
$("todoSave").onclick = async () => {
  const text = "# To-dos & reminders\n\n" + (todoItems.length
    ? todoItems.map(t => "- [" + (t.done ? "x" : " ") + "] " + t.text + (t.when ? " — ⏰ " + t.when : "")).join("\n")
    : "(none)") + "\n";
  if (await saveStudioFile("asstStatus", "assistant/todos.md", text)) logAudit("To-dos saved to workspace.");
};
$("draftGenerate").onclick = async () => {
  if (!(await studioGate("asstStatus", "assistant"))) return;
  const points = linesOf("draftPoints");
  const body = points.length ? points : ["Please share the details and I will confirm."];
  draftText = ($("draftType").value === "Email"
      ? "Subject: " + ($("draftSubject").value.trim() || "Request") + "\n\n" : "") +
    "Hello" + ($("draftTo").value.trim() ? " " + $("draftTo").value.trim() : "") + ",\n\n" +
    body.map(p => p.endsWith(".") || p.endsWith("?") ? p : p + ".").join("\n") +
    "\n\nPlease let me know if this works for you, or suggest an alternative.\n\nThank you.\n" +
    ($("apptName").value.trim() || "[Your name]") +
    "\n\n---\nDraft prepared by DARK AI (" + $("draftTone").value + " tone). NOT sent — review, approve, then send via your connected account/mail app.";
  $("draftOutput").textContent = demoPreview(draftText);
  logAudit($("draftType").value + " draft generated (not sent).");
  if (plan() === "paid") $("asstStatus").textContent = "✅ Draft ready — copy, save, or open in your mail app and press Send yourself.";
};
$("draftCopy").onclick = () => copyStudio("asstStatus", draftText);
$("draftSave").onclick = async () => {
  if (!draftText) { $("asstStatus").textContent = "Generate a draft first."; return; }
  if (await saveStudioFile("asstStatus", "assistant/draft.txt", draftText)) logAudit("Draft saved to workspace.");
};
$("draftMailto").onclick = () => {
  if (!paidOnly("asstStatus", "Opening drafts in your mail app")) return;
  if (!draftText) { $("asstStatus").textContent = "Generate a draft first."; return; }
  const to = /@/.test($("draftTo").value) ? $("draftTo").value.trim() : "";
  api.openExternal("mailto:" + encodeURIComponent(to) + "?subject=" +
    encodeURIComponent($("draftSubject").value.trim() || "Request") + "&body=" + encodeURIComponent(draftText));
  logAudit("Draft opened in mail app for user to review/send (not sent by Dark AI).");
  $("asstStatus").textContent = "Opened in your mail app — review and press Send yourself. Dark AI has not sent anything.";
};
$("draftAskAi").onclick = () => askAiStudio(
  "Draft a " + $("draftTone").value.toLowerCase() + " " + $("draftType").value + " to " +
  ($("draftTo").value.trim() || "[recipient]") + " with subject \"" + $("draftSubject").value +
  "\". Key points:\n" + ($("draftPoints").value.trim() || "(ask me)") +
  "\nGive the ready-to-send draft only, plus one shorter alternative. Do not claim it was sent.", "General");
$("apptGenerate").onclick = async () => {
  if (!(await studioGate("asstStatus", "assistant"))) return;
  const provider = $("apptProvider").value.trim() || "[provider]";
  const when = ($("apptDate").value || "[date]") + " at " + ($("apptTime").value || "[time]");
  const name = $("apptName").value.trim() || "[Your name]";
  const request = "APPOINTMENT REQUEST — " + $("apptType").value + "\n" +
    "Provider: " + provider + "\nContact: " + ($("apptContact").value.trim() || "[phone/email/website]") +
    "\nName: " + name + "\nPreferred: " + when + " (" + $("apptDuration").value + " min)" +
    "\nLocation: " + ($("apptLocation").value.trim() || "To confirm") +
    "\nReason/notes: " + ($("apptNotes").value.trim() || "-") +
    "\n\n📞 Call script:\n\"Hello, this is " + name + ". I would like to book a " +
    $("apptType").value.toLowerCase() + " appointment on " + when + ". " +
    ($("apptNotes").value.trim() ? "Reason: " + $("apptNotes").value.trim() + ". " : "") +
    "Is that time available? What is the total price, what should I bring, and what is the cancellation policy? " +
    "Please confirm the booking with a reference number. Thank you.\"" +
    "\n\n✉ Email/message version:\nHello " + provider + ", I am " + name +
    ". Please book me for " + when + ". " + ($("apptNotes").value.trim() || "") +
    " Please reply confirming availability, total price and booking reference. Thank you." +
    "\n\n⏰ Reminder plan: calendar invite (.ics) with 1-hour alarm; confirm again one day before." +
    "\n\n⚠ STATUS: NOT BOOKED YET. Booking is complete only when " + provider +
    " confirms (reference number / confirmation message). Actual booking needs their website/phone, " +
    "or a connected booking API/OAuth with your approval — Dark AI must not claim it is booked before that.";
  const ics = buildIcs($("apptType").value + " appointment — " + provider,
    $("apptDate").value, $("apptTime").value, $("apptDuration").value,
    $("apptLocation").value.trim(), request);
  apptResult = { request, ics, provider };
  $("apptOutput").textContent = demoPreview(request);
  logAudit("Appointment request prepared for " + provider + " (NOT booked — awaiting provider confirmation).");
  if (plan() === "paid") $("asstStatus").textContent = "✅ Booking request + call script ready. Save the .ics, then call/message the provider to confirm.";
};
$("apptSaveIcs").onclick = async () => {
  if (!apptResult) { $("asstStatus").textContent = "Generate the appointment request first."; return; }
  if (await downloadStudioFile("asstStatus", "appointment-" + slug(apptResult.provider) + ".ics", apptResult.ics))
    logAudit("Appointment .ics saved.");
};
$("apptSaveRequest").onclick = async () => {
  if (!apptResult) { $("asstStatus").textContent = "Generate the appointment request first."; return; }
  if (await saveStudioFile("asstStatus", "assistant/appointment-request.txt", apptResult.request))
    logAudit("Appointment request saved.");
};
$("apptCopy").onclick = () => copyStudio("asstStatus", apptResult && apptResult.request);
$("calGenerate").onclick = async () => {
  if (!(await studioGate("asstStatus", "assistant"))) return;
  calIcsText = buildIcs($("calTitle").value.trim() || "Dark AI reminder", $("calDate").value,
    $("calTime").value, $("calDuration").value, $("calLocation").value.trim(), $("calNotes").value.trim());
  $("calOutput").textContent = demoPreview(calIcsText, 900);
  logAudit("Calendar .ics preview generated.");
};
$("calSave").onclick = async () => {
  if (!calIcsText) $("calGenerate").onclick();
  if (await downloadStudioFile("asstStatus", slug($("calTitle").value) + ".ics", calIcsText))
    logAudit("Calendar .ics saved.");
};
$("auditSave").onclick = async () => {
  await saveStudioFile("asstStatus", "assistant/audit-log.txt",
    "DARK AI audit log\n" + auditEntries.join("\n") + "\n");
};

/* ----- 9. Deals Finder + Travel Planner ----- */
function dealLinks(type, q, from, to, start, end, people) {
  const e = encodeURIComponent;
  if (type === "flight") {
    const query = "Flights from " + (from || "my city") + " to " + (to || q || "destination") +
      (start ? " on " + start : "") + (end ? " returning " + end : "");
    return [
      ["Google Flights", "https://www.google.com/travel/flights?q=" + e(query)],
      ["Skyscanner", "https://www.skyscanner.co.in/transport/flights/?q=" + e(query)],
      ["MakeMyTrip Flights", "https://www.makemytrip.com/flight/search?itinerary=" +
        e((from || "") + "-" + (to || q || "") + "-" + (start || ""))],
      ["Expedia Flights", "https://www.expedia.co.in/Flights-Search?trip=roundtrip&leg1=from:" +
        e(from || "") + ",to:" + e(to || q || "") + ",departure:" + e(start || "")],
      ["Kayak", "https://www.kayak.co.in/flights/" + e(from || "") + "-" + e(to || q || "") + "/" + e(start || "")]
    ];
  }
  if (type === "hotel") {
    const dest = q || to || "destination";
    return [
      ["Booking.com", "https://www.booking.com/searchresults.html?ss=" + e(dest) +
        "&checkin=" + e(start || "") + "&checkout=" + e(end || "") + "&group_adults=" + (people || 2)],
      ["Agoda", "https://www.agoda.com/search?textToSearch=" + e(dest) +
        "&checkIn=" + e(start || "") + "&checkOut=" + e(end || "") + "&adults=" + (people || 2)],
      ["Expedia Hotels", "https://www.expedia.co.in/Hotel-Search?destination=" + e(dest) +
        "&startDate=" + e(start || "") + "&endDate=" + e(end || "") + "&adults=" + (people || 2)],
      ["MakeMyTrip Hotels", "https://www.makemytrip.com/hotels/hotel-listing/?searchText=" + e(dest)],
      ["Google Hotels", "https://www.google.com/travel/hotels?q=" + e("Hotels in " + dest)]
    ];
  }
  return [
    ["Amazon India", "https://www.amazon.in/s?k=" + e(q || "product")],
    ["Amazon.com", "https://www.amazon.com/s?k=" + e(q || "product")],
    ["Flipkart", "https://www.flipkart.com/search?q=" + e(q || "product")],
    ["Google Shopping", "https://www.google.com/search?tbm=shop&q=" + e(q || "product")],
    ["Croma", "https://www.croma.com/searchB?q=" + e(q || "product")]
  ];
}
function renderDealLinks(elId, links) {
  const el = $(elId);
  if (plan() === "demo") {
    el.innerHTML = "<span class=\"fine\">🎟 Demo preview: " + links.map(l => esc(l[0])).join(" · ") +
      " — clickable deep links + saved alerts are Premium.</span>";
    return;
  }
  el.innerHTML = links.map(([name, url]) =>
    "<a class=\"btn small deal-link\" href=\"" + esc(url) + "\" target=\"_blank\" rel=\"noreferrer\">🔎 " +
    esc(name) + "</a>").join(" ");
}
let dealResult = null;
$("dealGenerate").onclick = async () => {
  if (!(await studioGate("dealStatus", "deals"))) return;
  const type = $("dealType").value, q = $("dealQuery").value.trim();
  const links = dealLinks(type, q, $("dealFrom").value.trim(), $("dealTo").value.trim(),
    $("dealStart").value, $("dealEnd").value, $("dealPeople").value);
  const budget = Number($("dealBudget").value) || 0;
  const planText = "# Deals search plan — " + type + "\n" +
    "Looking for: " + (q || ($("dealFrom").value + " → " + $("dealTo").value)) +
    "\nDates: " + ($("dealStart").value || "flexible") + " → " + ($("dealEnd").value || "flexible") +
    " · People: " + $("dealPeople").value +
    (budget ? "\nBudget (total): " + $("dealCurrency").value + " " + budget : "") +
    "\nPreferences: " + ($("dealPrefs").value.trim() || "-") +
    "\n\n## Search order (cheapest-total strategy)\n" +
    links.map((l, i) => (i + 1) + ". " + l[0] + " — " + l[1]).join("\n") +
    "\n\n## Total-cost checklist (compare FINAL total, not headline price)\n" +
    (type === "flight"
      ? "- [ ] Taxes + convenience/payment fees\n- [ ] Baggage (cabin + check-in) and seat selection\n- [ ] Layover time, airport changes, arrival time\n- [ ] Refund/reschedule rules\n- [ ] Airline direct price vs aggregator price"
      : type === "hotel"
      ? "- [ ] Taxes + resort/service fees for ALL nights\n- [ ] Free cancellation deadline\n- [ ] Breakfast, parking, Wi-Fi included?\n- [ ] Distance to your main places + recent reviews\n- [ ] Pay now vs pay at property; currency conversion"
      : "- [ ] Delivery charge + installation\n- [ ] Warranty, returns window, seller rating\n- [ ] Card/bank offers and EMI total cost\n- [ ] Price history: is this really a discount?\n- [ ] Genuine product / authorised seller") +
    "\n\n⚠ Live prices/availability change constantly and are NOT shown here — open the links, " +
    "enter the final totals in the comparison table below, and Dark AI will pick the cheapest entered total. " +
    "Never pay on a look-alike site; check the domain.";
  dealResult = { type, planText, links };
  renderDealLinks("dealLinks", links);
  $("dealOutput").textContent = demoPreview(planText);
  $("dealCompare").innerHTML = "<table class=\"compare-table\"><thead><tr><th>Source</th>" +
    "<th>Final total you saw</th><th>Notes (fees/cancellation)</th></tr></thead><tbody>" +
    links.map(([name], i) => "<tr><td>" + esc(name) + "</td>" +
      "<td><input type=\"number\" min=\"0\" id=\"deal-price-" + i + "\" placeholder=\"0\"></td>" +
      "<td><input id=\"deal-note-" + i + "\" placeholder=\"e.g. free cancellation\"></td></tr>").join("") +
    "</tbody></table>";
  $("dealVerdict").textContent = "";
  if (plan() === "paid") $("dealStatus").textContent = "✅ Search plan + deep links ready. Open 2–3 sources, enter final totals, compare.";
};
$("dealCompareBtn").onclick = () => {
  if (!dealResult) { $("dealVerdict").textContent = "Build the search plan first."; return; }
  let best = null;
  dealResult.links.forEach(([name], i) => {
    const v = Number($("deal-price-" + i).value) || 0;
    if (v > 0 && (!best || v < best.v)) best = { name, v, note: $("deal-note-" + i).value.trim() };
  });
  const budget = Number($("dealBudget").value) || 0;
  $("dealVerdict").textContent = best
    ? "🏆 Cheapest entered total: " + best.name + " — " + $("dealCurrency").value + " " + best.v +
      (best.note ? " (" + best.note + ")" : "") +
      (budget ? (best.v <= budget ? " ✅ Within your budget." : " ⚠ Over your budget by " + (best.v - budget) + ".") : "") +
      " Re-check the live final total on that site before paying — prices can change."
    : "Enter at least one live final total from the search links above.";
};
$("dealSave").onclick = async () => {
  if (!dealResult) { $("dealStatus").textContent = "Build the search plan first."; return; }
  await saveStudioFile("dealStatus", "deals/" + dealResult.type + "-search-plan.md", dealResult.planText);
};
$("dealSaveAlert").onclick = async () => {
  if (!dealResult) { $("dealStatus").textContent = "Build the search plan first."; return; }
  const target = Number($("dealAlertPrice").value) || 0;
  const alert = "# Price-alert tracker — " + dealResult.type + "\nTarget total: " +
    $("dealCurrency").value + " " + (target || "(set a target)") +
    "\nCreated: " + new Date().toLocaleString() + "\nCheck these links daily (live prices change):\n" +
    dealResult.links.map(l => "- " + l[0] + ": " + l[1]).join("\n") +
    "\n\nAutomatic price-drop email/push alerts need a backend price-check service (future phase). " +
    "Until then: set a calendar reminder (.ics in Personal Assistant) to re-check, and buy when the " +
    "FINAL total (with fees) is at/below your target.\n\n" + dealResult.planText;
  await saveStudioFile("dealStatus", "deals/price-alert-tracker.md", alert);
};
$("dealAskAi").onclick = () => askAiStudio(
  "Deal strategy (no invented live prices): I want a " + $("dealType").value + " — " +
  ($("dealQuery").value.trim() || ($("dealFrom").value + " to " + $("dealTo").value)) +
  ", dates " + ($("dealStart").value || "flexible") + " to " + ($("dealEnd").value || "flexible") +
  ", people " + $("dealPeople").value + ", budget " + $("dealCurrency").value + " " +
  ($("dealBudget").value || "flexible") + ". Preferences: " + ($("dealPrefs").value.trim() || "-") +
  "\nGive: best sites/order to check, date-flexibility tricks, total-cost traps, when to book, " +
  "and a comparison checklist. Clearly mark anything that must be verified live.", "General");
let travelResult = null;
$("travelGenerate").onclick = async () => {
  if (!(await studioGate("travelStatus", "travel"))) return;
  const dest = $("travelDest").value.trim() || "Destination";
  const from = $("travelFrom").value.trim() || "Home";
  const start = $("travelStart").value ? new Date($("travelStart").value + "T09:00:00") : new Date();
  const end = $("travelEnd").value ? new Date($("travelEnd").value + "T09:00:00") : new Date(start.getTime() + 2 * 86400000);
  const days = Math.max(1, Math.min(30, Math.round((end - start) / 86400000) + 1));
  const budget = Number($("travelBudget").value) || 0, cur = $("travelCurrency").value;
  const interests = $("travelInterests").value.trim() || "sightseeing, food, local experiences";
  const split = [["Flights/transport", .35], ["Hotel", .35], ["Food", .15], ["Activities", .10], ["Local travel + buffer", .05]];
  const dayPlans = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(start.getTime() + i * 86400000);
    dayPlans.push("Day " + (i + 1) + " — " + d.toLocaleDateString() + "\n" +
      (i === 0 ? "- Travel " + from + " → " + dest + " (verify live flight/train/bus totals in Deals Finder)\n- Check in, rest, evening walk + local dinner"
        : i === days - 1 ? "- Slow morning, souvenirs, check out\n- Travel back to " + from + " (keep buffer for delays)"
        : "- Morning: top sight/experience for " + interests.split(",")[i % interests.split(",").length].trim() +
          "\n- Afternoon: second activity + rest\n- Evening: food/nightlife, plan tomorrow") +
      "\n- Stay: hotel near main area (" + $("travelStyle").value + " style, free cancellation preferred)");
  }
  const links = dealLinks("flight", dest, from, dest, $("travelStart").value, $("travelEnd").value, $("travelPeople").value)
    .concat(dealLinks("hotel", dest, "", "", $("travelStart").value, $("travelEnd").value, $("travelPeople").value));
  const text = "# Travel itinerary — " + from + " → " + dest + "\n" +
    days + " day(s) · " + $("travelPeople").value + " traveller(s) · " + $("travelStyle").value +
    " · Interests: " + interests + "\n\n## Budget split" +
    (budget ? " (your total " + cur + " " + budget + " — planning split, verify live prices)" : " (set a total budget)") +
    "\n" + split.map(([k, f]) => "- " + k + ": " + Math.round(f * 100) + "%" +
      (budget ? " ≈ " + cur + " " + Math.round(budget * f) : "")).join("\n") +
    "\n\n## Day by day\n" + dayPlans.join("\n\n") +
    "\n\n## Booking checklist\n- [ ] Flights: compare FINAL total incl. baggage/fees (Deals Finder links)\n" +
    "- [ ] Hotel: free cancellation, taxes for all nights, location/reviews\n" +
    "- [ ] IDs/passport/visa, travel insurance, forex/card limits\n" +
    "- [ ] Airport transfers, check-in times, offline maps, emergency contacts\n" +
    "\n⚠ No live fare/room price is claimed here — verify on the booking sites before paying.";
  travelResult = { dest, text };
  renderDealLinks("travelLinks", links);
  $("travelOutput").textContent = demoPreview(text);
  if (plan() === "paid") $("travelStatus").textContent = "✅ Itinerary ready — open flight/hotel links, compare final totals, then save.";
};
$("travelSave").onclick = async () => {
  if (!travelResult) { $("travelStatus").textContent = "Generate the itinerary first."; return; }
  await saveStudioFile("travelStatus", "travel/" + slug(travelResult.dest) + "-itinerary.md", travelResult.text);
};
$("travelAskAi").onclick = () => askAiStudio(
  "Plan a trip from " + ($("travelFrom").value || "home") + " to " + ($("travelDest").value || "destination") +
  ", " + ($("travelStart").value || "flexible") + " to " + ($("travelEnd").value || "flexible") +
  ", " + $("travelPeople").value + " travellers, budget " + $("travelCurrency").value + " " +
  ($("travelBudget").value || "flexible") + ", style " + $("travelStyle").value +
  ", interests: " + ($("travelInterests").value.trim() || "general") +
  "\nGive day-by-day itinerary, where to stay, transport options, budget split, booking order and checklist. " +
  "Do not invent live prices — mark what to verify live.", "General");

/* ----- 10. Everyday Life Automation hub -----
   Every template states: what Dark AI does, access needed, and the
   approval gate before sending/booking/paying/deleting. Physical
   tasks, OTP/KYC/identity steps, medical diagnosis and legal advice
   are honestly out of scope — Dark AI prepares, the human/provider
   confirms and acts. Demo = preview; Premium = save/download. */
const EVERYDAY = [
  // [category, title, what Dark AI does, access needed, approval gate]
  ["Home & Family", "Grocery list & meal plan", "Weekly meal plan, grocery list by shop section, quantities and budget split", "None to plan; grocery app account to order", "Approve list + total before any order/payment"],
  ["Home & Family", "Bills & recharge reminders", "Bill calendar, due-date reminders, payment checklist", "Calendar for reminders; biller/bank login stays with you", "You approve and pay every bill yourself"],
  ["Home & Family", "Home cleaning & maintenance schedule", "Room-by-room schedule, supplies list, service-provider call script", "None; local service booking needs provider contact", "Approve provider, price and time before booking"],
  ["Home & Family", "Family events & birthdays", "Event plan, guest list, invitation draft, reminder plan", "Calendar/contacts if connected", "Approve invitation text before sending"],
  ["Home & Family", "Kids homework & school routine", "Study timetable, homework explanations, revision questions", "None", "Parent reviews answers with the child"],
  ["Money", "Monthly budget planner", "Income/expense budget, savings target, cut-down suggestions", "Your numbers only; no bank login needed", "You approve every transfer/payment"],
  ["Money", "Invoice & payment reminder", "Professional invoice text, polite payment-reminder drafts", "Email/WhatsApp if connected to send", "Approve invoice + recipient before sending"],
  ["Money", "Tax & documents checklist", "Document checklist, deadline reminders, summary for your CA", "Your documents; tax portal OTP/KYC is yours only", "CA/tax advisor reviews before filing"],
  ["Money", "Loan / EMI comparison", "EMI maths, total-cost comparison table, questions for the bank", "Bank offers you paste; no bank credentials", "You sign/accept any loan yourself"],
  ["Money", "Expense tracker & receipts", "Expense categories, monthly summary, receipt filing plan", "Workspace folder (Premium) to save", "Approve categories before saving/sharing"],
  ["Health", "Medicine reminder schedule", "Dose timetable and reminders from your prescription", "Calendar/notifications; prescription stays private", "Doctor/pharmacist confirms dose — never change it on AI advice"],
  ["Health", "Fitness & walking plan", "Beginner workout/walking plan, habit tracker", "None; wearable data only if you connect it", "Stop if pain; doctor clears intense exercise"],
  ["Health", "Healthy meal ideas", "Balanced meal ideas, shopping list, calorie-aware swaps", "None", "Dietitian/doctor for medical diets — not diagnosis"],
  ["Health", "Doctor appointment prep", "Symptom timeline, questions for the doctor, booking request", "Provider contact; health records only if you share", "Doctor diagnoses/treats; you approve booking"],
  ["Education", "Study plan & revision", "Chapter plan, flashcards, revision timetable, mock questions", "Your notes/syllabus", "Check answers against your textbook/teacher"],
  ["Education", "Homework helper", "Step-by-step explanation and practice questions (not just answers)", "None", "Student writes final answer in own words"],
  ["Education", "Exam preparation", "Mock exam, answer key, weak-topic plan (Exam Center)", "Your notes", "One honest attempt; no cheating help"],
  ["Education", "Course & career learning path", "Skill roadmap, free/paid course comparison checklist, projects", "Course sites need your account to enrol", "Approve fees before paying any course"],
  ["Work & Business", "Email & message drafts", "Polite/professional drafts for any situation", "Gmail/Outlook/WhatsApp OAuth to send (backend phase)", "Approve exact text + recipient before sending"],
  ["Work & Business", "Meeting agenda & minutes", "Agenda, notes template, action items with owners/dates", "Calendar if connected", "Approve minutes before sharing"],
  ["Work & Business", "Reports & presentations", "Report/presentation generators with speaker notes", "Your data; workspace to save (Premium)", "Verify numbers before presenting"],
  ["Work & Business", "Social media posts & captions", "Post ideas, captions, hashtags, content calendar", "Social account OAuth to publish", "Approve every post before publishing"],
  ["Work & Business", "Customer support replies", "Reply drafts, FAQ, escalation checklist", "Helpdesk/WhatsApp Business if connected", "Approve refunds/promises before sending"],
  ["Travel", "Flight & hotel deal search", "Search plan, deep links, final-total comparison (Deals Finder)", "Booking sites; live prices verified there", "Approve final total before paying"],
  ["Travel", "Trip itinerary & budget", "Day-by-day plan, budget split, booking checklist", "None to plan", "Confirm bookings with providers"],
  ["Travel", "Visa & document checklist", "Document checklist and timeline (official rules to verify)", "Government portals: OTP/KYC/application is yours", "Verify on official site; agent/lawyer if unsure"],
  ["Travel", "Packing list & travel reminders", "Weather-aware packing list, check-in/document reminders", "Calendar for reminders", "You pack and carry documents"],
  ["Shopping", "Best-deal comparison", "Compare final totals incl. delivery/warranty (Deals Finder)", "Shopping sites; your account to buy", "Approve final total before payment"],
  ["Shopping", "Gift finder", "Gift ideas by person/budget/occasion + message draft", "Shopping sites to buy", "Approve gift + price before ordering"],
  ["Shopping", "Order & delivery tracker", "Order list, expected dates, follow-up message drafts", "Order emails if connected", "Approve messages to sellers"],
  ["Shopping", "Sell my items listing", "Listing title/description/photos checklist, price guidance", "Marketplace account is yours to post", "Approve price/listing; meet buyers safely"],
  ["Communication", "Translation & language help", "Translate, simplify, correct grammar, polite versions", "None", "Native speaker checks important documents"],
  ["Communication", "Summarise long text / chats", "Short summary, decisions, action items", "Text you paste; connected chats need permission", "Check summary before forwarding"],
  ["Communication", "Difficult conversation draft", "Calm, respectful message for family/work/landlord situations", "Messaging app if connected", "You approve and send personally"],
  ["Documents", "Letters & applications", "Leave letter, complaint, application, notice drafts", "None; email/post to send", "Approve text; keep a copy/proof"],
  ["Documents", "Resume & cover letter", "ATS-friendly resume draft, cover letter, interview prep", "Your work history", "Verify every claim is true before applying"],
  ["Documents", "Forms & PDF help", "Explain form fields, fill-in checklist, document summary", "Government/bank forms: identity/OTP steps are yours", "You submit/sign official forms yourself"],
  ["Documents", "Certificates & ID copies organiser", "Document index, expiry reminders, safe-storage checklist", "Workspace (Premium); keep originals safe", "Never share OTPs/full ID numbers in chat"],
  ["Legal & Admin", "Agreement draft (rent/service)", "Plain-language draft outline and clause checklist", "None to draft", "⚠ Lawyer must review before signing — not legal advice"],
  ["Legal & Admin", "Government service checklist", "Steps, documents, fees-to-verify, appointment prep", "Official portal account/OTP/KYC is yours only", "You submit on the official site only"],
  ["Legal & Admin", "Complaint & consumer help", "Complaint draft, evidence list, escalation steps", "Company/consumer portal to submit", "Approve facts before submitting"],
  ["Entertainment", "Movie / music / book recommendations", "Picks by mood, language, family-friendly filters", "Streaming account is yours", "Check age ratings for kids"],
  ["Entertainment", "Weekend & event planner", "Outing plan, budget, booking links/checklist", "Ticket sites for live availability", "Approve ticket total before paying"],
  ["Entertainment", "Games, quizzes & stories", "Family quiz, bedtime story, party games", "None", "Keep content age-appropriate"],
  ["Personal", "Habit & routine builder", "Morning/evening routine, streak tracker, reminders", "Calendar/notifications if connected", "Adjust to your health/work reality"],
  ["Personal", "Journal & gratitude", "Daily prompts, weekly reflection summary", "Workspace (Premium) to save privately", "Private by default — share only if you choose"],
  ["Personal", "Goals & life plan", "Goal breakdown, weekly actions, progress review", "None", "You choose priorities; review monthly"],
  ["Personal", "Decision helper (pros/cons)", "Options table, risks, questions to ask before deciding", "Facts you provide", "Big money/health/legal decisions need expert advice"]
];
let everySelected = null, everyResult = "";
(function initEveryday() {
  const cats = [...new Set(EVERYDAY.map(t => t[0]))];
  cats.forEach(c => {
    const o = document.createElement("option"); o.value = c; o.textContent = c;
    $("everyCategory").appendChild(o);
  });
  function render() {
    const q = $("everySearch").value.trim().toLowerCase();
    const cat = $("everyCategory").value;
    const list = EVERYDAY.map((t, i) => ({ t, i })).filter(({ t }) =>
      (!cat || t[0] === cat) &&
      (!q || (t[0] + " " + t[1] + " " + t[2]).toLowerCase().includes(q)));
    $("everyGrid").innerHTML = list.length ? list.map(({ t, i }) =>
      "<button class=\"catalog-card\" data-every=\"" + i + "\"><strong>" + esc(t[1]) +
      "</strong><span>" + esc(t[0]) + " — " + esc(t[2]) + "</span></button>").join("")
      : "<span class=\"fine\">No task matches — try another word, or ask in Chat and Dark AI will route you.</span>";
    document.querySelectorAll("[data-every]").forEach(b => b.onclick = () => selectEveryday(Number(b.dataset.every)));
  }
  $("everySearch").addEventListener("input", render);
  $("everyCategory").onchange = render;
  render();
})();
function selectEveryday(i) {
  everySelected = EVERYDAY[i];
  $("everyTitle").textContent = "🌍 " + everySelected[0] + " — " + everySelected[1];
  $("everyMeta").textContent = "What Dark AI does: " + everySelected[2] +
    "\nAccess needed: " + everySelected[3] +
    "\nApproval gate: " + everySelected[4] +
    "\nDemo ($10/1 day): preview only. Premium ($100/month): save/download + connected actions when available.";
  $("everyStatus").textContent = "Add your details, then Generate — or Ask AI to do it in Chat.";
  $("studio-everyday").scrollIntoView({ behavior: "smooth", block: "start" });
}
$("everyGenerate").onclick = async () => {
  if (!everySelected) { $("everyStatus").textContent = "Choose an everyday task first."; return; }
  if (!(await studioGate("everyStatus", "everyday"))) return;
  const [cat, title, does, access, approval] = everySelected;
  const details = $("everyDetails").value.trim();
  everyResult = "# " + title + " (" + cat + ")\n\n## What Dark AI does\n" + does +
    "\n\n## Your details\n" + (details || "(add details above for a personalised result)") +
    "\n\n## Workflow\n1. Dark AI prepares the plan/draft/checklist from your details.\n" +
    "2. You review and correct names, dates, amounts and facts.\n" +
    "3. Access needed: " + access + ".\n" +
    "4. Approval gate: " + approval + ".\n" +
    "5. Only after your approval + provider confirmation is anything sent/booked/paid.\n" +
    "6. Save the result + confirmation/reference (Premium) and set a follow-up reminder.\n" +
    "\n## Checklist\n- [ ] Details complete and correct (no passwords/OTPs/full card or bank details)\n" +
    "- [ ] Price/total verified live where money is involved\n" +
    "- [ ] Approval given for the exact send/book/pay action\n" +
    "- [ ] Confirmation/reference received and saved\n" +
    "\n## Honest limits\nPhysical work needs a person/service. OTP/KYC/bank/government identity steps are done by you. " +
    "Health = general wellness, not diagnosis. Legal drafts need a lawyer. Live prices/availability must be verified live.";
  $("everyOutput").textContent = demoPreview(everyResult);
  if (plan() === "paid") $("everyStatus").textContent = "✅ Workflow ready — save it, or Ask AI for the full personalised draft/plan.";
};
$("everyAskAi").onclick = () => {
  if (!everySelected) { $("everyStatus").textContent = "Choose an everyday task first."; return; }
  askAiStudio("Everyday Life Automation — " + everySelected[0] + ": " + everySelected[1] +
    ". Please do this for me: " + everySelected[2] +
    ". My details:\n" + ($("everyDetails").value.trim() || "(ask me for the missing details)") +
    "\nAccess note: " + everySelected[3] + ". Approval gate: " + everySelected[4] +
    ". Prepare everything ready to use, list what needs my approval/confirmation, and never claim " +
    "anything was sent/booked/paid without confirmation. No medical diagnosis or legal advice — flag expert review where needed.", "General");
};
$("everySave").onclick = async () => {
  if (!everyResult) { $("everyStatus").textContent = "Generate the workflow first."; return; }
  await saveStudioFile("everyStatus", "everyday/" + slug(everySelected[1]) + ".md", everyResult);
};
$("everyCopy").onclick = () => copyStudio("everyStatus", everyResult);

/* ----- Chat intent routing to studios + feature-card search ----- */
$("featureSearch").addEventListener("input", () => {
  const q = $("featureSearch").value.trim().toLowerCase();
  document.querySelectorAll(".feature-card").forEach(card => {
    card.style.display = !q || (card.dataset.search + " " + card.textContent).toLowerCase().includes(q) ? "" : "none";
  });
});
function openStudio(target, label, detail) {
  showPanel("studios");
  const el = $(target);
  if (el) setTimeout(() => el.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  addBubble("assistant", "🚀 Opened " + label + " for you" +
    (detail ? " and filled in your request" : "") +
    ". Check the form, then press the big Generate button" +
    (plan() === "demo" ? " (Demo preview only — Premium $100/month saves/downloads)." :
     ". Use 🤖 Ask AI inside the studio for the full model-written result."),
    label);
  return true;
}
function routeIntent(text) {
  if (bypassIntent) { bypassIntent = false; return false; }
  const s = text.toLowerCase();
  if (/price|pricing|cost of dark|refund|paypal|how much.*(demo|premium|dark)/.test(s)) return false;
  const detail = text.trim();
  if (/appointment|book.*(doctor|salon|dentist|table|service)|doctor.*book/.test(s)) {
    $("apptNotes").value = detail; return openStudio("studio-assistant", "Personal Assistant — Appointment booking", true);
  }
  if (/cheapest|best deal|flight|hotel|shopping|buy .*online|compare price/.test(s) &&
      !/itinerary|trip plan|travel plan/.test(s)) {
    if (/hotel/.test(s)) $("dealType").value = "hotel";
    else if (/shop|buy|product|phone|laptop|earbuds|tv\b/.test(s) && !/flight|hotel/.test(s)) $("dealType").value = "shopping";
    else $("dealType").value = "flight";
    $("dealQuery").value = detail; $("dealPrefs").value = detail;
    return openStudio("studio-deals", "Deals Finder — shopping / hotels / flights", true);
  }
  if (/itinerary|trip plan|travel plan|plan.*(trip|holiday|vacation)|honeymoon.*plan/.test(s)) {
    $("travelInterests").value = detail;
    return openStudio("studio-travel", "Travel Planner", true);
  }
  if (/\bexam\b|test me|mock test|quiz me|question paper/.test(s)) {
    $("examSubject").value = detail.replace(/.*(exam|test|quiz)( on| for)?/i, "").trim().slice(0, 60) || detail.slice(0, 60);
    return openStudio("studio-exam", "Exam Center", true);
  }
  if (/presentation|slides|ppt|pitch deck/.test(s)) {
    $("presTopic").value = detail.slice(0, 90); $("presPoints").value = detail;
    return openStudio("studio-presentation", "Presentation Generator", true);
  }
  if (/image|photo edit|picture|logo|poster|draw |generate.*art/.test(s)) {
    $("imgPrompt").value = detail;
    return openStudio("studio-image", "Image Studio", true);
  }
  if (/video|reel|youtube|storyboard|captions|srt|ffmpeg/.test(s)) {
    $("vidTopic").value = detail.slice(0, 90); $("vidPoints").value = detail;
    return openStudio("studio-video", "Video Studio", true);
  }
  if (/integrat|connect.*(slack|github|google|whatsapp|telegram|discord|n8n|zapier|crm|paypal|razorpay)|webhook|api connect/.test(s)) {
    $("intNotes").value = detail;
    return openStudio("studio-integrations", "Integrations Hub", true);
  }
  if (/\breport\b|qa report|status report/.test(s)) {
    $("reportTitle").value = detail.slice(0, 90); $("reportPoints").value = detail;
    return openStudio("studio-report", "Report Generator", true);
  }
  if (/\bcode\b|python|java|javascript|typescript|selenium|katalon|groovy|flutter|kotlin|swift|rust|golang|\bc\+\+\b|debug|convert.*code/.test(s)) {
    const langMap = [["python", "python"], ["selenium", "selenium"], ["katalon", "groovy"], ["groovy", "groovy"],
      ["javascript", "javascript"], ["typescript", "typescript"], ["flutter", "dart"], ["dart", "dart"],
      ["kotlin", "kotlin"], ["swift", "swift"], ["rust", "rust"], ["golang", "go"], ["c++", "cpp"],
      ["c#", "csharp"], ["php", "php"], ["ruby", "ruby"], ["sql", "sql"], ["solidity", "solidity"], ["java", "java"]];
    for (const [word, val] of langMap) if (s.includes(word)) { $("codeLang").value = val; break; }
    if (/debug|fix/.test(s)) $("codeAction").value = "debug";
    else if (/explain/.test(s)) $("codeAction").value = "explain";
    else if (/convert/.test(s)) $("codeAction").value = "convert";
    else if (/\btest/.test(s)) $("codeAction").value = "test";
    $("codePrompt").value = detail;
    return openStudio("studio-code", "Code Studio", true);
  }
  if (/grocery|groceries|bill|budget|invoice|resume|cv\b|cover letter|translate|habit|journal|gift|meal plan|medicine reminder|homework|study plan|letter|application|agreement|recommend.*(movie|song|book)|weekend plan|tax checklist|emi|expense/.test(s)) {
    $("everySearch").value = detail.split(/\s+/).slice(0, 3).join(" ");
    $("everySearch").dispatchEvent(new Event("input"));
    $("everyDetails").value = detail;
    return openStudio("studio-everyday", "Everyday Life Automation", true);
  }
  if (/remind|to-?do|plan my day|draft.*(email|message)|email.*draft|calendar|schedule/.test(s)) {
    $("asstTasks").value = detail; $("draftPoints").value = detail;
    return openStudio("studio-assistant", "Personal Assistant", true);
  }
  return false;
}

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
