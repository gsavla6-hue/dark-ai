"use strict";
/* DARK AI Owner Admin Console.
   Login: POST /admin/login (username/password checked server-side).
   Only the returned signed admin key is kept, in sessionStorage
   (cleared on logout/tab close). The password is never stored or logged. */
const SERVER = "https://dark-ai-license.onrender.com";
const KEY_STORAGE = "darkai_admin_key";
const $ = (id) => document.getElementById(id);
let users = [];

function adminKey() { return sessionStorage.getItem(KEY_STORAGE) || ""; }
function setStatus(id, msg, kind) {
  const el = $(id); if (!el) return;
  el.textContent = msg || "";
  el.className = "status" + (kind ? " " + kind : "");
}
function esc(v) {
  return String(v == null ? "" : v).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function fmtDate(v) {
  if (!v) return "—";
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? esc(v) : d.toLocaleString();
}
async function api(path, opts) {
  opts = opts || {};
  const headers = Object.assign({ "Content-Type": "application/json" }, opts.headers || {});
  if (opts.auth !== false && adminKey()) headers.Authorization = "Bearer " + adminKey();
  let res;
  try {
    res = await fetch(SERVER + path, {
      method: opts.method || "GET", headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });
  } catch (e) {
    throw new Error("Cannot reach the license server. It may be waking up (free Render, ~50s) — wait and retry.");
  }
  let data = {};
  try { data = await res.json(); } catch { /* non-JSON */ }
  if (!res.ok) {
    if (res.status === 401) throw new Error(data.error || "Not authorized. Please login again.");
    if (res.status === 503) throw new Error(data.error || "Server not configured yet (admin password env missing on Render).");
    throw new Error(data.error || ("Request failed (" + res.status + ")."));
  }
  return data;
}

async function checkHealth() {
  setStatus("healthStatus", "Checking server health… (free server may take ~50s to wake)");
  try {
    const res = await fetch(SERVER + "/health");
    const data = await res.json();
    if (res.ok && data.ok) setStatus("healthStatus", "🟢 License server is live · " + fmtDate(data.time), "ok");
    else setStatus("healthStatus", "🟠 Server responded but health is not ok.", "err");
  } catch {
    setStatus("healthStatus", "🔴 Server unreachable right now — it may be waking up (free Render spin-down). Wait ~50s and refresh.", "err");
  }
}

function showDashboard(show) {
  $("dashboard").classList.toggle("hidden", !show);
  $("loginPanel").classList.toggle("hidden", show);
  $("logoutBtn").classList.toggle("hidden", !show);
}

const STAT_CARDS = [
  ["totalLicenses", "Total licenses", ""],
  ["paid", "Paid users", "gold"],
  ["demo", "Demo users", "cy"],
  ["active", "Active", "ok"],
  ["expired", "Expired", ""],
  ["revoked", "Revoked", "bad"],
  ["issuedLast24h", "Issued last 24h", "cy"],
  ["issuedLast7d", "Issued last 7d", "cy"],
  ["downloadTokensIssued", "Download tokens", "gold"],
  ["revenueUsdRecorded", "Recorded revenue (USD)", "ok"]
];
function renderStats(stats) {
  $("statCards").innerHTML = STAT_CARDS.map(([key, label, cls]) =>
    '<div class="card ' + cls + '"><div class="num">' + esc(stats[key] == null ? 0 : stats[key]) +
    '</div><div class="lbl">' + esc(label) + "</div></div>").join("") +
    '<div class="card"><div class="num" style="font-size:1rem;padding-top:.6rem">' +
    esc(fmtDate(stats.lastDownloadAt)) + '</div><div class="lbl">Last download token</div></div>';
}

function renderUsers() {
  const q = $("searchBox").value.trim().toLowerCase();
  const plan = $("planFilter").value;
  const status = $("statusFilter").value;
  const rows = users.filter((u) =>
    (!plan || u.plan === plan) && (!status || u.status === status) &&
    (!q || [u.subjectHash, u.paypalTxnId, u.jti].join(" ").toLowerCase().includes(q)));
  $("usersBody").innerHTML = rows.length ? rows.map((u) =>
    "<tr><td class=\"mono\" title=\"" + esc(u.subjectHash) + "\">" + esc(String(u.subjectHash || "").slice(0, 12)) + "…</td>" +
    '<td><span class="badge ' + esc(u.plan) + '">' + esc(u.plan) + "</span></td>" +
    '<td><span class="badge ' + esc(u.status) + '">' + esc(u.status) + "</span></td>" +
    "<td>" + esc(fmtDate(u.issuedAt)) + "</td><td>" + esc(fmtDate(u.expiresAt)) + "</td>" +
    "<td>" + esc(u.uses) + (u.maxUses ? " / " + esc(u.maxUses) : " / ∞") + "</td>" +
    "<td>" + esc(u.downloadTokensIssued || 0) + "</td>" +
    "<td>$" + esc(u.amountUsd == null ? "—" : u.amountUsd) + "<br><span class=\"mono\">" + esc(u.paypalTxnId || "—") + "</span></td>" +
    "<td>" + (u.revoked ? "—" :
      '<button class="btn danger small" type="button" data-revoke="' + esc(u.jti) + '">Revoke</button>') +
    "</td></tr>").join("")
    : '<tr><td colspan="9">No users match. Issue a license above after a verified payment.</td></tr>';
  setStatus("usersStatus", rows.length + " of " + users.length + " license(s) shown.");
}

async function refresh() {
  setStatus("statsStatus", "Loading… (server may be waking, ~50s on free Render)");
  try {
    const [statsRes, usersRes] = await Promise.all([api("/admin/stats"), api("/admin/users")]);
    renderStats(statsRes.stats || {});
    users = usersRes.users || [];
    renderUsers();
    setStatus("statsStatus", "Updated " + new Date().toLocaleTimeString() + ".", "ok");
    checkHealth();
  } catch (e) {
    setStatus("statsStatus", e.message, "err");
    if (/login again/i.test(e.message)) { sessionStorage.removeItem(KEY_STORAGE); showDashboard(false); }
  }
}

$("loginForm").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const btn = $("loginBtn"); btn.disabled = true;
  setStatus("loginStatus", "Logging in… first attempt may take ~50s while the free server wakes up.");
  try {
    const data = await api("/admin/login", {
      method: "POST", auth: false,
      body: { username: $("adminUsername").value.trim(), password: $("adminPassword").value }
    });
    $("adminPassword").value = "";
    if (!data.licenseKey) throw new Error("Login succeeded but no admin key returned.");
    sessionStorage.setItem(KEY_STORAGE, data.licenseKey);
    setStatus("loginStatus", "Welcome back, owner 👑", "ok");
    showDashboard(true);
    await refresh();
  } catch (e) {
    $("adminPassword").value = "";
    setStatus("loginStatus", e.message, "err");
  } finally { btn.disabled = false; }
});

$("logoutBtn").addEventListener("click", () => {
  sessionStorage.removeItem(KEY_STORAGE);
  users = []; showDashboard(false);
  setStatus("loginStatus", "Logged out. Admin key cleared from this tab.");
});
$("refreshBtn").addEventListener("click", refresh);
["searchBox", "planFilter", "statusFilter"].forEach((id) =>
  $(id).addEventListener("input", renderUsers));

$("issuePlan").addEventListener("change", () => {
  $("issueAmount").value = $("issuePlan").value === "paid" ? "100" : "10";
});
$("issueForm").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const btn = $("issueBtn"); btn.disabled = true;
  setStatus("issueStatus", "Issuing…");
  try {
    const data = await api("/admin/issue", { method: "POST", body: {
      email: $("issueEmail").value.trim(), plan: $("issuePlan").value,
      amountUsd: Number($("issueAmount").value), paypalTxnId: $("issueTxn").value.trim()
    }});
    $("issueKey").value = data.licenseKey || "";
    $("issueEmailText").value = data.activationEmail || "";
    $("issueResult").classList.remove("hidden");
    setStatus("issueStatus", "✅ " + data.plan + " license issued, expires " + fmtDate(data.expiresAt) +
      ". Email the key/activation text to the buyer.", "ok");
    await refresh();
  } catch (e) { setStatus("issueStatus", e.message, "err"); }
  finally { btn.disabled = false; }
});

$("usersBody").addEventListener("click", async (ev) => {
  const btn = ev.target.closest("[data-revoke]");
  if (!btn) return;
  if (!confirm("Revoke this license? The user will lose access immediately.")) return;
  btn.disabled = true;
  try {
    await api("/admin/revoke", { method: "POST", body: { jti: btn.getAttribute("data-revoke") } });
    await refresh();
  } catch (e) { setStatus("usersStatus", e.message, "err"); btn.disabled = false; }
});

checkHealth();
if (adminKey()) { showDashboard(true); refresh(); }
