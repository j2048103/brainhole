#!/usr/bin/env node
/**
 * 做出給別人下載的安裝包：建置中性品牌的網站與 Worker，加上 kit/ 裡的安裝精靈。
 * 用法：node tools/kit/build.mjs            → out/腦洞安裝包/
 *       node tools/kit/build.mjs --zip      → 另外做 out/brainhole-kit.zip（需要 python3）
 * Worker 的設定（Durable Object、migration、排程）直接從 apps/edge/wrangler.jsonc 帶過來，不必改兩份。
 */
import { execFile } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import ts from 'typescript';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const R = (...a) => join(ROOT, ...a);
const OUT = R('out', '腦洞安裝包');
const APP = join(OUT, 'app');
const exec = promisify(execFile);
const run = (cmd, args, cwd, env = {}) =>
  exec(cmd, args, { cwd, env: { ...process.env, ...env }, maxBuffer: 1e8 });

rmSync(R('out'), { recursive: true, force: true });
mkdirSync(join(APP, 'worker'), { recursive: true });
cpSync(R('kit'), OUT, { recursive: true, filter: (p) => !/my-site|我的網站資訊/.test(p) });
for (const f of ['LICENSE', 'THIRD-PARTY-NOTICES.md']) cpSync(R(f), join(OUT, f));
cpSync(join(OUT, 'AGENTS.md'), join(OUT, 'CLAUDE.md'));

const worker = R('out', 'worker');
const assets = R('out', 'empty');
mkdirSync(assets);
await Promise.all([
  // 網站：名字、圖示留空格，由安裝精靈填
  run('pnpm', ['exec', 'vite', 'build', '--outDir', join(APP, 'public'), '--emptyOutDir'], R('apps', 'web'), {
    BRAND: 'default',
    KIT: '1',
  }),
  // Worker：打包成一個檔（不上傳）
  run(
    'pnpm',
    ['exec', 'wrangler', 'deploy', '--dry-run', '--minify', '--outdir', worker, '--assets', assets],
    R('apps', 'edge'),
    { WRANGLER_SEND_METRICS: 'false' },
  ),
]);
rmSync(join(APP, 'public', '.vite'), { recursive: true, force: true });
cpSync(join(worker, 'index.js'), join(APP, 'worker', 'index.js'));

const src = R('apps', 'edge', 'wrangler.jsonc');
const { config, error } = ts.parseConfigFileTextToJson(src, readFileSync(src, 'utf8'));
if (error) throw new Error('wrangler.jsonc 讀不出來');
// 這些是 irs.winnie.tw 自己的設定，不能帶給別人
for (const k of ['$schema', 'name', 'routes', 'route', 'account_id', 'vars']) delete config[k];
const built = new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 16).replace('T', ' ');
const kit = {
  built,
  wrangler: {
    ...config,
    main: 'worker/index.js',
    no_bundle: true,
    workers_dev: true,
    assets: { ...config.assets, directory: 'public' },
  },
};
writeFileSync(join(OUT, 'setup', 'kit.json'), JSON.stringify(kit, null, 2) + '\n');

/** 安裝包裡不能出現 Winnie 的網址、頭像或帳號 */
const walk = (d) =>
  readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)],
  );
const files = walk(OUT);
const bad = new Set();
for (const f of files) {
  if (/logo-v2|mascot|-v5\.(png|ico)|quickstart.*\.pdf/.test(f)) bad.add(f);
  if (!/\.(js|css|html|json|webmanifest|mjs|md|txt|command|ps1)$/.test(f)) continue;
  for (const m of readFileSync(f, 'utf8').match(
    /irs\.winnie\.tw|Winnie EdTech|專業讓你稱職|[\w.]+@gmail\.com/g,
  ) ?? [])
    bad.add(`${f}: ${m}`);
}
if (bad.size) {
  console.error('安裝包裡有不該帶出去的內容：\n' + [...bad].join('\n'));
  process.exit(1);
}
// python 的 zipfile 會標示檔名是 UTF-8，並保留 Mac 啟動檔的執行權限
if (process.argv.includes('--zip'))
  await run('python3', ['-m', 'zipfile', '-c', R('out', 'brainhole-kit.zip'), OUT], R('out'));
console.log(`安裝包 ${built}：${files.length} 個檔案 → ${OUT}`);
