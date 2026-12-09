// The doorway's VERSION, package.json, the Hermes launcher (mcp.json, plugin.json) and server.json must name one
// version, pinned exactly (never a range or @latest). With an argument (a release tag), it must be that version too.
import { readFileSync } from 'node:fs';

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const json = (file) => JSON.parse(read(file));
const pkg = json('package.json');
const server = json('server.json');
const launcher = json('mcp.json').mcpServers.halfdesk.args;
const found = {
  'package.json': pkg.version,
  'halfdesk-mcp.mjs VERSION': /export const VERSION = '([^']+)'/.exec(read('halfdesk-mcp.mjs'))?.[1],
  'server.json version': server.version,
  'server.json package': server.packages[0].version,
  'plugin.json': json('plugin.json').version,
  'mcp.json launcher': launcher.at(-1).replace(/^halfdesk-mcp@/, ''),
};
const wanted = process.argv[2] ?? pkg.version;
const wrong = Object.entries(found).filter(([, version]) => version !== wanted);
if (!/^\d+\.\d+\.\d+$/.test(wanted)) wrong.push(['the version', wanted]);
if (pkg.mcpName !== server.name) wrong.push(['package.json mcpName', `${pkg.mcpName} (server.json says ${server.name})`]);
if (wrong.length > 0) {
  console.error(`Expected ${wanted} everywhere:\n${wrong.map(([where, version]) => `  ${where}: ${version}`).join('\n')}`);
  process.exit(1);
}
console.log(`All at ${wanted}.`);
