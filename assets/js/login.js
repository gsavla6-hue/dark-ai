"use strict";
/* DARK AI unified login: Demo / Premium / Admin.
   Passwords are sent once over HTTPS to the license server, which
   stores only a scrypt hash + random salt. Passwords are never
   stored, logged or kept in browser storage by this page; fields
   are cleared immediately after submit. */
const SERVER = "https://dark-ai-license.onrender.com";
const DEMO_DURATION_MS = 24 * 60 * 60 * 1000;
const $ = (id) => document.getElementById(id);
let activeTab = "demo"; // demo | paid | admin

function setStatus(id, msg, kind) {
  const el = $(id);
  el.textContent = msg || "";
  el.className = "status" + (kind ? " " + kind : "");
}
function selectTab(tab) {
  activeTab = tab;
  ["demo", "paid", "admin"].forEach((t) => {
    $("tab-" + t).setAttribute("aria-selected", t === tab ? "true" : "false");
  });
  $("userPanel").classList.toggle("hidden", tab === "admin");
  $("adminPanel").classList.toggle("hidden", tab !== "admin");
  $("loginBtn").textContent = tab === "demo" ? "🎟️ Login to Demo" : "💎 Login to Premium";
  if (location.hash !== "#" + tab) history.replaceState(null, "", "#" + tab);
}
["demo", "paid", "admin"].forEach((t) =>
  $("tab-" + t).addEventListener("click", () => selectTab(t)));
const startTab = (location.hash || "").replace("#", "");
selectTab(["demo", "paid", "admin"].includes(startTab) ? startTab : "demo");

/* Show/hide password toggles */
document.querySelectorAll("[data-toggle]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const input = $(btn.getAttribute("data-toggle"));
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    btn.textContent = show ? "Hide" : "Show";
    input.focus();
  });
});

async function postJson(path, body) {
  let res;
  try {
    res = await fetch(SERVER + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
  } catch (e) {
    throw new Error("Could not reach the login server. It may be waking up (~50s on free hosting) — wait a moment and try again.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.valid === false) {
    throw new Error(data.error || ("Login failed (" + res.status + ")."));
  }
  return data;
}

/* Store plan + signed session key exactly like the main site expects,
   then enter the app. Demo use-count is preserved across logins for
   the same demo expiry. */
function enterApp(data) {
  localStorage.setItem("darkai_plan", data.plan);
  localStorage.setItem("darkai_license_key", data.licenseKey);
  localStorage.setItem("darkai_license_expires_at", data.expiresAt || "");
  localStorage.removeItem("darkai_owner_preview");
  if (data.plan === "demo") {
    const expiry = Date.parse(data.expiresAt || "") || (Date.now() + DEMO_DURATION_MS);
    let count = 0;
    try {
      const prev = JSON.parse(localStorage.getItem("darkai_demo") || "{}");
      if (Number(prev.expiresAt) === expiry) count = Number(prev.count) || 0;
    } catch (e) { /* fresh demo state */ }
    localStorage.setItem("darkai_demo", JSON.stringify({
      activatedAt: expiry - DEMO_DURATION_MS, expiresAt: expiry, count
    }));
  } else {
    localStorage.removeItem("darkai_demo");
  }
  location.href = "./";
}
function checkTabPlan(data) {
  if (data.plan !== activeTab) {
    throw new Error("This account is " + (data.plan === "demo" ? "Demo" : "Premium") +
      " — please use the " + (data.plan === "demo" ? "🎟️ Demo" : "💎 Premium") + " tab to login.");
  }
}

$("loginForm").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const btn = $("loginBtn"); btn.disabled = true;
  const email = $("loginEmail").value.trim();
  const password = $("loginPassword").value;
  $("loginPassword").value = "";
  setStatus("loginStatus", "Logging in… first attempt may take ~50s while the free server wakes up.");
  try {
    const data = await postJson("/auth/login", { email, password });
    checkTabPlan(data);
    setStatus("loginStatus", "Welcome back ✅ Opening DARK AI…", "ok");
    enterApp(data);
  } catch (e) {
    setStatus("loginStatus", e.message, "err");
    btn.disabled = false;
  }
});

$("registerForm").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const email = $("registerEmail").value.trim();
  const password = $("registerPassword").value;
  const confirm = $("registerConfirm").value;
  const licenseKey = $("registerKey").value.trim();
  $("registerPassword").value = "";
  $("registerConfirm").value = "";
  if (password.length < 8) {
    setStatus("registerStatus", "Password must be at least 8 characters.", "err"); return;
  }
  if (password !== confirm) {
    setStatus("registerStatus", "Passwords do not match. Please type them again.", "err"); return;
  }
  const btn = $("registerBtn"); btn.disabled = true;
  setStatus("registerStatus", "Creating your account… first attempt may take ~50s while the free server wakes up.");
  try {
    const data = await postJson("/auth/register", { email, password, licenseKey });
    checkTabPlan(data);
    $("registerKey").value = "";
    setStatus("registerStatus", "Account created ✅ Opening DARK AI…", "ok");
    enterApp(data);
  } catch (e) {
    setStatus("registerStatus", e.message, "err");
    btn.disabled = false;
  }
});

$("adminLoginForm").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const btn = $("adminLoginBtn"); btn.disabled = true;
  const username = $("adminUsername").value.trim();
  const password = $("adminPassword").value;
  $("adminPassword").value = "";
  setStatus("adminStatus", "Logging in… first attempt may take ~50s while the free server wakes up.");
  try {
    const data = await postJson("/admin/login", { username, password });
    if (!data.licenseKey) throw new Error("Admin login failed.");
    /* Admin Console reads the key from sessionStorage; main site gets
       full Paid features via localStorage like its own admin form. */
    sessionStorage.setItem("darkai_admin_key", data.licenseKey);
    localStorage.setItem("darkai_plan", "paid");
    localStorage.setItem("darkai_license_key", data.licenseKey);
    localStorage.setItem("darkai_license_expires_at", data.expiresAt || "");
    localStorage.removeItem("darkai_owner_preview");
    localStorage.removeItem("darkai_demo");
    setStatus("adminStatus", "Welcome back, owner 👑 Opening Admin Console…", "ok");
    location.href = "admin.html";
  } catch (e) {
    setStatus("adminStatus", e.message, "err");
    btn.disabled = false;
  }
});
