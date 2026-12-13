# Contributing

Thanks for helping. This repository is the small doorway between an MCP client and the Halfdesk app. The tools, the
approvals and every check live in the app itself, in [ArtKeyAi/halfdesk](https://github.com/ArtKeyAi/halfdesk). A
change to what an agent can do belongs there.

## Ground rules

- **One file, no dependencies.** Everything is in `halfdesk-mcp.mjs`, and it runs on Node.js 18 or later with nothing
  to install. Please keep it that way.
- **Messages pass through unchanged.** The doorway doesn't add, remove or rewrite tools, and never answers an approval.
- **Security problems** go through [private vulnerability reporting](SECURITY.md), never a public issue.

## Working on it

```sh
npm test                          # node:test, against a fake Halfdesk app
node scripts/check-versions.mjs   # every file names the same version
node halfdesk-mcp.mjs --check     # against your own Halfdesk, if it's installed
```

CI runs the tests on Windows, macOS and Linux, on Node.js 18, 22 and 24. Workflow actions are pinned to a full commit
SHA; Dependabot keeps them current.

## Pull requests

- Keep each pull request to one change, and say what it fixes or adds and how you checked it.
- Add or update a test in `test/` when behaviour changes.
- Add a line under a new heading in `CHANGELOG.md`.

## Releasing (maintainers)

1. Raise the version in `package.json`, `halfdesk-mcp.mjs` (`VERSION`), `server.json` (both places), `plugin.json` and
   `mcp.json`, then run `node scripts/check-versions.mjs`.
2. Add the release to `CHANGELOG.md`, commit, and push a `vX.Y.Z` tag. The Release workflow tests it and publishes it to
   npm with provenance, through npm's trusted publishing (no stored token). It skips a version that is already on npm.
3. Create the GitHub release from the tag, with the changelog entry as its notes.
4. Run **Publish to the MCP Registry** by hand, so the registry points at the version now on npm.

By contributing, you agree that your contribution is licensed under the [Apache License 2.0](LICENSE).
