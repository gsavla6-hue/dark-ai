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
- Local tools: offline rule-based demo, file reading/summary, memory notes,
  calculator/date, templates, speech synthesis/recognition (browser APIs).
- BYOK model router: browser `fetch` to a user-configured OpenAI-compatible
  `/chat/completions`; key in localStorage only.
- Paid gate: front-end access-code demo gate + localStorage plan flag.
  **Not secure.** Free limits (5 demo chats/day etc.) are also client-side
  and resettable by clearing storage — fine for a demo, not enforcement.

Modules from the original description, Phase-1 form: Web Builder (generator),
Code Engine (snippets/templates/BYOK), Agent Hub (n8n JSON generator),
Model Router (catalog + BYOK), Offline Brain (limited rule-based demo),
Voice interface (browser speech; no calling).

## Phase 2 — Backend agent platform (required for real paid product)

- API: FastAPI or Node; auth (OAuth/email), sessions, user/workspace model.
- Payments: Razorpay/Stripe checkout + webhooks → subscription entitlements;
  server checks entitlement on every paid request.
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

## Trust boundaries

- Browser (Phase 1): user keys/files/memory never leave the device except
  BYOK calls to the endpoint the user configured.
- Backend (Phase 2): secrets server-side only; least-privilege connector
  scopes; approvals for irreversible actions; per-user isolation.
