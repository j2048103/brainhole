<script lang="ts">
  import Brand from '../lib/ui/Brand.svelte';
  import Button from '../lib/ui/Button.svelte';
  import Card from '../lib/ui/Card.svelte';
  import Field from '../lib/ui/Field.svelte';
  import { router } from '../lib/router.svelte';
  import { createRoom, saveToken, ApiError } from '../lib/api';
  import { normalizeJoinCode, isJoinCode } from '@irs/shared';
  import { t } from '../lib/strings';

  let code = $state('');
  let codeErr = $state('');
  let title = $state('測試場次');
  let adminKey = $state(localStorage.getItem('irs.adminKey') ?? '');
  let busy = $state(false);
  let createErr = $state('');

  function goJoin(e: SubmitEvent) {
    e.preventDefault();
    const c = normalizeJoinCode(code);
    if (!isJoinCode(c)) return void (codeErr = '加入碼是 6 個英文或數字');
    router.go(`/j/${c}`);
  }

  async function create(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    createErr = '';
    try {
      const r = await createRoom(title, adminKey);
      try {
        localStorage.setItem('irs.adminKey', adminKey);
      } catch {}
      saveToken(r.code, { token: r.hostToken, role: 'host' });
      saveToken(r.code, { token: r.stageToken, role: 'stage' });
      router.go(`/host/${r.code}`);
    } catch (err) {
      createErr = err instanceof ApiError && err.status === 401 ? '管理金鑰不正確' : '建立失敗，請稍後再試';
    } finally {
      busy = false;
    }
  }
</script>

<main class="mx-auto flex min-h-dvh max-w-xl flex-col gap-6 px-4 py-8">
  <Brand size={52} tagline />

  <Card>
    <form class="flex flex-col gap-4" onsubmit={goJoin}>
      <h2>學員加入</h2>
      <Field
        label={t.joinCode}
        hint={t.joinCodeHint}
        bind:value={code}
        error={codeErr}
        autocomplete="off"
        autocapitalize="characters"
        inputmode="text"
        maxlength={8}
        placeholder="ABC234"
      />
      <Button type="submit" size="lg" block>{t.join}</Button>
    </form>
  </Card>

  <Card>
    <form class="flex flex-col gap-4" onsubmit={create}>
      <h2>講師：建立測試場次</h2>
      <p class="text-[length:var(--fs-small)] text-muted">
        第 0 階段用管理金鑰建立；第 1 階段改為 Google 登入。
      </p>
      <Field label="場次名稱" bind:value={title} maxlength={80} />
      <Field
        label="管理金鑰"
        type="password"
        bind:value={adminKey}
        error={createErr}
        autocomplete="current-password"
      />
      <Button type="submit" variant="secondary" disabled={busy || !adminKey}
        >{busy ? '建立中…' : '建立場次'}</Button
      >
    </form>
  </Card>

  <p class="text-center text-[length:var(--fs-small)]">
    <a
      class="text-primary underline"
      href="/design"
      onclick={(e) => {
        e.preventDefault();
        router.go('/design');
      }}>設計系統預覽</a
    >
  </p>
</main>
