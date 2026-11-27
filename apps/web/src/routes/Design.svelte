<script lang="ts">
  /** 設計系統預覽：主題色、深淺色、字體大小、基本元件。 */
  import Brand from '../lib/ui/Brand.svelte';
  import Button from '../lib/ui/Button.svelte';
  import Card from '../lib/ui/Card.svelte';
  import Dialog from '../lib/ui/Dialog.svelte';
  import Field from '../lib/ui/Field.svelte';
  import { prefs, THEMES, type Mode, type Size } from '../lib/prefs.svelte';
  import { router } from '../lib/router.svelte';

  let dlg = $state(false);
  let sample = $state('');
  const modes: [Mode, string][] = [
    ['system', '跟隨系統'],
    ['light', '淺色'],
    ['dark', '深色'],
  ];
  const sizes: [Size, string][] = [
    ['standard', '標準'],
    ['large', '大'],
    ['xlarge', '特大'],
  ];
</script>

<main class="mx-auto flex max-w-4xl flex-col gap-6 px-4 py-8">
  <header class="toolbar flex items-center justify-between gap-3">
    <Brand size={44} tagline />
    <Button variant="ghost" onclick={() => router.go('/')}>← 首頁</Button>
  </header>

  <Card>
    <h2 class="mb-4">主題色</h2>
    <div class="flex flex-wrap gap-3" role="radiogroup" aria-label="主題色">
      {#each THEMES as th (th.id)}
        <button
          role="radio"
          aria-checked={prefs.theme === th.id}
          onclick={() => prefs.set({ theme: th.id })}
          class="chip flex min-h-[var(--tap)] items-center gap-2 rounded-full border-2 px-4 {prefs.theme ===
          th.id
            ? 'border-text'
            : 'border-border'} bg-surface text-text"
        >
          <span class="h-6 w-6 rounded-full" style="background:{th.color}"></span>{th.name}
        </button>
      {/each}
    </div>
    <div class="mt-5 grid gap-5 sm:grid-cols-2">
      <div>
        <h3 class="mb-2 font-semibold">底色</h3>
        <div class="flex flex-wrap gap-2">
          {#each modes as [m, label] (m)}
            <Button
              variant={prefs.mode === m ? 'primary' : 'secondary'}
              aria-pressed={prefs.mode === m}
              onclick={() => prefs.set({ mode: m })}>{label}</Button
            >
          {/each}
        </div>
      </div>
      <div>
        <h3 class="mb-2 font-semibold">字體大小</h3>
        <div class="flex flex-wrap gap-2">
          {#each sizes as [s, label] (s)}
            <Button
              variant={prefs.size === s ? 'primary' : 'secondary'}
              aria-pressed={prefs.size === s}
              onclick={() => prefs.set({ size: s })}>{label}</Button
            >
          {/each}
        </div>
      </div>
    </div>
  </Card>

  <Card>
    <h2 class="mb-4">按鈕</h2>
    <div class="flex flex-wrap gap-3">
      <Button>主要</Button>
      <Button variant="secondary">次要</Button>
      <Button variant="ghost">文字</Button>
      <Button variant="danger">刪除</Button>
      <Button size="lg">大按鈕</Button>
      <Button disabled>停用</Button>
    </div>
  </Card>

  <Card>
    <h2 class="mb-4">輸入與狀態</h2>
    <div class="grid gap-4 sm:grid-cols-2">
      <Field label="一般輸入" hint="說明文字放在這裡" bind:value={sample} />
      <Field label="錯誤狀態" error="加入碼是 6 個英文或數字" value="ABC" />
    </div>
    <div class="mt-4 flex flex-col gap-2">
      <div class="rounded-xl bg-ok-soft px-4 py-2 font-semibold text-ok">✓ 已送出</div>
      <div class="rounded-xl bg-warn-soft px-4 py-2 font-semibold text-warn">⟳ 連線中斷，正在重新連線…</div>
      <div class="rounded-xl bg-danger-soft px-4 py-2 font-semibold text-danger">⚠ 送出失敗，內容已保留</div>
      <div class="rounded-xl bg-primary-soft px-4 py-2 font-semibold text-on-primary-soft">
        ⓘ 講師即將開始
      </div>
    </div>
  </Card>

  <Card>
    <h2 class="mb-4">對話框</h2>
    <p class="mb-3 text-muted">點背景空白處或右上角 ✕ 都能關閉。</p>
    <Button variant="secondary" onclick={() => (dlg = true)}>開啟對話框</Button>
  </Card>

  <Card>
    <h2 class="mb-4">便利貼色票（白板用）</h2>
    <div class="flex flex-wrap gap-3">
      {#each ['#fff176', '#ffcc80', '#f8bbd0', '#d1c4e9', '#b3e5fc', '#c5e1a5', '#b2dfdb', '#ffffff'] as c (c)}
        <div
          class="card grid h-24 w-24 place-items-center rounded-md p-2 text-center text-[15px] text-[#1d1d1d] shadow-md"
          style="background:{c}"
        >
          好點子
        </div>
      {/each}
    </div>
  </Card>
</main>

<Dialog bind:open={dlg} title="範例對話框">
  <p class="text-muted">這是共用的對話框元件。</p>
  <div class="mt-4 flex justify-end gap-2">
    <Button variant="secondary" onclick={() => (dlg = false)}>取消</Button>
    <Button onclick={() => (dlg = false)}>確定</Button>
  </div>
</Dialog>
