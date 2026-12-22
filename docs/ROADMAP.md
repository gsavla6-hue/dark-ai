# DARK AI Roadmap

## Now — Phase 1 static MVP (this repo)
Everything-paid chat UI, no unpaid tier: Demo $10 one-time, **1 day only**
(24 hours, 50 total chats/tool uses, watermarked previews, **no refund**) or
Paid $100/month premium (all tools/exports/live models; cancel anytime, no
refund for the current period unless required by law/payment provider).
Attractive premium dark UI with clear lock/paywall states. BYOK live models
(Paid), browser tools and artifact generators, access-request by email.
Current payment route: manual PayPal to gsavla1234@gmail.com (PayPal note:
buyer email, plan, DARK AI username/email), receipt/screenshot +
transaction ID emailed to gsavla6@gmail.com, manual activation after
payment verification (not instant). Front-end gate only — not enforcement.
Seller note: ensure the PayPal account is eligible for international /
business payments in India and follow PayPal, FEMA and tax rules; buyers
should not use friends/family for a commercial purchase if PayPal requires
goods/services. Downloads only after payment: Demo use-in-app only
(watermarked preview, no full file downloads), Paid all downloads/exports;
download links are sent after payment verification (signed/private URLs in
Phase 2), never as public direct/.exe links or public GitHub
artifacts/releases (not a secure paywall; owner/build only).

## Next — Phase 2 backend (makes it truly paid + agent-capable)
1. Auth + Paddle (global) / Razorpay (India) automated checkout + server
   entitlements; license server `POST /license/validate` → plan
   `demo`/`paid` + expiry, enforced server-side (Demo 24h / 50 uses).
2. Server model router + streaming + quotas/rate limits.
3. Postgres + vector memory, file storage.
4. Tool sandbox + browser automation + approval cards.
5. OAuth connectors: GitHub, Gmail, Calendar, Drive.
6. Queues/scheduled jobs, notifications, observability.

## Later — approval-only / premium
Hosted all-model access, unlimited publishing, Android/iOS generation
pipeline, voice/calling agent, offline engine, custom fine-tuning,
priority support. Each needs provider agreements, unit economics and
safety review before being sold as included.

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

## One-Stop update (web, now)

Shipped in the web app: Code Studio (all major languages), Report
Generator, Presentation Generator (HTML deck; PPTX via import), Image
Studio (prompt + local editor + Paid BYOK Images API), Video Studio
(storyboard/SRT/ffmpeg + provider presets), Integrations Hub (config +
`.env` generator), Exam Center (create/conduct/grade, Demo 5-question cap),
Personal Assistant (tasks/reminders/drafts/appointment workflow + `.ics`),
Deals Finder (shopping/hotel/flight search links + comparison + alerts)
and Travel Planner — all under the existing locks: Demo $10/1 day/no
refund previews only; Paid $100/month full generators/downloads, provider
API costs separate (BYOK/backend).

Next (backend): OAuth connectors + approvals/audit for real
sending/booking, live deals/price monitoring + booking APIs, hosted
image/video generation with credits, consent-based exam proctoring,
native PPTX export, server-side entitlement enforcement.

## Everyday Life + UI polish (web, now)

Shipped: Everyday Life Automation hub (36 templates, search/filter,
click-to-load prompt/workflow, Paid pack download, Demo preview) and a
premium UI polish pass (feature cards + SVG icons, feature search,
toasts, big buttons, badges, prominent PayPal QR, responsive/accessible).
Next: backend connectors so approved everyday actions can actually
send/book/pay through the user's connected services, with audit logs.
