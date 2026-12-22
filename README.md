# ⬛ DARK AI — Paid AI Agent Chat (Everything Paid)

**One AI. All Models. Infinite Power.**

DARK AI is a **paid AI agent chat** (Muse-like in feel/workflow) with **no
unpaid tier**: chat and tools stay locked until you pay and your access is
activated. This repository is the public static MVP: chat-first UI, browser
tools, bring-your-own-key (BYOK) live models for Paid users, and generators —
deployable on GitHub Pages with no backend and no secrets.

Live site (intended): https://gsavla6-hue.github.io/dark-ai

## Pricing — Demo vs Paid

| | Demo — $10 one-time | Paid — $100/month premium |
|---|---|---|
| Validity | **1 day only** (24 hours from activation) | Monthly; cancel anytime |
| Refund | **No refund** | No refund for the current period unless required by law/payment provider |
| Chat | 50 total chats/tool uses in that day; offline demo brain / limited local model, short answers | Unlimited chat UI + live models via your API key |
| Models | Catalog viewing; Demo models (GPT-4o-mini / Gemini / LLaMA) marked “Included in Demo” | 49-model catalog, BYOK routing |
| Website builder | Watermarked preview only, **no download** | Download HTML, no watermark |
| Downloads/exports | **None** — use in app only (website, n8n, mobile, QA, plan, chat export, template copy all locked) | **All downloads/exports** unlocked |
| Agent / app / QA | Preview/checklist only | n8n JSON, app starter, QA report downloads |
| Files, memory, planner | 5 memory notes; no file attach | File attach (local), unlimited memory, planner exports |
| Voice, templates, export | 1 Demo template only | Voice in/out, all templates, chat export |

Before activation, only the landing page, pricing, access request, plan
status and model catalog are visible — chat/tools are locked with
“Pay $10 for Demo access” / “$100/month Paid” prompts. You must pay before
using the Demo.

## How to pay now (manual PayPal)

**Pay via PayPal to: `gsavla1234@gmail.com`** — or **scan to pay with PayPal** using the QR scanner shown in the website payment section (`assets/paypal-qr.jpg`).

1. Send **$10** (Demo, 1 day only, **no refund**) or **$100** (Paid, 1 month).
2. In the PayPal note include: **your email**, **plan** (Demo $10 or Paid
   $100/month), and your **DARK AI username/email for activation**.
3. Email receipt/screenshot + **transaction ID** to **gsavla6@gmail.com**.
4. Activation is **manual after payment verification** — it is **not instant
   automatic activation**. You receive activation instructions by email.

Automated checkout (Paddle global / Razorpay India) plus the Phase 2 license
server arrive later; until then the manual PayPal route above is the current
payment route.

## Downloads only after payment

Once paid, then only downloads are allowed. **Demo ($10 / 1 day) is use in
app only**: watermarked previews, no full file downloads — website HTML,
n8n JSON, mobile starter, QA report, plan file, chat export and template
copy are all locked in Demo and before activation. **Paid ($100/month)
unlocks all downloads/exports.** There are no public direct download links
(including no public .exe links) in this UI/README: **download links are
sent after payment verification** (manual PayPal route now; signed/private
URLs in Phase 2). Public GitHub Actions artifacts/Releases are **not** a
customer download route.

> Owner honesty note: public GitHub artifacts/releases are not a secure
> paywall, and this static lock does not protect already-public .exe files.
> Real enforcement needs a private repo/private release or backend
> signed/private URLs issued only after payment verification.

> Seller note: ensure the PayPal account is eligible for international /
> business payments in India and follow PayPal, FEMA and tax rules. Buyers
> should not use the friends/family option for a commercial purchase if
> PayPal requires goods/services for it.

## Activation & the static gate (honest limits)

- Plan states are `none` / `demo` / `paid` (`darkai_plan` in localStorage;
  legacy unpaid state migrates to `none`). Demo state stores activation and
  expiry timestamps plus the use count (`darkai_demo`): 50 total uses,
  locked when expired (after 24 hours) or exhausted, with remaining
  uses/time shown in the banner/badge.
- Customer Demo/Paid codes are **separate entitlements** validated in Phase 2
  by the license server: `POST /license/validate` returns plan `demo`/`paid`
  plus expiry, enforced server-side. The access-code field on this static
  page is designed for that flow.
- **No universal customer code exists in this static MVP**, and entering a
  customer code here does not grant access. Demo/Paid customers get access
  after payment verification + email approval (manual activation above).
- The owner-preview code is **not published in this repository** (only its
  SHA-256 hash is in the code). It opens the Paid UI for the owner only, is
  labelled “Owner preview”, and protects nothing server-side.
- **This front-end gate is not secure payment enforcement.** Anyone can read
  static site code or edit localStorage. See “Making it truly paid” below.

## What works now (in your browser, after activation)

- Chat-first agent UI: sidebar (New chat, local history, plan badge with
  Demo time remaining, model + mode selectors), prompt chips, typing-feel
  replies, attractive premium dark theme (gradient hero/pricing, clear
  lock/paywall states, responsive, accessible focus, reduced-motion).
- Modes: General, Developer, Website Builder, Agent Builder, QA Tester,
  Career/Job, Business (system prompts for BYOK; Demo brain adapts).
- Intent routing to in-chat artifact cards: build website, create n8n agent,
  mobile starter, QA report, task planner — plus advanced form panels.
  Demo tool use counts toward the 50 uses and yields watermarked previews
  only; downloads/exports are Paid-only.
- Local tools: file attach (Paid; .txt/.md/.json/.csv ≤200 KB, never
  uploaded), “remember that…” local memory (Demo 5 notes, Paid unlimited),
  calculator, date/time, prompt improvement, code snippets (incl. Selenium /
  Katalon / Xray guidance).
- Model Router: 49-model catalog; Paid BYOK to any OpenAI-compatible
  endpoint. Keys stay in your browser's local storage.
- Voice (Paid, browser-dependent): speak replies, dictate input.
- Access request: prefilled email to gsavla6@gmail.com (subject “DARK AI
  Access Request”, tier Demo $10 one-time / 1 day / no refund or Paid
  $100/month) or copy-to-clipboard. Nothing else is submitted.

## Honest limits

This static repo alone **cannot** “do anything”: no computer/browser control,
no Gmail/Calendar/GitHub private access, no hosted frontier models, no phone
calling, no server memory, no real payment enforcement. That requires the
Phase-2 backend in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — tools,
OAuth connectors, permissions/approvals, queues, and paid model usage.

Roadmap claims from the original vision (hosted 49 models, unlimited
publishing, app-generation pipeline, voice/calling agent, offline proprietary
engine, fine-tuning) are **not provided by this static repo**; they are
Paid/approval roadmap items needing backend + provider agreements.

## Run / deploy

Open `index.html`, or serve the folder statically. GitHub Pages: publish this
folder as the site root. No build step, no CDN dependencies; works offline
after load except optional BYOK calls you configure.

## Making it truly paid (launch checklist)

1. Backend API (FastAPI/Node) + auth (email/OAuth), user accounts.
2. Payments: Paddle (global) / Razorpay (India/UPI) automated checkout;
   webhooks → entitlements. Manual PayPal route retires or becomes a
   verified fallback. Demo $10 / 1 day / no refund and Paid $100/month
   (cancel anytime; no refund for the current period unless required by
   law/payment provider) enforced in checkout terms.
3. License server `POST /license/validate` returning plan `demo`/`paid` +
   expiry; server-side entitlement checks on every paid tool/model call;
   never trust front-end plan flags or access codes.
4. Server-held provider API keys, model router, per-user rate limits/quotas,
   abuse protection, cost caps.
5. Postgres + vector memory, file storage, tool-execution sandbox,
   browser automation, OAuth connectors, queues/scheduled jobs.
6. Safety/permissions/approval cards for consequential actions, audit logs,
   observability.
7. Terms, privacy policy, refund/cancellation policy, tax/GST handling,
   support process.

Docs: [Architecture](docs/ARCHITECTURE.md) · [API / BYOK](docs/API.md) ·
[Roadmap](docs/ROADMAP.md)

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
