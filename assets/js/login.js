"use strict";
/* DARK AI single login. One identifier + password for everyone;
   permissions come from the server: admin username -> /admin/login
   (all features), email -> /auth/login (Demo/Premium plan).
   Passwords are sent once over HTTPS, stored server-side only as
   scrypt hashes, never stored/logged in the browser; fields are
   cleared immediately after submit. */
const SERVER = "https://dark-ai-license.onrender.com";
const ADMIN_USERNAME = "jahnaviG".toLowerCase();
const DEMO_DURATION_MS = 24 * 60 * 60 * 1000;
const $ = (id) => document.getElementById(id);

function setStatus(id, msg, kind) {
  const el = $(id);
  el.textContent = msg || "";
  el.className = "status" + (kind ? " " + kind : "");
}
document.querySelectorAll("[data-toggle]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const input = $(btn.getAttribute("data-toggle"));
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    btn.textContent = show ? "Hide" : "Show";
    input.focus();
  });
});
$("toggleRegister").addEventListener("click", (ev) => {
  ev.preventDefault();
  $("registerBox").classList.toggle("hidden");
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
    throw new Error(data.error || "Invalid login. Please check and try again.");
  }
  return data;
}

/* Store plan + signed session key like the dashboard expects, then enter. */
function enterDashboard(data, isAdmin) {
  localStorage.setItem("darkai_plan", isAdmin ? "paid" : data.plan);
  localStorage.setItem("darkai_license_key", data.licenseKey);
  localStorage.setItem("darkai_license_expires_at", data.expiresAt || "");
  localStorage.removeItem("darkai_owner_preview");
  if (isAdmin) {
    sessionStorage.setItem("darkai_admin_key", data.licenseKey);
    localStorage.removeItem("darkai_demo");
  } else if (data.plan === "demo") {
    sessionStorage.removeItem("darkai_admin_key");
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
    sessionStorage.removeItem("darkai_admin_key");
    localStorage.removeItem("darkai_demo");
  }
  location.href = "dashboard.html";
}

$("loginForm").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const btn = $("loginBtn"); btn.disabled = true;
  const identifier = $("identifier").value.trim();
  const password = $("password").value;
  $("password").value = "";
  setStatus("loginStatus", "Logging in… first attempt may take ~50s while the free server wakes up.");
  try {
    if (identifier.toLowerCase() === ADMIN_USERNAME) {
      const data = await postJson("/admin/login", { username: identifier, password });
      if (!data.licenseKey) throw new Error("Invalid login. Please check and try again.");
      setStatus("loginStatus", "Welcome back 👑 Opening dashboard…", "ok");
      enterDashboard(data, true);
    } else {
      const data = await postJson("/auth/login", { email: identifier, password });
      if (!data.licenseKey) throw new Error("Invalid login. Please check and try again.");
      setStatus("loginStatus", "Welcome back ✅ Opening dashboard…", "ok");
      enterDashboard(data, false);
    }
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
    $("registerKey").value = "";
    setStatus("registerStatus", "Account created ✅ Opening dashboard…", "ok");
    enterDashboard(data, false);
  } catch (e) {
    setStatus("registerStatus", e.message, "err");
    btn.disabled = false;
  }
});
