"use strict";
/* DARK AI license activation + private download delivery server.
   Zero dependencies, Node >= 18 (node:http + node:crypto only).

   Pricing (everything paid, no free tier):
     Demo  $10 one-time, 1 day only (24h hard cap), 50 uses, no refund,
           in-app/watermarked previews, NO downloads.
     Paid  $100/month, all downloads/exports.
   Manual PayPal flow: buyer pays gsavla1234@gmail.com and emails the
   receipt/transaction ID to gsavla6@gmail.com. The owner verifies the
   payment, then issues a signed license key with POST /admin/issue
   (or scripts/issue-license.js) and emails it to the buyer.

   License keys are HMAC-SHA256 signed tokens:
     DARKAI.<base64url payload>.<base64url signature>
   Payload: { sub, plan, iat, exp, jti, maxUses }
     sub = truncated SHA-256 of the buyer email (raw email is NOT in the
     key, so a leaked screenshot of a key does not reveal the email;
     the server-side record keeps the email for support/revocation).
   Because keys are signed, validation works even if the JSON store is
   lost (e.g. ephemeral disk); the store is needed for revocation,
   duplicate-transaction checks and the admin list. Use a persistent
   disk or migrate to Postgres/Supabase in Phase 2 (see README).

   Client compatibility (all three existing clients):
     Web     POST /license/validate { code }        -> { plan, expiresAt }
     Desktop POST /license/validate { licenseKey }  -> { valid, plan, expiresAt }
     MCP     POST /license/validate { licenseKey, product, version }
                                                    -> { plan, expiresAt }
   This server accepts licenseKey | code | key | license_key and returns
   a superset: { valid, plan, expiresAt, expiry, iat, exp, jti, maxUses,
   usesRemaining, product }. Invalid/expired/revoked keys return
   HTTP 401 with { valid:false, plan, error, code } — the web client
   throws on !ok, desktop checks r.ok && valid, MCP treats !res.ok as
   invalid, so 401 is handled correctly by all three. */
const http = require("node:http");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const DEMO_PRICE_USD = 10;
const PAID_PRICE_USD = 100;
const DEMO_DURATION_MS = 24 * 60 * 60 * 1000; // 1 day only, hard cap
const PAID_DURATION_MS = 31 * 24 * 60 * 60 * 1000; // monthly; renew = new key
const DEMO_MAX_USES = 50;
const DOWNLOAD_TOKEN_MS = 15 * 60 * 1000;
const SUPPORT_EMAIL = "gsavla6@gmail.com";
const PAYPAL_EMAIL = "gsavla1234@gmail.com";
const MAX_BODY_BYTES = 16 * 1024;
const DOWNLOAD_FILES = {
  desktop: { envUrl: "DESKTOP_DOWNLOAD_URL", dirName: "dark-ai-desktop.exe", label: "DARK AI desktop app (.exe)" },
  mcp: { envUrl: "MCP_DOWNLOAD_URL", dirName: "darkai-mcp.exe", label: "DARK AI MCP server (.exe)" }
};

/* ---------------- config ---------------- */
function configFromEnv(env) {
  env = env || process.env;
  return {
    port: Number(env.PORT) || 8787,
    host: env.HOST || "0.0.0.0",
    licenseSecret: env.LICENSE_SECRET || "",
    adminToken: env.ADMIN_TOKEN || "",
    adminUsername: env.ADMIN_USERNAME || "JahnaviG",
    adminPassword: env.ADMIN_PASSWORD || "", // secret env only; never in git/logs
    dataFile: env.DATA_FILE || path.join(__dirname, "..", "data", "licenses.json"),
    allowedOrigins: (env.ALLOWED_ORIGINS || "https://gsavla6-hue.github.io")
      .split(",").map((s) => s.trim()).filter(Boolean),
    downloadUrls: {
      desktop: env.DESKTOP_DOWNLOAD_URL || "",
      mcp: env.MCP_DOWNLOAD_URL || ""
    },
    downloadDir: env.DOWNLOAD_DIR || "",
    publicBaseUrl: (env.PUBLIC_BASE_URL || "").replace(/\/+$/, ""),
    rateLimitPerMinute: Number(env.RATE_LIMIT_PER_MINUTE) || 60,
    now: () => Date.now()
  };
}

/* ---------------- token helpers ---------------- */
const b64url = (buf) => Buffer.from(buf).toString("base64url");
function hmac(secret, data) {
  return crypto.createHmac("sha256", secret).update(data).digest();
}
function signToken(secret, prefix, payload) {
  const body = b64url(JSON.stringify(payload));
  const sig = b64url(hmac(secret, prefix + "." + body));
  return prefix + "." + body + "." + sig;
}
function verifyToken(secret, prefix, token) {
  if (typeof token !== "string") return null;
  const parts = token.trim().split(".");
  if (parts.length !== 3 || parts[0] !== prefix) return null;
  const expected = hmac(secret, prefix + "." + parts[1]);
  let given;
  try { given = Buffer.from(parts[2], "base64url"); } catch { return null; }
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    return payload && typeof payload === "object" ? payload : null;
  } catch { return null; }
}
function emailHash(email) {
  return crypto.createHash("sha256").update(String(email).trim().toLowerCase()).digest("hex").slice(0, 32);
}
/* Password hashing: scrypt (memory-hard KDF) + random per-user salt.
   A 32-bit hash would be trivially crackable; scrypt N=16384,r=8,p=1
   with a 16-byte salt and 64-byte output is the secure standard here.
   Plaintext passwords are never stored, logged or returned. */
const util = require("node:util");
const scryptAsync = util.promisify(crypto.scrypt);
const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64, maxmem: 64 * 1024 * 1024 };
async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = await scryptAsync(String(password), salt, SCRYPT.keylen,
    { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p, maxmem: SCRYPT.maxmem });
  return ["scrypt", SCRYPT.N, SCRYPT.r, SCRYPT.p,
    salt.toString("base64"), Buffer.from(hash).toString("base64")].join("$");
}
async function verifyPassword(password, stored) {
  try {
    const parts = String(stored || "").split("$");
    if (parts.length !== 6 || parts[0] !== "scrypt") return false;
    const N = Number(parts[1]), r = Number(parts[2]), p = Number(parts[3]);
    const salt = Buffer.from(parts[4], "base64");
    const expected = Buffer.from(parts[5], "base64");
    if (!N || !r || !p || !salt.length || !expected.length) return false;
    const hash = Buffer.from(await scryptAsync(String(password), salt, expected.length,
      { N, r, p, maxmem: SCRYPT.maxmem }));
    return hash.length === expected.length && crypto.timingSafeEqual(hash, expected);
  } catch { return false; }
}
function maskEmail(email) {
  const [user, domain] = String(email || "").split("@");
  if (!user || !domain) return "***";
  return user.slice(0, 1) + "***@" + domain;
}
function timingSafeStringEqual(a, b) {
  const ha = crypto.createHash("sha256").update(String(a || "")).digest();
  const hb = crypto.createHash("sha256").update(String(b || "")).digest();
  return crypto.timingSafeEqual(ha, hb);
}

/* ---------------- store (JSON file, atomic write) ---------------- */
function loadStore(dataFile) {
  try {
    const raw = fs.readFileSync(dataFile, "utf8");
    const data = JSON.parse(raw);
    if (data && Array.isArray(data.licenses)) {
      if (!data.meta || typeof data.meta !== "object") data.meta = { downloadTokensIssued: 0, lastDownloadAt: null };
      if (!Array.isArray(data.accounts)) data.accounts = [];
      return data;
    }
  } catch { /* missing/corrupt -> start empty; signed keys still validate */ }
  return { licenses: [], accounts: [], meta: { downloadTokensIssued: 0, lastDownloadAt: null } };
}
function saveStore(dataFile, store) {
  fs.mkdirSync(path.dirname(dataFile), { recursive: true });
  const tmp = dataFile + ".tmp-" + crypto.randomBytes(6).toString("hex");
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2));
  fs.renameSync(tmp, dataFile); // atomic on same filesystem
}

/* ---------------- license issuing / checking ---------------- */
function issueLicense(cfg, store, input) {
  const email = String(input.email || "").trim().toLowerCase();
  const plan = input.plan;
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "A valid buyer email is required.", status: 400 };
  if (plan !== "demo" && plan !== "paid") return { error: 'plan must be "demo" or "paid".', status: 400 };
  const expected = plan === "demo" ? DEMO_PRICE_USD : PAID_PRICE_USD;
  const amount = Number(input.amountUsd);
  if (!input.overrideAmount && amount !== expected) {
    return { error: "Amount mismatch: " + plan + " is $" + expected + " USD, got $" +
      (Number.isFinite(amount) ? amount : "?") + ". Pass overrideAmount:true only if you verified a different amount.", status: 400 };
  }
  const txn = String(input.paypalTxnId || "").trim();
  if (txn && !input.allowDuplicateTxn &&
      store.licenses.some((l) => l.paypalTxnId === txn && !l.revoked)) {
    return { error: "A license was already issued for PayPal transaction " + txn +
      ". Pass allowDuplicateTxn:true only for a genuine re-issue.", status: 409 };
  }
  const now = cfg.now();
  const iat = now;
  const exp = plan === "demo" ? iat + DEMO_DURATION_MS : iat + PAID_DURATION_MS;
  const payload = {
    sub: emailHash(email), plan, iat, exp,
    jti: crypto.randomUUID(),
    maxUses: plan === "demo" ? DEMO_MAX_USES : null
  };
  const licenseKey = signToken(cfg.licenseSecret, "DARKAI", payload);
  const record = {
    jti: payload.jti, email, subjectHash: payload.sub, plan,
    issuedAt: new Date(iat).toISOString(),
    expiresAt: new Date(exp).toISOString(),
    paypalTxnId: txn || null,
    amountUsd: Number.isFinite(amount) ? amount : expected,
    maxUses: payload.maxUses, validateCount: 0, lastValidatedAt: null,
    downloadTokensIssued: 0, lastDownloadAt: null,
    revoked: false, revokedAt: null
  };
  store.licenses.push(record);
  saveStore(cfg.dataFile, store);
  return { licenseKey, record, payload };
}

/* Returns { valid, plan, expiresAt, ... } or { valid:false, plan, error, code }.
   Demo expiry is hard-capped at iat + 24h even if a payload claimed longer. */
function checkLicense(cfg, store, key) {
  const payload = verifyToken(cfg.licenseSecret, "DARKAI", key);
  if (!payload || (payload.plan !== "demo" && payload.plan !== "paid") ||
      !Number.isFinite(payload.iat) || !Number.isFinite(payload.exp)) {
    return { valid: false, plan: "none", error: "Invalid license key.", code: "invalid_key" };
  }
  const exp = payload.plan === "demo"
    ? Math.min(payload.exp, payload.iat + DEMO_DURATION_MS)
    : payload.exp;
  const base = {
    plan: payload.plan,
    expiresAt: new Date(exp).toISOString(),
    expiry: new Date(exp).toISOString(),
    iat: payload.iat, exp, jti: payload.jti || null,
    maxUses: payload.maxUses == null ? null : payload.maxUses,
    /* The 50-use Demo limit is counted by the clients (web/desktop/MCP);
       validate is called on activation, not per use, so it does not
       decrement here. Server-side per-use metering is a Phase 2 item. */
    usesRemaining: payload.plan === "demo" ? DEMO_MAX_USES : null,
    product: "dark-ai"
  };
  const record = store.licenses.find((l) => l.jti === payload.jti);
  if (record && record.revoked) {
    return Object.assign({ valid: false, error: "This license has been revoked. Contact " + SUPPORT_EMAIL + ".", code: "revoked" }, base);
  }
  if (cfg.now() >= exp) {
    return Object.assign({ valid: false, error: payload.plan === "demo"
      ? "Demo expired (1 day only, no refund). Upgrade to Paid $100/month: pay via PayPal to " + PAYPAL_EMAIL + " and email the receipt to " + SUPPORT_EMAIL + "."
      : "Paid license expired. Renew ($100/month) via PayPal to " + PAYPAL_EMAIL + " and email the receipt to " + SUPPORT_EMAIL + ".",
      code: "expired" }, base);
  }
  return Object.assign({ valid: true }, base);
}

function activationEmail(cfg, record, licenseKey) {
  const demo = record.plan === "demo";
  const downloadUrl = cfg.publicBaseUrl ? cfg.publicBaseUrl + "/download" : "<license-server-url>/download";
  return [
    "Subject: Your DARK AI " + (demo ? "Demo" : "Paid") + " license — activation inside",
    "",
    "Thank you for buying DARK AI " + (demo ? "Demo ($10, 1 day only, no refund)" : "Paid ($100/month)") + ".",
    "",
    "Your license key (keep it private, do not share or post it):",
    licenseKey,
    "",
    "Plan: " + record.plan + "  |  Expires: " + record.expiresAt + " (UTC)",
    demo ? "Demo includes 50 uses, in-app/watermarked previews only, and no file downloads. The 24-hour clock is already running from issue time, so activate now."
         : "Paid includes all downloads and exports.",
    "",
    "Activate:",
    "1. Web: open https://gsavla6-hue.github.io/dark-ai/login.html , choose Demo/Premium, create your account with this email + a password + the license key below. Next time just login with email + password. (Or paste the key under Activate on the main site.)",
    "2. Desktop app: Settings -> Dark AI server URL = " + (cfg.publicBaseUrl || "<license-server-url>") +
      ", then License / Activation -> paste the key.",
    "3. MCP server: set DARKAI_LICENSE_SERVER_URL=" + (cfg.publicBaseUrl || "<license-server-url>") +
      " and DARKAI_LICENSE_KEY=<your key> in the MCP client config, then restart the client.",
    "",
    demo ? "Downloads are Paid only. To unlock the desktop/MCP .exe and all exports, upgrade to Paid $100/month: pay via PayPal to " + PAYPAL_EMAIL + " and email the receipt/transaction ID to " + SUPPORT_EMAIL + "."
         : "Download the desktop/MCP .exe (Paid only): open " + downloadUrl +
           " , paste your license key, choose the file. The download link it creates expires in 15 minutes; request a fresh one any time with your key. There are no public download links.",
    "",
    "Support: " + SUPPORT_EMAIL + " (include your activation email and PayPal transaction ID).",
    "Demo is non-refundable. Paid: cancel anytime; no refund for the current period unless required by law/payment provider."
  ].join("\n");
}

/* Admin-console views. /admin/users exposes only the hashed subject,
   never the raw buyer email stored in the record. */
function licenseStatus(cfg, l) {
  if (l.revoked) return "revoked";
  return cfg.now() >= Date.parse(l.expiresAt) ? "expired" : "active";
}
function adminStats(cfg, store) {
  const now = cfg.now();
  const day = 24 * 60 * 60 * 1000;
  const count = (fn) => store.licenses.filter(fn).length;
  const recordDownloads = store.licenses.reduce((n, l) => n + (l.downloadTokensIssued || 0), 0);
  const lastDownloads = store.licenses.map((l) => l.lastDownloadAt).filter(Boolean)
    .concat(store.meta && store.meta.lastDownloadAt ? [store.meta.lastDownloadAt] : []).sort();
  return {
    totalLicenses: store.licenses.length,
    totalAccounts: Array.isArray(store.accounts) ? store.accounts.length : 0,
    demo: count((l) => l.plan === "demo"),
    paid: count((l) => l.plan === "paid"),
    active: count((l) => licenseStatus(cfg, l) === "active"),
    expired: count((l) => licenseStatus(cfg, l) === "expired"),
    revoked: count((l) => !!l.revoked),
    issuedLast24h: count((l) => now - Date.parse(l.issuedAt) < day),
    issuedLast7d: count((l) => now - Date.parse(l.issuedAt) < 7 * day),
    downloadTokensIssued: recordDownloads + ((store.meta && store.meta.downloadTokensIssued) || 0),
    lastDownloadAt: lastDownloads.length ? lastDownloads[lastDownloads.length - 1] : null,
    revenueUsdRecorded: store.licenses.reduce((n, l) => n + (Number(l.amountUsd) || 0), 0),
    serverTime: new Date(now).toISOString()
  };
}
function adminUsers(cfg, store) {
  return store.licenses.map((l) => ({
    jti: l.jti,
    subjectHash: l.subjectHash || (l.email ? emailHash(l.email) : null),
    plan: l.plan, status: licenseStatus(cfg, l),
    issuedAt: l.issuedAt, expiresAt: l.expiresAt,
    uses: l.validateCount || 0,
    maxUses: l.maxUses !== undefined ? l.maxUses : (l.plan === "demo" ? DEMO_MAX_USES : null),
    lastValidatedAt: l.lastValidatedAt || null,
    downloadTokensIssued: l.downloadTokensIssued || 0,
    lastDownloadAt: l.lastDownloadAt || null,
    paypalTxnId: l.paypalTxnId || null,
    amountUsd: l.amountUsd, revoked: !!l.revoked, revokedAt: l.revokedAt || null
  }));
}

/* ---------------- HTTP server ---------------- */
function createServer(cfg) {
  cfg = Object.assign(configFromEnv({}), cfg || {});
  if (!cfg.licenseSecret || cfg.licenseSecret.length < 32) {
    throw new Error("LICENSE_SECRET env var is required (32+ chars). Run: node scripts/generate-secrets.js");
  }
  if (!cfg.adminToken || cfg.adminToken.length < 24) {
    throw new Error("ADMIN_TOKEN env var is required (24+ chars). Run: node scripts/generate-secrets.js");
  }
  const store = loadStore(cfg.dataFile);
  const buckets = new Map(); // ip+route -> [timestamps]

  function rateLimited(req, route, limit) {
    const ip = (req.socket && req.socket.remoteAddress) || "unknown";
    const key = ip + "|" + route;
    const now = cfg.now();
    const hits = (buckets.get(key) || []).filter((t) => now - t < 60000);
    hits.push(now);
    buckets.set(key, hits);
    return hits.length > (limit || cfg.rateLimitPerMinute);
  }
  function send(res, status, body, headers) {
    const data = typeof body === "string" ? body : JSON.stringify(body);
    res.writeHead(status, Object.assign({
      "Content-Type": typeof body === "string" ? "text/html; charset=utf-8" : "application/json",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer",
      "Cache-Control": "no-store"
    }, headers || {}));
    res.end(data);
  }
  function cors(req, res) {
    const origin = req.headers.origin;
    if (origin && cfg.allowedOrigins.includes(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
      res.setHeader("Vary", "Origin");
      return true;
    }
    return !origin; // non-browser clients (desktop/MCP/curl) have no Origin
  }
  function readBody(req) {
    return new Promise((resolve, reject) => {
      const chunks = [];
      let size = 0;
      req.on("data", (c) => {
        size += c.length;
        if (size > MAX_BODY_BYTES) { reject(new Error("body_too_large")); req.destroy(); return; }
        chunks.push(c);
      });
      req.on("end", () => {
        const raw = Buffer.concat(chunks).toString("utf8");
        if (!raw) return resolve({});
        const type = String(req.headers["content-type"] || "");
        if (type.includes("application/x-www-form-urlencoded")) {
          return resolve(Object.fromEntries(new URLSearchParams(raw)));
        }
        try { resolve(JSON.parse(raw)); } catch { reject(new Error("invalid_json")); }
      });
      req.on("error", reject);
    });
  }
  /* Admin endpoints accept EITHER the generated Bearer ADMIN_TOKEN OR
     the signed admin license key from POST /admin/login (admin:true,
     Paid, unexpired, unrevoked) — so the owner can use the Admin
     Console with just username/password. */
  function isAdmin(req) {
    const auth = String(req.headers.authorization || "");
    const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
    if (!token) return false;
    if (timingSafeStringEqual(token, cfg.adminToken)) return true;
    const payload = verifyToken(cfg.licenseSecret, "DARKAI", token);
    if (!payload || payload.admin !== true || payload.plan !== "paid") return false;
    if (!Number.isFinite(payload.exp) || cfg.now() >= payload.exp) return false;
    const record = store.licenses.find((l) => l.jti === payload.jti);
    return !(record && record.revoked);
  }
  function trackDownload(jti) {
    const at = new Date(cfg.now()).toISOString();
    const record = store.licenses.find((l) => l.jti === jti);
    if (record) {
      record.downloadTokensIssued = (record.downloadTokensIssued || 0) + 1;
      record.lastDownloadAt = at;
    } else {
      if (!store.meta) store.meta = { downloadTokensIssued: 0, lastDownloadAt: null };
      store.meta.downloadTokensIssued = (store.meta.downloadTokensIssued || 0) + 1;
      store.meta.lastDownloadAt = at;
    }
    try { saveStore(cfg.dataFile, store); } catch { /* tracking must not block downloads */ }
  }
  function keyFrom(body) {
    return String((body && (body.licenseKey || body.code || body.key || body.license_key)) || "").trim();
  }
  function downloadTarget(file) {
    const spec = DOWNLOAD_FILES[file];
    if (!spec) return null;
    if (cfg.downloadUrls[file]) return { redirect: cfg.downloadUrls[file] };
    if (cfg.downloadDir) {
      const p = path.join(cfg.downloadDir, spec.dirName); // fixed names: no traversal
      if (fs.existsSync(p)) return { filePath: p, fileName: spec.dirName };
    }
    return { unconfigured: true };
  }
  function serveDownload(req, res, file, tokenPayload) {
    const target = downloadTarget(file);
    if (!target) return send(res, 404, { valid: false, error: "Unknown file. Use desktop or mcp." });
    if (target.unconfigured) {
      return send(res, 503, { valid: false, error: "Download delivery is not configured yet on the server. Contact " + SUPPORT_EMAIL + "." });
    }
    if (target.redirect) {
      /* Redirect to the private URL configured by the owner (private
         GitHub release asset, R2/S3 signed URL, ...). The URL itself is
         never published in code or docs. */
      res.writeHead(302, { Location: target.redirect, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
      return res.end();
    }
    const stat = fs.statSync(target.filePath);
    res.writeHead(200, {
      "Content-Type": "application/octet-stream",
      "Content-Length": stat.size,
      "Content-Disposition": 'attachment; filename="' + target.fileName + '"',
      "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"
    });
    fs.createReadStream(target.filePath).pipe(res);
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    const route = url.pathname.replace(/\/+$/, "") || "/";
    try {
      if (req.method === "OPTIONS") { cors(req, res); res.writeHead(204); return res.end(); }
      cors(req, res);

      if (req.method === "GET" && route === "/health") {
        return send(res, 200, { ok: true, service: "dark-ai-license-server", time: new Date(cfg.now()).toISOString() });
      }

      if (req.method === "GET" && route === "/download") {
        return send(res, 200, downloadPage());
      }

      if (req.method === "POST" && route === "/license/validate") {
        if (rateLimited(req, "validate")) return send(res, 429, { valid: false, plan: "none", error: "Too many requests. Try again in a minute." });
        const body = await readBody(req);
        const result = checkLicense(cfg, store, keyFrom(body));
        if (result.valid && result.jti) {
          const record = store.licenses.find((l) => l.jti === result.jti);
          if (record) {
            record.validateCount = (record.validateCount || 0) + 1;
            record.lastValidatedAt = new Date(cfg.now()).toISOString();
            try { saveStore(cfg.dataFile, store); } catch { /* non-blocking */ }
          }
        }
        return send(res, result.valid ? 200 : 401, result);
      }

      if (req.method === "POST" && route === "/download/token") {
        if (rateLimited(req, "download")) return send(res, 429, { valid: false, error: "Too many requests. Try again in a minute." });
        const body = await readBody(req);
        const file = String(body.file || "");
        if (!DOWNLOAD_FILES[file]) return send(res, 400, { valid: false, error: 'file must be "desktop" or "mcp".' });
        const lic = checkLicense(cfg, store, keyFrom(body));
        if (!lic.valid) return send(res, 401, lic);
        if (lic.plan !== "paid") {
          return send(res, 403, { valid: false, plan: lic.plan, error: "Downloads are Paid only ($100/month). Demo is in-app/watermarked preview only, no downloads, no refund. Upgrade: pay via PayPal to " + PAYPAL_EMAIL + " and email the receipt to " + SUPPORT_EMAIL + "." });
        }
        const now = cfg.now();
        trackDownload(lic.jti);
        const token = signToken(cfg.licenseSecret, "DARKAID", {
          typ: "download", file, plan: "paid", jti: lic.jti,
          licenseExp: lic.exp, iat: now, exp: now + DOWNLOAD_TOKEN_MS
        });
        return send(res, 200, {
          valid: true, plan: "paid", file, token,
          downloadPath: "/download/" + file + "?token=" + encodeURIComponent(token),
          expiresAt: new Date(now + DOWNLOAD_TOKEN_MS).toISOString()
        });
      }

      /* Browser form: POST /download { licenseKey, file } -> file/redirect.
         Keeps the license key out of URLs/logs. */
      if (req.method === "POST" && route === "/download") {
        if (rateLimited(req, "download")) return send(res, 429, { valid: false, error: "Too many requests. Try again in a minute." });
        const body = await readBody(req);
        const file = String(body.file || "");
        if (!DOWNLOAD_FILES[file]) return send(res, 400, { valid: false, error: 'file must be "desktop" or "mcp".' });
        const lic = checkLicense(cfg, store, keyFrom(body));
        if (!lic.valid) return send(res, 401, lic);
        if (lic.plan !== "paid") {
          return send(res, 403, { valid: false, plan: lic.plan, error: "Downloads are Paid only ($100/month). Demo has no downloads. Upgrade via PayPal to " + PAYPAL_EMAIL + ", receipt to " + SUPPORT_EMAIL + "." });
        }
        return serveDownload(req, res, file, null);
      }

      if (req.method === "GET" && route.startsWith("/download/")) {
        const file = route.slice("/download/".length);
        if (!DOWNLOAD_FILES[file]) return send(res, 404, { valid: false, error: "Unknown file. Use desktop or mcp." });
        const payload = verifyToken(cfg.licenseSecret, "DARKAID", url.searchParams.get("token") || "");
        if (!payload || payload.typ !== "download" || payload.file !== file || payload.plan !== "paid") {
          return send(res, 401, { valid: false, error: "Invalid download token. Request a fresh one with your Paid license key." });
        }
        if (cfg.now() >= payload.exp || cfg.now() >= payload.licenseExp) {
          return send(res, 401, { valid: false, error: "Download token expired (15 minutes). Request a fresh one with your Paid license key." });
        }
        const record = store.licenses.find((l) => l.jti === payload.jti);
        if (record && record.revoked) return send(res, 403, { valid: false, error: "License revoked. Contact " + SUPPORT_EMAIL + "." });
        return serveDownload(req, res, file, payload);
      }

      /* User accounts: register once with activation key, then login
         with email+password. Password stored only as scrypt hash+salt.
         Login returns a FRESH signed session key (same plan/expiry/jti
         as the linked license, so revocation still applies) — the
         original activation key is never stored or returned. */
      if (req.method === "POST" && (route === "/auth/register" || route === "/auth/login")) {
        if (rateLimited(req, route, Math.min(cfg.rateLimitPerMinute, 20))) {
          return send(res, 429, { valid: false, error: "Too many attempts. Try again in a minute." });
        }
        if (!Array.isArray(store.accounts)) store.accounts = [];
        const body = await readBody(req);
        const email = String(body.email || "").trim().toLowerCase();
        const password = String(body.password || "");
        const sessionFor = (account) => {
          const payload = { sub: emailHash(account.email), plan: account.plan,
            iat: cfg.now(), exp: account.licenseExp, jti: account.licenseJti,
            maxUses: account.maxUses, typ: "session" };
          return { valid: true, plan: account.plan,
            licenseKey: signToken(cfg.licenseSecret, "DARKAI", payload),
            expiresAt: new Date(account.licenseExp).toISOString(),
            maxUses: account.maxUses, emailMasked: maskEmail(account.email) };
        };
        if (route === "/auth/register") {
          if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
            return send(res, 400, { valid: false, error: "A valid email is required." });
          }
          if (password.length < 8) {
            return send(res, 400, { valid: false, error: "Password must be at least 8 characters." });
          }
          const key = keyFrom(body);
          const lic = checkLicense(cfg, store, key);
          if (!lic.valid) return send(res, 401, { valid: false, plan: lic.plan, code: lic.code,
            error: lic.error || "Invalid or expired activation key." });
          const payload = verifyToken(cfg.licenseSecret, "DARKAI", key);
          if (!payload || payload.admin === true) {
            return send(res, 400, { valid: false, error: "Use a Demo/Premium activation key, not an admin key." });
          }
          if (payload.sub !== emailHash(email)) {
            return send(res, 400, { valid: false,
              error: "This activation key was issued for a different email. Register with the email used at purchase." });
          }
          if (store.accounts.some((a) => a.email === email)) {
            return send(res, 409, { valid: false, error: "An account already exists for this email. Please login instead." });
          }
          if (store.accounts.some((a) => a.licenseJti === lic.jti)) {
            return send(res, 409, { valid: false, error: "This activation key is already linked to an account. Please login." });
          }
          const account = {
            id: crypto.randomUUID(), email, subjectHash: emailHash(email),
            passwordHash: await hashPassword(password),
            licenseJti: lic.jti, plan: lic.plan, licenseExp: lic.exp,
            maxUses: lic.maxUses, createdAt: new Date(cfg.now()).toISOString(),
            lastLoginAt: new Date(cfg.now()).toISOString()
          };
          store.accounts.push(account);
          saveStore(cfg.dataFile, store);
          return send(res, 201, sessionFor(account));
        }
        /* login: generic 401 for unknown email / wrong password, with a
           dummy scrypt verify so timing does not reveal which. */
        const account = store.accounts.find((a) => a.email === email);
        const passOk = account
          ? await verifyPassword(password, account.passwordHash)
          : await verifyPassword(password,
              "scrypt$16384$8$1$" + Buffer.alloc(16).toString("base64") + "$" +
              Buffer.alloc(64).toString("base64"));
        if (!account || !passOk) {
          return send(res, 401, { valid: false, error: "Invalid email or password." });
        }
        const record = store.licenses.find((l) => l.jti === account.licenseJti);
        if (record && record.revoked) {
          return send(res, 403, { valid: false, plan: account.plan, code: "revoked",
            error: "This license has been revoked. Contact " + SUPPORT_EMAIL + "." });
        }
        if (cfg.now() >= account.licenseExp) {
          return send(res, 401, { valid: false, plan: account.plan, code: "expired",
            error: account.plan === "demo"
              ? "Demo expired (1 day only, no refund). Buy a new Demo or Paid $100/month via PayPal to " + PAYPAL_EMAIL + ", receipt to " + SUPPORT_EMAIL + "."
              : "Paid license expired. Renew ($100/month) via PayPal to " + PAYPAL_EMAIL + ", receipt to " + SUPPORT_EMAIL + "." });
        }
        account.lastLoginAt = new Date(cfg.now()).toISOString();
        try { saveStore(cfg.dataFile, store); } catch { /* non-blocking */ }
        return send(res, 200, sessionFor(account));
      }

      /* Owner admin login: username/password checked server-side against
         ADMIN_USERNAME / ADMIN_PASSWORD env vars (password is a Render
         secret, never in code). Fail closed when ADMIN_PASSWORD is unset.
         On success returns a signed Paid key (31 days) so existing
         web/desktop/MCP validation unlocks full features. Credentials
         are never logged. */
      if (req.method === "POST" && route === "/admin/login") {
        if (rateLimited(req, "admin-login")) return send(res, 429, { valid: false, error: "Too many login attempts. Try again in a minute." });
        if (!cfg.adminPassword) return send(res, 503, { valid: false, error: "Admin login is not configured on the server yet (ADMIN_PASSWORD env var missing)." });
        const body = await readBody(req);
        const userOk = timingSafeStringEqual(String(body.username || ""), cfg.adminUsername);
        const passOk = timingSafeStringEqual(String(body.password || ""), cfg.adminPassword);
        if (!userOk || !passOk) return send(res, 401, { valid: false, error: "Invalid admin username or password." });
        const now = cfg.now();
        const payload = { sub: emailHash("admin"), plan: "paid", iat: now, exp: now + PAID_DURATION_MS,
          jti: crypto.randomUUID(), maxUses: 100000, admin: true };
        const licenseKey = signToken(cfg.licenseSecret, "DARKAI", payload);
        return send(res, 200, { valid: true, plan: "paid", admin: true, licenseKey,
          expiresAt: new Date(payload.exp).toISOString(), maxUses: payload.maxUses });
      }

      if (route.startsWith("/admin/")) {
        if (rateLimited(req, "admin")) return send(res, 429, { error: "Too many requests." });
        if (!isAdmin(req)) return send(res, 401, { error: "Admin authorization required (Bearer ADMIN_TOKEN or admin login key)." });

        if (req.method === "POST" && route === "/admin/issue") {
          const body = await readBody(req);
          const issued = issueLicense(cfg, store, body);
          if (issued.error) return send(res, issued.status || 400, { error: issued.error });
          return send(res, 201, {
            licenseKey: issued.licenseKey,
            plan: issued.record.plan,
            email: issued.record.email,
            expiresAt: issued.record.expiresAt,
            jti: issued.record.jti,
            activationEmail: activationEmail(cfg, issued.record, issued.licenseKey)
          });
        }
        if (req.method === "POST" && route === "/admin/revoke") {
          const body = await readBody(req);
          let jti = String(body.jti || "");
          if (!jti && keyFrom(body)) {
            const payload = verifyToken(cfg.licenseSecret, "DARKAI", keyFrom(body));
            if (payload) jti = payload.jti || "";
          }
          const record = store.licenses.find((l) => l.jti === jti);
          if (!record) return send(res, 404, { error: "License record not found (unknown jti). Signed keys without a server record cannot be revoked until the store is restored." });
          record.revoked = true;
          record.revokedAt = new Date(cfg.now()).toISOString();
          saveStore(cfg.dataFile, store);
          return send(res, 200, { revoked: true, jti: record.jti, email: record.email, plan: record.plan });
        }
        if (req.method === "GET" && route === "/admin/stats") {
          return send(res, 200, { stats: adminStats(cfg, store) });
        }
        if (req.method === "GET" && route === "/admin/users") {
          return send(res, 200, { users: adminUsers(cfg, store) });
        }
        if (req.method === "GET" && route === "/admin/licenses") {
          return send(res, 200, { licenses: store.licenses.map((l) => ({
            jti: l.jti, email: l.email, subjectHash: l.subjectHash || (l.email ? emailHash(l.email) : null),
            plan: l.plan, status: licenseStatus(cfg, l), issuedAt: l.issuedAt,
            expiresAt: l.expiresAt, paypalTxnId: l.paypalTxnId,
            amountUsd: l.amountUsd, revoked: l.revoked,
            validateCount: l.validateCount || 0,
            downloadTokensIssued: l.downloadTokensIssued || 0,
            lastDownloadAt: l.lastDownloadAt || null
          })) });
        }
        return send(res, 404, { error: "Unknown admin route." });
      }

      return send(res, 404, { error: "Not found. Routes: GET /health, POST /auth/register, POST /auth/login, POST /license/validate, POST /download/token, GET /download" });
    } catch (err) {
      if (err && err.message === "body_too_large") return send(res, 413, { error: "Request body too large." });
      if (err && err.message === "invalid_json") return send(res, 400, { error: "Invalid JSON body." });
      /* Never log license keys or admin tokens. */
      console.error("request error:", err && err.message ? err.message : "unknown");
      return send(res, 500, { error: "Server error. Contact " + SUPPORT_EMAIL + "." });
    }
  });
  server.darkaiStore = store;
  server.darkaiConfig = cfg;
  return server;
}

function downloadPage() {
  return "<!DOCTYPE html><html lang=\"en\"><head><meta charset=\"utf-8\">" +
    "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">" +
    "<title>DARK AI — Paid download</title>" +
    "<style>body{font-family:system-ui,sans-serif;background:#0b0b12;color:#f2f2f8;display:grid;place-items:center;min-height:100vh;margin:0}" +
    "main{max-width:520px;width:92%;background:#151522;border:1px solid #2c2c44;border-radius:16px;padding:28px}" +
    "input,select,button{width:100%;padding:12px;margin:8px 0;border-radius:10px;border:1px solid #3a3a58;background:#0f0f1a;color:#f2f2f8;box-sizing:border-box}" +
    "button{background:linear-gradient(90deg,#7c3aed,#db2777);border:0;font-weight:700;cursor:pointer}p{color:#b9b9cc;line-height:1.5}</style></head>" +
    "<body><main><h1>⬛ DARK AI download</h1>" +
    "<p>Downloads are <strong>Paid only ($100/month)</strong>. Demo ($10, 1 day, no refund) is in-app preview only with no downloads. " +
    "Paste your Paid license key — it is sent by POST, never in the URL.</p>" +
    "<form method=\"POST\" action=\"/download\">" +
    "<label>License key<input name=\"licenseKey\" required autocomplete=\"off\" placeholder=\"DARKAI....\"></label>" +
    "<label>File<select name=\"file\"><option value=\"desktop\">Desktop app (.exe)</option>" +
    "<option value=\"mcp\">MCP server (.exe)</option></select></label>" +
    "<button type=\"submit\">Download</button></form>" +
    "<p>No license yet? Pay via PayPal to " + PAYPAL_EMAIL + " and email the receipt/transaction ID to " + SUPPORT_EMAIL + ".</p>" +
    "</main></body></html>";
}

if (require.main === module) {
  const cfg = configFromEnv();
  const server = createServer(cfg);
  server.listen(cfg.port, cfg.host, () => {
    console.log("DARK AI license server listening on " + cfg.host + ":" + cfg.port);
  });
}

module.exports = {
  createServer, configFromEnv, issueLicense, checkLicense,
  signToken, verifyToken, activationEmail, loadStore, saveStore, adminStats, adminUsers,
  hashPassword, verifyPassword, maskEmail,
  DEMO_PRICE_USD, PAID_PRICE_USD, DEMO_DURATION_MS, PAID_DURATION_MS, DEMO_MAX_USES
};
