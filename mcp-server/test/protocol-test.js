"use strict";
/* Protocol test: spawn the MCP server over stdio in several entitlement
 * scenarios. Entitlement comes from a local test-only license-server stub
 * (random generated keys mapped to demo/paid/expired responses). There is
 * no production unlock code anywhere in this file or the server.
 * Pricing under test: Demo $10 one-time / 1 day only / 50 calls / NO REFUND;
 * Full Paid $100/month. Everything is paid; locked without entitlement. */
const { spawn } = require("child_process");
const crypto = require("crypto");
const fs = require("fs");
const http = require("http");
const os = require("os");
const path = require("path");

const serverPath = path.join(__dirname, "..", "src", "index.js");
let passed = 0, failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log("PASS", name); }
  else { failed++; console.log("FAIL", name, extra ? String(extra).slice(0, 600) : ""); }
}
function toolText(res) {
  return (res && res.result && res.result.content && res.result.content[0] &&
    res.result.content[0].text) || "";
}
function isErr(res) { return !!(res && res.result && res.result.isError); }

/* ---------- test-only license server stub ---------- */
const HOUR = 3600 * 1000;
const now = Date.now();
const demoExpiresAt = new Date(now + 12 * HOUR).toISOString(); // within 24h
const keys = {
  demo: "test-" + crypto.randomUUID(),
  demoLong: "test-" + crypto.randomUUID(),
  demoExpired: "test-" + crypto.randomUUID(),
  paid: "test-" + crypto.randomUUID()
};
const entitlements = new Map([
  [keys.demo, { plan: "demo", expiresAt: demoExpiresAt }],
  // Server wrongly granting an over-long Demo: client must cap Demo at 24h from first seen.
  [keys.demoLong, { plan: "demo", expiresAt: new Date(now + 7 * 24 * HOUR).toISOString() }],
  [keys.demoExpired, { plan: "demo", expiresAt: new Date(now - HOUR).toISOString() }],
  [keys.paid, { plan: "paid", expiresAt: new Date(now + 30 * 24 * HOUR).toISOString() }]
]);
const stub = http.createServer((req, res) => {
  let body = "";
  req.on("data", (d) => { body += d; });
  req.on("end", () => {
    let parsed = {};
    try { parsed = JSON.parse(body || "{}"); } catch (e) { /* invalid */ }
    const ent = req.url === "/license/validate" ? entitlements.get(parsed.licenseKey) : null;
    res.writeHead(ent ? 200 : 401, { "Content-Type": "application/json" });
    res.end(JSON.stringify(ent || { plan: "none" }));
  });
});

/* ---------- server harness ---------- */
function startServer(extraEnv, seedState) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "darkai-mcp-test-"));
  const workspace = path.join(tmp, "workspace");
  const stateDir = path.join(tmp, "state");
  fs.mkdirSync(workspace, { recursive: true });
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(path.join(workspace, "hello.txt"), "hello darkai\n");
  if (seedState) {
    fs.writeFileSync(path.join(stateDir, "state.json"), JSON.stringify(seedState, null, 2));
  }
  const child = spawn(process.execPath, [serverPath], {
    env: Object.assign({}, process.env, {
      DARKAI_STATE_DIR: stateDir,
      DARKAI_WORKSPACE: workspace,
      DARKAI_ALLOW_WRITE: "1",
      DARKAI_OLLAMA_URL: "http://127.0.0.1:9", // dead port: offline fallback
      DARKAI_PROBE_TIMEOUT_MS: "400",
      DARKAI_TIMEOUT_MS: "3000",
      DARKAI_LICENSE_SERVER_URL: "",
      DARKAI_LICENSE_KEY: "",
      OPENAI_API_KEY: "", ANTHROPIC_API_KEY: "",
      DARKAI_CLOUD_PROVIDER: "", DARKAI_CLOUD_MODEL: ""
    }, extraEnv || {}),
    stdio: ["pipe", "pipe", "pipe"]
  });
  let stderr = "";
  child.stderr.on("data", (d) => { stderr += d; });
  let buffer = "";
  const pending = new Map();
  const waiters = [];
  let nextId = 1;
  child.stdout.on("data", (d) => {
    buffer += d.toString("utf8");
    let nl;
    while ((nl = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (!line) continue;
      const msg = JSON.parse(line); // stdout must be protocol-only JSON
      waiters.slice().forEach((w) => w(msg));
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
  return {
    tmp, workspace, stateDir, child, rpc,
    notify: (method, params) =>
      child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method, params }) + "\n"),
    call: (name, args) => rpc("tools/call", { name, arguments: args || {} }),
    waitFor: (pred) => new Promise((resolve) => {
      const w = (msg) => { if (pred(msg)) { resolve(true); } };
      waiters.push(w);
      setTimeout(() => resolve(false), 3000);
    }),
    stderr: () => stderr,
    close: () => new Promise((resolve) => {
      try { child.stdin.end(); } catch (e) { /* already closed */ }
      setTimeout(() => { try { child.kill(); } catch (e) { /* gone */ } resolve(); }, 250);
    })
  };
}
async function init(srv) {
  const res = await srv.rpc("initialize", {
    protocolVersion: "2025-03-26", capabilities: {},
    clientInfo: { name: "protocol-test", version: "1.0.0" }
  });
  srv.notify("notifications/initialized", {});
  return res;
}
async function status(srv) {
  const res = await srv.call("darkai_status");
  return { res, obj: JSON.parse(toolText(res)) };
}
function pricingOk(text) {
  return /\$10 one-time/.test(text) && /1 day only/.test(text) &&
    /NO REFUND/i.test(text) && /\$100\/month/.test(text) &&
    /gsavla1234@gmail\.com/.test(text) && /gsavla6@gmail\.com/.test(text) &&
    /transaction ID/i.test(text) && /manual activation/i.test(text) &&
    /[Dd]ownload links are sent after payment verification/.test(text) &&
    !/github|artifact/i.test(text) &&
    !/\bfree\b/i.test(text);
}

(async () => {
  await new Promise((resolve) => stub.listen(0, "127.0.0.1", resolve));
  const licenseUrl = "http://127.0.0.1:" + stub.address().port;
  try {
    /* ===== 1. Locked without license (locked demo-mode) ===== */
    {
      const srv = startServer({});
      try {
        const initRes = await init(srv);
        check("locked: initialize protocol", initRes.result.protocolVersion === "2025-03-26");
        check("locked: initialize instructions carry pricing",
          pricingOk(initRes.result.instructions || ""), initRes.result.instructions);
        const ping = await srv.rpc("ping", {});
        check("locked: ping", !!ping.result);
        const tools = await srv.rpc("tools/list", {});
        const names = (tools.result.tools || []).map((t) => t.name);
        check("locked: tools/list count 25", names.length === 25, names.join(","));
        check("locked: one-stop tools listed", ["darkai_code_studio","darkai_create_report","darkai_create_presentation","darkai_image_studio","darkai_create_video_plan","darkai_integration_config","darkai_create_exam","darkai_grade_exam","darkai_plan_day","darkai_create_appointment","darkai_find_deals","darkai_everyday_task"].every((n)=>names.includes(n)), names.join(","));
        const desc = tools.result.tools.map((t) => t.description).join("\n");
        check("locked: tool descriptions show $10/$100, no unpaid tier",
          /\$10/.test(desc) && /\$100\/month/.test(desc) && !/\bfree\b/i.test(desc), desc);
        const st = await status(srv);
        check("locked: status plan none + locked", st.obj.plan === "none" && st.obj.locked === true, toolText(st.res));
        check("locked: status mode locked-demo-mode", st.obj.mode === "locked-demo-mode");
        check("locked: status expiry null, remaining demo calls 0",
          st.obj.expiresAt === null && st.obj.remainingDemoCalls === 0);
        check("locked: status pricing $10/1day/no-refund/$100 + PayPal",
          pricingOk(st.obj.pricing) && pricingOk(st.obj.summary), st.obj.pricing);
        check("locked: status payment block", st.obj.payment.paypalEmail === "gsavla1234@gmail.com" &&
          st.obj.payment.activationEmail === "gsavla6@gmail.com" && st.obj.payment.instant === false);
        check("locked: status offline brain", st.obj.offlineModel.activeBrain === "offline-demo-brain");
        check("locked: status flagship Astra+Sonnet Paid/BYOK, keys not configured",
          st.obj.flagshipModels.astra.model === "gpt-6.3-astra" &&
          st.obj.flagshipModels.sonnet.model === "claude-sonnet-5-6" &&
          st.obj.flagshipModels.astra.keyConfigured === false &&
          /not bundled/.test(st.obj.flagshipModels.note), JSON.stringify(st.obj.flagshipModels));
        check("locked: status one-stop features + honesty", /darkai_code_studio/.test(JSON.stringify(st.obj.oneStopFeatures)) &&
          /darkai_create_exam/.test(JSON.stringify(st.obj.oneStopFeatures)) && /BYOK/.test(st.obj.oneStopFeatures.note) &&
          /not cheat-proof/.test(st.obj.oneStopFeatures.note) &&
          /darkai_plan_day/.test(JSON.stringify(st.obj.oneStopFeatures)) &&
          /darkai_create_appointment/.test(JSON.stringify(st.obj.oneStopFeatures)) &&
          /darkai_find_deals/.test(JSON.stringify(st.obj.oneStopFeatures)) &&
          /NOT booked until provider confirms/.test(JSON.stringify(st.obj.oneStopFeatures)) &&
          /no fabricated live prices/.test(st.obj.oneStopFeatures.note) &&
          /approval/.test(st.obj.oneStopFeatures.note) && /audit log/.test(st.obj.oneStopFeatures.note) &&
          st.obj.oneStopFeatures.everydayLifeAutomation.tool === "darkai_everyday_task" &&
          ["home_family","money","health","education","work_business","travel","shopping","communication","documents","legal_admin","entertainment","personal"]
            .every((c) => Array.isArray(st.obj.oneStopFeatures.everydayLifeAutomation.categories[c]) &&
              st.obj.oneStopFeatures.everydayLifeAutomation.categories[c].length >= 3) &&
          /OTP\/KYC/.test(st.obj.oneStopFeatures.everydayLifeAutomation.note),
          JSON.stringify(st.obj.oneStopFeatures));
        const chat = await srv.call("darkai_chat", { message: "hello" });
        check("locked: chat locked with pricing", isErr(chat) && /locked/i.test(toolText(chat)) &&
          pricingOk(toolText(chat)), toolText(chat));
        const calc = await srv.call("darkai_calculate", { expression: "1+1" });
        check("locked: calculate locked", isErr(calc) && /locked/i.test(toolText(calc)));
        const lockedAppt = await srv.call("darkai_create_appointment",
          { type: "doctor", provider: "City Clinic", date: "2027-01-10", time: "10:30", outputPath: "appt/request.md" });
        check("locked: appointment locked, nothing written",
          isErr(lockedAppt) && /locked/i.test(toolText(lockedAppt)) &&
          !fs.existsSync(path.join(srv.workspace, "appt", "request.md")), toolText(lockedAppt));
        const lockedDeals = await srv.call("darkai_find_deals",
          { category: "flight", origin: "Mumbai", destination: "Goa", outputPath: "deals/plan.md" });
        check("locked: deals locked, nothing written",
          isErr(lockedDeals) && /locked/i.test(toolText(lockedDeals)) &&
          !fs.existsSync(path.join(srv.workspace, "deals", "plan.md")), toolText(lockedDeals));
        const lockedEveryday = await srv.call("darkai_everyday_task",
          { category: "money", task: "monthly budget", outputPath: "everyday/budget.md" });
        check("locked: everyday task locked, nothing written",
          isErr(lockedEveryday) && /locked/i.test(toolText(lockedEveryday)) &&
          !fs.existsSync(path.join(srv.workspace, "everyday", "budget.md")), toolText(lockedEveryday));
        const write = await srv.call("darkai_write_file", { path: "x.txt", content: "x" });
        check("locked: write_file locked, nothing written",
          isErr(write) && !fs.existsSync(path.join(srv.workspace, "x.txt")));
        const pricing = await srv.rpc("resources/read", { uri: "darkai://pricing" });
        check("locked: resources/read pricing", pricingOk(JSON.stringify(pricing.result)));
        const resources = await srv.rpc("resources/list", {});
        check("locked: resources/list 3, pricing description updated",
          (resources.result.resources || []).length === 3 &&
          /\$10/.test(JSON.stringify(resources.result)) && !/\bfree\b/i.test(JSON.stringify(resources.result)));
        const prompts = await srv.rpc("prompts/list", {});
        check("locked: prompts/list 3 with entitlement note",
          (prompts.result.prompts || []).length === 3 &&
          /\$100\/month/.test(JSON.stringify(prompts.result)));
        const prompt = await srv.rpc("prompts/get",
          { name: "darkai_developer", arguments: { problem: "NPE in login" } });
        check("locked: prompts/get", /NPE in login/.test(JSON.stringify(prompt.result)));
        const unknownMethod = await srv.rpc("no/such", {});
        check("locked: unknown method -32601", unknownMethod.error && unknownMethod.error.code === -32601);
        const unknownTool = await srv.call("nope");
        check("locked: unknown tool error", !!unknownTool.error);
        const parseReply = srv.waitFor((m) => m.error && m.error.code === -32700);
        srv.child.stdin.write("{not json\n");
        check("locked: malformed JSON parse error", await parseReply);
        const ping2 = await srv.rpc("ping", {});
        check("locked: server alive after malformed input", !!ping2.result);
      } finally { await srv.close(); }
    }

    /* ===== 2. Demo entitled via stub ===== */
    {
      const seed = {
        memories: [1, 2, 3, 4, 5].map((n) => ({ text: "note " + n, at: new Date(now).toISOString() })),
        demoUsage: { expiresAt: demoExpiresAt, callsUsed: 0 }
      };
      const srv = startServer(
        { DARKAI_LICENSE_SERVER_URL: licenseUrl, DARKAI_LICENSE_KEY: keys.demo }, seed);
      try {
        await init(srv);
        const st = await status(srv);
        check("demo: status plan demo, not locked", st.obj.plan === "demo" && st.obj.locked === false, toolText(st.res));
        check("demo: status expiry from license server", st.obj.expiresAt === demoExpiresAt, st.obj.expiresAt);
        check("demo: status remaining calls 50", st.obj.remainingDemoCalls === 50);
        check("demo: status pricing/no-refund/PayPal", pricingOk(st.obj.pricing));
        const chat = await srv.call("darkai_chat", { message: "hello" });
        check("demo: chat offline brain + demo watermark",
          /offline demo brain/i.test(toolText(chat)) && /DEMO PREVIEW/.test(toolText(chat)), toolText(chat));
        const flagDemo = await srv.call("darkai_chat",
          { message: "hello astra", model: "gpt-6.3-astra", provider: "openai" });
        check("demo: flagship Astra locked, no live call",
          isErr(flagDemo) && /Flagship models are Full Paid only/.test(toolText(flagDemo)), toolText(flagDemo));
        const calc = await srv.call("darkai_calculate", { expression: "(2+3)*4^2 - sqrt(81)" });
        check("demo: calculate works", /= 71$/.test(toolText(calc).trim()), toolText(calc));
        const calcBad = await srv.call("darkai_calculate", { expression: "process.exit(1)" });
        check("demo: calculate rejects code", isErr(calcBad));
        const site = await srv.call("darkai_build_website",
          { name: "Test <Shop>", type: "store", tagline: "Best & fresh", outputPath: "site/index.html" });
        check("demo: website watermarked preview (no download), escaped",
          /DEMO PREVIEW/.test(toolText(site)) && /Test &lt;Shop&gt;/.test(toolText(site)), toolText(site));
        check("demo: website file NOT written",
          !fs.existsSync(path.join(srv.workspace, "site", "index.html")) &&
          /NOT written/.test(toolText(site)));
        const flagPaid = await srv.call("darkai_chat",
          { message: "hello sonnet", model: "claude-sonnet-5-6", provider: "anthropic", mode: "coding-agent" });
        check("paid: flagship Sonnet without key = clear setup error, no fake answer",
          isErr(flagPaid) && /ANTHROPIC_API_KEY/.test(toolText(flagPaid)), toolText(flagPaid));
        const n8n = await srv.call("darkai_create_n8n_agent",
          { name: "Lead Agent", trigger: "webhook", action: "score lead", destination: "CRM" });
        check("demo: n8n watermarked preview (not full export)",
          /DEMO PREVIEW/.test(toolText(n8n)) && /preview truncated/.test(toolText(n8n)), toolText(n8n));
        const write = await srv.call("darkai_write_file", { path: "x.txt", content: "x" });
        check("demo: write_file denied (Paid only), nothing written",
          isErr(write) && /Full Paid only/.test(toolText(write)) &&
          !fs.existsSync(path.join(srv.workspace, "x.txt")), toolText(write));
        const remember = await srv.call("darkai_remember", { note: "one too many" });
        check("demo: memory cap 5 enforced", isErr(remember) &&
          /memory limit/i.test(toolText(remember)), toolText(remember));
        const read = await srv.call("darkai_read_file", { path: "hello.txt" });
        check("demo: read_file watermarked preview",
          /hello darkai/.test(toolText(read)) && /DEMO PREVIEW/.test(toolText(read)));
        const escape = await srv.call("darkai_read_file", { path: "../state/state.json" });
        check("demo: read_file traversal blocked", isErr(escape), toolText(escape));
        const demoCode = await srv.call("darkai_code_studio", { language: "rust", action: "generate", task: "hello", outputPath: "code/main.rs" });
        check("demo: code studio watermarked preview, no write", /DEMO PREVIEW/.test(toolText(demoCode)) && /rust/.test(toolText(demoCode)) && !fs.existsSync(path.join(srv.workspace, "code", "main.rs")), toolText(demoCode));
        const demoImg = await srv.call("darkai_image_studio", { prompt: "a cat", live: true });
        check("demo: live image API locked, no fake image", isErr(demoImg) && /Live image generation is Full Paid only/.test(toolText(demoImg)), toolText(demoImg));
        const demoExam = await srv.call("darkai_create_exam", { subject: "Maths", count: 3, outputPath: "exam.md" });
        check("demo: exam watermarked preview, no write", /DEMO PREVIEW/.test(toolText(demoExam)) && !fs.existsSync(path.join(srv.workspace, "exam.md")), toolText(demoExam));
        const demoDay = await srv.call("darkai_plan_day",
          { tasks: [{ title: "Pay rent", priority: "high" }, "Gym"], includeDrafts: true, outputPath: "day/plan.md" });
        check("demo: day plan watermarked preview, no write",
          /DEMO PREVIEW/.test(toolText(demoDay)) && /Day Plan/.test(toolText(demoDay)) &&
          !fs.existsSync(path.join(srv.workspace, "day", "plan.md")), toolText(demoDay));
        const demoAppt = await srv.call("darkai_create_appointment",
          { type: "doctor", provider: "City Clinic", date: "2027-01-10", time: "10:30", contact: "clinic@example.com", outputPath: "appt/request.md" });
        check("demo: appointment preview says NOT BOOKED, no .ics/request write",
          /DEMO PREVIEW/.test(toolText(demoAppt)) && /NOT BOOKED/.test(toolText(demoAppt)) &&
          !fs.existsSync(path.join(srv.workspace, "appt", "request.md")) &&
          !fs.existsSync(path.join(srv.workspace, "appt", "request.ics")), toolText(demoAppt));
        const demoDeals = await srv.call("darkai_find_deals",
          { category: "hotel", destination: "Goa", checkIn: "2027-01-10", checkOut: "2027-01-12", budget: 8000, currency: "INR", travellers: 2, outputPath: "deals/plan.md" });
        check("demo: deals preview, no fabricated live prices, no write",
          /DEMO PREVIEW/.test(toolText(demoDeals)) && /No live prices/.test(toolText(demoDeals)) &&
          !fs.existsSync(path.join(srv.workspace, "deals", "plan.md")) &&
          !fs.existsSync(path.join(srv.workspace, "deals", "plan-alerts.json")), toolText(demoDeals));
        const demoEveryday = await srv.call("darkai_everyday_task",
          { category: "home_family", task: "weekly grocery list and meal plan", outputPath: "everyday/home.md" });
        check("demo: everyday task watermarked preview, approval step, no write",
          /DEMO PREVIEW/.test(toolText(demoEveryday)) && /Everyday Life Automation/.test(toolText(demoEveryday)) &&
          /Approval step/.test(toolText(demoEveryday)) &&
          !fs.existsSync(path.join(srv.workspace, "everyday", "home.md")), toolText(demoEveryday));
        const st2 = await status(srv);
        check("demo: calls counted (status exempt), remaining decremented",
          st2.obj.remainingDemoCalls < 50 && st2.obj.remainingDemoCalls >= 30,
          String(st2.obj.remainingDemoCalls));
      } finally { await srv.close(); }
    }

    /* ===== 3. Demo 50-call limit via state seeding ===== */
    {
      const seed = {
        memories: [],
        licenseCache: {
          valid: true, plan: "demo", source: "license-server", checkedAt: Date.now(),
          expiresAt: demoExpiresAt, serverExpiresAt: demoExpiresAt, firstSeenAt: now,
          licenseKeyHash: crypto.createHash("sha256").update(keys.demo).digest("hex")
        },
        demoUsage: { expiresAt: demoExpiresAt, callsUsed: 49 }
      };
      const srv = startServer(
        { DARKAI_LICENSE_SERVER_URL: licenseUrl, DARKAI_LICENSE_KEY: keys.demo }, seed);
      try {
        await init(srv);
        const st = await status(srv);
        check("demo-limit: seeded 49 used -> 1 remaining",
          st.obj.plan === "demo" && st.obj.remainingDemoCalls === 1, toolText(st.res));
        const fiftieth = await srv.call("darkai_calculate", { expression: "1+1" });
        check("demo-limit: 50th call succeeds", /= 2$/.test(toolText(fiftieth).trim()), toolText(fiftieth));
        const fiftyFirst = await srv.call("darkai_calculate", { expression: "1+1" });
        check("demo-limit: 51st call locked with upgrade + no-refund text",
          isErr(fiftyFirst) && /Demo limit reached/.test(toolText(fiftyFirst)) &&
          pricingOk(toolText(fiftyFirst)), toolText(fiftyFirst));
        const st2 = await status(srv);
        check("demo-limit: status still runs, 0 remaining",
          st2.obj.plan === "demo" && st2.obj.remainingDemoCalls === 0);
      } finally { await srv.close(); }
    }

    /* ===== 4. Demo expiry: expired locked + 24h cap ===== */
    {
      const srv = startServer(
        { DARKAI_LICENSE_SERVER_URL: licenseUrl, DARKAI_LICENSE_KEY: keys.demoExpired });
      try {
        await init(srv);
        const st = await status(srv);
        check("expired-demo: status plan none, expiredPlan demo",
          st.obj.plan === "none" && st.obj.locked === true && st.obj.expiredPlan === "demo",
          toolText(st.res));
        check("expired-demo: status says expired/no refund/upgrade",
          /expired/i.test(st.obj.summary + st.obj.licenseNote) && pricingOk(st.obj.pricing));
        const chat = await srv.call("darkai_chat", { message: "hello" });
        check("expired-demo: chat locked with upgrade prompt",
          isErr(chat) && /expired/i.test(toolText(chat)) && /\$100\/month/.test(toolText(chat)),
          toolText(chat));
      } finally { await srv.close(); }
    }
    {
      const before = Date.now();
      const srv = startServer(
        { DARKAI_LICENSE_SERVER_URL: licenseUrl, DARKAI_LICENSE_KEY: keys.demoLong });
      try {
        await init(srv);
        const st = await status(srv);
        const expMs = Date.parse(st.obj.expiresAt);
        check("demo-cap: over-long server expiry capped at 24h from first seen",
          st.obj.plan === "demo" && expMs > before && expMs <= before + 24 * HOUR + 60000,
          st.obj.expiresAt);
      } finally { await srv.close(); }
    }

    /* ===== 5. Paid entitled via stub ===== */
    {
      const seed = {
        memories: [1, 2, 3, 4, 5].map((n) => ({ text: "note " + n, at: new Date(now).toISOString() }))
      };
      const srv = startServer(
        { DARKAI_LICENSE_SERVER_URL: licenseUrl, DARKAI_LICENSE_KEY: keys.paid }, seed);
      try {
        await init(srv);
        const st = await status(srv);
        check("paid: status plan paid, expiry set",
          st.obj.plan === "paid" && st.obj.locked === false && !!st.obj.expiresAt, toolText(st.res));
        check("paid: status pricing/cancel/no-refund-current-period",
          pricingOk(st.obj.pricing) && /[Cc]ancel anytime/.test(st.obj.pricing) &&
          /current period/.test(st.obj.pricing));
        const chat = await srv.call("darkai_chat", { message: "hello" });
        check("paid: chat offline brain, no demo watermark",
          /offline demo brain/i.test(toolText(chat)) && !/DEMO PREVIEW/.test(toolText(chat)));
        const n8n = await srv.call("darkai_create_n8n_agent",
          { name: "Lead Agent", trigger: "webhook", action: "score lead", destination: "CRM" });
        const wf = JSON.parse(toolText(n8n));
        check("paid: n8n full JSON export, 3 nodes + connections",
          Array.isArray(wf.nodes) && wf.nodes.length === 3 && !!wf.connections.Webhook);
        const site = await srv.call("darkai_build_website",
          { name: "Test <Shop>", type: "store", tagline: "Best & fresh", outputPath: "site/index.html" });
        check("paid: website full download/export HTML + escaped, no watermark",
          /<!DOCTYPE html>/.test(toolText(site)) && /Test &lt;Shop&gt;/.test(toolText(site)) &&
          !/DEMO PREVIEW/.test(toolText(site)));
        check("paid: website file written in workspace",
          fs.existsSync(path.join(srv.workspace, "site", "index.html")));
        const write = await srv.call("darkai_write_file", { path: "notes/a.txt", content: "paid write\n" });
        check("paid: write_file works with workspace+allow-write",
          !isErr(write) && fs.readFileSync(path.join(srv.workspace, "notes", "a.txt"), "utf8") === "paid write\n",
          toolText(write));
        const read = await srv.call("darkai_read_file", { path: "hello.txt" });
        check("paid: read_file full content", toolText(read) === "hello darkai\n");
        const escape = await srv.call("darkai_read_file", { path: "../state/state.json" });
        check("paid: read_file traversal blocked", isErr(escape));
        const remember = await srv.call("darkai_remember", { note: "sixth note, paid unlimited" });
        check("paid: memory beyond demo cap 5", /Remembered/.test(toolText(remember)), toolText(remember));
        const recall = await srv.call("darkai_recall", { query: "sixth" });
        check("paid: recall", /sixth note/.test(toolText(recall)));
        const code = await srv.call("darkai_code_studio", { language: "python", action: "generate", task: "hello", outputPath: "code/main.py" });
        check("paid: code studio full + file written", /Code Studio/.test(toolText(code)) && fs.existsSync(path.join(srv.workspace, "code", "main.py")) && !/DEMO PREVIEW/.test(toolText(code)), toolText(code));
        const codeLang = await srv.call("darkai_code_studio", { language: "solidity", action: "test", task: "token" });
        check("paid: code studio solidity/test", /solidity/.test(toolText(codeLang)) && /Test scaffold/.test(toolText(codeLang)));
        const report = await srv.call("darkai_create_report", { title: "Sales Report", audience: "managers", sections: ["Summary","Findings"], notes: "Q1 up", outputPath: "report.md" });
        check("paid: report generated + written", /# Sales Report/.test(toolText(report)) && fs.readFileSync(path.join(srv.workspace, "report.md"), "utf8").includes("Sales Report"));
        const pres = await srv.call("darkai_create_presentation", { topic: "Dark AI", slides: 5, audience: "students", outputPath: "deck.html" });
        check("paid: presentation outline + HTML deck written, PPTX honest note", /Presentation outline/.test(toolText(pres)) && /PPTX/.test(toolText(pres)) && fs.readFileSync(path.join(srv.workspace, "deck.html"), "utf8").includes("ArrowRight"));
        const img = await srv.call("darkai_image_studio", { prompt: "a premium watch", outputPath: "image-prompt.md" });
        check("paid: image studio prompt/config + written, BYOK honest", /Image Studio/.test(toolText(img)) && /OPENAI_API_KEY/.test(toolText(img)) && fs.existsSync(path.join(srv.workspace, "image-prompt.md")));
        const imgLive = await srv.call("darkai_image_studio", { prompt: "a watch", live: true });
        check("paid: live image without key = clear error, no fake image", isErr(imgLive) && /OPENAI_API_KEY/.test(toolText(imgLive)) && /No fake image/.test(toolText(imgLive)), toolText(imgLive));
        const vid = await srv.call("darkai_create_video_plan", { topic: "Product launch", durationSeconds: 60, outputPath: "video/plan.md" });
        check("paid: video plan script/storyboard/SRT/ffmpeg + files", /storyboard/.test(toolText(vid)) && /ffmpeg/.test(toolText(vid)) && fs.existsSync(path.join(srv.workspace, "video", "plan.md")) && fs.existsSync(path.join(srv.workspace, "video", "plan.srt")), toolText(vid));
        const integ = await srv.call("darkai_integration_config", { service: "slack", outputPath: "integrations/slack.json" });
        check("paid: integration config + security warnings + written", /Integrations Hub/.test(toolText(integ)) && /Never paste secrets/.test(toolText(integ)) && fs.existsSync(path.join(srv.workspace, "integrations", "slack.json")));
        const exam = await srv.call("darkai_create_exam", { subject: "Science", level: "school", count: 4, type: "mcq", durationMinutes: 30, passPercent: 50, outputPath: "exam/science.md" });
        check("paid: exam + separate answer key written", /Exam: Science/.test(toolText(exam)) && /Answer key/.test(toolText(exam)) && fs.existsSync(path.join(srv.workspace, "exam", "science.md")) && fs.existsSync(path.join(srv.workspace, "exam", "science-answer-key.md")), toolText(exam));
        const grade = await srv.call("darkai_grade_exam", { subject: "Science", studentName: "Asha", passPercent: 50,
          questions: [{question:"Q1",answer:"A"},{question:"Q2",answer:"B"},{question:"Q3",answer:"C"},{question:"Q4",answer:"D"}],
          studentAnswers: ["A","B","A","D"], outputPath: "exam/result.md" });
        check("paid: exam grading score/pass/feedback/certificate + written", /Score: 3\/4 \(75%\)/.test(toolText(grade)) && /Result: PASS/.test(toolText(grade)) && /Certificate/.test(toolText(grade)) && fs.existsSync(path.join(srv.workspace, "exam", "result.md")), toolText(grade));
        const gradeFail = await srv.call("darkai_grade_exam", { passPercent: 50, answerKey: ["A","B"], studentAnswers: ["B","A"] });
        check("paid: exam grading fail path", /Result: FAIL/.test(toolText(gradeFail)), toolText(gradeFail));
        const day = await srv.call("darkai_plan_day",
          { date: "2027-01-10", tasks: [{ title: "Pay rent", priority: "high", time: "10:00" },
            { title: "Gym", priority: "low" }, "Call bank"],
            includeDrafts: true, draftRequests: ["rent payment update to landlord"], outputPath: "day/plan.md" });
        check("paid: day plan schedule/to-do/reminders/drafts + written, approval note",
          /Day Plan/.test(toolText(day)) && /To-do checklist/.test(toolText(day)) &&
          /Reminders to set/.test(toolText(day)) && /nothing has been sent/.test(toolText(day)) &&
          /approval before sending, booking, paying or deleting/.test(toolText(day)) &&
          !/DEMO PREVIEW/.test(toolText(day)) &&
          fs.readFileSync(path.join(srv.workspace, "day", "plan.md"), "utf8").includes("Pay rent"), toolText(day));
        const appt = await srv.call("darkai_create_appointment",
          { type: "doctor", provider: "City Clinic", date: "2027-01-10", time: "10:30",
            contact: "clinic@example.com", notes: "Bring reports", name: "Asha", outputPath: "appt/request.md" });
        const icsBody = fs.existsSync(path.join(srv.workspace, "appt", "request.ics")) ?
          fs.readFileSync(path.join(srv.workspace, "appt", "request.ics"), "utf8") : "";
        check("paid: appointment request + call script + draft + checklist, NOT BOOKED",
          /NOT BOOKED/.test(toolText(appt)) && /Call script/.test(toolText(appt)) &&
          /Confirmation checklist/.test(toolText(appt)) && /confirmation number/.test(toolText(appt)) &&
          /connected service\/API\/OAuth/.test(toolText(appt)) && !/DEMO PREVIEW/.test(toolText(appt)), toolText(appt));
        check("paid: appointment .ics + request files written, valid VEVENT + alarms",
          /BEGIN:VCALENDAR/.test(icsBody) && /BEGIN:VEVENT/.test(icsBody) &&
          /DTSTART:20270110T/.test(icsBody) && /TRIGGER:-P1D/.test(icsBody) && /TRIGGER:-PT1H/.test(icsBody) &&
          fs.readFileSync(path.join(srv.workspace, "appt", "request.md"), "utf8").includes("City Clinic"), icsBody);
        const dealsFlight = await srv.call("darkai_find_deals",
          { category: "flight", origin: "Mumbai", destination: "Goa", departDate: "2027-01-10",
            returnDate: "2027-01-12", budget: 12000, currency: "INR", travellers: 2, outputPath: "deals/flight.md" });
        check("paid: flight deals deep links + comparison + total-cost + no fake prices",
          /google\.com\/travel\/flights/.test(toolText(dealsFlight)) &&
          /skyscanner\.com/.test(toolText(dealsFlight)) && /expedia\.com/.test(toolText(dealsFlight)) &&
          /Comparison table/.test(toolText(dealsFlight)) && /Total-cost checklist/.test(toolText(dealsFlight)) &&
          /Baggage/.test(toolText(dealsFlight)) && /Cancellation/.test(toolText(dealsFlight)) &&
          /No live prices or availability are shown here, and none are fabricated/.test(toolText(dealsFlight)) &&
          /live search\/API\/backend\/browser check at booking time/.test(toolText(dealsFlight)) &&
          !/DEMO PREVIEW/.test(toolText(dealsFlight)), toolText(dealsFlight));
        const alertsBody = fs.existsSync(path.join(srv.workspace, "deals", "flight-alerts.json")) ?
          fs.readFileSync(path.join(srv.workspace, "deals", "flight-alerts.json"), "utf8") : "";
        check("paid: deals plan + price-alert tracker JSON written",
          fs.existsSync(path.join(srv.workspace, "deals", "flight.md")) &&
          JSON.parse(alertsBody).category === "flight" &&
          /No live prices are stored/.test(alertsBody), alertsBody);
        const dealsHotel = await srv.call("darkai_find_deals",
          { category: "hotel", destination: "Goa", checkIn: "2027-01-10", checkOut: "2027-01-12", travellers: 2 });
        check("paid: hotel deals Booking/Agoda/Expedia search links",
          /booking\.com\/searchresults\.html\?ss=Goa/.test(toolText(dealsHotel)) &&
          /agoda\.com\/search/.test(toolText(dealsHotel)) && /expedia\.com\/Hotel-Search/.test(toolText(dealsHotel)),
          toolText(dealsHotel));
        const dealsShop = await srv.call("darkai_find_deals",
          { category: "shopping", product: "wireless headphones", budget: 3000, currency: "INR" });
        check("paid: shopping deals Amazon/Flipkart search links, encoded query",
          /amazon\.in\/s\?k=wireless%20headphones/.test(toolText(dealsShop)) &&
          /flipkart\.com\/search\?q=wireless%20headphones/.test(toolText(dealsShop)), toolText(dealsShop));
        const dealsTravel = await srv.call("darkai_find_deals",
          { category: "travel", origin: "Mumbai", destination: "Goa", departDate: "2027-01-10",
            returnDate: "2027-01-12", checkIn: "2027-01-10", checkOut: "2027-01-12", travellers: 2 });
        check("paid: travel deals flight+hotel links + itinerary skeleton",
          /Travel itinerary skeleton/.test(toolText(dealsTravel)) &&
          /google\.com\/travel\/flights/.test(toolText(dealsTravel)) &&
          /booking\.com/.test(toolText(dealsTravel)), toolText(dealsTravel));
        const everydayMoney = await srv.call("darkai_everyday_task",
          { category: "money", task: "monthly budget", details: "rent due on the 5th",
            outputPath: "everyday/budget.md" });
        check("paid: everyday money step plan/template/access/approval/output + written + disclaimer",
          /Everyday Life Automation — Money/.test(toolText(everydayMoney)) &&
          /Step plan/.test(toolText(everydayMoney)) && /Ready template/.test(toolText(everydayMoney)) &&
          /Access \/ permission needed/.test(toolText(everydayMoney)) &&
          /Approval step/.test(toolText(everydayMoney)) && /Output you get/.test(toolText(everydayMoney)) &&
          /not financial advice/.test(toolText(everydayMoney)) && /OTP/.test(toolText(everydayMoney)) &&
          !/DEMO PREVIEW/.test(toolText(everydayMoney)) &&
          fs.readFileSync(path.join(srv.workspace, "everyday", "budget.md"), "utf8").includes("monthly budget"),
          toolText(everydayMoney));
        const everydayHealth = await srv.call("darkai_everyday_task",
          { category: "health", task: "medicine reminder list" });
        check("paid: everyday health disclaimer, medical decisions stay with doctor",
          /not medical advice/.test(toolText(everydayHealth)) &&
          /Medical decisions remain with you and your doctor/.test(toolText(everydayHealth)) &&
          /Examples in this category/.test(toolText(everydayHealth)), toolText(everydayHealth));
        const everydayLegal = await srv.call("darkai_everyday_task",
          { category: "legal_admin", task: "passport renewal checklist" });
        check("paid: everyday legal/admin disclaimer + OTP/KYC/physical presence limits",
          /not legal advice/.test(toolText(everydayLegal)) &&
          /government\/bank OTP, KYC/i.test(toolText(everydayLegal)) &&
          /Physical presence stays yours/.test(toolText(everydayLegal)), toolText(everydayLegal));
        const everydayEdu = await srv.call("darkai_everyday_task",
          { category: "education", task: "exam revision timetable", details: "maths and science" });
        check("paid: everyday education plan with category examples",
          /Education/.test(toolText(everydayEdu)) && /study timetable/.test(toolText(everydayEdu)),
          toolText(everydayEdu));
        let unlimited = true;
        for (let i = 0; i < 55; i++) {
          const r = await srv.call("darkai_calculate", { expression: "2+2" });
          if (isErr(r) || !/= 4$/.test(toolText(r).trim())) { unlimited = false; break; }
        }
        check("paid: unlimited calls (55 calculates beyond demo 50)", unlimited);
      } finally { await srv.close(); }
    }
  } catch (e) {
    failed++;
    console.log("FAIL exception", e.stack);
  } finally {
    stub.close();
    console.log("\n" + passed + " passed, " + failed + " failed");
    process.exit(failed ? 1 : 0);
  }
})();
