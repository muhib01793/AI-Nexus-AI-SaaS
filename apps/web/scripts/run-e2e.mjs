import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const webDirectory = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const rootDirectory = resolve(webDirectory, '../..');
const server = spawn(process.execPath, [
  resolve(rootDirectory, 'node_modules/next/dist/bin/next'),
  'start', '--port', '3000', '--hostname', '127.0.0.1',
], { cwd: webDirectory, stdio: 'inherit', env: process.env });

async function waitForServer() {
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error(`Next.js exited before becoming ready (${server.exitCode})`);
    try {
      const response = await fetch('http://127.0.0.1:3000/api/health', { signal: AbortSignal.timeout(1000) });
      if (response.ok) return;
    } catch {}
    await delay(250);
  }
  throw new Error('Next.js did not become ready within 120 seconds');
}

async function stopServer() {
  if (server.exitCode !== null) return;
  server.kill();
  await Promise.race([once(server, 'exit'), delay(3000)]);
  if (server.exitCode === null) server.kill('SIGKILL');
}

try {
  await waitForServer();
  const runner = spawn(process.execPath, [
    resolve(rootDirectory, 'node_modules/@playwright/test/cli.js'),
    'test', '--workers=1', ...process.argv.slice(2),
  ], { cwd: webDirectory, stdio: 'inherit', env: process.env });
  const [code] = await once(runner, 'exit');
  process.exitCode = code ?? 1;
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Browser test runner failed');
  process.exitCode = 1;
} finally {
  await stopServer();
}
