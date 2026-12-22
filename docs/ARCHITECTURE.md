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

## One-Stop Studios architecture (Phase 1 web, Phase 2 backend)

Phase 1 (this static web app, no CDN): Code Studio, Report/Presentation
generators, Image Studio (local canvas editor + Paid BYOK Images API
attempt), Video Studio (storyboard/SRT/ffmpeg), Integrations Hub (config
generator), Exam Center (local generation, timer, MCQ grading), Personal
Assistant (local tasks/reminders, drafts, appointment pack + `.ics`),
Deals Finder (search deep-links + comparison template + local alerts) and
Travel Planner. Chat intent routing reuses these generators as artifact
cards. Demo = watermarked previews/no downloads/no live APIs; Paid = full
downloads + BYOK/backend.

Phase 2 backend responsibilities: server-held provider keys and credit
caps for Astra/Sonnet/image/video APIs; OAuth connectors (Google
Calendar/Gmail/Drive, Outlook, GitHub, Slack, WhatsApp/Telegram, CRM) with
per-service consent, approval cards before send/book/pay/delete, and audit
logs; live deals search/price monitoring and booking APIs; exam
proctoring only with explicit consent (camera) — never marketed as
cheat-proof; integration secret storage, webhook signature verification,
retries and rate limits. Integrations, booking and live cheapest prices
are impossible without user access, live data and provider confirmation.

## Everyday Life Automation + UI (web)

Template registry (`EVERYDAY_TEMPLATES`) renders searchable/filterable
cards; selection builds a workflow pack (does/access/approval/output/
steps/limits) and loads the prompt into chat + assistant. UI polish:
inline SVG feature-card icons, feature search, toasts from status
updates, large touch targets, Demo/Paid badges, prominent PayPal QR,
responsive/accessible/reduced-motion CSS — no CDN, no ID or pricing
changes.
