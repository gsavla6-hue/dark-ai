# ⬛ DARK AI MCP Server — offline-first

DARK AI MCP Server gives MCP clients (Claude Desktop, Cursor, VS Code, the
DARK AI desktop app) a set of **offline AI tools**: chat with a local model,
website builder, n8n agent generator, mobile starter, QA report, code
snippets, local memory, calculator and workspace file tools.

**Pricing: Free = very limited demo (10 MCP tool calls/day). Paid =
$100/month, premium, approval-based** — unlimited tool calls, full memory,
license-validated. Request access: **gsavla6@gmail.com**
(subject: `DARK AI Access Request`).

> Honest architecture note: an MCP server is **not itself an AI model**. It
> exposes tools/context to an MCP client. Offline intelligence comes from a
> **local model runtime** on the user's machine (Ollama, LM Studio or
> llama.cpp). Model weights are gigabytes, so they are **not bundled** in
> this repo or the `.exe` — the user installs a runtime and pulls a model
> once (steps below), then everything runs offline. If no local model is
> running, a clearly labelled rule-based **offline demo brain** answers
> instead. It is not a frontier model.

## Quick start (Node, no install needed)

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
        "DARKAI_WORKSPACE": "C:\\Users\\you\\darkai-workspace"
      }
    }
  }
}
```

Using the standalone exe instead (no Node needed):

```json
{
  "mcpServers": {
    "darkai": {
      "command": "C:\\path\\to\\darkai-mcp.exe",
      "env": {
        "DARKAI_MODEL": "llama3.2",
        "DARKAI_WORKSPACE": "C:\\Users\\you\\darkai-workspace"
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
      "env": { "DARKAI_WORKSPACE": "/path/to/workspace" }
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
      "env": { "DARKAI_WORKSPACE": "/path/to/workspace" }
    }
  }
}
```

Restart the client after editing config, then ask it to call
`darkai_status`.

## Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `DARKAI_OLLAMA_URL` | `http://127.0.0.1:11434` | Ollama endpoint (localhost) |
| `DARKAI_MODEL` | `llama3.2` | Ollama model name |
| `DARKAI_LOCAL_LLM_URL` | *(unset)* | OpenAI-compatible local server (LM Studio/llama.cpp), e.g. `http://127.0.0.1:1234` |
| `DARKAI_LOCAL_LLM_MODEL` | `local-model` | Model id for the local LLM server |
| `DARKAI_LOCAL_LLM_KEY` | *(unset)* | Key if your local server requires one (user-entered in client config only) |
| `DARKAI_WORKSPACE` | *(unset)* | Only directory file tools may touch |
| `DARKAI_ALLOW_WRITE` | `0` | Set `1` to enable file writing inside the workspace |
| `DARKAI_STATE_DIR` | `~/.darkai-mcp` | Usage counters, memory notes, license cache |
| `DARKAI_LICENSE_SERVER_URL` | *(unset)* | DARK AI backend base URL for Paid license validation |
| `DARKAI_LICENSE_KEY` | *(unset)* | User's Paid license key (entered in client config, never hardcoded) |
| `DARKAI_TIMEOUT_MS` | `60000` | Local model chat timeout |
| `DARKAI_PROBE_TIMEOUT_MS` | `1500` | Model detection timeout |

## Tools

| Tool | What it does |
|---|---|
| `darkai_chat` | Offline chat: local model if running, else labelled demo brain. Modes: general/developer/qa/business/career |
| `darkai_status` | Version, plan, limits remaining, model runtime detected (does not count against free limit) |
| `darkai_plan` | Checklist plan (Markdown) for a goal |
| `darkai_build_website` | Complete single-file HTML website; optional `outputPath` inside workspace |
| `darkai_create_n8n_agent` | Valid importable n8n workflow JSON |
| `darkai_mobile_starter` | React Native / Flutter starter code + checklist |
| `darkai_qa_report` | Markdown QA/stability report from check results |
| `darkai_code_snippet` | Selenium / Katalon+Xray / API-test snippets |
| `darkai_remember` / `darkai_recall` | Local memory notes (this machine only; free max 5) |
| `darkai_calculate` | Safe arithmetic evaluator (no `eval`) |
| `darkai_read_file` | Read text file inside `DARKAI_WORKSPACE` only (max 512 KB) |
| `darkai_write_file` | Write text file inside workspace; requires `DARKAI_ALLOW_WRITE=1` |

Prompts: `darkai_developer`, `darkai_qa_tester`, `darkai_business`.
Resources: `darkai://pricing`, `darkai://status`, `darkai://tools-guide`.

## Free vs Paid ($100/month)

- **Free demo:** 10 MCP tool calls/day (status exempt), 5 memory notes,
  offline demo brain / your own local model. Resets daily (UTC), counted in
  the local state file.
- **Paid $100/month:** unlimited tool calls and memory, license validated
  against the DARK AI backend (`POST {DARKAI_LICENSE_SERVER_URL}/license/validate`
  with `{licenseKey, product, version}`, expecting `{valid:true, expiresAt}`),
  cached locally for 24h so it keeps working offline between checks.
- Without a license server configured the server runs in **demo mode** and
  says so in `darkai_status`. There is no hardcoded unlock code — real
  enforcement is the backend entitlement check (Phase 2), plus signed
  license validation later.

## Windows .exe

CI builds a standalone `darkai-mcp.exe` (Node packaged with
`@yao-pkg/pkg`, build-time only — the server itself has zero runtime
dependencies):

- Push to `main` touching `mcp-server/**`, or run the
  **Build DARK AI MCP Windows EXE** workflow manually
  (GitHub → Actions), then download the `darkai-mcp-windows-exe` artifact.
- Tagging `v1.0.0` also attaches the exe to a GitHub Release.
- Build locally on Windows: `cd mcp-server && npm install && npm run build:win`
  → `dist/darkai-mcp.exe`.

The exe is **unsigned** for now, so Windows SmartScreen will warn on first
run ("More info → Run anyway"). For selling at scale, buy a code-signing
certificate (OV/EV) and sign in CI — planned, not yet done. Never commit
the `.exe` binary to the repo; distribute via Releases/artifacts.

## Security model

- Localhost-only model endpoints by default; no cloud calls, no telemetry.
- File tools are restricted to `DARKAI_WORKSPACE` with path-traversal and
  symlink-escape protection; writing is off unless `DARKAI_ALLOW_WRITE=1`.
  Only point the workspace at a folder you are happy for the AI client to
  read/write.
- No shell/command execution tool.
- State (usage, memory, license cache) lives in `DARKAI_STATE_DIR`
  (`~/.darkai-mcp/state.json`, mode 0600 where the OS supports it).
- License keys and local-LLM keys are entered by the user in their MCP
  client config only — never in code, never in chat.

## Troubleshooting

- **Client shows no tools:** check the `command`/`args` paths exist; use
  absolute paths. On Windows use `\\` in JSON paths or forward slashes.
- **`darkai_status` says offline-demo-brain:** Ollama isn't running or the
  model isn't pulled. Run `ollama serve`, `ollama pull llama3.2`, retry.
- **Chat times out:** first model load is slow; raise `DARKAI_TIMEOUT_MS`
  or use a smaller model (`llama3.2:1b`, `qwen2.5:3b`).
- **Free limit reached:** resets tomorrow (UTC), or activate Paid $100/month.
- **Exe blocked by SmartScreen:** unsigned build — More info → Run anyway,
  or run via Node instead.
- **Nothing on stdout in a terminal:** correct — stdout is MCP protocol;
  the ready banner is on stderr. Use an MCP client, not a terminal.

## Tests

```bash
cd mcp-server && npm test
```

Spawns the server over stdio and verifies initialize, tools/list,
status/chat offline fallback, n8n JSON, calculator safety, website
generation, workspace file rules, memory, prompts, resources and error
handling.
