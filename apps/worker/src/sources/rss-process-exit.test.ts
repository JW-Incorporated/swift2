// The worker sets process.exitCode and lets Node exit by itself, so a socket left
// open by a hung feed keeps the whole job alive. Only a real process shows that.
import { spawn } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, expect, it } from 'vitest';

let server: Server;
let base = '';
beforeAll(async () => {
  server = createServer((req, res) => {
    if (req.url === '/no-headers') return;
    if (req.url === '/redirect-to-stall') return void res.writeHead(302, { location: '/stalled-body' }).end();
    res.writeHead(req.url === '/stalled-404' ? 404 : 200, { 'content-type': 'application/rss+xml', 'content-length': '500000' });
    res.write(`<rss version="2.0"><channel><title>x</title>${' '.repeat(2000)}`);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
  server.closeAllConnections();
  return new Promise((resolve) => server.close(resolve));
});

function runChild(url: string): Promise<{ code: number | null; out: string }> {
  const rss = new URL('./rss.ts', import.meta.url).href;
  const script = `const { fetchFeed } = await import(${JSON.stringify(rss)});
    await fetchFeed(${JSON.stringify(url)}, 300).then(() => console.log('resolved'), (e) => console.log(e.message));`;
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', script], {
      cwd: process.cwd(),
      windowsHide: true,
    });
    let out = '';
    child.stdout.on('data', (chunk) => (out += chunk));
    child.stderr.on('data', (chunk) => (out += chunk));
    const kill = setTimeout(() => child.kill(), 20_000);
    child.on('error', reject);
    child.on('exit', (code) => {
      clearTimeout(kill);
      resolve({ code, out });
    });
  });
}

it.concurrent.each([
  ['no-headers', /timed out after 300ms/],
  ['stalled-body', /timed out after 300ms/],
  ['redirect-to-stall', /timed out after 300ms/],
  ['stalled-404', /Status code 404/],
])('the process exits by itself after a feed fails with: %s', async (path, message) => {
  const { code, out } = await runChild(`${base}/${path}`);
  expect(out).toMatch(message);
  expect(code).toBe(0);
}, 30_000);
