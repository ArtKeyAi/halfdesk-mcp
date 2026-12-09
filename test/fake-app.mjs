// A stand-in for the Halfdesk app in tests: it writes the connection file, listens on a pipe, checks the doorway's
// hello and answers a few MCP messages. Run as a program, it's the "closed app" the doorway starts.
import { randomBytes } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const testPipe = () =>
  process.platform === 'win32' ? `\\\\.\\pipe\\halfdesk-mcp-test-${randomBytes(6).toString('hex')}` : join(tmpdir(), `hd-mcp-${randomBytes(6).toString('hex')}.sock`);

/**
 * Starts the fake app. `launch` goes in the connection file (how the doorway would start it). Each session's
 * messages are recorded in `received`.
 * @param {{ dataDir: string, pipe?: string, launch?: object | null, token?: string }} options
 */
export async function startFakeApp({ dataDir, pipe = testPipe(), launch = null, token = randomBytes(16).toString('hex') }) {
  /** @type {object[][]} */
  const received = [];
  const sockets = new Set();
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => {});
    const messages = [];
    let buffer = '';
    let greeted = false;
    socket.setEncoding('utf8');
    socket.on('data', (chunk) => {
      buffer += chunk;
      let end;
      while ((end = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 1);
        const message = JSON.parse(line);
        if (!greeted) {
          if (message.token !== token) {
            socket.end(`${JSON.stringify({ halfdesk: 1, ok: false, error: 'The token is out of date. Halfdesk restarted: connect again.' })}\n`);
            return;
          }
          greeted = true;
          received.push(messages);
          socket.write(`${JSON.stringify({ halfdesk: 1, ok: true, app: '9.9.9' })}\n`);
          continue;
        }
        messages.push(message);
        if (message.method === 'quit') process.exit(0);
        if (message.method === 'drop') return socket.destroy();
        if ('id' in message && message.method === 'initialize') {
          socket.write(`${JSON.stringify({ jsonrpc: '2.0', id: message.id, result: { protocolVersion: message.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'halfdesk', version: '9.9.9' } } })}\n`);
        } else if ('id' in message && message.method) {
          socket.write(`${JSON.stringify({ jsonrpc: '2.0', id: message.id, result: { echo: message.method } })}\n`);
        }
      }
    });
  });
  if (process.platform !== 'win32') rmSync(pipe, { force: true });
  await new Promise((resolve) => server.listen(pipe, resolve));
  mkdirSync(dataDir, { recursive: true });
  writeFileSync(join(dataDir, 'agent-access.json'), JSON.stringify({ version: 1, pipe, token, app: '9.9.9', launch }));
  return {
    pipe,
    token,
    received,
    /** Ends every session, as a quitting app does. */
    dropAll: () => sockets.forEach((socket) => socket.destroy()),
    close: () =>
      new Promise((resolve) => {
        sockets.forEach((socket) => socket.destroy());
        server.close(() => resolve(undefined));
      }),
  };
}

// As a program: node fake-app.mjs <dataDir> [--hidden]. Exits after 20 s in any case.
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replaceAll('\\', '/').split('/').pop() ?? '-')) {
  const dataDir = process.argv[2];
  if (!dataDir) process.exit(2);
  setTimeout(() => process.exit(0), 20_000).unref?.();
  // Starting takes a moment, as the real app's does.
  setTimeout(() => void startFakeApp({ dataDir, launch: null }), 300);
}
