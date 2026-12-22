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

## 💎 Flagship one-stop models — GPT-6.3 Astra + Claude Sonnet 5.6 (Paid)

Dark AI is a one-stop machine because it routes each job to the right brain:

| Job | Recommended brain |
|---|---|
| Deep Research, hardest reasoning, Audio/Video Understanding, Long Task (Persistent) | **GPT-6.3 Astra** (`gpt-6.3-astra`) — 1.05M context (922K in / 128K out), text/image/audio/video, reasoning effort low/medium/high/xhigh/max, persistent mode up to 24h via Responses API/backend |
| Coding Agent, Document/Office, QA/Testing, fast agents | **Claude Sonnet 5.6** (`claude-sonnet-5-6`) — 1M context, 128K output, adaptive thinking always on |
| Private/offline everyday work | Local Ollama / LM Studio / llama.cpp (desktop/MCP) |

**Honest pricing:** Astra and Sonnet are proprietary API models. They are
**not bundled in the exe, not offline and not unlimited**, and Dark AI does
not own them. **Demo ($10 / 1 day / no refund) has no live Astra/Sonnet.**
**Paid ($100/month)** unlocks them only via **your own provider key (BYOK —
the provider bills you directly)** or **Dark AI backend credits** (Phase 2,
credit-capped, e.g. 2,000 credits/month — never unlimited).

API prices per 1M tokens: Astra **$8 input / $0.40 cached / $40 output**
(long-context rates higher — Astra is expensive, use high/max reasoning and
persistent mode only when the job needs it); Sonnet **$2 input / $10 output**.
Example: 100K input + 10K output ≈ **Astra $1.20**, **Sonnet $0.30**.
Data you send to Astra/Sonnet goes to OpenAI/Anthropic under their terms —
do not send secrets or private files you would not send to that provider.

### Dead-simple API integration (Paid buyers)

1. Create your own key + add billing/credits:
   - OpenAI: platform.openai.com → API keys → create key; add billing and set a usage limit.
   - Anthropic: console.anthropic.com → API keys → create key; add credits/billing.
2. Paste the key in Dark AI Settings — the flagship model auto-fills
   (OpenAI key → GPT-6.3 Astra; Anthropic key → Claude Sonnet 5.6).
3. Save settings → **Test Connection** → start chatting. Choose reasoning
   effort for Astra; tick Persistent only for long tasks (Responses API;
   up-to-24h jobs need backend polling to deliver the final result).
4. Keys are stored only on your device (desktop: OS keychain; web: this
   browser), sent only to that provider, and never sent to a Dark AI server,
   put in the repo, or logged. Never share your key in chat/email.
   Web browser-direct calls can expose the key in the browser and may hit
   CORS (especially Anthropic) — desktop app or Dark AI backend is preferred.

## One-Stop Studios API surface (web)

- **Code/Report/Presentation/Exam/Assistant/Deals/Travel generators** run
  locally in the browser (templates/structured generation). Richer AI
  output is a prompt routed through the existing BYOK chat path
  (GPT-6.3 Astra `gpt-6.3-astra`, Claude Sonnet 5.6 `claude-sonnet-5-6`,
  or a local OpenAI-compatible endpoint) — Paid only.
- **Image Studio (Paid BYOK):** `POST https://api.openai.com/v1/images/generations`
  (JSON: model/prompt/size) and `POST /v1/images/edits` (multipart image +
  prompt), `Authorization: Bearer <your key>`. Browser-direct calls expose
  the key in this browser and may hit CORS; backend/desktop preferred.
  Provider bills the key owner. Demo has no live image API.
- **Video Studio:** storyboard/SRT/ffmpeg are generated locally; AI video
  rendering needs a provider API (OpenAI/Runway/Pika/Luma) via BYOK/backend
  or local ffmpeg/Stable Diffusion. No video is rendered by this page.
- **Integrations Hub:** generates config JSON + `.env` template only
  (API key/OAuth/webhook secret placeholders — never real secrets).
  Connecting requires the user's own credentials/OAuth consent in a
  backend/n8n/secret manager, least-privilege scopes, signature
  verification for webhooks, and sandbox testing first.
- **Assistant/appointments:** drafts, booking requests, call scripts and
  `.ics` invites are generated locally. Sending/booking requires connected
  Google Calendar/Gmail, Outlook, WhatsApp/Telegram or provider APIs via
  OAuth in the backend, user approval before send/book/pay/delete, audit
  logging, and provider confirmation before anything is called "booked".
- **Deals Finder:** search deep-links only (Google Flights, Skyscanner,
  Booking.com, Agoda, Expedia, Amazon, Flipkart). Live cheapest
  price/availability requires a live search/API/backend/browser check at
  booking time; compare total cost incl. taxes/fees/baggage/cancellation.
- Pricing locks unchanged: Demo $10/1 day/no refund (previews, no
  downloads, no live flagship/image/video APIs); Paid $100/month (full
  generators/downloads, BYOK/backend provider costs separate). PayPal
  `gsavla1234@gmail.com`. No secrets in code.

## Everyday Life Automation (web)

36 local templates (home, money, health, education, work, travel,
shopping, communication, documents, legal/admin, entertainment,
personal) with search/filter; selecting one loads a prompt/workflow into
chat/assistant. No new API calls: connected actions still require
per-service OAuth/API access in the backend, approval before
send/book/pay/delete, and provider confirmation. OTP/KYC, physical
presence and medical/legal/financial decisions stay with the
user/professional. Demo preview; Paid workflow-pack download.
