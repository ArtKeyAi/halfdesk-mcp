import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { dataDir, readConnection, runDoorway } from '../halfdesk-mcp.mjs';
import { startFakeApp, testPipe } from './fake-app.mjs';

const FAKE_APP = fileURLToPath(new URL('./fake-app.mjs', import.meta.url));
const folders = [];
const temp = () => {
  const folder = mkdtempSync(join(tmpdir(), 'hd-mcp-'));
  folders.push(folder);
  return folder;
};
after(() => folders.forEach((folder) => rmSync(folder, { recursive: true, force: true })));

/** A doorway on in-memory streams, as an MCP client would run it. */
function doorway(env) {
  const stdin = new PassThrough();
  const stdout = new PassThrough();
  const stderr = new PassThrough();
  const lines = [];
  const waiters = [];
  let buffer = '';
  stdout.setEncoding('utf8').on('data', (chunk) => {
    buffer += chunk;
    let end;
    while ((end = buffer.indexOf('\n')) >= 0) {
      lines.push(JSON.parse(buffer.slice(0, end)));
      buffer = buffer.slice(end + 1);
      for (const waiter of waiters.splice(0)) waiter();
    }
  });
  const done = runDoorway({ stdin, stdout, stderr, env, startMs: 15_000 });
  const send = (message) => stdin.write(`${JSON.stringify(message)}\n`);
  /** The client's next message with this id. */
  const reply = async (id) => {
    for (;;) {
      const found = lines.find((line) => line.id === id);
      if (found) return found;
      await new Promise((resolve) => waiters.push(resolve));
    }
  };
  const stop = async () => {
    stdin.end();
    await done;
  };
  return { send, reply, lines, stop };
}

const initialize = (id = 1) => ({ jsonrpc: '2.0', id, method: 'initialize', params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'test', version: '1' } } });

describe('where the app keeps its connection file', () => {
  it('follows HALFDESK_USER_DATA, else the app data folder of each system', () => {
    assert.equal(dataDir({ HALFDESK_USER_DATA: '/x' }, 'linux', '/home/a'), '/x');
    assert.equal(dataDir({ APPDATA: 'C:\\Users\\a\\AppData\\Roaming' }, 'win32', 'C:\\Users\\a'), join('C:\\Users\\a\\AppData\\Roaming', 'Halfdesk'));
    assert.equal(dataDir({}, 'darwin', '/Users/a'), join('/Users/a', 'Library', 'Application Support', 'Halfdesk'));
    assert.equal(dataDir({}, 'linux', '/home/a'), join('/home/a', '.config', 'Halfdesk'));
  });

  it('reads it only when it is a valid connection file', () => {
    const dir = temp();
    assert.equal(readConnection(dir), null);
    writeFileSync(join(dir, 'agent-access.json'), 'not json');
    assert.equal(readConnection(dir), null);
    writeFileSync(join(dir, 'agent-access.json'), JSON.stringify({ version: 1, pipe: 'p', token: 't', app: '1', launch: null }));
    assert.equal(readConnection(dir)?.token, 't');
  });
});

describe('the doorway', () => {
  it('says how to turn it on when Halfdesk is not set up for other agents', async () => {
    const io = doorway({ HALFDESK_USER_DATA: temp() });
    io.send(initialize());
    const answer = await io.reply(1);
    assert.match(answer.error.message, /Let other agents control Halfdesk/);
    await io.stop();
  });

  it('passes messages both ways after the hello', async () => {
    const dir = temp();
    const app = await startFakeApp({ dataDir: dir });
    const io = doorway({ HALFDESK_USER_DATA: dir });
    io.send(initialize());
    assert.equal((await io.reply(1)).result.serverInfo.name, 'halfdesk');
    io.send({ jsonrpc: '2.0', method: 'notifications/initialized' });
    io.send({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    assert.deepEqual((await io.reply(2)).result, { echo: 'tools/list' });
    assert.deepEqual(
      app.received[0].map((message) => message.method),
      ['initialize', 'notifications/initialized', 'tools/list'],
    );
    await io.stop();
    await app.close();
  });

  it('refuses with the app’s reason when its token is wrong', async () => {
    const dir = temp();
    const app = await startFakeApp({ dataDir: dir });
    writeFileSync(join(dir, 'agent-access.json'), JSON.stringify({ version: 1, pipe: app.pipe, token: 'stale', app: '9.9.9', launch: null }));
    const io = doorway({ HALFDESK_USER_DATA: dir });
    io.send(initialize());
    assert.match((await io.reply(1)).error.message, /token is out of date/);
    await io.stop();
    await app.close();
  });

  it('answers calls in flight when the app goes away, and replays initialize on the next call', async () => {
    const dir = temp();
    const app = await startFakeApp({ dataDir: dir });
    const io = doorway({ HALFDESK_USER_DATA: dir });
    io.send(initialize());
    await io.reply(1);
    io.send({ jsonrpc: '2.0', method: 'notifications/initialized' });
    io.send({ jsonrpc: '2.0', id: 2, method: 'drop' });
    assert.match((await io.reply(2)).error.message, /closed the connection/);
    io.send({ jsonrpc: '2.0', id: 3, method: 'tools/list' });
    assert.deepEqual((await io.reply(3)).result, { echo: 'tools/list' });
    const second = app.received[1].map((message) => message.method);
    assert.deepEqual(second, ['initialize', 'notifications/initialized', 'tools/list']);
    // The replayed initialize's answer is the doorway's own: the client never sees a second one.
    assert.equal(io.lines.filter((line) => line.result?.serverInfo).length, 1);
    await io.stop();
    await app.close();
  });

  it('starts the app when it is closed, and waits for its new token', async () => {
    const dir = temp();
    mkdirSync(dir, { recursive: true });
    // What a closed app leaves: the file, with a pipe nobody listens on and how to start it.
    writeFileSync(
      join(dir, 'agent-access.json'),
      JSON.stringify({ version: 1, pipe: testPipe(), token: 'old', app: '9.9.9', launch: { command: process.execPath, args: [FAKE_APP, dir], env: {} } }),
    );
    const io = doorway({ HALFDESK_USER_DATA: dir, PATH: process.env.PATH });
    io.send(initialize());
    assert.equal((await io.reply(1)).result.serverInfo.name, 'halfdesk');
    io.send({ jsonrpc: '2.0', id: 2, method: 'quit' });
    await io.stop();
  });
});
