"use strict";
/* In-process tests on an ephemeral port. Run: npm test */
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createServer } = require("../src/index.js");

let passed = 0;
function ok(name, cond) {
  assert.ok(cond, name);
  passed += 1;
  console.log("PASS", name);
}
async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "darkai-license-test-"));
  let fakeNow = Date.parse("2026-12-22T12:00:00Z");
  const cfg = {
    port: 0, host: "127.0.0.1",
    licenseSecret: "test-license-secret-at-least-32-chars-long!!",
    adminToken: "test-admin-token-at-least-24-chars",
    adminUsername: "JahnaviG",
    adminPassword: "dummy-test-password-only",
    dataFile: path.join(dir, "licenses.json"),
    allowedOrigins: ["https://gsavla6-hue.github.io"],
    downloadUrls: { desktop: "https://private.example.test/dark-ai-desktop.exe?sig=test", mcp: "" },
    downloadDir: "",
    publicBaseUrl: "https://license.example.test",
    rateLimitPerMinute: 1000,
    now: () => fakeNow
  };
  const server = createServer(cfg);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = "http://127.0.0.1:" + server.address().port;
  const admin = { "Content-Type": "application/json", Authorization: "Bearer " + cfg.adminToken };
  const post = async (p, body, headers) => {
    const res = await fetch(base + p, { method: "POST", redirect: "manual",
      headers: headers || { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) });
    const text = await res.text();
    let json = null; try { json = JSON.parse(text); } catch { /* html */ }
    return { status: res.status, json, text, headers: res.headers };
  };
  try {
    // health
    let r = await fetch(base + "/health");
    ok("health 200", r.status === 200 && (await r.json()).ok === true);

    // admin auth required
    r = await post("/admin/issue", { email: "a@b.com", plan: "demo", amountUsd: 10 });
    ok("admin issue without token -> 401", r.status === 401);
    r = await post("/admin/issue", { email: "a@b.com", plan: "demo", amountUsd: 10 },
      { "Content-Type": "application/json", Authorization: "Bearer wrong-token-wrong-token-wrong" });
    ok("admin issue wrong token -> 401", r.status === 401);

    // amount mismatch rejected
    r = await post("/admin/issue", { email: "demo@buyer.test", plan: "demo", paypalTxnId: "TXN1", amountUsd: 100 }, admin);
    ok("demo amount mismatch ($100) -> 400", r.status === 400 && /Amount mismatch/.test(r.json.error));

    // issue demo + paid
    const demo = await post("/admin/issue", { email: "demo@buyer.test", plan: "demo", paypalTxnId: "TXN-DEMO-1", amountUsd: 10 }, admin);
    ok("issue demo 201 + key", demo.status === 201 && demo.json.licenseKey.startsWith("DARKAI."));
    ok("demo activation email has no-refund + key", /no refund/i.test(demo.json.activationEmail) &&
      demo.json.activationEmail.includes(demo.json.licenseKey));
    ok("demo key does not embed raw email", !demo.json.licenseKey.includes("demo@buyer.test") &&
      !Buffer.from(demo.json.licenseKey.split(".")[1], "base64url").toString().includes("demo@buyer.test"));
    const paid = await post("/admin/issue", { email: "paid@buyer.test", plan: "paid", paypalTxnId: "TXN-PAID-1", amountUsd: 100 }, admin);
    ok("issue paid 201 + key", paid.status === 201 && paid.json.licenseKey.startsWith("DARKAI."));
    ok("paid activation email has download page", paid.json.activationEmail.includes("/download"));

    // duplicate txn rejected
    r = await post("/admin/issue", { email: "paid@buyer.test", plan: "paid", paypalTxnId: "TXN-PAID-1", amountUsd: 100 }, admin);
    ok("duplicate PayPal txn -> 409", r.status === 409);

    // validate: all client field variants
    r = await post("/license/validate", { licenseKey: demo.json.licenseKey, product: "darkai-mcp", version: "1" });
    ok("validate demo (MCP shape)", r.status === 200 && r.json.valid === true && r.json.plan === "demo" &&
      r.json.maxUses === 50 && !!r.json.expiresAt);
    ok("demo expiry = issue + 24h", Date.parse(r.json.expiresAt) - fakeNow === 24 * 60 * 60 * 1000);
    r = await post("/license/validate", { code: paid.json.licenseKey });
    ok("validate paid (web {code} shape)", r.status === 200 && r.json.valid === true && r.json.plan === "paid");
    r = await post("/license/validate", { licenseKey: "DARKAI.invalid.invalid" });
    ok("tampered key -> 401 valid:false", r.status === 401 && r.json.valid === false);
    const tampered = paid.json.licenseKey.slice(0, -2) + (paid.json.licenseKey.endsWith("aa") ? "bb" : "aa");
    r = await post("/license/validate", { licenseKey: tampered });
    ok("signature-tampered key -> 401", r.status === 401 && r.json.valid === false);

    // downloads: demo denied, paid token + redirect
    r = await post("/download/token", { licenseKey: demo.json.licenseKey, file: "desktop" });
    ok("demo download token -> 403 Paid only", r.status === 403 && /Paid only/.test(r.json.error));
    r = await post("/download", { licenseKey: demo.json.licenseKey, file: "desktop" });
    ok("demo form download -> 403", r.status === 403);
    const tok = await post("/download/token", { licenseKey: paid.json.licenseKey, file: "desktop" });
    ok("paid download token 200", tok.status === 200 && tok.json.downloadPath.startsWith("/download/desktop?token="));
    r = await fetch(base + tok.json.downloadPath, { redirect: "manual" });
    ok("paid download redirects to private URL", r.status === 302 &&
      r.headers.get("location") === cfg.downloadUrls.desktop);
    r = await fetch(base + "/download/mcp?token=" + encodeURIComponent(tok.json.token), { redirect: "manual" });
    ok("desktop token cannot fetch mcp file -> 401", r.status === 401);
    r = await post("/download", { licenseKey: paid.json.licenseKey, file: "desktop" });
    ok("paid form download -> 302 private URL", r.status === 302 &&
      r.headers.get("location") === cfg.downloadUrls.desktop);
    r = await fetch(base + "/download");
    ok("download page renders form", r.status === 200 && (await r.text()).includes("Paid only"));

    // admin list (no keys/secrets)
    r = await fetch(base + "/admin/licenses", { headers: admin });
    const list = await r.json();
    ok("admin list 2 licenses, no license keys", r.status === 200 && list.licenses.length === 2 &&
      !JSON.stringify(list).includes("DARKAI."));

    // expired demo (advance clock 25h)
    fakeNow += 25 * 60 * 60 * 1000;
    r = await post("/license/validate", { licenseKey: demo.json.licenseKey });
    ok("expired demo -> 401 code expired", r.status === 401 && r.json.valid === false && r.json.code === "expired");
    r = await post("/license/validate", { licenseKey: paid.json.licenseKey });
    ok("paid still valid after 25h", r.status === 200 && r.json.plan === "paid");
    // download token expiry
    r = await fetch(base + tok.json.downloadPath, { redirect: "manual" });
    ok("old download token expired -> 401", r.status === 401);

    // revoke paid, then validate + download denied
    r = await post("/admin/revoke", { licenseKey: paid.json.licenseKey }, admin);
    ok("revoke paid 200", r.status === 200 && r.json.revoked === true);
    r = await post("/license/validate", { licenseKey: paid.json.licenseKey });
    ok("revoked key -> 401 code revoked", r.status === 401 && r.json.code === "revoked");
    r = await post("/download/token", { licenseKey: paid.json.licenseKey, file: "desktop" });
    ok("revoked download token -> 401", r.status === 401);

    // CORS preflight for GitHub Pages origin
    r = await fetch(base + "/license/validate", { method: "OPTIONS",
      headers: { Origin: "https://gsavla6-hue.github.io", "Access-Control-Request-Method": "POST" } });
    ok("CORS preflight allows Pages origin", r.status === 204 &&
      r.headers.get("access-control-allow-origin") === "https://gsavla6-hue.github.io");

    // admin login: wrong password, wrong user, success -> paid key validates
    r = await post("/admin/login", { username: "JahnaviG", password: "wrong" });
    ok("admin login wrong password -> 401", r.status === 401 && r.json.valid === false);
    r = await post("/admin/login", { username: "nobody", password: "dummy-test-password-only" });
    ok("admin login wrong username -> 401", r.status === 401);
    r = await post("/admin/login", { username: "JahnaviG", password: "dummy-test-password-only" });
    ok("admin login ok -> paid key", r.status === 200 && r.json.valid === true && r.json.plan === "paid" && !!r.json.licenseKey);
    const adminKey = r.json.licenseKey;
    r = await post("/license/validate", { licenseKey: adminKey });
    ok("admin key validates as paid", r.status === 200 && r.json.plan === "paid" && r.json.maxUses === 100000);
    r = await post("/download/token", { licenseKey: adminKey, file: "desktop" });
    ok("admin key gets paid download token", r.status === 200 && r.json.plan === "paid");

    // admin console: admin login key authorizes stats/users/issue/revoke
    const adminKeyAuth = { "Content-Type": "application/json", Authorization: "Bearer " + adminKey };
    r = await fetch(base + "/admin/stats", { headers: adminKeyAuth });
    let stats = (await r.json()).stats;
    ok("admin key -> GET /admin/stats", r.status === 200 && stats.totalLicenses === 2 &&
      stats.demo === 1 && stats.paid === 1 && stats.revoked === 1 && stats.expired === 1 && stats.active === 0);
    ok("stats issued windows + downloads tracked", stats.issuedLast24h === 0 && stats.issuedLast7d === 2 &&
      stats.downloadTokensIssued === 2 && !!stats.lastDownloadAt);
    r = await fetch(base + "/admin/users", { headers: adminKeyAuth });
    const usersBody = await r.json();
    ok("admin key -> GET /admin/users hashed only", r.status === 200 && usersBody.users.length === 2 &&
      usersBody.users.every((u) => u.subjectHash && u.subjectHash.length === 32) &&
      !JSON.stringify(usersBody).includes("@buyer.test"));
    ok("users show plan/status/txn/uses", usersBody.users.some((u) => u.plan === "paid" &&
      u.status === "revoked" && u.paypalTxnId === "TXN-PAID-1" && u.downloadTokensIssued === 1) &&
      usersBody.users.some((u) => u.plan === "demo" && u.status === "expired" && u.maxUses === 50));
    r = await fetch(base + "/admin/licenses", { headers: adminKeyAuth });
    ok("admin key -> GET /admin/licenses", r.status === 200 && (await r.json()).licenses.length === 2);
    const issued2 = await post("/admin/issue",
      { email: "console@buyer.test", plan: "demo", paypalTxnId: "TXN-CONSOLE-1", amountUsd: 10 }, adminKeyAuth);
    ok("admin key -> POST /admin/issue", issued2.status === 201 && !!issued2.json.licenseKey);
    r = await post("/admin/revoke", { jti: issued2.json.jti }, adminKeyAuth);
    ok("admin key -> POST /admin/revoke", r.status === 200 && r.json.revoked === true);
    // a normal Paid key is NOT admin
    const paid2 = await post("/admin/issue",
      { email: "normal@buyer.test", plan: "paid", paypalTxnId: "TXN-PAID-2", amountUsd: 100 }, admin);
    r = await fetch(base + "/admin/stats", { headers: { Authorization: "Bearer " + paid2.json.licenseKey } });
    ok("normal paid key -> /admin/stats 401", r.status === 401);
    r = await fetch(base + "/admin/users");
    ok("no auth -> /admin/users 401", r.status === 401);

    // user accounts: register with activation key, login email+password
    r = await post("/auth/register", { email: "normal@buyer.test", password: "short", licenseKey: paid2.json.licenseKey });
    ok("register short password -> 400", r.status === 400);
    r = await post("/auth/register", { email: "other@buyer.test", password: "correct-horse-9", licenseKey: paid2.json.licenseKey });
    ok("register email/key mismatch -> 400", r.status === 400 && /different email/.test(r.json.error));
    r = await post("/auth/register", { email: "demo@buyer.test", password: "correct-horse-9", licenseKey: demo.json.licenseKey });
    ok("register expired demo key -> 401 expired", r.status === 401 && r.json.code === "expired");
    r = await post("/auth/register", { email: "normal@buyer.test", password: "correct-horse-9", licenseKey: "DARKAI.invalid.invalid" });
    ok("register invalid key -> 401", r.status === 401 && r.json.valid === false);
    const reg = await post("/auth/register", { email: "Normal@Buyer.test", password: "correct-horse-9", licenseKey: paid2.json.licenseKey });
    ok("register paid account 201 + session key", reg.status === 201 && reg.json.valid === true &&
      reg.json.plan === "paid" && !!reg.json.licenseKey && reg.json.licenseKey !== paid2.json.licenseKey);
    ok("register masks email, no password returned", reg.json.emailMasked === "n***@buyer.test" &&
      !JSON.stringify(reg.json).includes("correct-horse-9"));
    r = await post("/auth/register", { email: "normal@buyer.test", password: "correct-horse-9", licenseKey: paid2.json.licenseKey });
    ok("duplicate account email -> 409", r.status === 409);
    r = await post("/license/validate", { licenseKey: reg.json.licenseKey });
    ok("session key validates as paid", r.status === 200 && r.json.plan === "paid");
    r = await post("/auth/login", { email: "normal@buyer.test", password: "wrong-password" });
    ok("login wrong password -> generic 401", r.status === 401 && /Invalid email or password/.test(r.json.error));
    r = await post("/auth/login", { email: "ghost@buyer.test", password: "correct-horse-9" });
    ok("login unknown email -> generic 401", r.status === 401 && /Invalid email or password/.test(r.json.error));
    r = await post("/auth/login", { email: "normal@buyer.test", password: "correct-horse-9" });
    ok("login ok -> fresh paid session key", r.status === 200 && r.json.plan === "paid" && !!r.json.licenseKey);
    const stored = fs.readFileSync(cfg.dataFile, "utf8");
    ok("store has scrypt hash, never plaintext password",
      stored.includes("scrypt$16384$8$1$") && !stored.includes("correct-horse-9"));
    r = await post("/admin/login", { username: "JahnaviG", password: "dummy-test-password-only" });
    ok("admin login still works after accounts", r.status === 200 && r.json.admin === true);
    r = await fetch(base + "/admin/stats", { headers: admin });
    ok("stats counts accounts", r.status === 200 && (await r.json()).stats.totalAccounts === 1);

    console.log("\n" + passed + " passed, 0 failed");
  } finally {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
main().catch((e) => { console.error("FAIL:", e.message); process.exit(1); });
