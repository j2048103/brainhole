<script lang="ts">
  import { untrack } from 'svelte';
  import Brand from '../lib/ui/Brand.svelte';
  import Button from '../lib/ui/Button.svelte';
  import Card from '../lib/ui/Card.svelte';
  import Field from '../lib/ui/Field.svelte';
  import { joinRoom, loadToken, saveToken, ApiError } from '../lib/api';
  import { router } from '../lib/router.svelte';
  import { t } from '../lib/strings';

  let { code: codeProp }: { code: string } = $props();
  // 每次換房間都會重建元件（App 的 {#key}），所以只取初始值
  const code = untrack(() => codeProp);
  let name = $state('');
  let err = $state('');
  let busy = $state(false);

  // 已經加入過：直接進房，身分不變
  if (loadToken(code, 'participant')) router.go(`/room/${code}`, true);

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    err = '';
    try {
      const r = await joinRoom(code, name.trim() || undefined);
      saveToken(code, { token: r.token, role: 'participant', name: r.name });
      router.go(`/room/${code}`, true);
    } catch (e2) {
      err = e2 instanceof ApiError && e2.status === 404 ? t.notFound : '加入失敗，請再試一次';
    } finally {
      busy = false;
    }
  }
</script>

<main class="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-4 py-8">
  <Brand size={48} tagline />
  <Card>
    <form class="flex flex-col gap-4" onsubmit={submit}>
      <div>
        <div class="text-[length:var(--fs-small)] text-muted">{t.joinCode}</div>
        <div class="text-[length:var(--fs-h1)] font-bold tracking-[0.2em]">{code}</div>
      </div>
      <Field
        label="{t.yourName}（可留空，系統會給你代號）"
        bind:value={name}
        maxlength={30}
        autocomplete="nickname"
        error={err}
      />
      <Button type="submit" size="lg" block disabled={busy}>{busy ? '加入中…' : t.join}</Button>
    </form>
  </Card>
</main>
