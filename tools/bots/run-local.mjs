#!/usr/bin/env node
/** CI 用：建置前端、啟動 wrangler dev（本機 Durable Object），跑機器人測試，結束後關閉。 */
import { spawn, execSync } from 'node:child_process';
import { existsSync, copyFileSync, mkdirSync } from 'node:fs';

const N = process.env.BOTS || '50';
const PORT = 8787;
if (!process.env.SKIP_BUILD) execSync('pnpm --filter @irs/web build', { stdio: 'inherit' });
else mkdirSync('apps/web/dist', { recursive: true });
if (!existsSync('apps/edge/.dev.vars')) copyFileSync('apps/edge/.dev.vars.example', 'apps/edge/.dev.vars');

const dev = spawn(
  'pnpm',
  ['--filter', '@irs/edge', 'exec', 'wrangler', 'dev', '--port', String(PORT), '--ip', '127.0.0.1'],
  {
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
    env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' },
  },
);
let log = '';
dev.stdout.on('data', (d) => (log += d));
dev.stderr.on('data', (d) => (log += d));
const stop = () => {
  try {
    process.kill(-dev.pid, 'SIGTERM');
  } catch {}
};
process.on('exit', stop);

const deadline = Date.now() + 90_000;
for (;;) {
  try {
    const r = await fetch(`http://127.0.0.1:${PORT}/api/health`);
    if (r.ok) break;
  } catch {}
  if (Date.now() > deadline) {
    console.error(log);
    console.error('wrangler dev 沒有啟動');
    process.exit(1);
  }
  await new Promise((r) => setTimeout(r, 500));
}

const bots = spawn('node', ['tools/bots/bots.mjs', '--url', `http://127.0.0.1:${PORT}`, '--n', N], {
  stdio: 'inherit',
});
bots.on('exit', (code) => {
  if (code) console.error(log.slice(-4000));
  stop();
  process.exit(code ?? 1);
});
