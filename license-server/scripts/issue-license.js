"use strict";
/* Owner CLI: issue a license after verifying a PayPal payment.
 *
 * Preferred (server deployed):
 *   LICENSE_SERVER_URL=https://your-server ADMIN_TOKEN=... \
 *   node scripts/issue-license.js --email buyer@example.com --plan demo \
 *     --txn PAYPAL_TXN_ID --amount 10
 *   (plan paid -> --amount 100)
 *
 * Direct/local (same LICENSE_SECRET + DATA_FILE as the server):
 *   LICENSE_SECRET=... node scripts/issue-license.js --email ... --plan paid --txn ... --amount 100
 *
 * Prints the license key + ready-to-send activation email. */
const { configFromEnv, issueLicense, activationEmail, loadStore } = require("../src/index.js");

function arg(name) {
  const i = process.argv.indexOf("--" + name);
  return i >= 0 ? process.argv[i + 1] : "";
}
async function main() {
  const input = {
    email: arg("email"), plan: arg("plan"),
    paypalTxnId: arg("txn"), amountUsd: Number(arg("amount")),
    overrideAmount: process.argv.includes("--override-amount"),
    allowDuplicateTxn: process.argv.includes("--allow-duplicate-txn")
  };
  if (!input.email || !input.plan || !arg("amount")) {
    console.error("Usage: node scripts/issue-license.js --email buyer@example.com --plan demo|paid --txn PAYPAL_TXN_ID --amount 10|100 [--override-amount]");
    process.exit(2);
  }
  const serverUrl = (process.env.LICENSE_SERVER_URL || "").replace(/\/+$/, "");
  if (serverUrl) {
    if (!process.env.ADMIN_TOKEN) { console.error("ADMIN_TOKEN env var is required with LICENSE_SERVER_URL."); process.exit(2); }
    const res = await fetch(serverUrl + "/admin/issue", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + process.env.ADMIN_TOKEN },
      body: JSON.stringify(input)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { console.error("Issue failed (" + res.status + "):", data.error || data); process.exit(1); }
    console.log("License key:", data.licenseKey);
    console.log("Plan:", data.plan, "| Expires:", data.expiresAt);
    console.log("\n--- Send this email to the buyer ---\n" + data.activationEmail);
    return;
  }
  const cfg = configFromEnv();
  if (!cfg.licenseSecret) {
    console.error("Set LICENSE_SERVER_URL + ADMIN_TOKEN (preferred), or LICENSE_SECRET for direct local issue.");
    process.exit(2);
  }
  cfg.publicBaseUrl = cfg.publicBaseUrl || "";
  const store = loadStore(cfg.dataFile);
  const issued = issueLicense(cfg, store, input);
  if (issued.error) { console.error("Issue failed:", issued.error); process.exit(1); }
  console.log("License key:", issued.licenseKey);
  console.log("Plan:", issued.record.plan, "| Expires:", issued.record.expiresAt);
  console.log("\n--- Send this email to the buyer ---\n" + activationEmail(cfg, issued.record, issued.licenseKey));
}
main().catch((e) => { console.error(e.message || e); process.exit(1); });
