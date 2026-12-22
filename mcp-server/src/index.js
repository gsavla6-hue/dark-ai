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
const fs = require("fs");
const os = require("os");
const path = require("path");

const VERSION = "1.0.0";
const SERVER_INFO = { name: "darkai-mcp", version: VERSION };
const SUPPORTED_PROTOCOLS = ["2025-06-18", "2025-03-26", "2024-11-05"];
const FREE_DAILY_TOOL_LIMIT = 10;
const PRICE_TEXT = "DARK AI Paid is $100/month (premium, approval-based). " +
  "Free is a very limited demo: " + FREE_DAILY_TOOL_LIMIT + " MCP tool calls/day, offline demo brain. " +
  "Request access: gsavla6@gmail.com (subject: DARK AI Access Request).";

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

/* ---------------- license / plan ---------------- */
let licenseCheckedAt = 0;
async function checkLicense(force) {
  if (!CONFIG.licenseServerUrl || !CONFIG.licenseKey) {
    return { plan: "free", source: "no-license-configured",
      note: "Demo mode: set DARKAI_LICENSE_SERVER_URL and DARKAI_LICENSE_KEY (from your DARK AI Paid $100/month subscription) in the MCP client config to unlock Paid." };
  }
  const now = Date.now();
  const cache = state.licenseCache;
  if (!force && cache && cache.valid && cache.checkedAt && now - cache.checkedAt < 24 * 3600 * 1000 &&
      (!cache.expiresAt || Date.parse(cache.expiresAt) > now)) {
    return { plan: "paid", source: "license-cache", expiresAt: cache.expiresAt || null };
  }
  if (!force && now - licenseCheckedAt < 60000 && cache) {
    return cache.valid ? { plan: "paid", source: "license-cache", expiresAt: cache.expiresAt || null }
                       : { plan: "free", source: "license-invalid" };
  }
  licenseCheckedAt = now;
  try {
    const res = await fetchWithTimeout(CONFIG.licenseServerUrl + "/license/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ licenseKey: CONFIG.licenseKey, product: "darkai-mcp", version: VERSION })
    }, 5000);
    const data = await res.json().catch(() => ({}));
    const valid = res.ok && data && (data.valid === true || data.plan === "paid");
    state.licenseCache = { valid: !!valid, checkedAt: now, expiresAt: data.expiresAt || null };
    saveState();
    return valid ? { plan: "paid", source: "license-server", expiresAt: data.expiresAt || null }
                 : { plan: "free", source: "license-invalid", note: "License server did not validate this key." };
  } catch (e) {
    if (cache && cache.valid && (!cache.expiresAt || Date.parse(cache.expiresAt) > now)) {
      return { plan: "paid", source: "license-cache-offline", expiresAt: cache.expiresAt || null,
        note: "License server unreachable; using cached validation." };
    }
    return { plan: "free", source: "license-unreachable", note: "License server unreachable: " + e.message };
  }
}
async function planInfo() {
  const lic = await checkLicense(false);
  const used = state.usage.toolCalls;
  return {
    plan: lic.plan, license: lic,
    freeDailyLimit: FREE_DAILY_TOOL_LIMIT,
    toolCallsToday: used,
    remainingToday: lic.plan === "paid" ? "unlimited" : Math.max(0, FREE_DAILY_TOOL_LIMIT - used)
  };
}
async function enforceFreeLimit(toolName) {
  if (toolName === "darkai_status") return null;
  const lic = await checkLicense(false);
  if (lic.plan === "paid") return null;
  if (state.usage.toolCalls >= FREE_DAILY_TOOL_LIMIT) {
    return "Free demo limit reached (" + FREE_DAILY_TOOL_LIMIT + " MCP tool calls/day). " + PRICE_TEXT +
      " The limit resets tomorrow (UTC).";
  }
  state.usage.toolCalls += 1;
  saveState();
  return null;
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
  career: "You are DARK AI Career coach. Focus on roles, CV, applications and interview preparation."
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
async function chatWithLocalModel(message, mode) {
  const messages = [
    { role: "system", content: systemPrompt(mode) },
    { role: "user", content: message }
  ];
  const errors = [];
  if (CONFIG.localLlmUrl) {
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
  if (/price|pricing|cost|paid|free|100/.test(q)) return label + PRICE_TEXT;
  if (/selenium/.test(q)) return label + codeSnippet("selenium");
  if (/katalon|xray|jira/.test(q)) return label + codeSnippet("katalon-xray");
  if (/website|landing page|shop site/.test(q)) {
    return label + "Use the darkai_build_website tool with your business name, type and tagline — " +
      "it generates a complete single-file HTML website you can preview and publish.";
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

/* ---------------- MCP tools ---------------- */
const TOOLS = [
  { name: "darkai_chat", description: "Chat with DARK AI offline: local model (Ollama/LM Studio/llama.cpp) if running, otherwise labelled offline demo brain.",
    inputSchema: { type: "object", properties: {
      message: { type: "string", description: "User message" },
      mode: { type: "string", enum: ["general", "developer", "qa", "business", "career"], default: "general" }
    }, required: ["message"] } },
  { name: "darkai_status", description: "DARK AI MCP status: version, local model runtime detected, plan and free limits remaining.",
    inputSchema: { type: "object", properties: {} } },
  { name: "darkai_plan", description: "Create a checklist plan (Markdown) for a goal.",
    inputSchema: { type: "object", properties: { goal: { type: "string" } }, required: ["goal"] } },
  { name: "darkai_build_website", description: "Generate a complete single-file HTML website. Optionally writes it inside DARKAI_WORKSPACE when outputPath is given and writing is enabled.",
    inputSchema: { type: "object", properties: {
      name: { type: "string" }, type: { type: "string" }, tagline: { type: "string" },
      theme: { type: "string", enum: ["dark", "light"], default: "dark" },
      outputPath: { type: "string", description: "Optional path inside DARKAI_WORKSPACE, e.g. site/index.html" }
    }, required: ["name"] } },
  { name: "darkai_create_n8n_agent", description: "Generate a valid importable n8n workflow JSON for an automation agent.",
    inputSchema: { type: "object", properties: {
      name: { type: "string" }, trigger: { type: "string", enum: ["webhook", "schedule"], default: "webhook" },
      action: { type: "string" }, destination: { type: "string" },
      outputPath: { type: "string" }
    }, required: ["name"] } },
  { name: "darkai_mobile_starter", description: "Generate React Native or Flutter starter code plus checklist.",
    inputSchema: { type: "object", properties: {
      appName: { type: "string" }, platform: { type: "string", enum: ["react-native", "flutter"], default: "react-native" },
      feature: { type: "string" }, outputPath: { type: "string" }
    }, required: ["appName"] } },
  { name: "darkai_qa_report", description: "Generate a Markdown QA/stability report from check results.",
    inputSchema: { type: "object", properties: {
      url: { type: "string" },
      checks: { type: "array", items: { type: "object", properties: {
        name: { type: "string" }, pass: { type: "boolean" }, note: { type: "string" }
      }, required: ["name", "pass"] } },
      outputPath: { type: "string" }
    }, required: ["url"] } },
  { name: "darkai_code_snippet", description: "Get a code snippet: selenium, katalon-xray, or api-test.",
    inputSchema: { type: "object", properties: {
      topic: { type: "string", enum: ["selenium", "katalon-xray", "api-test"], default: "selenium" }
    } } },
  { name: "darkai_remember", description: "Save a local memory note (stored only on this machine).",
    inputSchema: { type: "object", properties: { note: { type: "string" } }, required: ["note"] } },
  { name: "darkai_recall", description: "Read back local memory notes, optionally filtered by a query word.",
    inputSchema: { type: "object", properties: { query: { type: "string" } } } },
  { name: "darkai_calculate", description: "Safely evaluate an arithmetic expression (no eval). Supports + - * / % ^ parentheses sqrt/abs/floor/ceil/round pi e.",
    inputSchema: { type: "object", properties: { expression: { type: "string" } }, required: ["expression"] } },
  { name: "darkai_read_file", description: "Read a text file inside DARKAI_WORKSPACE only (max 512 KB).",
    inputSchema: { type: "object", properties: { path: { type: "string" } }, required: ["path"] } },
  { name: "darkai_write_file", description: "Write a text file inside DARKAI_WORKSPACE only. Requires DARKAI_ALLOW_WRITE=1.",
    inputSchema: { type: "object", properties: {
      path: { type: "string" }, content: { type: "string" }
    }, required: ["path", "content"] } }
];

function textResult(text, isError) {
  return { content: [{ type: "text", text: String(text) }], isError: !!isError };
}
async function statusObject() {
  const plan = await planInfo();
  const ollama = await probeOllama();
  const localLlm = await probeLocalLlm();
  return {
    server: SERVER_INFO, transport: "stdio",
    plan: plan.plan, licenseSource: plan.license.source,
    licenseNote: plan.license.note || null,
    freeDailyLimit: plan.freeDailyLimit, toolCallsToday: plan.toolCallsToday,
    remainingToday: plan.remainingToday,
    pricing: PRICE_TEXT,
    offlineModel: {
      ollama: ollama, localLlm: localLlm,
      activeBrain: localLlm.running ? "local-llm:" + CONFIG.localLlmModel
        : ollama.running ? "ollama:" + CONFIG.ollamaModel : "offline-demo-brain"
    },
    workspace: CONFIG.workspace || null, allowWrite: CONFIG.allowWrite,
    stateDir: CONFIG.stateDir, memories: state.memories.length,
    localOnlyEndpoints: isLocalUrl(CONFIG.ollamaUrl) && (!CONFIG.localLlmUrl || isLocalUrl(CONFIG.localLlmUrl))
  };
}
async function callTool(name, args) {
  args = args || {};
  const limited = await enforceFreeLimit(name);
  if (limited) return textResult(limited, true);
  switch (name) {
    case "darkai_status":
      return textResult(JSON.stringify(await statusObject(), null, 2));
    case "darkai_chat": {
      if (!args.message) return textResult("message is required", true);
      state.usage.chats += 1; saveState();
      const r = await chatWithLocalModel(String(args.message), args.mode || "general");
      if (r.text) return textResult(r.text + "\n\n— via " + r.source + " (offline, on this machine)");
      return textResult(offlineBrain(String(args.message), args.mode || "general") +
        "\n(Local model not reachable: " + (r.errors || []).join("; ") + ")");
    }
    case "darkai_plan":
      if (!args.goal) return textResult("goal is required", true);
      return textResult(buildPlan(args.goal));
    case "darkai_build_website": {
      const html = buildWebsite(args);
      if (args.outputPath) {
        const written = writeWorkspaceFile(args.outputPath, html);
        return textResult("Website written to " + written + "\n\n" + html);
      }
      return textResult(html);
    }
    case "darkai_create_n8n_agent": {
      const json = buildN8n(args);
      if (args.outputPath) {
        const written = writeWorkspaceFile(args.outputPath, json);
        return textResult("n8n workflow written to " + written + "\n\n" + json);
      }
      return textResult(json);
    }
    case "darkai_mobile_starter": {
      const code = buildMobileStarter(args);
      if (args.outputPath) {
        const written = writeWorkspaceFile(args.outputPath, code);
        return textResult("Mobile starter written to " + written + "\n\n" + code);
      }
      return textResult(code);
    }
    case "darkai_qa_report": {
      const report = buildQaReport(args);
      if (args.outputPath) {
        const written = writeWorkspaceFile(args.outputPath, report);
        return textResult("QA report written to " + written + "\n\n" + report);
      }
      return textResult(report);
    }
    case "darkai_code_snippet":
      return textResult(codeSnippet(args.topic || "selenium"));
    case "darkai_remember": {
      if (!args.note) return textResult("note is required", true);
      const lic = await checkLicense(false);
      if (lic.plan !== "paid" && state.memories.length >= 5) {
        return textResult("Free demo memory limit reached (5 notes). " + PRICE_TEXT, true);
      }
      state.memories.push({ text: String(args.note).slice(0, 1000), at: new Date().toISOString() });
      saveState();
      return textResult("Remembered locally (" + state.memories.length + " notes).");
    }
    case "darkai_recall": {
      const q = String(args.query || "").toLowerCase();
      const notes = state.memories.filter((m) => !q || m.text.toLowerCase().indexOf(q) >= 0);
      if (!notes.length) return textResult("No local memory notes" + (q ? " matching \"" + q + "\"" : "") + ".");
      return textResult(notes.map((m, idx) => (idx + 1) + ". " + m.text + " (" + m.at + ")").join("\n"));
    }
    case "darkai_calculate": {
      const value = calculate(args.expression);
      return textResult(String(args.expression) + " = " + value);
    }
    case "darkai_read_file":
      return textResult(readWorkspaceFile(args.path));
    case "darkai_write_file": {
      const written = writeWorkspaceFile(args.path, args.content);
      return textResult("Written: " + written);
    }
    default:
      return null; // unknown tool -> JSON-RPC error by caller
  }
}

/* ---------------- prompts & resources ---------------- */
const PROMPTS = [
  { name: "darkai_developer", description: "Developer Mind: root cause, minimal fix, code, regression test.",
    arguments: [{ name: "problem", description: "Bug or coding task", required: true }] },
  { name: "darkai_qa_tester", description: "QA Tester: test cases, automation plan, stability checks.",
    arguments: [{ name: "feature", description: "Feature or URL to test", required: true }] },
  { name: "darkai_business", description: "Business advisor: customers, pricing, costs, next actions.",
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
    description: "Free demo vs Paid $100/month" },
  { uri: "darkai://status", name: "DARK AI status", mimeType: "application/json",
    description: "Plan, limits, local model runtime" },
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
