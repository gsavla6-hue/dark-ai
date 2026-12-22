# ⬛ DARK AI Desktop — Windows EXE

Premium AI agent desktop app. **Free = very limited demo** (5 offline demo
chats/day, previews only). **Paid = $100/month** — offline local-model AI,
cloud AI, desktop tools, workspace files, generators, memory, voice, and the
Dark AI MCP server bundle.

> The sellable product bundle is **DARK AI desktop exe + darkai-mcp server
> exe**. This folder is the desktop app; the MCP server is built separately
> and shipped alongside it. Model weights are **not** inside the exe — users
> download a local model separately (e.g. `ollama pull llama3.1`) because of
> size and licensing.

## What the app does

- Chat-first agent UI: history, modes (General/Developer/Website/Agent/QA/
  Career/Business), attach text files, voice in/out where supported.
- **Offline AI (Paid):** local model first via Ollama (`/api/chat`) or any
  local OpenAI-compatible server (LM Studio / llama.cpp), streaming replies.
  No internet needed once the model is downloaded.
- **Cloud AI (Paid):** Dark AI backend endpoint and/or bring-your-own-key
  (OpenAI-compatible). Keys are stored encrypted via the OS keychain
  (Electron `safeStorage`) and network calls run in the main process, so
  keys never reach the renderer UI.
- **Free demo brain:** rule-based, clearly labelled, 5 messages/day.
- **Desktop tools (Paid):** choose a workspace folder; generate website
  HTML, n8n agent JSON, mobile starter, QA report and task plan into it;
  read text files inside the workspace only (path-traversal protected);
  every file write needs an approval dialog.
- **Commands (Paid):** allowlist only (`git status`, `node --version`,
  `npm test`, `npm run build`, `ollama list`), approval each run, workspace
  folder only, timeout + output cap. No arbitrary shell — deliberate choice.
- **MCP panel:** copy-ready Claude Desktop / Cursor config for
  `darkai-mcp.exe` (offline tools: chat, plan, website, n8n, mobile, QA,
  code, memory, calculator).
- **License:** activation validates the key against your Phase 2 server
  (`POST {backendUrl}/license/validate` → `{valid, plan, expiresAt}`).
  Typing `PREVIEW` shows the Paid UI for one session only — not a license.
  There is no hardcoded paid code in this app.

## Run in development

```bash
cd desktop
npm install
npm start
```

## Build the Windows .exe

On Windows:

```bash
cd desktop
npm install
npm run dist:win
```

Output in `desktop/dist/`:
- `DARK-AI-<version>-nsis.exe` — installer (Start Menu + Desktop shortcut)
- `DARK-AI-<version>-portable.exe` — portable, no install

Or let GitHub build it (no Windows PC needed): push this repo, then
**Actions → Build DARK AI Windows EXE → Run workflow**, and download the
`dark-ai-windows-exe` artifact. Pushing a tag like `v1.0.0` also attaches
the exe files to a GitHub Release for direct download/sale delivery.

## First-run setup (for buyers)

1. Install DARK AI from the installer exe.
2. Offline AI: install Ollama from ollama.com, run `ollama pull llama3.1`.
3. In DARK AI: Settings → Offline AI / MCP → **Test Ollama connection**.
4. Activate Paid with the license key from your purchase email.
5. Optional MCP: copy the config from the MCP Server panel into Claude
   Desktop / Cursor, fix the `darkai-mcp.exe` path, restart that app.

## Sell / distribute checklist

- [ ] Code-signing certificate (OV/EV) + sign installer — unsigned builds
      trigger Windows SmartScreen warnings; fine for testing/first direct
      sales with a warning, not for a polished store launch.
- [ ] Phase 2 backend live: auth, payments (Paddle for global $100,
      Razorpay for India), license issuance + `/license/validate`,
      server-side entitlements and usage credits (cap model spend per user).
- [ ] Terms, privacy policy, refund/cancellation policy, support email.
- [ ] Auto-update (electron-updater + release feed) in a later version.
- [ ] Test installer on a clean Windows machine; test Ollama-offline flow.

## Architecture & security

- Electron main process (`main.js`) owns: store, secrets, AI network calls,
  file/command tools, license checks, approval dialogs.
- Renderer is sandboxed (`contextIsolation: true`, `nodeIntegration:
  false`, `sandbox: true`, strict CSP, no remote code). It talks to main
  only through the minimal `window.darkai` bridge in `preload.js`.
- External links open in the system browser; navigation is locked to the
  local UI.
- Local-model test buttons only probe localhost URLs.

## Honest limits

- The exe is a **client**. Intelligence comes from the user's local model,
  your Dark AI backend, or the user's cloud key — there is no model inside
  the exe and no free unlimited frontier AI.
- “Can do anything” needs tools + connectors + permissions: this version
  ships workspace files, generators, allowlisted commands and MCP tools;
  Gmail/Calendar/GitHub connectors and browser control come with the
  backend phase.
- Client-side free limits can be bypassed by a technical user; real
  enforcement is server-side entitlements + license validation.
