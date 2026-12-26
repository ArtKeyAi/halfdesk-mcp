# Changelog

Every release of `halfdesk-mcp`, newest first. Versions follow [Semantic Versioning](https://semver.org).

## 0.1.1 — 2026-12-26

A documentation release: the server works the same as 0.1.0.

- **The README on npm is current:** a shorter introduction, all 31 tools in the table, setup for LangChain agents, and
  `trust: untrusted` in the manual Hermes setup.
- **`server.json`** has Halfdesk's icons, and a description that names the clients.

## 0.1.0 — 2026-12-10

The first release.

- **The doorway between an MCP client and the Halfdesk app.** It's one file with no dependencies, and runs as a stdio
  MCP server with `npx -y halfdesk-mcp@0.1.0`.
- **Finds the app by itself.** It reads Halfdesk's `agent-access.json`, says hello over the local pipe (Windows) or Unix
  socket (macOS, Linux) with its token, and starts Halfdesk in the tray when it's closed.
- **Passes MCP messages both ways, unchanged.** If Halfdesk restarts mid-session, the calls in flight get an error, and
  it reconnects and replays `initialize` on the next call.
- **Setup for Claude Code, Claude Desktop, Cursor, Codex and Hermes Agent,** from Halfdesk's Settings → Other agents or
  by hand.
- **Approvals stay in Halfdesk:** spending money, deleting, and changes to a suite's gates, keys, domains or MCP servers
  always wait for a click in the app. A gated step returns a stable `waiting_for_approval` result.
- **`--check`** connects once, starting Halfdesk if it's closed, and says whether other agents can control it.
- **Listings:** `server.json` for the MCP Registry, and `plugin.json` and `mcp.json` for Hermes's catalog, all pinned to
  0.1.0.
