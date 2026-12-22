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
function applyState(s) {
  state = s;
  const paid = s.plan === "paid";
  $("planBadge").textContent = paid ? "💎 Paid $100/month" + (s.previewPaid ? " (preview)" : "") : "Free demo";
  $("planBadge").className = "badge" + (paid ? " paid" : " free");
  $("demoInfo").textContent = paid ? "Paid active. Offline local model + cloud + tools unlocked."
    : "Free: " + s.demoLeft + "/" + s.demoLimit + " demo chats left today. Paid $100/month unlocks the full AI.";
  $("aiStatus").textContent = !paid ? "Offline demo brain (Free)"
    : s.settings.routing === "cloud-first" ? "Cloud BYOK / Dark AI backend → offline fallback"
    : "Local model ready check in Settings · offline-first";
  $("workspacePath").textContent = s.workspacePath || "No folder chosen";
  $("memoryList").textContent = s.memory.length ? s.memory.map((m, i) => (i + 1) + ". " + m).join("\n") : "No memory notes yet.";
  for (const k of ["backendUrl", "byokBaseUrl", "model", "ollamaUrl", "ollamaModel", "localLlmUrl", "localLlmModel", "routing"]) {
    if ($(k)) $(k).value = s.settings[k] || "";
  }
  $("secretInfo").textContent =
    (s.hasByokKey ? "BYOK key saved. " : "No BYOK key saved. ") +
    (s.hasBackendToken ? "Backend token saved. " : "") +
    (s.secretsEncrypted ? "Secrets encrypted by your OS keychain." : "⚠ OS encryption unavailable on this machine — saved keys are stored locally unencrypted.");
}

/* ---------- offline demo brain (free, rule-based, labelled) ---------- */
function demoBrain(q) {
  const s = q.toLowerCase();
  if (/price|pricing|cost|paid|free/.test(s))
    return "Free = very limited demo: 5 offline chats/day, previews only. Paid = $100/month premium: offline local-model AI (Ollama/LM Studio), cloud AI, desktop tools, workspace files, website/n8n/mobile/QA generation, MCP server bundle, memory and voice. Request access: gsavla6@gmail.com";
  if (/selenium/.test(s))
    return "Java Selenium sketch:\nWebDriverWait wait = new WebDriverWait(driver, Duration.ofSeconds(10));\nwait.until(ExpectedConditions.elementToBeClickable(By.id(\"login\"))).click();\nUse explicit waits, page objects, TestNG assertions — no Thread.sleep. Paid Developer mode writes full tests.";
  if (/katalon|xray|jira/.test(s))
    return "Katalon (Groovy) + Xray: create Test Execution via API, then map Tests under it with your Jira email + API token. Paid mode generates the full script for your project keys.";
  if (/website|shop|business/.test(s))
    return "I can generate a single-file website for your shop. Free shows a watermarked preview in the web demo; Paid desktop saves the real HTML into your workspace (Tools → Generate → Website HTML).";
  if (/n8n|agent|automation/.test(s))
    return "Agent plan: Trigger → AI step (local model via Ollama or cloud) → action → destination, with error handling. Paid exports importable n8n JSON (Tools → n8n agent JSON). The Dark AI MCP server also exposes these tools to Claude/Cursor offline.";
  if (/qa|test|report/.test(s))
    return "QA checklist: smoke, login, forms, payments, mobile layout, performance, accessibility, error states. Paid generates a scored Markdown report into your workspace.";
  if (/dubai|job|career|resume|cv/.test(s))
    return "Dubai job plan: 1) Target QA/AI roles 2) Tailor CV with Selenium/Katalon/AI projects incl. Dark AI 3) Apply daily on Bayt/GulfTalent/LinkedIn 4) Track replies 5) Interview prep. Paid Career mode builds the full tracker + cover letters.";
  if (/mcp|offline|ollama|local model/.test(s))
    return "Dark AI works offline with a local model: install Ollama, run `ollama pull llama3.1`, then Settings → Offline AI → Test connection. The darkai-mcp server exe exposes Dark AI tools to Claude Desktop/Cursor using that same local model. Paid unlocks local-model chat in this app.";
  if (/remember/.test(s)) return "Use Tools → Memory to save notes (Free: 1 note, Paid: full memory). Paid AI uses your memory in every chat.";
  const calc = q.match(/^[\d\s+\-*/().%]+$/);
  if (calc && /\d/.test(q) && /[+\-*/]/.test(q)) {
    try { return "Answer: " + Function('"use strict";return(' + q.replace(/[^0-9+\-*/().%\s]/g, "") + ")")(); } catch {}
  }
  return "Offline demo brain here — I can help with pricing, Selenium/Katalon, websites, n8n agents, QA, jobs, MCP/offline setup and simple maths. For proper AI answers, activate Paid ($100/month): then I answer with your offline local model first, or cloud AI. (Free demo, rule-based — not the full model.)";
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

async function send() {
  const text = $("input").value.trim(); if (!text) return;
  $("input").value = "";
  addBubble("user", text);
  const paid = state && state.plan === "paid";
  const wantDemo = $("brain").value === "demo" || !paid || (state.settings.routing === "demo-only");
  if (wantDemo) {
    if (!paid) {
      const r = await api.useDemo();
      if (!r.ok) { addBubble("assistant", "🔒 " + r.error, "Free demo limit"); applyState(await api.getState()); return; }
    }
    const reply = demoBrain(text); lastReply = reply;
    addBubble("assistant", reply, "Offline demo brain (rule-based)");
    applyState(await api.getState()); return;
  }
  // Paid live AI via main process (offline local first by default).
  const mode = $("mode").value;
  const system = "You are DARK AI, a premium AI agent by Gaurav Savla. Mode: " + mode +
    ". Be direct, practical and complete. You can generate websites, n8n agents, mobile apps, QA reports, code and plans." +
    (state.memory.length ? "\nUser memory notes:\n- " + state.memory.join("\n- ") : "") +
    (attachedText ? "\nAttached file (" + attachedName + "):\n" + attachedText.slice(0, 30000) : "");
  const history = currentChat().messages.slice(-20).map(m => ({ role: m.role, content: m.content }));
  streamText = ""; streamBubble = addBubble("assistant", "⏳ Dark AI is thinking…", null, false);
  const r = await api.sendChat({ streamId: "s1", messages: [{ role: "system", content: system }].concat(history) });
  streamBubble.remove(); streamBubble = null;
  if (r.ok) { lastReply = r.text; addBubble("assistant", r.text, r.source || "Dark AI"); }
  else addBubble("assistant", "⚠ " + r.error + "\n\nTip: Settings → Offline AI → Test Ollama connection, or add a cloud key. Demo brain is still available in the AI source selector.", "No AI source answered");
}

/* ---------- wiring ---------- */
document.querySelectorAll(".nav").forEach(b => b.onclick = () => {
  document.querySelectorAll(".nav").forEach(x => x.classList.remove("active"));
  document.querySelectorAll(".panel").forEach(x => x.classList.remove("active"));
  b.classList.add("active"); $("panel-" + b.dataset.panel).classList.add("active");
});
$("send").onclick = send;
$("input").addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } });
$("newChat").onclick = () => { currentId = null; currentChat(); renderChatList(); renderMessages(); };
document.querySelectorAll("#chips button").forEach(b => b.onclick = () => { $("input").value = b.textContent; send(); });
$("fileInput").onchange = async (e) => {
  const f = e.target.files[0]; if (!f) return;
  if (state.plan !== "paid") { $("attachInfo").textContent = "🔒 File attach is Paid ($100/month)."; return; }
  if (f.size > 512 * 1024) { $("attachInfo").textContent = "File too large (max 512 KB text)."; return; }
  attachedText = await f.text(); attachedName = f.name;
  $("attachInfo").textContent = "Attached: " + f.name + " (" + attachedText.split(/\s+/).length + " words) — sent with your next Paid message, never uploaded by the demo.";
};
$("voiceBtn").onclick = () => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { addBubble("assistant", "Voice input is not available in this build/browser engine. You can still type — and 🔊 Speak reads replies aloud.", "Voice"); return; }
  const rec = new SR(); rec.lang = "en-IN";
  rec.onresult = (e) => { $("input").value = e.results[0][0].transcript; };
  rec.start();
};
$("speakLast").onclick = () => {
  if (!lastReply) return;
  const u = new SpeechSynthesisUtterance(lastReply.slice(0, 600)); speechSynthesis.speak(u);
};
$("exportChat").onclick = async () => {
  const md = "# Dark AI chat\n\n" + currentChat().messages.map(m => "**" + m.role + ":** " + m.content).join("\n\n");
  const r = await api.saveExport("dark-ai-chat.md", md);
  addBubble("assistant", r.ok ? "Saved: " + r.path : "🔒 " + r.error, "Export");
};
$("chooseWorkspace").onclick = async () => { const r = await api.chooseWorkspace(); if (r.state) applyState(r.state); $("toolStatus").textContent = r.ok ? "Workspace set." : r.error; };
$("listWorkspace").onclick = async () => {
  const r = await api.listWorkspace();
  $("workspaceList").textContent = r.ok ? r.entries.map(e => (e.dir ? "📁 " : "📄 ") + e.name).join("\n") : r.error;
};
document.querySelectorAll(".gen").forEach(b => b.onclick = async () => {
  const g = genContent(b.dataset.kind, $("genName").value.trim());
  const r = await api.writeWorkspaceFile(g.file, g.text);
  $("toolStatus").textContent = r.ok ? "✅ Saved: " + r.path : "🔒 " + r.error;
});
document.querySelectorAll(".cmd").forEach(b => b.onclick = async () => {
  $("cmdOutput").textContent = "Running (approval dialog)…";
  const r = await api.runCommand(b.dataset.cmd);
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
      env: { DARKAI_OLLAMA_URL: "http://127.0.0.1:11434", DARKAI_OLLAMA_MODEL: "llama3.1" }
    }
  }
}, null, 2);
$("mcpConfig").textContent = MCP_CONFIG;
$("copyMcp").onclick = async () => { await api.copyText(MCP_CONFIG); $("mcpStatus").textContent = "Copied. Paste into Claude Desktop / Cursor MCP settings, fix the exe path, restart that app."; };

$("saveSettings").onclick = async () => {
  const r = await api.saveSettings({
    backendUrl: $("backendUrl").value, backendToken: $("backendToken").value,
    byokBaseUrl: $("byokBaseUrl").value, byokKey: $("byokKey").value, model: $("model").value,
    ollamaUrl: $("ollamaUrl").value, ollamaModel: $("ollamaModel").value,
    localLlmUrl: $("localLlmUrl").value, localLlmModel: $("localLlmModel").value,
    routing: $("routing").value
  });
  $("byokKey").value = ""; $("backendToken").value = "";
  if (r.state) applyState(r.state);
  $("settingsStatus").textContent = "Saved.";
};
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
$("deactivate").onclick = async () => { const r = await api.deactivateLicense(); if (r.state) applyState(r.state); $("licenseStatus").textContent = "Back to Free demo."; };
$("requestAccess").onclick = () => api.openExternal(
  "mailto:gsavla6@gmail.com?subject=" + encodeURIComponent("DARK AI Access Request") +
  "&body=" + encodeURIComponent("Name:\nUse case:\nTier: Paid $100/month\n"));

(async () => {
  applyState(await api.getState());
  currentChat(); renderChatList(); renderMessages();
  if (!currentChat().messages.length)
    addBubble("assistant", "⬛ DARK AI desktop ready.\nFree: 5 offline demo chats/day. Paid ($100/month): offline local-model AI + cloud AI + desktop tools + MCP bundle.\nFirst-run offline setup: install Ollama → `ollama pull llama3.1` → Settings → Test Ollama connection.", "DARK AI");
})();
