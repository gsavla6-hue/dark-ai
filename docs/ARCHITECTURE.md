# DARK AI Architecture — Proper AI Agent, in phases

Vision: a Muse-like AI chat/agent that can do real work. That is a system,
not a web page. This repo is Phase 1; “can do anything” arrives only with
backend tools, connectors, permissions and paid model usage.

## Phase 1 — Static chat + BYOK + browser tools (this repo)

- `index.html` + `assets/css/styles.css` + `assets/js/app.js`, no build/CDN.
- Chat-first UI: sidebar history (localStorage), plan badge, model/mode
  selectors, prompt chips, composer with attach/voice/send.
- Intent router → in-chat artifact cards reusing generator logic
  (website, n8n, mobile starter, QA report, planner). Forms remain as
  advanced panels.
- Local tools: offline Demo brain / limited local model, file
  reading/summary (Paid), memory notes (Demo 5, Paid unlimited),
  calculator/date, templates (Demo 1, Paid all), speech
  synthesis/recognition (Paid, browser APIs).
- BYOK model router: browser `fetch` to a user-configured OpenAI-compatible
  `/chat/completions`; key in localStorage only.
- Paid gate (everything paid, no unpaid tier): plan states
  `none`/`demo`/`paid` in localStorage (legacy unpaid state migrates to
  `none`; owner preview = Paid UI, labelled owner). Demo = $10 one-time,
  1 day only (24h from activation timestamp), 50 total chats/tool uses,
  watermarked previews, **no refund**; Paid = $100/month, all
  tools/exports/live models, cancel anytime, no refund for the current
  period unless required by law/payment provider. Before activation only
  landing/pricing/access-request/status/catalog are visible. Current
  payment route: manual PayPal to gsavla1234@gmail.com (note: buyer email,
  plan, DARK AI username/email), receipt + transaction ID emailed to
  gsavla6@gmail.com, manual activation after payment verification (not
  instant). **Front-end gate only, not secure:** limits/expiry are
  client-side and resettable by clearing storage until the Phase 2 license
  server enforces them. No universal customer code exists in the static
  MVP; the hash-checked owner-preview code is owner-only.

Modules from the original description, Phase-1 form: Web Builder (generator),
Code Engine (snippets/templates/BYOK), Agent Hub (n8n JSON generator),
Model Router (catalog + BYOK), Offline Brain (limited rule-based demo),
Voice interface (browser speech; no calling).

## Phase 2 — Backend agent platform (required for real paid product)

- API: FastAPI or Node; auth (OAuth/email), sessions, user/workspace model.
- Payments: Paddle (global) / Razorpay (India) automated checkout +
  webhooks → Demo/Paid entitlements (manual PayPal route retires or becomes
  a verified fallback); license server `POST /license/validate` returns
  plan `demo`/`paid` + expiry; server checks entitlement, expiry (Demo
  24h) and remaining uses (Demo 50) on every paid request.
- Model layer: server-held provider keys, router across providers/models,
  streaming (SSE/WebSocket), quotas, rate limits, cost accounting, fallbacks.
- Memory/data: Postgres (users, chats, entitlements), object storage (files),
  vector store (embeddings/RAG), retention/deletion controls.
- Tools: sandboxed code/file execution, browser automation, web search/fetch,
  document generation; each tool with schemas, timeouts, audit logs.
- Connectors: OAuth to GitHub, Gmail, Google Calendar, Drive, etc., with
  scoped permissions and approval cards before consequential actions
  (send email, push code, spend money, delete data).
- Jobs: queue workers for long-running/scheduled tasks, notifications,
  resumable runs, human-in-the-loop approvals.
- Safety/ops: prompt-injection defences for tool/file/web content, PII/secret
  handling, abuse detection, observability (traces, metrics), backups,
  terms/privacy/refund policies.

## Downloads only after payment

Demo = use in app only, watermarked preview, no full file downloads
(website/n8n/mobile/QA/plan/chat/template copy locked); Paid = all
downloads/exports. No public direct download or .exe links in UI/README;
download links are sent after payment verification (manual PayPal now;
signed/private URLs Phase 2). Public GitHub Actions artifacts/Releases are
owner/build only, not a customer download route and not a secure paywall;
real enforcement needs a private repo/private release or backend signed
URLs. The static lock does not protect already-public .exe files.

## Trust boundaries

- Browser (Phase 1): user keys/files/memory never leave the device except
  BYOK calls to the endpoint the user configured.
- Backend (Phase 2): secrets server-side only; least-privilege connector
  scopes; approvals for irreversible actions; per-user isolation.
