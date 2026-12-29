<script lang="ts">
  import LogoMark from '../lib/ui/LogoMark.svelte';
  import Doodles from '../lib/ui/Doodles.svelte';
  import LangSwitch from '../lib/ui/LangSwitch.svelte';
  import ModeSwitch from '../lib/ui/ModeSwitch.svelte';
  import Button from '../lib/ui/Button.svelte';
  import Card from '../lib/ui/Card.svelte';
  import Field from '../lib/ui/Field.svelte';
  import { link, router } from '../lib/router.svelte';
  import { normalizeJoinCode, isJoinCode } from '@irs/shared';
  import { t } from '../lib/strings';
  import { authConfig, joinedBefore } from '../lib/api';
  import { site } from '../lib/site';

  let code = $state('');
  /** 體驗入口（擁有者在管理頁開關） */
  let trial = $state(false);
  /** 比較按鈕是給老師看的：講師登入後一定看得到；用場次碼加入過的裝置（學員）看不到 */
  let compare = $state(false);
  authConfig().then(
    (c) => {
      trial = !!c.trial;
      compare = !!c.signedIn || !joinedBefore();
    },
    () => {},
  );
  let codeErr = $state('');

  function goJoin(e: SubmitEvent) {
    e.preventDefault();
    const c = normalizeJoinCode(code);
    if (!isJoinCode(c)) return void (codeErr = t.joinCodeBad);
    router.go(`/j/${c}`);
  }
</script>

<Doodles />
<main class="relative z-[1] mx-auto flex min-h-[calc(100dvh-110px)] max-w-md flex-col gap-6 px-4 py-6">
  <div class="flex justify-end gap-2"><ModeSwitch /><LangSwitch /></div>
  <section class="flex flex-col items-center gap-2 pt-4 text-center">
    <LogoMark size={150} />
    <h1
      class="mt-2 flex flex-wrap items-baseline justify-center gap-2 {[...t.brand].length > 5
        ? 'text-[36px] leading-tight'
        : 'text-[56px] leading-none'}"
    >
      {t.brand}{#if t.brandEn}<span class="en whitespace-nowrap text-muted">{t.brandEn}</span>{/if}
    </h1>
    <p class="m-0 font-display text-[length:var(--fs-h2)] text-muted">
      <span class="marker">{t.tagline}</span>
    </p>
  </section>
  <Card>
    <form class="flex flex-col gap-4" onsubmit={goJoin}>
      <Field
        label={t.joinCode}
        hint={t.joinCodeHint}
        bind:value={code}
        error={codeErr}
        autocomplete="off"
        autocapitalize="characters"
        inputmode="text"
        enterkeyhint="go"
        maxlength={8}
        placeholder="ABC234"
        class="min-h-[64px] rounded-[var(--radius)] border-2 border-border bg-surface px-4 text-center text-[length:var(--fs-h1)] font-bold tracking-[0.3em] text-text uppercase outline-none focus:border-primary"
      />
      <Button type="submit" size="lg" block>{t.join}</Button>
    </form>
  </Card>
  {#if trial}
    <a
      href="/demo"
      use:link
      class="trial flex min-h-[var(--tap)] items-center justify-between gap-3 rounded-[var(--radius)] border-2 border-dashed border-primary bg-surface px-4 py-2 text-text no-underline"
    >
      <span class="flex flex-col">
        <span class="text-[length:var(--fs-button)] font-bold text-primary-ink">🎈 {t.joinPage.trial}</span>
        <span class="text-[length:var(--fs-small)] text-muted">{t.joinPage.trialHint}</span>
      </span>
      <span aria-hidden="true" class="text-[length:var(--fs-h2)] text-primary-ink">→</span>
    </a>
  {/if}
  <nav class="flex flex-wrap justify-center gap-x-6 gap-y-2 font-semibold" aria-label={t.brand}>
    <a class="text-primary-ink underline-offset-4 hover:underline" href="/host" use:link
      >{t.joinPage.teacherLink}</a
    >
    <a class="text-primary-ink underline-offset-4 hover:underline" href="/help" use:link>{t.help.title}</a>
    <a class="text-primary-ink underline-offset-4 hover:underline" href="/privacy" use:link
      >{t.joinPage.privacy}</a
    >
  </nav>
  {#if site.compare && compare}
    <a
      href={site.compare}
      target="_blank"
      rel="noopener"
      class="compare mx-auto flex min-h-[var(--tap)] items-center gap-3 rounded-[var(--radius)] border-2 border-border bg-surface px-5 py-2 text-text no-underline"
    >
      <span class="flex flex-wrap items-baseline gap-x-3">
        <span class="text-[length:var(--fs-button)] font-bold">{t.joinPage.compare}</span>
        <span class="text-[length:var(--fs-small)] text-muted">{t.joinPage.compareHint}</span>
      </span>
      <span aria-hidden="true" class="text-[length:var(--fs-h2)] text-primary-ink">→</span>
    </a>
  {/if}
</main>

<style>
  .trial,
  .compare {
    transition:
      transform 0.15s,
      background 0.15s;
  }
  .trial:hover,
  .compare:hover {
    background: var(--c-surface-2);
    transform: translateY(-1px);
  }
  .en {
    font-family: var(--font);
    font-size: 15px;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
  }
</style>
