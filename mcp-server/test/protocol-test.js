"use strict";
/* Protocol test: spawn the MCP server over stdio and exercise it.
 * Uses a temp state dir + workspace, short probe timeout, no local model
 * (points Ollama at a dead localhost port to force offline fallback). */
const { spawn } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const serverPath = path.join(__dirname, "..", "src", "index.js");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "darkai-mcp-test-"));
const workspace = path.join(tmp, "workspace");
fs.mkdirSync(workspace, { recursive: true });
fs.writeFileSync(path.join(workspace, "hello.txt"), "hello darkai\n");

const child = spawn(process.execPath, [serverPath], {
  env: Object.assign({}, process.env, {
    DARKAI_STATE_DIR: path.join(tmp, "state"),
    DARKAI_WORKSPACE: workspace,
    DARKAI_ALLOW_WRITE: "1",
    DARKAI_OLLAMA_URL: "http://127.0.0.1:9",
    DARKAI_PROBE_TIMEOUT_MS: "400",
    DARKAI_TIMEOUT_MS: "3000"
  }),
  stdio: ["pipe", "pipe", "pipe"]
});
let stderr = "";
child.stderr.on("data", (d) => { stderr += d; });

let buffer = "";
const pending = new Map();
let nextId = 1;
child.stdout.on("data", (d) => {
  buffer += d.toString("utf8");
  let nl;
  while ((nl = buffer.indexOf("\n")) >= 0) {
    const line = buffer.slice(0, nl).trim();
    buffer = buffer.slice(nl + 1);
    if (!line) continue;
    const msg = JSON.parse(line);
    if (msg.id !== undefined && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    }
  }
});
function rpc(method, params) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout: " + method)), 15000);
    pending.set(id, (msg) => { clearTimeout(timer); resolve(msg); });
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  });
}
function notify(method, params) {
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method, params }) + "\n");
}
let passed = 0, failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log("PASS", name); }
  else { failed++; console.log("FAIL", name, extra ? String(extra).slice(0, 500) : ""); }
}
function toolText(res) {
  return res && res.result && res.result.content && res.result.content[0] &&
    res.result.content[0].text || "";
}
(async () => {
  try {
    const init = await rpc("initialize", {
      protocolVersion: "2025-03-26", capabilities: {},
      clientInfo: { name: "protocol-test", version: "1.0.0" }
    });
    check("initialize protocol", init.result && init.result.protocolVersion === "2025-03-26", JSON.stringify(init));
    check("initialize serverInfo", init.result.serverInfo.name === "darkai-mcp");
    check("initialize capabilities", !!(init.result.capabilities.tools && init.result.capabilities.prompts && init.result.capabilities.resources));
    notify("notifications/initialized", {});

    const ping = await rpc("ping", {});
    check("ping", !!ping.result);

    const tools = await rpc("tools/list", {});
    const names = (tools.result.tools || []).map((t) => t.name);
    check("tools/list count", names.length === 13, names.join(","));
    check("tools/list has chat/status/n8n/calculate",
      ["darkai_chat", "darkai_status", "darkai_create_n8n_agent", "darkai_calculate"]
        .every((n) => names.indexOf(n) >= 0));
    check("tools have inputSchema", tools.result.tools.every((t) => t.inputSchema && t.inputSchema.type === "object"));

    const status = await rpc("tools/call", { name: "darkai_status", arguments: {} });
    const statusObj = JSON.parse(toolText(status));
    check("status plan free", statusObj.plan === "free", toolText(status));
    check("status offline brain", statusObj.offlineModel.activeBrain === "offline-demo-brain");
    check("status pricing $100", /100\/month/.test(statusObj.pricing));

    const chat = await rpc("tools/call", { name: "darkai_chat", arguments: { message: "hello" } });
    check("chat offline fallback labelled", /offline demo brain/i.test(toolText(chat)), toolText(chat));

    const n8n = await rpc("tools/call", { name: "darkai_create_n8n_agent",
      arguments: { name: "Lead Agent", trigger: "webhook", action: "score lead", destination: "CRM" } });
    const wf = JSON.parse(toolText(n8n));
    check("n8n JSON parses, 3 nodes", Array.isArray(wf.nodes) && wf.nodes.length === 3, toolText(n8n));
    check("n8n connections present", !!wf.connections.Webhook);

    const calc = await rpc("tools/call", { name: "darkai_calculate", arguments: { expression: "(2+3)*4^2 - sqrt(81)" } });
    check("calculate", /= 71$/.test(toolText(calc).trim()), toolText(calc));
    const calcBad = await rpc("tools/call", { name: "darkai_calculate", arguments: { expression: "process.exit(1)" } });
    check("calculate rejects code", calcBad.result.isError === true, toolText(calcBad));

    const site = await rpc("tools/call", { name: "darkai_build_website",
      arguments: { name: "Test <Shop>", type: "store", tagline: "Best & fresh", outputPath: "site/index.html" } });
    check("website HTML + escaped", /<!DOCTYPE html>/.test(toolText(site)) && /Test &lt;Shop&gt;/.test(toolText(site)));
    check("website file written in workspace", fs.existsSync(path.join(workspace, "site", "index.html")));

    const read = await rpc("tools/call", { name: "darkai_read_file", arguments: { path: "hello.txt" } });
    check("read_file workspace", /hello darkai/.test(toolText(read)));
    const escape = await rpc("tools/call", { name: "darkai_read_file", arguments: { path: "../state/state.json" } });
    check("read_file traversal blocked", escape.result.isError === true, toolText(escape));

    const remember = await rpc("tools/call", { name: "darkai_remember", arguments: { note: "Gaurav sells DARK AI at $100/month" } });
    check("remember", /Remembered/.test(toolText(remember)));
    const recall = await rpc("tools/call", { name: "darkai_recall", arguments: { query: "100" } });
    check("recall", /100\/month/.test(toolText(recall)));

    const prompts = await rpc("prompts/list", {});
    check("prompts/list", (prompts.result.prompts || []).length === 3);
    const prompt = await rpc("prompts/get", { name: "darkai_developer", arguments: { problem: "NPE in login" } });
    check("prompts/get", /NPE in login/.test(JSON.stringify(prompt.result)));

    const resources = await rpc("resources/list", {});
    check("resources/list", (resources.result.resources || []).length === 3);
    const pricing = await rpc("resources/read", { uri: "darkai://pricing" });
    check("resources/read pricing", /100\/month/.test(JSON.stringify(pricing.result)));

    const unknownMethod = await rpc("no/such", {});
    check("unknown method -32601", unknownMethod.error && unknownMethod.error.code === -32601, JSON.stringify(unknownMethod));
    const unknownTool = await rpc("tools/call", { name: "nope", arguments: {} });
    check("unknown tool error", !!unknownTool.error, JSON.stringify(unknownTool));

    // Malformed JSON line should get a parse error, server stays alive.
    const parseReply = new Promise((resolve) => {
      const onData = (d) => {
        if (d.toString().indexOf("-32700") >= 0) { child.stdout.off("data", onData); resolve(true); }
      };
      child.stdout.on("data", onData);
      setTimeout(() => resolve(false), 3000);
    });
    child.stdin.write("{not json\n");
    check("malformed JSON parse error", await parseReply);
    const ping2 = await rpc("ping", {});
    check("server alive after malformed input", !!ping2.result);
  } catch (e) {
    failed++;
    console.log("FAIL exception", e.stack);
  } finally {
    child.stdin.end();
    setTimeout(() => { try { child.kill(); } catch (e) {} }, 500);
    console.log("\n" + passed + " passed, " + failed + " failed");
    if (stderr) console.log("--- server stderr (first 500 chars) ---\n" + stderr.slice(0, 500));
    process.exit(failed ? 1 : 0);
  }
})();
