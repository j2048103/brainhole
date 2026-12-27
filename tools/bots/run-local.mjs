#!/usr/bin/env node
/** CI 用：建置前端、啟動 wrangler dev（本機 Durable Object），跑機器人測試，結束後關閉。 */
import { spawn, execSync } from 'node:child_process';
import { driveTest, mockGoogle } from './drive.mjs';
import { existsSync, copyFileSync, mkdirSync } from 'node:fs';

const N = process.env.BOTS || '50';
const PORT = 8787;
if (!process.env.SKIP_BUILD) execSync('pnpm --filter @irs/web build', { stdio: 'inherit' });
else mkdirSync('apps/web/dist', { recursive: true });
if (!existsSync('apps/edge/.dev.vars')) copyFileSync('apps/edge/.dev.vars.example', 'apps/edge/.dev.vars');

const dev = spawn(
  'pnpm',
  [
    '--filter',
    '@irs/edge',
    'exec',
    'wrangler',
    'dev',
    '--port',
    String(PORT),
    '--ip',
    '127.0.0.1',
    '--var',
    'GOOGLE_MOCK:http://127.0.0.1:8799',
    '--var',
    'GOOGLE_CLIENT_ID:test',
    '--var',
    'GOOGLE_CLIENT_SECRET:test',
  ],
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
bots.on('exit', async (code) => {
  // 機器人跑完再測 Google 雲端硬碟（假的 Google 伺服器）
  if (!code) {
    const { server, g } = await mockGoogle(8799);
    code = (await driveTest(`http://127.0.0.1:${PORT}`, g)) ? 1 : 0;
    server.close();
  }
  if (code) console.error(log.slice(-4000));
  stop();
  process.exit(code ?? 1);
});
