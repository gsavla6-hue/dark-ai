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
