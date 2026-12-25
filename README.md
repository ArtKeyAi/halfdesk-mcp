# halfdesk-mcp

[![npm](https://img.shields.io/npm/v/halfdesk-mcp?color=cb3837)](https://www.npmjs.com/package/halfdesk-mcp)
[![CI](https://github.com/ArtKeyAi/halfdesk-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/ArtKeyAi/halfdesk-mcp/actions/workflows/ci.yml)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)
[![Node.js 18+](https://img.shields.io/badge/node-%3E%3D18-339933)](https://nodejs.org)

Control your [Halfdesk](https://halfdesk.io) AI Suites from any MCP client: Claude Code, Claude Desktop, Cursor, Codex
or Hermes Agent.

Halfdesk is a free, open-source desktop app that turns AI workflows into AI Suites: apps with their own pages, records,
buttons and approvals, run by your own AI on your computer. This package is the doorway between your agent and the
Halfdesk app. The app stays the server: your suites, records, keys, checkpoints and approvals never leave it.

Your agent can read and write records, start and stop runs and actions, undo a run, and change suites and their
dashboards. **Spending money, deleting, and changes to a suite's gates, keys, domains or MCP servers always wait for a
click in the Halfdesk app**, whatever the agent says.

Docs: [halfdesk.io/docs/mcp](https://halfdesk.io/docs/mcp)

**Tested with** Claude Code and Codex on Windows 11. On a Mac (Apple silicon, macOS 26), `npx -y halfdesk-mcp@0.1.0`
from npm was tested end to end against Halfdesk 0.1.6 by a script on GitHub's macOS runner: refused while the setting is
off; then it connects, lists the tools, writes and reads a record, holds a delete for a click in Halfdesk, and starts
Halfdesk when it's closed ([the run](https://github.com/ArtKeyAi/halfdesk-mcp/actions/runs/51845853352)). No agent app
was tried on the Mac. Claude Desktop, Cursor and Hermes Agent use the same stdio setup below; they haven't been tried
with it yet.

## Before you start

1. Install [Halfdesk](https://halfdesk.io) and open it once.
2. In Halfdesk, open **Settings → Other agents** and turn on **Let other agents control Halfdesk**. It's off until you
   turn it on.

## Add it to your agent

### The easy way: from Halfdesk

In **Settings → Other agents**, click **Connect an agent** and pick Claude Code, Claude Desktop, Cursor or Hermes.
Halfdesk shows exactly what it will write, and where, before it writes it. That entry runs the copy of this doorway that
ships inside the app, so it needs no Node.js and always matches your Halfdesk version.

### By hand, with Node.js 18 or later

The server runs as `npx -y halfdesk-mcp@0.1.0` over stdio. Pin the exact version, as below.

**Claude Code**

```sh
claude mcp add halfdesk --scope user -- npx -y halfdesk-mcp@0.1.0
```

On Windows, if Claude Code can't start `npx`, wrap it in `cmd /c`:

```sh
claude mcp add halfdesk --scope user -- cmd /c npx -y halfdesk-mcp@0.1.0
```

**Claude Desktop** (`claude_desktop_config.json`) and **Cursor** (`~/.cursor/mcp.json`)

```json
{
  "mcpServers": {
    "halfdesk": {
      "command": "npx",
      "args": ["-y", "halfdesk-mcp@0.1.0"]
    }
  }
}
```

On Windows, if the client can't start `npx`, use `"command": "cmd"` with `"args": ["/c", "npx", "-y", "halfdesk-mcp@0.1.0"]`.

**Codex** (`~/.codex/config.toml`)

```toml
[mcp_servers.halfdesk]
command = "npx"
args = ["-y", "halfdesk-mcp@0.1.0"]
```

**Hermes Agent** (`~/.hermes/config.yaml`)

```yaml
mcp_servers:
  halfdesk:
    command: npx
    args: ["-y", "halfdesk-mcp@0.1.0"]
    trust: untrusted
```

Check that it works:

```sh
npx -y halfdesk-mcp@0.1.0 --check
```

It connects once (starting Halfdesk if it's closed), says what it found, and exits.

### LangChain

Use [langchain-halfdesk](https://github.com/ArtKeyAi/langchain-halfdesk) (`pip install langchain-halfdesk`). It starts
this server at a pinned version, answers Halfdesk's questions, and pauses the run while an approval waits. Guide:
[halfdesk.io/docs/integrations/langchain](https://halfdesk.io/docs/integrations/langchain).

## What your agent can do

| Tool | What it does | Read-only |
| --- | --- | --- |
| `suites_list` | Lists your AI Suites. | yes |
| `suites_get` | Reads a suite: workflows and their inputs, collections, actions, keys, settings. | yes |
| `suites_definition` | Reads what `suites_edit` changes: the SOP, actions, bundles, outputs, MCP servers. | yes |
| `suites_files` | Lists a suite folder's files. | yes |
| `suites_read_file` | Reads a text file of a suite folder. | yes |
| `suites_edit` | Changes a suite with typed ops. The change waits as a review. | |
| `suites_reviews` | Lists changes waiting for Keep or Discard. | yes |
| `suites_review` | Keeps or discards a change. | |
| `dashboards_get` | Reads a suite's dashboard and its change job. | yes |
| `dashboards_create` | Creates a suite's dashboard, as one change you can undo. | |
| `dashboards_change` | Changes a suite in plain words ("add a page that tracks backlinks"). The result waits as a review. | |
| `records_collections` | Lists a suite's record collections. | yes |
| `records_list` | Lists a collection's rows. | yes |
| `records_get` | Reads one row. | yes |
| `records_upsert` | Creates a row or merges fields into it. | |
| `records_delete` | Asks to delete a row. Always waits for a click in Halfdesk. | |
| `runs_list` | Lists a suite's runs: its history. | yes |
| `runs_get` | Reads a run: steps, gates waiting, requests, outputs. | yes |
| `runs_start` | Starts a workflow run. | |
| `runs_stop` | Stops a run. | |
| `runs_resume` | Continues a stopped or failed run. | |
| `runs_decide` | Approves or rejects a gate a run waits at. | |
| `runs_answer` | Answers a run's permission prompt or question. | |
| `runs_undo` | Undoes a run back to its checkpoint. | |
| `actions_list` | Lists a suite's actions. | yes |
| `actions_run` | Runs an action. | |
| `imports_start` | Creates a suite from a folder, a GitHub URL or an MCP server. | |
| `imports_convert` | Has an agent on your computer turn a source into a suite, for an import that needs one (it takes a few minutes and uses tokens). New in Halfdesk 0.1.6. | |
| `imports_get` | Reads an import. | yes |
| `imports_accept` | Accepts an import, in Manual mode. | |
| `approvals_check` | Checks something that waits for a click in Halfdesk. | yes |

Every tool carries MCP tool annotations (read-only, destructive, open-world), so your agent's host can ask you before a
call. Codex, for example, holds `records_delete` and `actions_run` for your approval and runs reads at once.

## Approvals

- **Everyday steps** (a gate that sends, publishes or just asks for approval, and a run agent's permission prompt): your
  agent can approve them with `runs_decide` or `runs_answer`. If your agent's client supports
  [MCP elicitation](https://modelcontextprotocol.io/specification/2025-11-25/client/elicitation), Halfdesk asks you first,
  in that client. If you say no, nothing changes and the tool answers `"status": "not_approved"`. The same goes for
  keeping a suite change and undoing a run.
- **Always in Halfdesk:** spending money, deleting (a record, a file, a gate that deletes), and changes to a suite's
  gates, keys, domains or MCP servers. The tool doesn't do it. It answers:

  ```json
  {
    "status": "waiting_for_approval",
    "approvalId": "gate:k2m9x7qa:action:pay#1",
    "where": "halfdesk",
    "what": "Buy the voice-over · Run 2",
    "message": "Waiting for approval in Halfdesk: spending money always needs a click in Halfdesk. …"
  }
  ```

  You approve it in Halfdesk's waiting list. Your agent can wait with
  `approvals_check { "approvalId": "…", "waitSeconds": 100 }`, or check back later. It answers `waiting_for_approval`,
  `approved` (with the result when Halfdesk ran it), `rejected`, `failed` or `gone`.

The tool names, their arguments and these results are stable: other packages build on them.

## Where your data goes

- **This package downloads nothing and makes no network calls.** `npx` fetches it from npm the first time; after that it
  runs from npm's cache.
- It reads one file, `agent-access.json`, from Halfdesk's data folder (`%APPDATA%\Halfdesk` on Windows,
  `~/Library/Application Support/Halfdesk` on macOS, `~/.config/Halfdesk` on Linux). Halfdesk writes it only while
  "Let other agents control Halfdesk" is on, and removes it when you turn that off. It holds the pipe's name, a token
  that changes each time Halfdesk starts, and how to start Halfdesk.
- It talks to Halfdesk over a local named pipe (Windows) or Unix socket (macOS, Linux), never a network port, and says
  hello with that token first.
- If Halfdesk is closed, it starts it in the tray, with no window.
- It writes nothing to disk. It logs only to stderr, where your agent's host shows it.
- No key ever passes through it: Halfdesk keeps your keys in the system keychain, and runs use them inside the app.
- What your agent reads from Halfdesk goes to your agent's AI provider, like anything else your agent reads.

## How it works

Your agent starts `halfdesk-mcp` as a stdio MCP server. It passes MCP messages, unchanged, between your agent and the
Halfdesk app. The app runs the MCP server itself: the tools, the approvals and every check. If Halfdesk restarts
mid-session, the doorway answers the calls in flight with an error and reconnects on the next call.

It's one file with no dependencies: [`halfdesk-mcp.mjs`](halfdesk-mcp.mjs).

## Troubleshooting

- **"Halfdesk isn't set up for other agents on this computer."** Install Halfdesk, open it, and turn on Settings →
  Other agents → Let other agents control Halfdesk. Then restart the MCP server in your agent.
- **"Halfdesk didn't start within 45 seconds."** Open Halfdesk yourself, then try again.
- **A test instance of Halfdesk:** set `HALFDESK_USER_DATA` to its data folder in the server's environment.

## Security

See [SECURITY.md](SECURITY.md). Report problems privately through
[GitHub's vulnerability reporting](https://github.com/ArtKeyAi/halfdesk-mcp/security/advisories/new).

## License

[Apache-2.0](LICENSE). Made by [ArtKey AI](https://artkey.ai).
