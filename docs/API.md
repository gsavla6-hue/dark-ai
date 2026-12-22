# DARK AI API — BYOK interface (Phase 1) and backend API (Phase 2)

## Phase 1: Bring Your Own Key (Paid UI feature)

DARK AI static MVP calls an OpenAI-compatible endpoint directly from your
browser — there is no DARK AI server in between.

- Base URL: e.g. `https://api.openai.com/v1` (or any compatible gateway that
  allows browser CORS from your site origin).
- Request: `POST {base}/chat/completions`
  - Headers: `Content-Type: application/json`,
    `Authorization: Bearer <your key>`
  - Body: `{ "model": "<model id>", "messages": [system(mode+memory+file), ...history] }`
- Response: reads `choices[0].message.content`; errors surface status + a
  short provider message in chat.

### Key storage & security notes

- Key, settings, plan flag, chat history, memory notes and Demo state live
  only in this browser's `localStorage` (`darkai_settings`, `darkai_plan`
  = `none`/`demo`/`paid`, `darkai_owner_preview`, `darkai_chats`,
  `darkai_memory`, `darkai_demo` = activation/expiry timestamps + use count).
  Use “Clear key” / “Clear memory” / “Deactivate” controls to remove them.
- Never hardcode keys in the repo, share screenshots of keys, or paste keys
  into chat. Anyone with access to your unlocked browser profile can read
  localStorage.
- Provider CORS may block some endpoints from GitHub Pages; use a gateway
  that permits your origin, or wait for the Phase-2 backend proxy.
- Attached files are read locally and, only in BYOK mode, included in the
  prompt sent to *your* configured provider. They are not uploaded to DARK AI.

### Paid gate honesty (everything paid, no unpaid tier)

Pricing: Demo $10 one-time, **1 day only** (24 hours from activation), 50
total chats/tool uses, watermarked previews, 5 memory notes, 1 template, no
downloads/exports/live models/voice/file attach, **no refund**. Paid
$100/month premium, all tools/exports/live models; cancel anytime, no refund
for the current period unless required by law/payment provider. Before
activation only landing/pricing/access-request/status/catalog are visible;
chat/tools are locked.

Current payment route is manual PayPal: **pay via PayPal to
gsavla1234@gmail.com**, include in the PayPal note your email, plan (Demo $10
or Paid $100/month) and DARK AI username/email for activation, then email
receipt/screenshot + transaction ID to gsavla6@gmail.com. Activation is
manual after payment verification — not instant automatic activation.

The owner-preview code (checked by hash; not published in this repo, labelled
“Owner preview”, Paid UI only) and the plan flag are front-end only. They do
not secure anything. No universal customer Demo/Paid code exists in this
static MVP; customer codes are validated by the Phase 2 license server
(below). The front-end gate must be replaced by backend auth + payment
entitlements for real enforcement.

> Seller note: ensure the PayPal account is eligible for international /
> business payments in India and follow PayPal, FEMA and tax rules. Buyers
> should not use the friends/family option for a commercial purchase if
> PayPal requires goods/services for it.

Downloads only after payment: Demo is use-in-app only (watermarked preview,
no full file downloads — website, n8n, mobile, QA, plan, chat export,
template copy); Paid ($100/month) unlocks all downloads/exports. No public
direct download/.exe links are published here: download links are sent
after payment verification (manual PayPal now; signed/private URLs in
Phase 2). Public GitHub artifacts/releases are not a secure paywall and are
not a customer download route; real enforcement needs a private
repo/private release or backend signed URLs, and the static lock does not
protect already-public files.

## Phase 2: Backend API (planned)

Authenticated REST/SSE API: `/auth/*`, `/chat` (streaming), `/tools/*`,
`/connectors/*` (OAuth), `/billing/*` (Paddle global / Razorpay India
checkout + webhooks), `/memory/*`, `/jobs/*`. Server holds provider keys,
enforces entitlements, quotas and approvals, and logs tool executions.
See ARCHITECTURE.md.

### License validation contract

Demo and Paid are separate entitlements. The access-code field validates
against the license server:

- Request: `POST /license/validate` with JSON `{ "code": "<customer code>" }`
  (authenticated session in Phase 2; code alone is never the entitlement).
- Response: `{ "plan": "demo" | "paid", "expiresAt": "<ISO-8601 expiry>" }`.
  Demo expiry is at most 24 hours after activation (1 day only, no refund,
  50 total uses enforced server-side); Paid expiry follows the $100/month
  subscription (cancel anytime; no refund for the current period unless
  required by law/payment provider).
- The server re-checks entitlement + expiry + remaining uses on every
  chat/tool/model call; the static front-end gate is only a UI label until
  then. In the static MVP `LICENSE_VALIDATE_URL` is empty, so customer codes
  are not validated or granted in the browser.
