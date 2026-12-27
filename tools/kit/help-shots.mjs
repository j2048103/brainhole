#!/usr/bin/env node
/**
 * 重拍分享版（中性外觀）的使用說明截圖，中英文一次拍完 → apps/web/brand/default/public/help/
 * 用法：node tools/kit/help-shots.mjs [--lang zh|en] [--scenes res,qs] [--keep]（--keep：沿用上次拍好的 PNG，只重新裁切）
 * 需要全域的 playwright、python3 與 Pillow。
 */
import { execFile, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const exec = promisify(execFile);
const argv = process.argv.slice(2);
const only = argv.includes('--lang') ? argv[argv.indexOf('--lang') + 1] : null;
const langs = ['zh', 'en'].filter((l) => !only || l === only);
/** 只重拍某幾個場景（逗號分開，名稱見 help-en.mjs；qs = 講師快速上手） */
const SCENES = argv.includes('--scenes') ? argv[argv.indexOf('--scenes') + 1].split(',') : null;
const KEEP = argv.includes('--keep');
const WORK = join(ROOT, 'reports', 'kit-help');
/** 截圖上顯示的網址（示範用，不是真的網站） */
const WEB = 'https://my-ideas.wang-teacher.workers.dev';
const KEY = 'ideas-2026';
const run = async (cmd, args, env = {}, cwd = ROOT) => {
  try {
    const r = await exec(cmd, args, { cwd, env: { ...process.env, ...env }, maxBuffer: 1e8 });
    return r.stdout;
  } catch (e) {
    throw new Error(`${cmd} ${args.join(' ')}\n${e.stdout ?? ''}${e.stderr ?? ''}`);
  }
};

const site = mkdtempSync(join(tmpdir(), 'kit-help-'));
if (!KEEP)
  await run(
    'pnpm',
    ['exec', 'vite', 'build', '--outDir', site, '--emptyOutDir'],
    { BRAND: 'default' },
    join(ROOT, 'apps', 'web'),
  );

/** 一個語言一台本機站，資料互不影響，可以同時拍 */
async function server(port) {
  const data = mkdtempSync(join(tmpdir(), 'kit-help-data-'));
  const vars = { TEACHER_KEY: KEY, DEMO_DEFAULT: 'off', DEV_LOGIN: '', OWNER_EMAILS: '' };
  const p = spawn(
    'pnpm',
    ['exec', 'wrangler', 'dev', '--port', String(port), '--inspector-port', String(port + 100)]
      .concat(['--persist-to', data, '--assets', site])
      .concat(Object.entries(vars).flatMap(([k, v]) => ['--var', `${k}:${v}`])),
    { cwd: join(ROOT, 'apps', 'edge'), detached: true, stdio: 'ignore' },
  );
  const url = `http://127.0.0.1:${port}`;
  for (let i = 0; ; i++) {
    const ok = await fetch(`${url}/api/auth/config`).then(
      (r) => r.ok,
      () => false,
    );
    if (ok) break;
    if (i > 80) throw new Error('本機站沒有起來');
    await new Promise((r) => setTimeout(r, 500));
  }
  return {
    url,
    stop: () => {
      process.kill(-p.pid);
      rmSync(data, { recursive: true, force: true });
    },
  };
}

const done = await Promise.allSettled(
  langs.map(async (lang, i) => {
    const png = join(WORK, lang);
    const img = join(WORK, `img-${lang}`);
    const dst = join(ROOT, 'apps/web/brand/default/public/help', lang === 'en' ? 'en' : '');
    mkdirSync(png, { recursive: true });
    mkdirSync(dst, { recursive: true });
    if (!KEEP) {
      await run('python3', ['tools/shots/gallery-img.py', img, ...(lang === 'zh' ? ['--zh'] : [])]);
      const s = await server(8801 + i);
      const env = { SHOT_KEY: KEY, SHOT_WEB: WEB, SHOT_LOCAL: s.url };
      try {
        const scenes = SCENES?.filter((x) => x !== 'qs') ?? [];
        if (!SCENES || scenes.length) {
          const say = await run(
            'node',
            [
              'tools/shots/help-en.mjs',
              ...scenes,
              '--lang',
              lang,
              '--out',
              png,
              '--url',
              s.url,
              '--img',
              img,
            ],
            env,
          );
          process.stdout.write(say);
        }
        if (!SCENES || SCENES.includes('qs'))
          await run(
            'node',
            ['tools/shots/quickstart.mjs', join(png, 'qs'), ...(lang === 'en' ? ['--en'] : [])],
            env,
          );
      } finally {
        s.stop();
      }
    }
    await run('python3', ['tools/shots/help-en-finish.py', png, dst]);
    await run('python3', [
      'tools/shots/quickstart-crop.py',
      join(png, 'qs'),
      `--out=${dst}`,
      ...(lang === 'en' ? ['--en'] : []),
    ]);
    console.log('✓', lang);
  }),
);
rmSync(site, { recursive: true, force: true });
for (const d of done)
  if (d.status === 'rejected') {
    console.error(d.reason.message);
    process.exitCode = 1;
  }
