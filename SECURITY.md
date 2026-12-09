# Security policy

## Reporting a problem

Please report security problems privately through
[GitHub's vulnerability reporting](https://github.com/ArtKeyAi/halfdesk-mcp/security/advisories/new), not in a public
issue, discussion or pull request.

Include what you can:

- what the problem is and what an attacker could do with it;
- the steps to reproduce it, or a proof of concept;
- the halfdesk-mcp and Halfdesk versions, and your operating system;
- the MCP client involved (Claude Code, Claude Desktop, Cursor, Codex, Hermes or another).

We'll confirm we received it, keep you posted while we fix it, and credit you in the advisory unless you'd rather not
be named.

## What's in scope

- This doorway (`halfdesk-mcp.mjs`): how it finds and reaches the Halfdesk app, its hello and token, and how it starts
  the app.
- What it lets an MCP client do in Halfdesk, and the approvals that must hold: spending money, deleting, and changes to
  a suite's gates, keys, domains or MCP servers always wait for a click in the Halfdesk app. A way around that is in
  scope.

The Halfdesk app's own MCP server lives in [ArtKeyAi/halfdesk](https://github.com/ArtKeyAi/halfdesk); a problem there
can be reported in either repository. A problem in an MCP client or AI provider belongs with its maker. Tell us too if
Halfdesk makes it worse.

## Supported versions

Security fixes go into the latest version. Pin an exact version in your agent's config and update it when a fix ships.
