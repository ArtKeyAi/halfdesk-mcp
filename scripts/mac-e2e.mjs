// End to end on a Mac: the released Halfdesk app and halfdesk-mcp from npm, in a scratch test instance.
// node scripts/mac-e2e.mjs <Halfdesk.app> <scratch folder> <halfdesk-mcp version>
// Each check prints PASS or FAIL; the summary goes to $GITHUB_STEP_SUMMARY. Exits 1 if any check failed.
import { execFileSync, spawn } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, openSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [appPath, scratch, version] = process.argv.slice(2);
if (!appPath || !scratch || !version) throw new Error('usage: node scripts/mac-e2e.mjs <Halfdesk.app> <scratch folder> <halfdesk-mcp version>');
const exe = join(appPath, 'Contents', 'MacOS', 'Halfdesk');
mkdirSync(scratch, { recursive: true });
const root = realpathSync(scratch);
const data = join(root, 'data');
const suites = join(root, 'suites');
const home = join(root, 'home');
const appLog = join(root, 'app.log');
const connectionFile = join(data, 'agent-access.json');
// The server runs from a folder of its own, as an agent's host starts it. Inside this repository npx would take the
// project itself (also named halfdesk-mcp) for the package and fail with "halfdesk-mcp: command not found".
const clientDir = join(root, 'client');
mkdirSync(clientDir, { recursive: true });
writeFileSync(join(clientDir, 'package.json'), '{ "name": "mac-e2e-client", "private": true }\n');
const SUITE_ID = 'macsuite';
const suiteFolder = join(suites, 'leads');

// The app runs as a test instance on its own data, suites, agent home and keychain service.
const appEnv = {
  ...process.env,
  HALFDESK_USER_DATA: data,
  HALFDESK_SUITES_DIR: suites,
  HALFDESK_AGENT_HOME: home,
  HALFDESK_TEST_INSTANCE: '1',
  HALFDESK_KEYCHAIN_SERVICE: 'HalfdeskMacE2E',
};
// An agent's config passes only the data folder (not the default one) to the server.
const doorwayEnv = { ...process.env, HALFDESK_USER_DATA: data };

const results = [];
function record(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${detail}`);
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(check, ms) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    if (await check()) return true;
    await sleep(500);
  }
  return false;
}

// ---- The app ------------------------------------------------------------------------------------------------------

function appProcesses() {
  try {
    return execFileSync('pgrep', ['-f', exe]).toString().trim().split('\n').filter(Boolean).length;
  } catch {
    return 0;
  }
}
const appLogText = () => (existsSync(appLog) ? readFileSync(appLog, 'utf8') : '');

async function startApp() {
  const out = openSync(appLog, 'a');
  appendFileSync(appLog, `\n--- started by the test at ${new Date().toISOString()} ---\n`);
  const child = spawn(exe, ['--hidden'], { env: appEnv, stdio: ['ignore', out, out], detached: true });
  child.unref();
  const marks = appLogText().split('--- started by the test').length;
  // Its orchestrator logs this once it answers.
  return waitFor(() => appLogText().split('--- started by the test')[marks - 1]?.includes('[orchestrator] Started'), 120_000);
}

async function stopApp() {
  try {
    execFileSync('pkill', ['-TERM', '-f', exe]);
  } catch {}
  if (!(await waitFor(() => appProcesses() === 0, 20_000))) {
    try {
      execFileSync('pkill', ['-KILL', '-f', exe]);
    } catch {}
    await waitFor(() => appProcesses() === 0, 10_000);
  }
  return appProcesses() === 0;
}

// ---- halfdesk-mcp, as an agent's host starts it -------------------------------------------------------------------

function npx(args, timeoutMs = 180_000) {
  return new Promise((resolve) => {
    const child = spawn('npx', ['-y', `halfdesk-mcp@${version}`, ...args], { env: doorwayEnv, cwd: clientDir });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => (stdout += chunk));
    child.stderr.on('data', (chunk) => (stderr += chunk));
    const timer = setTimeout(() => child.kill('SIGKILL'), timeoutMs);
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code, stdout: stdout.trim(), stderr: stderr.trim() });
    });
  });
}

/** One MCP session over stdio, with only what the checks need. */
function session() {
  const child = spawn('npx', ['-y', `halfdesk-mcp@${version}`], { env: doorwayEnv, cwd: clientDir, stdio: ['pipe', 'pipe', 'pipe'] });
  let buffer = '';
  let stderr = '';
  let next = 1;
  let exited = null;
  const waiting = new Map();
  const closed = new Promise((resolve) =>
    child.on('close', (code) => {
      exited = code;
      // Nothing answers any more: every call still waiting ends.
      for (const done of waiting.values()) done({ error: { message: `the server exited (${code}): ${stderr.trim().split('\n').pop()}` } });
      waiting.clear();
      resolve(code);
    }),
  );
  child.stderr.on('data', (chunk) => (stderr += chunk));
  child.stdout.setEncoding('utf8').on('data', (chunk) => {
    buffer += chunk;
    let end;
    while ((end = buffer.indexOf('\n')) >= 0) {
      const message = JSON.parse(buffer.slice(0, end));
      buffer = buffer.slice(end + 1);
      waiting.get(message.id)?.(message);
    }
  });
  const rpc = (method, params, timeoutMs = 180_000) =>
    new Promise((resolve) => {
      if (exited !== null) return resolve({ error: { message: `the server exited (${exited}): ${stderr.trim().split('\n').pop()}` } });
      const id = next++;
      const timer = setTimeout(() => resolve({ error: { message: `no answer to ${method} in ${timeoutMs / 1000} s` } }), timeoutMs);
      waiting.set(id, (message) => {
        clearTimeout(timer);
        resolve(message);
      });
      child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
    });
  return {
    async initialize() {
      const answer = await rpc('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'mac-e2e', version: '1' } });
      if (answer.result) child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`);
      return answer;
    },
    listTools: () => rpc('tools/list', {}),
    async tool(name, args) {
      const answer = await rpc('tools/call', { name, arguments: args });
      if (answer.error) return { error: answer.error.message };
      const text = answer.result.content?.[0]?.text ?? '';
      try {
        return { isError: answer.result.isError === true, value: JSON.parse(text) };
      } catch {
        return { isError: answer.result.isError === true, value: text };
      }
    },
    stderr: () => stderr,
    close: () => {
      child.stdin.end();
      return closed;
    },
  };
}

// ---- A synthetic suite, registered as the app keeps it --------------------------------------------------------------

function seed() {
  mkdirSync(join(suiteFolder, 'agents'), { recursive: true });
  mkdirSync(data, { recursive: true });
  mkdirSync(home, { recursive: true });
  writeFileSync(
    join(suiteFolder, 'suite.yaml'),
    ['name: Leads', 'collections:', '  leads:', '    key: slug', '    fields:', '      slug: { type: text, required: true }', '      stage: { type: text }', ''].join('\n'),
  );
  writeFileSync(join(suiteFolder, 'AGENTS.md'), '# SOP\n\nNothing to do.\n');
  writeFileSync(join(suiteFolder, 'agents', 'helper.md'), '---\nname: helper\ndescription: Helps.\n---\nHelp.\n');
  const entry = { id: SUITE_ID, folder: realpathSync(suiteFolder), settings: { mode: 'manual', autoApprove: false, agentId: null }, addedAt: Date.now() };
  writeFileSync(join(data, 'suites.json'), JSON.stringify({ version: 1, suites: [entry] }, null, 2));
}

/** The app's default settings, with "Let other agents control Halfdesk" on or off. */
function writeSettings(on) {
  const settings = {
    version: 1,
    defaultAgent: null,
    tiers: {},
    providers: [],
    keys: [],
    company: { name: '', website: '', description: '', country: '', currency: '', language: '' },
    mcpServers: [],
    agentAccess: { on },
  };
  writeFileSync(join(data, 'settings.json'), JSON.stringify(settings, null, 2));
}

// ---- The checks -----------------------------------------------------------------------------------------------------

const about = {
  macOS: execFileSync('sw_vers', ['-productVersion']).toString().trim(),
  arch: execFileSync('uname', ['-m']).toString().trim(),
  node: process.version,
  app: JSON.parse(execFileSync('plutil', ['-convert', 'json', '-o', '-', join(appPath, 'Contents', 'Info.plist')]).toString()).CFBundleShortVersionString,
  doorway: version,
};
console.log(JSON.stringify(about));

seed();
writeSettings(false);

// 1. The setting off: refused, with what to turn on.
record('app starts (setting off)', await startApp(), 'the orchestrator logged "Started"');
record('no connection file while off', !existsSync(connectionFile), connectionFile);
const offCheck = await npx(['--check']);
record('setting off: --check is refused', offCheck.code === 1 && /Let other agents control Halfdesk/.test(offCheck.stderr), `exit ${offCheck.code}: ${offCheck.stderr.split('\n').pop()}`);
const off = session();
const offInit = await off.initialize();
record('setting off: MCP initialize is refused', !!offInit.error && /Let other agents control Halfdesk/.test(offInit.error.message), offInit.error?.message ?? JSON.stringify(offInit.result));
await off.close();

// 2. The setting on: connects, lists tools, writes and reads a record; a delete waits for a click in Halfdesk.
record('app quits', await stopApp(), 'no Halfdesk process left');
writeSettings(true);
record('app starts (setting on)', await startApp(), 'the orchestrator logged "Started"');
record('connection file written', await waitFor(() => existsSync(connectionFile), 30_000), connectionFile);
record('listening on a Unix socket', /Agent access: listening on \S+agents\.sock/.test(appLogText()), (appLogText().match(/Agent access: listening on \S+/) ?? ['not in the log'])[0]);
const onCheck = await npx(['--check']);
record('setting on: --check passes', onCheck.code === 0 && /Connected to Halfdesk/.test(onCheck.stdout), `exit ${onCheck.code}: ${onCheck.stdout || onCheck.stderr}`);

const on = session();
const init = await on.initialize();
record('MCP initialize', !!init.result, init.result ? `${init.result.serverInfo.name} ${init.result.serverInfo.version}, protocol ${init.result.protocolVersion}` : init.error?.message);
const listed = await on.listTools();
const tools = listed.result?.tools ?? [];
const byName = new Map(tools.map((tool) => [tool.name, tool]));
record(
  'tools/list with annotations',
  tools.length >= 30 && byName.get('suites_list')?.annotations?.readOnlyHint === true && byName.get('records_delete')?.annotations?.destructiveHint === true,
  `${tools.length} tools: ${tools.map((tool) => tool.name).join(', ')}`,
);
const suitesList = await on.tool('suites_list', {});
record('suites_list finds the test suite', Array.isArray(suitesList.value) && suitesList.value.some((suite) => suite.id === SUITE_ID), JSON.stringify(suitesList.value).slice(0, 200));
const upsert = await on.tool('records_upsert', { suiteId: SUITE_ID, collection: 'leads', fields: { slug: 'acme', stage: 'new' } });
record('records_upsert', !upsert.isError && !upsert.error && upsert.value?.id === 'acme', JSON.stringify(upsert.value ?? upsert.error).slice(0, 200));
const read = await on.tool('records_get', { suiteId: SUITE_ID, collection: 'leads', id: 'acme' });
record('records_get reads it back', read.value?.fields?.stage === 'new', JSON.stringify(read.value ?? read.error).slice(0, 200));
const del = await on.tool('records_delete', { suiteId: SUITE_ID, collection: 'leads', id: 'acme' });
record(
  'records_delete waits for a click in Halfdesk',
  del.value?.status === 'waiting_for_approval' && /^ask:[a-z0-9]{8}$/.test(del.value?.approvalId ?? ''),
  JSON.stringify(del.value ?? del.error).slice(0, 300),
);
const check = await on.tool('approvals_check', { approvalId: del.value?.approvalId ?? 'none' });
record('approvals_check: still waiting', check.value?.status === 'waiting_for_approval', JSON.stringify(check.value ?? check.error).slice(0, 200));
const still = await on.tool('records_get', { suiteId: SUITE_ID, collection: 'leads', id: 'acme' });
record('the record is still there', still.value?.id === 'acme', JSON.stringify(still.value ?? still.error).slice(0, 120));
await on.close();

// 3. The app closed: the server starts it in the tray and answers.
record('app quits', await stopApp(), 'no Halfdesk process left');
record('connection file stays while the setting is on', existsSync(connectionFile), connectionFile);
const started = Date.now();
const cold = session();
const coldInit = await cold.initialize();
const coldList = coldInit.result ? await cold.tool('suites_list', {}) : { error: coldInit.error?.message };
const seconds = ((Date.now() - started) / 1000).toFixed(1);
record(
  'app closed: the server starts it and answers',
  !!coldInit.result && Array.isArray(coldList.value) && appProcesses() > 0,
  `initialize and suites_list in ${seconds} s; ${appProcesses()} Halfdesk processes; server log: ${cold.stderr().trim().split('\n').join(' | ').slice(0, 200)}`,
);
const hidden = (() => {
  try {
    return execFileSync('ps', ['-axo', 'args']).toString().split('\n').some((line) => line.startsWith(exe) && line.includes('--hidden'));
  } catch {
    return false;
  }
})();
record('it started in the tray (--hidden)', hidden, hidden ? 'found the app process with --hidden' : 'no --hidden app process');
await cold.close();
await stopApp();

// ---- The summary ----------------------------------------------------------------------------------------------------

const failed = results.filter((result) => !result.ok);
const table = [
  `### halfdesk-mcp ${about.doorway} with Halfdesk ${about.app} on macOS ${about.macOS} (${about.arch}), Node ${about.node}`,
  '',
  '| Check | Result | Detail |',
  '| --- | --- | --- |',
  ...results.map((result) => `| ${result.name} | ${result.ok ? 'pass' : '**fail**'} | ${String(result.detail).replaceAll('|', '\\|').replaceAll('\n', ' ')} |`),
  '',
  `${results.length - failed.length} of ${results.length} passed.`,
].join('\n');
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${table}\n`);
writeFileSync(join(root, 'summary.md'), `${table}\n`);
console.log(`\n${table}`);
process.exit(failed.length > 0 ? 1 : 0);
