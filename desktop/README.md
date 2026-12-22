# ⬛ DARK AI Desktop — Windows EXE

Premium AI agent desktop app. **Everything is paid — there is no unpaid
usage tier.** Before activation, only pricing, access-request, status and
settings information is available; chat and tools stay locked.

## Pricing (exact)

| Plan | Price | Terms |
| --- | --- | --- |
| **Demo** | **$10 one-time** | Valid **1 day only** (24 hours from activation), **50 total chats/tool uses** in that day, **in-app use only**, watermarked/preview only, offline demo brain / limited local model, 1 template, 5 memory notes. **No file downloads**, full exports, workspace writes, or command runner. File attach and voice are Premium only. **No refund.** Pay before use. |
| **Premium** | **$100/month** | **All downloads/exports** and tools; live models (offline local / BYOK / Dark AI backend); workspace tools; allowlisted commands with approval; every template; MCP server bundle; unlimited memory; file attach; voice. **Cancel anytime; no refund for the current period unless required by law or the payment provider.** |

An expired or exhausted Demo locks automatically, with an upgrade prompt
to Premium. The Demo banner/badge shows uses remaining and time remaining.

> The sellable product bundle is **DARK AI desktop exe + darkai-mcp server
> exe** (Premium). This folder is the desktop app; the MCP server is built
> separately and shipped alongside it. Model weights are **not** inside
> the exe — users download a local model separately (e.g.
> `ollama pull llama3.1`) because of size and licensing.

## How to pay and get activated (current manual route)

1. Pay via **PayPal to `gsavla1234@gmail.com`**, or **scan to pay with PayPal** using the QR scanner shown in the app payment panel (`assets/paypal-qr.jpg`):
   - Demo: **$10 one-time** (1 day, no refund), or
   - Premium: **$100** for the first month ($100/month after that).
2. In the PayPal note, include: **buyer email, plan** (Demo $10 /
   Premium $100/month), and **Dark AI username/email**.
3. Email the **receipt/screenshot + PayPal transaction ID** to
   **`gsavla6@gmail.com`**.
4. Activation is **manual after payment verification** — it is **not
   instant or automatic**. The license key / activation is sent by email
   after verification.
5. **Download links are sent after payment verification** (manual PayPal
   route; signed/private download URLs in Phase 2). There is **no public
   direct exe download** for customers: once paid, then only downloads
   and everything else unlock. Demo buyers get in-app preview use only —
   no file downloads or full exports; Premium buyers get all
   downloads/exports.

Card checkout via **Paddle (global)** and **Razorpay (India)** is the
Phase 2 route, together with the backend license server.

> **Seller warning (read before taking money):** confirm your PayPal
> account is eligible in India for receiving international / business
> payments for digital goods/services, and check PayPal's acceptable-use
> and seller-protection rules, FEMA/RBI rules for export of services, and
> Indian tax/GST obligations on foreign receipts. Do **not** ask buyers
> to pay as friends/family for a commercial purchase if PayPal requires
> goods/services payment — mislabelled payments can be reversed and can
> get the account limited. Keep receipts, transaction IDs and activation
> records for every sale. This note is operational guidance, not legal or
> tax advice; verify with PayPal and a CA/tax advisor before launch.

## What the app does

- Chat-first agent UI: history, modes (General/Developer/Website/Agent/QA/
  Career/Business). File attach and voice in/out are **Premium only**.
- **Demo chat ($10, 1 day, no refund):** each chat or generator preview
  counts 1 of the 50 total uses. Chat uses the labelled offline demo
  brain and/or a **limited local model only** (localhost Ollama / LM
  Studio / llama.cpp). Demo never calls BYOK or the Dark AI
  backend/cloud, even if keys/URLs are saved in Settings.
- **Offline AI (Premium):** local model first via Ollama (`/api/chat`) or
  any local OpenAI-compatible server (LM Studio / llama.cpp), streaming
  replies. No internet needed once the model is downloaded.
- **Cloud AI (Premium):** Dark AI backend endpoint and/or
  bring-your-own-key (OpenAI-compatible). Keys are stored encrypted via
  the OS keychain (Electron `safeStorage`) and network calls run in the
  main process, so keys never reach the renderer UI.
- **Generators:** Demo shows a watermarked, truncated preview of
  **1 template** only (no save/export/download). Premium generates
  website HTML, n8n agent JSON, mobile starter, QA report and task plan
  into the workspace, every template.
- **Desktop tools (Premium):** choose a workspace folder; read text files
  inside the workspace only (path-traversal protected); every file write
  needs an approval dialog. Demo has no workspace access.
- **Commands (Premium):** allowlist only (`git status`, `node --version`,
  `npm test`, `npm run build`, `ollama list`), approval each run,
  workspace folder only, timeout + output cap. No arbitrary shell —
  deliberate choice.
- **Memory:** Demo up to **5 notes**; Premium unlimited. Locked before
  activation (clearing existing notes stays available).
- **MCP panel (Premium bundle):** copy-ready Claude Desktop / Cursor
  config for `darkai-mcp.exe` (offline tools: chat, plan, website, n8n,
  mobile, QA, code, memory, calculator). The config is visible as product
  information; copying it requires Premium.
- **License:** Demo and Premium are separate entitlements. Activation
  validates the key against the Phase 2 server
  (`POST {backendUrl}/license/validate` →
  `{valid, plan: "demo" | "paid", expiresAt}`). The returned expiry is
  cached locally; a Demo is additionally capped at 24 hours from first
  activation in the app, and an expired Demo locks. There is **no
  hardcoded activation code** in this app. Until the Phase 2 backend is
  live, activation is manual after payment verification (above) and the
  desktop gate is **front-end/local enforcement** only.

## 🚀 One-Stop Studios + Everyday Life (desktop)

Premium dark UI with a hero, searchable feature cards (inline SVG icons,
no CDN), simple labels, guided forms, toasts, Demo/Premium badges and the
PayPal QR payment panel. Chat understands requests like “write Python
code”, “cheapest flight Mumbai to Goa”, “book a doctor appointment” or
“make an exam” and opens the right studio with your request filled in.

| Studio | What it does |
| --- | --- |
| 💻 Code Studio | 22 languages (Python, Java, JS, TS, C, C++, C#, Go, Rust, PHP, Ruby, Kotlin, Swift, Dart/Flutter, SQL, HTML/CSS, Groovy/Katalon, Selenium, Shell/PowerShell, R, MATLAB, Solidity): generate / explain / debug / convert / test, starter templates, Premium save to workspace with the right extension. Ask AI uses your Paid BYOK/backend model or local model. |
| 📄 Report Generator | Inputs → Markdown + HTML report preview; Premium save/download. |
| 📊 Presentation Generator | Outline + HTML slide deck, keyboard navigation, speaker notes; Premium save/download. Native PPTX export is a future backend phase — the outline pastes into PowerPoint/Google Slides and the HTML deck prints to PDF. |
| 🎨 Image Studio | Prompt builder + local editor (upload, filters, rotate, crop presets, text overlay, canvas). AI generate/edit is **Premium only** via the OpenAI Images API with your own OpenAI key (OS keychain, main process, approval dialog; provider bills you separately). Premium PNG save/download. |
| 🎬 Video Studio | Script, storyboard, shot list, SRT captions, provider presets (Runway/Pika/Luma/Sora-style = your account/key; local ffmpeg/Stable Video Diffusion = your PC) and an ffmpeg command builder (trim/merge/captions/resize) for your review. Generated/arbitrary commands are **never executed**; only allowlisted, approval-required Tools commands run (incl. `ffmpeg -version`). Premium save script/storyboard/SRT. |
| 🔗 Integrations Hub | Catalog (REST, webhooks, n8n, Zapier/Make, GitHub, Google, Slack, Discord, Telegram, WhatsApp Business, email, SQL, PayPal/Razorpay/Paddle, CRM, custom MCP) + config JSON / `.env.example` generator (placeholders only), auth types, test guidance, security warnings. Real connections need your keys/OAuth/webhooks/permissions. Premium save config. |
| 🎓 Exam Center | Create exams (subject/level/count/type/duration/pass %) from topic/notes or Paid model prompt, timed take-exam UI, MCQ auto-grading, results, answer key, certificate text, shuffle, tab-switch warnings, one attempt. Demo = 5-question preview. Camera proctoring needs consent + backend (future) and is not cheat-proof. Premium save exam/key/results. |
| 🗓 Personal Assistant | Day planner, to-dos/reminders (in-app), email/message drafts, calendar `.ics` invites, appointment workflow (doctor/salon/service → booking request, call script, email, invite, reminder). Actual sending/booking needs a connected API/OAuth (Google Calendar/Gmail, Outlook, WhatsApp/Telegram — backend phase) **and your approval**; nothing is claimed booked/sent without provider confirmation. Local audit log; Premium save plans/drafts/.ics/audit. |
| 🛍 Deals Finder | Shopping/hotels/flights: search plan, deep links (Google Flights, Skyscanner, Booking.com, Agoda, Expedia, Amazon, Flipkart and more), final-total comparison table, total-cost checklist, price-alert tracker. **No fabricated live prices/availability** — the cheapest live deal must be verified live on the booking site/API/browser at purchase time. Premium save plan/alerts. |
| 🧳 Travel Planner | Flight + hotel + activities itinerary with budget split and booking links; live fares/rooms verified on provider sites. Premium save itinerary. |
| 🌍 Everyday Life Automation | Searchable templates across Home & Family, Money, Health, Education, Work/Business, Travel, Shopping, Communication, Documents, Legal/Admin, Entertainment and Personal (groceries/bills, budget/invoice/tax checklist, medicine/fitness/meal — general wellness, not diagnosis, study/homework/exams, email/meetings/reports/social, flights/hotels, deals/gifts, translation/summaries, letters/resume/forms/PDF, agreement drafts with lawyer-review warning, recommendations/events, habits/journal/goals). Each shows what Dark AI does, access needed and the approval gate before sending/booking/paying. |

**Pricing/honesty (unchanged):** Demo **$10 one-time, 1 day only, no
refund** = in-app watermarked previews only — no downloads/exports/file
writes and no live flagship (GPT-6.3 Astra `gpt-6.3-astra` / Claude
Sonnet 5.6 `claude-sonnet-5-6`), image or video APIs. Premium
**$100/month** = full generators, downloads and workspace writes
(approval dialogs, workspace restrictions), BYOK/backend provider APIs
with provider costs separate. Image/video generation needs a provider
API or local tools; integrations need keys/OAuth/webhooks/permissions;
physical tasks, OTP/KYC/bank/government identity steps, medical
diagnosis and legal advice remain human/expert work — Dark AI prepares,
you approve, the provider confirms.

## Run in development (owner only)

```bash
cd desktop
npm install
npm start
```

## Build the Windows .exe (owner only — not a customer download route)

On Windows:

```bash
cd desktop
npm install
npm run dist:win
```

Output in `desktop/dist/`:
- `DARK-AI-<version>-setup.exe` — installer (Start Menu + Desktop shortcut)
- `DARK-AI-<version>-portable.exe` — portable, no install

Or let GitHub build it (owner only, no Windows PC needed): push this
repo, then **Actions → Build DARK AI Windows EXE → Run workflow**, and
retrieve the `dark-ai-windows-exe` artifact yourself as the owner. Do
**not** send customers to GitHub Actions artifacts or GitHub Releases,
and do not publish exe files on a public Release as the sales route:
**download links are sent to each buyer after payment verification**
(manual PayPal now; signed/private URLs in Phase 2).

> **Owner honesty note — public builds are not a paywall:** if the repo,
> its Actions artifacts, or its Releases are public, anyone can obtain
> the exe without paying, and the in-app paid lock (front-end/local
> enforcement until the Phase 2 backend) does **not** protect
> already-public exe files. To actually enforce "once paid, then only
> download", keep the repo/releases private or deliver builds through
> backend-issued signed/private URLs that expire, and remove or
> privatise any exe already published publicly.

## First-run setup (for buyers)

1. Pay for Demo ($10, 1 day, no refund) or Premium ($100/month) via
   PayPal to `gsavla1234@gmail.com`, then email the receipt/screenshot +
   transaction ID to `gsavla6@gmail.com` for manual activation.
2. **Download links are sent after payment verification** — there is no
   public direct download. Install DARK AI from the installer exe you
   receive. Demo is in-app watermarked preview only (no full
   downloads/exports); Premium includes all downloads/exports.
3. Offline AI: install Ollama from ollama.com, run `ollama pull llama3.1`.
4. In DARK AI: Settings → Offline AI / MCP → **Test Ollama connection**.
5. Activate with the license key from your activation email.
6. Premium MCP: copy the config from the MCP Server panel into Claude
   Desktop / Cursor, fix the `darkai-mcp.exe` path, restart that app.

## Sell / distribute checklist

- [ ] Paid-only delivery: repo/Releases private or backend signed/private
      download URLs; no public exe links anywhere in customer copy;
      download links sent only after payment verification.
- [ ] Verify PayPal seller eligibility (India, international, business /
      digital goods), FEMA and tax/GST handling for foreign receipts —
      see the seller warning above. Never route commercial sales as
      friends/family payments.
- [ ] Code-signing certificate (OV/EV) + sign installer — unsigned builds
      trigger Windows SmartScreen warnings; fine for testing/first direct
      sales with a warning, not for a polished store launch.
- [ ] Phase 2 backend live: auth, payments (Paddle for global,
      Razorpay for India), license issuance + `/license/validate`
      returning `plan: "demo" | "paid"` + expiry, server-side
      entitlements and usage credits (cap model spend per user), Demo
      24-hour/50-use enforcement server-side.
- [ ] Terms, privacy policy, refund/cancellation policy (Demo: no
      refund; Premium: cancel anytime, no refund for the current period
      unless required by law/payment provider), support email.
- [ ] Auto-update (electron-updater + private/signed update feed only,
      never a public exe feed) in a later version.
- [ ] Test installer on a clean Windows machine; test Ollama-offline flow.

## Architecture & security

- Electron main process (`main.js`) owns: store, plan/entitlement state
  (`none` / `demo` / `paid`), secrets, AI network calls, file/command
  tools, license checks, approval dialogs. Legacy unpaid plan values in
  an old store migrate to `none` (locked).
- Renderer is sandboxed (`contextIsolation: true`, `nodeIntegration:
  false`, `sandbox: true`, strict CSP, no remote code, no external
  CDN/fonts/images). It talks to main only through the minimal
  `window.darkai` bridge in `preload.js`.
- External links open in the system browser; navigation is locked to the
  local UI.
- Local-model test buttons only probe localhost URLs; Demo chat is
  localhost-only by enforcement in the main process.

## Honest limits

- The exe is a **client**. Intelligence comes from the user's local model,
  your Dark AI backend, or the user's cloud key — there is no model
  inside the exe and no unlimited frontier AI included in the price.
- “Can do anything” needs tools + connectors + permissions: this version
  ships workspace files, generators, allowlisted commands and MCP tools;
  Gmail/Calendar/GitHub connectors and browser control come with the
  backend phase.
- The desktop plan gate is **front-end/local enforcement** until the
  Phase 2 backend is live: a technical user can tamper with local state.
  Real enforcement is server-side entitlements + license validation, so
  do not promise buyers (or yourself) stronger protection than that yet.
- Manual PayPal activation depends on you verifying each payment and
  emailing activation; set buyer expectations on response time.
- Public GitHub artifacts/Releases are **not** a secure paywall (see the
  owner honesty note in the build section): the static in-app lock does
  not protect already-public exe files. Private repo/release or backend
  signed URLs are required for paid-only downloads.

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
