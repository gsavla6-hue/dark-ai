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

- Key, settings, plan flag, chat history, memory notes and demo counter live
  only in this browser's `localStorage` (`darkai_settings`, `darkai_plan`,
  `darkai_chats`, `darkai_memory`, `darkai_demo`). Use “Clear key” /
  “Clear memory” / “Deactivate” controls to remove them.
- Never hardcode keys in the repo, share screenshots of keys, or paste keys
  into chat. Anyone with access to your unlocked browser profile can read
  localStorage.
- Provider CORS may block some endpoints from GitHub Pages; use a gateway
  that permits your origin, or wait for the Phase-2 backend proxy.
- Attached files are read locally and, only in BYOK mode, included in the
  prompt sent to *your* configured provider. They are not uploaded to DARK AI.

### Paid gate honesty

The access code (checked by hash; not published in this repo) and plan flag are
front-end only. They do not secure anything and must be removed/replaced by
backend auth + payment entitlements before charging customers.

## Phase 2: Backend API (planned)

Authenticated REST/SSE API: `/auth/*`, `/chat` (streaming), `/tools/*`,
`/connectors/*` (OAuth), `/billing/*` (Razorpay/Stripe webhooks),
`/memory/*`, `/jobs/*`. Server holds provider keys, enforces entitlements,
quotas and approvals, and logs tool executions. See ARCHITECTURE.md.
