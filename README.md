# ⬛ DARK AI — Paid AI Agent Chat

**One AI. All Models. Infinite Power.**

DARK AI is a **paid-first AI agent chat** (Muse-like in feel/workflow) with a
**very limited free demo**. This repository is the public static MVP: chat-first
UI, browser tools, bring-your-own-key (BYOK) live models for Paid users, and
generators — deployable on GitHub Pages with no backend and no secrets.

Live site (intended): https://gsavla6-hue.github.io/dark-ai

## Free vs Paid

| | Free (very limited demo) | Paid — $49/month proposed, approval-based |
|---|---|---|
| Chat | 5 offline demo messages/day, short answers | Unlimited chat UI + live models via your API key |
| Models | Catalog viewing; GPT-4o-mini / Gemini / LLaMA highlighted | 47-model catalog, BYOK routing |
| Website builder | Watermarked preview only, **no download** | Download HTML, no watermark |
| Agent / app / QA | Preview/checklist only | n8n JSON, app starter, QA report downloads |
| Files, memory, planner | 1 memory note; no file attach | File attach (local), memory, planner exports |
| Voice, templates, export | 1 sample template only | Voice in/out, all templates, chat export |

Paid activation in this static MVP uses an access code after approval
(request access by email). **That code is only a front-end demo gate — it is
not secure payment enforcement.** Anyone can read static site code. See
“Making it truly paid” below.

Demo/owner preview code (demo-only, change/remove before real launch):
`DARKAI-DEMO-PAID`. It is not a secret and protects nothing server-side.

## What works now (in your browser)

- Chat-first agent UI: sidebar (New chat, local history, Free/Paid badge,
  model + mode selectors), prompt chips, typing-feel replies.
- Modes: General, Developer, Website Builder, Agent Builder, QA Tester,
  Career/Job, Business (system prompts for BYOK; local demo adapts).
- Intent routing to in-chat artifact cards: build website, create n8n agent,
  mobile starter, QA report, task planner — plus advanced form panels.
- Local tools: file attach (.txt/.md/.json/.csv ≤200 KB, never uploaded),
  “remember that…” local memory, calculator, date/time, prompt improvement,
  code snippets (incl. Selenium / Katalon / Xray guidance).
- Model Router: 47-model catalog; Paid BYOK to any OpenAI-compatible
  endpoint. Keys stay in your browser's local storage.
- Voice (Paid, browser-dependent): speak replies, dictate input.
- Access request: prefilled email to gsavla6@gmail.com
  (subject “DARK AI Access Request”) or copy-to-clipboard. Nothing else is submitted.

## Honest limits

This static repo alone **cannot** “do anything”: no computer/browser control,
no Gmail/Calendar/GitHub private access, no hosted frontier models, no phone
calling, no server memory, no real payment enforcement. That requires the
Phase-2 backend in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — tools,
OAuth connectors, permissions/approvals, queues, and paid model usage.

Roadmap claims from the original vision (hosted 47 models, unlimited
publishing, app-generation pipeline, voice/calling agent, offline proprietary
engine, fine-tuning) are **not provided by this static repo**; they are
Paid/approval roadmap items needing backend + provider agreements.

## Run / deploy

Open `index.html`, or serve the folder statically. GitHub Pages: publish this
folder as the site root. No build step, no CDN dependencies; works offline
after load except optional BYOK calls you configure.

## Making it truly paid (launch checklist)

1. Backend API (FastAPI/Node) + auth (email/OAuth), user accounts.
2. Payments: Razorpay (India/UPI) and/or Stripe; webhooks → entitlements.
3. Server-side license/entitlement checks on every paid tool/model call;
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
