# DARK AI License Server — activation + private downloads

Zero-dependency Node ≥ 18 server that lets PayPal buyers actually activate
DARK AI and (Paid only) download the `.exe` files securely.

**Pricing:** Demo **$10 one-time, 1 day only, no refund**, 50 uses,
in-app/watermarked previews, **no downloads**. Paid **$100/month**, all
downloads/exports. Everything is paid; there is no free tier.

**Manual payment flow (current):** buyer pays PayPal **gsavla1234@gmail.com**
(note: buyer email + plan + Dark AI username/email), emails receipt +
transaction ID to **gsavla6@gmail.com**. Owner verifies, issues a signed
license key here, emails it to the buyer. Activation is manual, not instant.

## How keys work

`DARKAI.<base64url payload>.<base64url HMAC-SHA256 signature>`

Payload: `{ sub, plan, iat, exp, jti, maxUses }` where `sub` is a truncated
SHA-256 of the buyer email — the raw email is **not** inside the key (a
leaked key screenshot does not reveal it); the server record keeps the email
for support/revocation. Demo `exp` is hard-capped at issue + 24h. Paid `exp`
is issue + 31 days; renewal = issue a new key. Because keys are signed,
validation still works if the JSON store is lost; the store is needed for
revocation, duplicate-transaction checks and the admin list.

## Endpoints

| Route | Auth | Body / notes |
|---|---|---|
| `GET /health` | — | `{ ok:true, service, time }` |
| `POST /license/validate` | — | `{ licenseKey }` (also accepts `code`/`key`/`license_key` for the web client) → `200 { valid:true, plan:"demo"\|"paid", expiresAt, expiry, iat, exp, jti, maxUses, usesRemaining, product }`; invalid/expired/revoked → `401 { valid:false, plan, error, code }` |
| `POST /download/token` | license | `{ licenseKey, file:"desktop"\|"mcp" }` Paid only → 15-minute signed token + `downloadPath`. Demo → `403` upgrade message |
| `GET /download/:file?token=...` | token | Verifies token + Paid + not revoked/expired → `302` to the private URL in env, or streams from `DOWNLOAD_DIR` |
| `GET /download` | — | Buyer page: paste Paid key, choose file (POST, key never in URL) |
| `POST /download` | license | Form/JSON `{ licenseKey, file }` → file/redirect directly |
| `POST /auth/register` | activation key | `{ email, password, licenseKey }` → creates account linked to a valid Demo/Paid key (email must match the email the key was issued for; duplicate email/key → `409`; expired/invalid key → `401`). Password stored ONLY as scrypt hash + random salt (N=16384,r=8,p=1, 64-byte output) — never plaintext, never logged/returned. A 32-bit hash would be trivially crackable, so scrypt is used instead. Returns fresh signed session key (same plan/expiry/jti) |
| `POST /auth/login` | email + password | `{ email, password }` → verifies scrypt hash (timing-safe, generic `401` for unknown email/wrong password, dummy verify for timing), checks linked license not revoked/expired, returns fresh signed session key + plan + expiry. Original activation key is never stored or returned. Rate-limited (max 20/min/IP) |
| `POST /admin/login` | `ADMIN_USERNAME` + `ADMIN_PASSWORD` env | `{ username, password }` → signed Paid license key (31 days, full features). Fail-closed `503` if `ADMIN_PASSWORD` unset; rate-limited; credentials never logged. Password lives only in host secret env, never in git |
| `POST /admin/issue` | Bearer `ADMIN_TOKEN` or admin login key | `{ email, plan, paypalTxnId, amountUsd }` → `201 { licenseKey, plan, expiresAt, jti, activationEmail }`. Amount must match plan ($10/$100) unless `overrideAmount:true`; duplicate txn → `409` unless `allowDuplicateTxn:true` |
| `POST /admin/revoke` | Bearer | `{ jti }` or `{ licenseKey }` |
| `GET /admin/licenses` | Bearer | List records (no keys/secrets) |
| `GET /admin/stats` | Bearer | Counts: total/demo/paid/active/expired/revoked, issued 24h/7d, download tokens, recorded revenue |
| `GET /admin/users` | Bearer | Users/licenses with hashed subject only (no raw emails), plan/status/uses/downloads/txn |

Security: timing-safe admin compare, per-IP rate limit
(`RATE_LIMIT_PER_MINUTE`, default 60), 16 KB body limit, CORS allowlist
(`ALLOWED_ORIGINS`, default the GitHub Pages origin), security headers,
no logging of license keys/admin tokens, fixed download filenames
(no path traversal), no public download links in code.

Client compatibility: web sends `{ code }`, desktop sends `{ licenseKey }`
and checks `valid` + `plan`, MCP sends `{ licenseKey, product, version }`.
All three handle the `401 { valid:false }` shape. The 50-use Demo limit is
counted by the clients; `/license/validate` does not decrement (it is called
on activation, not per use). Server-side per-use metering is Phase 2.

## Owner runbook (each sale)

1. Buyer emails PayPal receipt/transaction ID to gsavla6@gmail.com.
2. Verify in PayPal: amount ($10 Demo / $100 Paid), sender, transaction ID.
   Do not issue from a screenshot alone if PayPal shows no matching payment.
3. Issue the license (deployed server):
   ```bash
   LICENSE_SERVER_URL=https://dark-ai-license.onrender.com ADMIN_TOKEN=... \
   node scripts/issue-license.js --email buyer@example.com --plan demo \
     --txn PAYPAL_TXN_ID --amount 10
   ```
   Paid: `--plan paid --amount 100`.
4. Email the buyer the printed activation email (contains their key,
   expiry, web/desktop/MCP activation steps, Paid download page).
   Issue Demo keys only when the buyer is ready: the 24h clock starts
   at issue time. Demo is non-refundable.
5. Renewal: verify the new $100 payment, issue a new Paid key.
   Refund/chargeback/abuse: `POST /admin/revoke` with the key or `jti`.

## Deploy on Render (recommended first)

Only the owner can do the account/env steps:

1. Push this folder to GitHub as `license-server/` (parent agent does this).
2. Generate secrets locally: `node scripts/generate-secrets.js`
   (keep the output private; never commit it).
3. Render dashboard → **New → Blueprint** → select the `dark-ai` repo.
   `render.yaml` creates the `dark-ai-license` web service (Starter plan,
   persistent disk for records). Free tier also works for testing, but the
   disk is ephemeral and the service sleeps — signed keys still validate,
   revocations/records reset, first request is slow.
4. In Render → service → **Environment**, set:
   `LICENSE_SECRET`, `ADMIN_TOKEN` (from step 2),
   `PUBLIC_BASE_URL=https://dark-ai-license.onrender.com` (your real URL),
   `DESKTOP_DOWNLOAD_URL`, `MCP_DOWNLOAD_URL` (private URLs, below).
5. Deploy, then check `https://<your-url>/health`.
6. Point clients at it: web `LICENSE_VALIDATE_URL` =
   `https://<your-url>/license/validate`; desktop Settings → Dark AI
   server URL = `https://<your-url>`; MCP env
   `DARKAI_LICENSE_SERVER_URL=https://<your-url>`.
7. Optional later: custom domain (e.g. `license.yourdomain.com`) in
   Render → Settings → Custom Domains, update `PUBLIC_BASE_URL`.

Railway/VPS/Docker: `docker build -t dark-ai-license .` then run with the
same env vars and a volume mounted at `/app/data`. Cloudflare Workers would
need a small adaptation (no `node:http`/fs store) — use D1/KV there in Phase 2.

## Where to host the .exe privately

Never publish customer download links; public GitHub artifacts/releases are
**not** a paywall. Options for `DESKTOP_DOWNLOAD_URL` / `MCP_DOWNLOAD_URL`:

- **Private GitHub repo release asset** — keep a separate private repo,
  upload exe files to a release, use its asset URL. Note: private asset
  URLs need auth/short-lived signed redirects, so prefer R2/S3 below or
  stream from `DOWNLOAD_DIR` on the server disk.
- **Cloudflare R2 / AWS S3 private bucket** — generate a pre-signed URL,
  paste it into env, refresh before it expires; or keep the bucket private
  and stream via `DOWNLOAD_DIR` after copying files to the server disk.
- **`DOWNLOAD_DIR` on this server** — place `dark-ai-desktop.exe` and
  `darkai-mcp.exe` in a private directory; the server streams them only
  after Paid token/form verification. Simplest for launch; mind disk/bandwidth.

## Env vars

See `.env.example`. Required: `LICENSE_SECRET` (32+ chars), `ADMIN_TOKEN`
(24+ chars). Rotating `LICENSE_SECRET` invalidates **all** issued keys —
only rotate if leaked, then re-issue active licenses.

## Tests

```bash
npm test   # 30 in-process tests: issue/validate/expire/tamper/revoke,
           # demo download denied, paid token+redirect, admin auth,
           # amount mismatch, duplicate txn, CORS
```

## Phase 2 migration

Replace manual PayPal + JSON store with Supabase (auth/Postgres) + Paddle
(global) / Razorpay (India) webhooks issuing the same signed keys, private
signed download URLs from R2/S3, per-use Demo metering, and automated
renewal/cancel/revoke. Keep the `/license/validate` contract so existing
web/desktop/MCP clients keep working.


## Unified Login page

Separate page `login.html` (repo root, linked as "🔐 Login" from the main
site nav/activation/footer and the Admin Console): three tabs — Demo
($10, 1 day, no refund), Premium ($100/month) and Admin. Demo/Premium users
register once with email + password + activation key, then login with
email + password; success stores plan + session key in localStorage
(`darkai_plan`, `darkai_license_key`, `darkai_license_expires_at`,
`darkai_demo`) and opens the main site. Admin tab logs in via
`/admin/login`, stores the admin key in sessionStorage for the console,
unlocks full Paid features, and opens `admin.html`. Password fields are
`type=password` with show/hide toggles, cleared after submit, never stored
in the browser. Account emails are stored server-side (needed for login
lookup) alongside the scrypt password hash; the Admin Console still shows
hashed identity only. On free Render (no persistent disk) accounts reset on
redeploy/restart — migrate to Postgres/Supabase for durable accounts.

## Owner Admin Console

Separate page `admin.html` (repo root, linked as "Owner Admin Console" from the
main site): owner logs in with `ADMIN_USERNAME`/`ADMIN_PASSWORD`, the returned
signed admin key (sessionStorage only) authorizes `/admin/stats`, `/admin/users`,
`/admin/issue` and `/admin/revoke`. Dashboard shows stat cards, searchable
users/licenses table, issue-license form and revoke. Limitations: hashed buyer
identity only, no payment data beyond the PayPal txn ID entered at issue, and on
free Render (no persistent disk) records/download counters reset on redeploy.
