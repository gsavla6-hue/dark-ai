# ⬛ DARK AI MCP Server — offline-first

DARK AI MCP Server gives MCP clients (Claude Desktop, Cursor, VS Code, the
DARK AI desktop app) a set of **offline AI tools**: chat with a local model,
website builder, n8n agent generator, mobile starter, QA report, code
snippets, local memory, calculator, workspace file tools, and one-stop
tools: Code Studio (all major languages), reports, presentations, Image
Studio, Video Studio plan, Integrations Hub, Exam Center, Personal
Assistant (day plans, reminders, drafts), Appointments (booking request +
calendar `.ics`), Deals Finder (shopping/hotel/flight/travel search
plans with deep-link searches) and Everyday Life Automation (normal
daily tasks across home/family, money, health, education, work/business,
travel, shopping, communication, documents, legal/admin, entertainment
and personal).

## ⬛ Pricing — everything is paid

> **Without a valid Demo or Paid entitlement, all tools are locked** except
> `darkai_status` diagnostics. There is no unpaid usage.

### [ DEMO — $10 one-time ]
- **Valid 1 day only** (24 hours from activation), **50 total** tool/chat calls.
- Use only, watermarked previews — **NO full downloads, no full
  exports, no file writes**.
- Offline demo brain / limited local model, max 5 memory notes.
- **NO REFUND** on the Demo.

### [ FULL PAID — $100/month ] ★ Premium
- All tools, **all downloads and full exports**, local + configured cloud
  models, unlimited calls and memory.
- File writes when `DARKAI_WORKSPACE` is set and `DARKAI_ALLOW_WRITE=1`.
- Cancel anytime; **no refund for the current period** unless required by
  law or the payment provider.

### 💳 How to pay (manual activation)
1. Pay via **PayPal to gsavla1234@gmail.com** — Demo **$10 one-time** or
   Full Paid **$100/month**.
2. In the PayPal note include: **your buyer email, the plan (Demo $10 or
   Paid $100/month), and your Dark AI username/email**.
3. Email the **receipt/screenshot + PayPal transaction ID** to
   **gsavla6@gmail.com** for manual activation / license key issue.
4. Activation is **manual, after payment verification — not instant**.
   **Download links are sent after payment verification** — there are no
   public direct download links. Automated checkout (Paddle/Razorpay),
   signed/private download URLs and the Phase 2 license server come later.

> ⚠️ **Seller note (PayPal / India):** before taking payments at scale,
> confirm the seller PayPal account is eligible for India/international
> commercial receipts (business account, KYC, purpose codes), and take
> advice on PayPal rules, FEMA and tax/GST treatment. For a commercial
> purchase, buyers should use PayPal goods/services where required — not
> friends/family — so both sides keep payment protection and records.

> Honest architecture note: an MCP server is **not itself an AI model**. It
> exposes tools/context to an MCP client. Offline intelligence comes from a
> **local model runtime** on the user's machine (Ollama, LM Studio or
> llama.cpp). Model weights are gigabytes, so they are **not bundled** in
> this repo or the `.exe` — the user installs a runtime and pulls a model
> once (steps below), then everything runs offline. If no local model is
> running, a clearly labelled rule-based **offline demo brain** answers
> instead. It is not a frontier model.

## Quick start from source (owner/dev; customers get download links after payment verification)

Requires Node.js 18+. Zero runtime dependencies — nothing to `npm install`
to run the server.

```bash
node mcp-server/src/index.js
```

It speaks MCP over stdio. You normally don't run it by hand; your MCP
client launches it. Logs go to stderr only (stdout is protocol).

## Offline model setup (recommended: Ollama)

1. Install Ollama from <https://ollama.com> (Windows/macOS/Linux).
2. Pull a model once (needs internet for this one download; ~2 GB):

   ```bash
   ollama pull llama3.2
   ```

3. Ollama serves on `http://127.0.0.1:11434` by default. DARK AI MCP
   detects it automatically. Check with the `darkai_status` tool.

Alternatives:

- **LM Studio**: load a model, start the local server (OpenAI-compatible),
  set `DARKAI_LOCAL_LLM_URL=http://127.0.0.1:1234` and
  `DARKAI_LOCAL_LLM_MODEL=<model id>`.
- **llama.cpp** `llama-server`: same OpenAI-compatible env vars, e.g.
  `DARKAI_LOCAL_LLM_URL=http://127.0.0.1:8080`.

## Client configuration

### Claude Desktop

Edit `claude_desktop_config.json` (Settings → Developer → Edit Config):

```json
{
  "mcpServers": {
    "darkai": {
      "command": "node",
      "args": ["C:\\path\\to\\dark-ai\\mcp-server\\src\\index.js"],
      "env": {
        "DARKAI_MODEL": "llama3.2",
        "DARKAI_WORKSPACE": "C:\\Users\\you\\darkai-workspace",
        "DARKAI_LICENSE_SERVER_URL": "https://<dark-ai-license-server>",
        "DARKAI_LICENSE_KEY": "<key issued after manual activation>"
      }
    }
  }
}
```

Using the standalone exe instead (no Node needed) — the exe is obtained
via the download link sent after payment verification:

```json
{
  "mcpServers": {
    "darkai": {
      "command": "C:\\path\\to\\darkai-mcp.exe",
      "env": {
        "DARKAI_MODEL": "llama3.2",
        "DARKAI_WORKSPACE": "C:\\Users\\you\\darkai-workspace",
        "DARKAI_LICENSE_SERVER_URL": "https://<dark-ai-license-server>",
        "DARKAI_LICENSE_KEY": "<key issued after manual activation>"
      }
    }
  }
}
```

### Cursor

`.cursor/mcp.json` in your project (or Cursor Settings → MCP):

```json
{
  "mcpServers": {
    "darkai": {
      "command": "node",
      "args": ["/path/to/dark-ai/mcp-server/src/index.js"],
      "env": {
        "DARKAI_WORKSPACE": "/path/to/workspace",
        "DARKAI_LICENSE_SERVER_URL": "https://<dark-ai-license-server>",
        "DARKAI_LICENSE_KEY": "<key issued after manual activation>"
      }
    }
  }
}
```

### VS Code

`.vscode/mcp.json`:

```json
{
  "servers": {
    "darkai": {
      "type": "stdio",
      "command": "node",
      "args": ["/path/to/dark-ai/mcp-server/src/index.js"],
      "env": {
        "DARKAI_WORKSPACE": "/path/to/workspace",
        "DARKAI_LICENSE_SERVER_URL": "https://<dark-ai-license-server>",
        "DARKAI_LICENSE_KEY": "<key issued after manual activation>"
      }
    }
  }
}
```

Restart the client after editing config, then ask it to call
`darkai_status`. Until a valid Demo/Paid license key is configured and
validated, the server stays in **locked demo-mode**: `darkai_status`
reports plan `none`, pricing and the PayPal/manual-activation steps, and
every other tool returns a locked message. Never share your license key
in chat or commit it to a repo — it lives only in your client config.

## Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `DARKAI_OLLAMA_URL` | `http://127.0.0.1:11434` | Ollama endpoint (localhost) |
| `DARKAI_MODEL` | `llama3.2` | Ollama model name |
| `DARKAI_LOCAL_LLM_URL` | *(unset)* | OpenAI-compatible local server (LM Studio/llama.cpp), e.g. `http://127.0.0.1:1234` |
| `DARKAI_LOCAL_LLM_MODEL` | `local-model` | Model id for the local LLM server |
| `DARKAI_LOCAL_LLM_KEY` | *(unset)* | Key if your local server requires one (user-entered in client config only) |
| `DARKAI_WORKSPACE` | *(unset)* | Only directory file tools may touch |
| `DARKAI_ALLOW_WRITE` | `0` | Paid only: set `1` (with `DARKAI_WORKSPACE`) to enable file writing inside the workspace. Demo cannot write files |
| `DARKAI_STATE_DIR` | `~/.darkai-mcp` | Usage counters, memory notes, license cache |
| `DARKAI_LICENSE_SERVER_URL` | *(unset)* | DARK AI license server base URL. Required for any entitlement; unset = locked demo-mode |
| `DARKAI_LICENSE_KEY` | *(unset)* | Demo/Paid license key issued after manual activation (entered in client config only, never hardcoded) |
| `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` | *(unset)* | Paid BYOK flagship/image keys (GPT-6.3 Astra `gpt-6.3-astra`, Claude Sonnet 5.6 `claude-sonnet-5-6`, OpenAI Images); provider bills you separately; client config only, never logged |
| `DARKAI_TIMEOUT_MS` | `60000` | Local model chat timeout |
| `DARKAI_PROBE_TIMEOUT_MS` | `1500` | Model detection timeout |

## Tools

| Tool | What it does |
|---|---|
| `darkai_chat` | Chat: Paid = local + configured cloud models; Demo = limited local model / labelled offline demo brain. Modes: general/developer/qa/business/career |
| `darkai_status` | Diagnostics (runs without entitlement): version, plan `none`/`demo`/`paid`, expiry, remaining Demo calls, pricing + PayPal/manual-activation steps, model runtime |
| `darkai_plan` | Checklist plan (Markdown) for a goal — Demo: watermarked preview, no download; Paid: full download/export |
| `darkai_build_website` | Complete single-file HTML website — Demo: watermarked preview, no download/file write; Paid: full download/export, optional `outputPath` inside workspace |
| `darkai_create_n8n_agent` | Valid importable n8n workflow JSON — Demo: watermarked preview, no download; Paid: full download/export |
| `darkai_mobile_starter` | React Native / Flutter starter code + checklist — Demo: watermarked preview, no download; Paid: full download/export |
| `darkai_qa_report` | Markdown QA/stability report from check results — Demo: watermarked preview, no download; Paid: full download/export |
| `darkai_code_snippet` | Selenium / Katalon+Xray / API-test snippets — Demo: watermarked preview, no download; Paid: full download/export |
| `darkai_remember` / `darkai_recall` | Local memory notes (this machine only; Demo max 5, Paid unlimited) |
| `darkai_calculate` | Safe arithmetic evaluator (no `eval`) |
| `darkai_read_file` | Read text file inside `DARKAI_WORKSPACE` only (max 512 KB) |
| `darkai_write_file` | **Paid only.** Write text file inside workspace; requires `DARKAI_WORKSPACE` + `DARKAI_ALLOW_WRITE=1` |

| `darkai_code_studio` | Code in Python/Java/JS/TS/C/C++/C#/Go/Rust/PHP/Ruby/Kotlin/Swift/Dart/SQL/HTML-CSS/Groovy-Katalon/Selenium/Shell/PowerShell/R/MATLAB/Solidity: generate/explain/debug/convert/test + starter template — Demo: watermarked preview, no write; Paid: full + optional file write |
| `darkai_create_report` | Structured Markdown report (title/audience/sections/notes) — Demo preview only; Paid full + optional `.md` write |
| `darkai_create_presentation` | Slide outline + keyboard-nav HTML deck with speaker notes — Demo preview only; Paid full + optional `.html` write. Native PPTX needs backend/library (not faked) |
| `darkai_image_studio` | Image prompt builder + provider request plan/edit instructions — Demo prompt preview, no live image API; Paid full config/write, live create/edit only Paid + `OPENAI_API_KEY` BYOK (provider bills separately), no fake images |
| `darkai_create_video_plan` | Script/storyboard/shot list + SRT captions + ffmpeg trim/merge/captions/resize commands — Demo preview only; Paid full + file writes. Live AI video needs Paid + provider API key or local ffmpeg |
| `darkai_integration_config` | Integrations Hub config: REST, webhooks, n8n, Zapier/Make, GitHub, Google Sheets/Docs/Drive, Slack, Discord, Telegram, WhatsApp Business, email, SQL, PayPal/Razorpay/Paddle, CRM, custom MCP — needs your keys/OAuth/webhooks/permissions; Demo preview, Paid write |
| `darkai_create_exam` | Exam Center: MCQ (options, separate answer key) or short-answer exam, instructions, anti-cheat basics — Demo preview, Paid exam+key writes. Camera proctoring needs consent + backend (future), not cheat-proof |
| `darkai_grade_exam` | Grade student answers: score, pass/fail, per-question feedback, certificate text on pass — Demo preview, Paid full/write |
| `darkai_plan_day` | Personal Assistant: day plan from tasks/priorities — schedule, to-do checklist, reminders list, optional email/message drafts (not sent; sending needs your connected account + approval) — Demo preview/no write, Paid full + plan write |
| `darkai_create_appointment` | Appointments (doctor/salon/service/other): booking request, call script, email/message draft, calendar `.ics` content, reminder plan, confirmation checklist. **NOT booked until the provider confirms** — Demo preview/no write, Paid full + `.ics`/request writes |
| `darkai_find_deals` | Deals Finder (shopping/hotel/flight/travel): search plan, deep-link searches (Google Flights, Skyscanner, Booking.com, Agoda, Expedia, Amazon, Flipkart), comparison table, total-cost checklist (taxes/fees/baggage/cancellation), price-alert tracker, travel itinerary skeleton. No fabricated live prices — Demo preview/no write, Paid full + plan/alert writes |
| `darkai_everyday_task` | Everyday Life Automation: step plan, ready template/prompt, access/permission needed, approval step before sending/booking/paying/submitting, expected output — Demo preview/no write, Paid full + plan write. Physical presence, government/bank OTP/KYC and medical/legal/financial decisions remain with the user/professionals |

### One-stop examples (MCP tool calls)

```text
darkai_code_studio {language:"kotlin", action:"generate", task:"login screen", outputPath:"code/Main.kt"}
darkai_create_report {title:"Monthly Sales", audience:"managers", sections:["Summary","Findings"], outputPath:"report.md"}
darkai_create_presentation {topic:"Dark AI launch", slides:8, audience:"investors", outputPath:"deck.html"}
darkai_image_studio {prompt:"premium watch product photo", style:"studio light", outputPath:"image-prompt.md"}  // live:true needs Paid + OPENAI_API_KEY
darkai_create_video_plan {topic:"Product launch reel", durationSeconds:60, outputPath:"video/plan.md"}
darkai_integration_config {service:"whatsapp-business", outputPath:"integrations/whatsapp.json"}
darkai_create_exam {subject:"Science", level:"school", count:20, type:"mcq", durationMinutes:60, passPercent:40, outputPath:"exam/science.md"}
darkai_grade_exam {subject:"Science", studentName:"Asha", answerKey:["A","B"], studentAnswers:["A","C"], passPercent:40}
darkai_plan_day {tasks:[{title:"Pay rent",priority:"high",time:"10:00"},"Gym","Call bank"], includeDrafts:true, outputPath:"day/plan.md"}
darkai_create_appointment {type:"doctor", provider:"City Clinic", date:"2027-01-10", time:"10:30", contact:"clinic@example.com", notes:"Bring reports", outputPath:"appointments/request.md"}  // also writes request.ics; NOT booked until provider confirms
darkai_find_deals {category:"flight", origin:"Mumbai", destination:"Goa", departDate:"2027-01-10", returnDate:"2027-01-12", budget:12000, currency:"INR", travellers:2, outputPath:"deals/flight.md"}  // also writes flight-alerts.json; no live prices
darkai_find_deals {category:"hotel", destination:"Goa", checkIn:"2027-01-10", checkOut:"2027-01-12", travellers:2}
darkai_find_deals {category:"shopping", product:"wireless headphones", budget:3000, currency:"INR"}
darkai_find_deals {category:"travel", origin:"Mumbai", destination:"Goa", departDate:"2027-01-10", returnDate:"2027-01-12", checkIn:"2027-01-10", checkOut:"2027-01-12", travellers:2}
darkai_everyday_task {category:"money", task:"monthly budget", details:"rent due on the 5th", outputPath:"everyday/budget.md"}
darkai_everyday_task {category:"home_family", task:"weekly grocery list and meal plan"}
```

### Everyday Life Automation — examples per category

`darkai_everyday_task {category, task, details}` returns a step plan,
ready template/prompt, access/permission needed, an approval step before
sending/booking/paying/submitting, and the expected output. Demo
($10/1 day/no refund): watermarked preview, no write. Paid ($100/month):
full plan + optional file write.

| Category | Examples |
|---|---|
| `home_family` | Grocery list + weekly meal plan, chore rota, kids' activity reminders, home repair booking request, family event planning |
| `money` | Monthly budget/expense tracker, bill due-date reminders, EMI comparison, invoice/payment reminder drafts, savings goal plan |
| `health` | Doctor appointment request, medicine reminder list, health record summary, fitness/meal routine, questions for your doctor |
| `education` | Study timetable, homework help plan, exam revision checklist, course application checklist, notes/flashcards |
| `work_business` | Daily work plan/meeting prep, email/report drafts, invoice/quotation drafts, customer follow-ups, job application tracker |
| `travel` | Trip itinerary, flight/hotel deal search, packing/documents checklist, sightseeing plan, travel budget |
| `shopping` | Deal comparison, reorder list, gift ideas in budget, price-alert tracker, return/exchange draft |
| `communication` | Email/message drafts, complaint/request letters, invitations, follow-up reminders, translation/tone fixing |
| `documents` | Document summary/key dates, form checklist, application drafts, file organisation plan, renewal reminders |
| `legal_admin` | Agreement/notice plain-words summary, questions for a lawyer/CA, government service checklist, admin tracker, deadline reminders |
| `entertainment` | Movie/music/book picks, weekend outing plan, party plan, playlist/watchlist, hobby learning plan |
| `personal` | Daily routine/habit tracker, goal plan, journal prompts, birthday reminders, big-day checklist |

Honest limits: physical presence (office/doctor/shop visits, in-person
signing, biometrics), government/bank OTP/KYC/identity verification, and
medical/legal/financial decisions remain with the user and qualified
professionals. Money/health/legal output is organisation and checklists
with disclaimers — not financial, medical or legal advice.

Honest limits: image/video live generation needs a provider API key
(BYOK, costs separate from the $100/month plan) or local tools
(ffmpeg/Stable Diffusion); integrations need your keys/OAuth/webhooks/
permissions and provider approval; exam camera proctoring needs explicit
consent + a backend (future) and no online exam is cheat-proof.
Personal Assistant/Appointments/Deals prepare plans, drafts, booking
requests, calendar `.ics` files and deal-search plans. Actual appointment
booking, sending a message/email, or paying happens only through a
connected service/API/OAuth account with your approval, and an appointment
is **not booked until the provider confirms it** (confirmation number) —
Dark AI never claims booked/sent/paid without that confirmation. Deals
output contains **no fabricated live prices or availability**; finding the
live cheapest price needs a live search/API/backend/browser check at
booking time, comparing the final total (taxes, fees, baggage,
cancellation). Grant access per service with least privilege, approve
before send/book/pay/delete, keep an audit log, and share only the
calendar/contact/message details a task needs. Pay via
PayPal to gsavla1234@gmail.com (or scan the official PayPal QR scanner in
the Dark AI website/app payment section; check recipient name), Demo
$10/1 day/no refund, Paid $100/month.

Prompts: `darkai_developer`, `darkai_qa_tester`, `darkai_business`.
Resources: `darkai://pricing`, `darkai://status`, `darkai://tools-guide`.

## Demo ($10 / 1 day / no refund) vs Full Paid ($100/month)

- **Locked (plan `none`):** no valid entitlement — every tool except
  `darkai_status` diagnostics returns a locked message with pricing and
  the PayPal/manual-activation steps. This includes running with no
  license server/key configured (**locked demo-mode**).
- **Demo $10 one-time:** valid **1 day only** (24 hours from activation),
  **50 total** tool/chat calls in that day (status diagnostics do not
  count), use only with watermarked previews (**no full downloads**, no
  full exports, no file writes),
  offline demo brain / limited local model, max 5 memory notes.
  **NO REFUND.** After expiry or 50 calls, tools lock with an upgrade prompt.
- **Full Paid $100/month:** unlimited tool calls and memory, all tools,
  **all downloads and full exports**, local + configured cloud models,
  file writes with
  `DARKAI_WORKSPACE` + `DARKAI_ALLOW_WRITE=1`. Cancel anytime; no refund
  for the current period unless required by law or the payment provider.
- **License validation:** `POST {DARKAI_LICENSE_SERVER_URL}/license/validate`
  with `{licenseKey, product, version}`, expecting
  `{plan: "demo" | "paid", expiresAt}`. Validation is cached locally: a
  Demo cache never extends past the Demo expiry (Demo expiry is also
  capped at 24 hours from when the entitlement is first seen), and a Paid
  cache is trusted offline for at most 24 hours. The cache is bound to the
  license key by hash. There is **no hardcoded unlock code**.
- **Activation today is manual:** pay via PayPal to
  **gsavla1234@gmail.com** (note: buyer email, plan, Dark AI
  username/email), then email receipt/screenshot + transaction ID to
  **gsavla6@gmail.com**. After verification a license key is issued for
  the client config and **download links are sent after payment
  verification** (no public direct download links). Activation is not
  instant. Automated checkout (Paddle/Razorpay), signed/private download
  URLs and the Phase 2 license server come later; until then the license
  server URL/key are supplied with the issued key.
- Local state (Demo call count, memory, license cache) lives on the
  user's machine, so treat client-side limits as product gating, not
  tamper-proof enforcement — the Phase 2 backend entitlement check is the
  authoritative gate, with signed license validation planned.

## Windows .exe — OWNER-ONLY build notes (not a customer download route)

Customers never download from here: **download links are sent after
payment verification** (manual PayPal today; signed/private URLs in
Phase 2). Demo is use-only with watermarked previews and no downloads;
full downloads/exports are Full Paid $100/month only.

Owner-only build: CI builds a standalone `darkai-mcp.exe` (Node packaged
with `@yao-pkg/pkg`, build-time only — the server itself has zero runtime
dependencies) from pushes to `main` touching `mcp-server/**` or the
**Build DARK AI MCP Windows EXE** workflow. Build locally on Windows:
`cd mcp-server && npm install && npm run build:win` → `dist/darkai-mcp.exe`.
The exe is **unsigned** for now, so Windows SmartScreen will warn on first
run ("More info → Run anyway"). For selling at scale, buy a code-signing
certificate (OV/EV) and sign in CI — planned, not yet done. Never commit
the `.exe` binary to the repo.

> ⚠️ **Owner honesty note — public artifacts/releases are NOT a paywall.**
> If the GitHub repo is public, its Actions artifacts and Releases are
> downloadable by anyone who finds them, paid or not. The in-app/client
> entitlement gate does **not** protect exe files that are already public.
> To actually enforce paid-only downloads: keep build artifacts/releases
> in a **private** repo (or delete public ones), and deliver the exe only
> via the post-payment download link — Phase 2: backend-issued
> signed/private URLs tied to the buyer's entitlement. Until then, treat
> any public artifact/release link as a public download, not a product.

## Security model

- Localhost-only model endpoints by default; no telemetry. A configured
  cloud model endpoint is used only on Full Paid (Demo is limited to a
  local model / offline demo brain).
- Everything is paid: without a valid Demo/Paid entitlement all tools are
  locked except `darkai_status` diagnostics. No hardcoded unlock code.
  Demo ($10/1 day/no refund) is use-only with watermarked previews — no
  full downloads, exports or file writes. All downloads/exports and
  file-write tools are Full Paid ($100/month) only. Download links are
  sent after payment verification (manual PayPal to
  gsavla1234@gmail.com today; signed/private URLs in Phase 2).
- File tools are restricted to `DARKAI_WORKSPACE` with path-traversal and
  symlink-escape protection; writing is Paid-only and off unless
  `DARKAI_ALLOW_WRITE=1`.
  Only point the workspace at a folder you are happy for the AI client to
  read/write.
- No shell/command execution tool.
- State (usage, memory, license cache) lives in `DARKAI_STATE_DIR`
  (`~/.darkai-mcp/state.json`, mode 0600 where the OS supports it).
- License keys and local-LLM keys are entered by the user in their MCP
  client config only — never in code, never in chat.
- Personal Assistant access is per service (calendar, email, messages,
  booking/deal sites): least-privilege OAuth/API keys in settings/env
  only, never passwords/OTP in chat. Approvals are required before
  sending, booking, paying or deleting, with an audit log of what was
  done and whose approval it had. Calendar, contacts, messages and
  location stay private; revoke any service's access at any time.

## Troubleshooting

- **Client shows no tools:** check the `command`/`args` paths exist; use
  absolute paths. On Windows use `\\` in JSON paths or forward slashes.
- **`darkai_status` says offline-demo-brain:** Ollama isn't running or the
  model isn't pulled. Run `ollama serve`, `ollama pull llama3.2`, retry.
- **Chat times out:** first model load is slow; raise `DARKAI_TIMEOUT_MS`
  or use a smaller model (`llama3.2:1b`, `qwen2.5:3b`).
- **Tools locked / plan `none`:** no valid entitlement. Pay via PayPal to
  gsavla1234@gmail.com (Demo $10 one-time / 1 day / no refund, or Paid
  $100/month), email receipt/screenshot + transaction ID to
  gsavla6@gmail.com, then put the issued `DARKAI_LICENSE_SERVER_URL` +
  `DARKAI_LICENSE_KEY` in the client config and restart the client.
- **Demo expired / 50 calls used:** the $10 Demo is 1 day only with no
  refund; upgrade to Full Paid $100/month to continue.
- **Exe blocked by SmartScreen:** unsigned build — More info → Run anyway,
  or run via Node instead.
- **Nothing on stdout in a terminal:** correct — stdout is MCP protocol;
  the ready banner is on stderr. Use an MCP client, not a terminal.

## Tests

```bash
cd mcp-server && npm test
```

Spawns the server over stdio against a local test-only license-server stub
(generated test keys, no production unlock) and verifies: locked without
entitlement, status/pricing/PayPal text, Demo entitlement (watermarked
previews, no downloads/file writes, 5-note memory cap, 50-call limit, 24-hour expiry
cap, expired Demo locked), Paid entitlement (full downloads/exports, file writes,
unlimited calls/memory), calculator safety, workspace traversal rules,
prompts, resources and error handling.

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

### MCP flagship env (Paid)

Add to the MCP client `env` (keys stay in your client config on your PC,
sent only to the provider, never logged by this server):

```json
"env": {
  "OPENAI_API_KEY": "YOUR_OPENAI_API_KEY",
  "ANTHROPIC_API_KEY": "YOUR_ANTHROPIC_API_KEY",
  "DARKAI_CLOUD_PROVIDER": "anthropic",
  "DARKAI_CLOUD_MODEL": "claude-sonnet-5-6",
  "DARKAI_REASONING_EFFORT": "medium"
}
```

Use only the provider you pay for (delete the other key). Then call
`darkai_chat` with `model`/`provider` (and `reasoningEffort`/`persistent`
for Astra), or rely on the env defaults. `darkai_status` shows flagship
specs and whether each key is configured (never the key itself).
Demo entitlement: flagship chat is locked with an upgrade message.
