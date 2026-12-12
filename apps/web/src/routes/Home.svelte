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

  let code = $state('');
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
    <h1 class="mt-2 flex items-baseline gap-2 text-[56px] leading-none">
      {t.brand}<span class="en text-muted">{t.brandEn}</span>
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
  <nav class="flex justify-center gap-6 font-semibold" aria-label={t.brand}>
    <a class="text-primary-ink underline-offset-4 hover:underline" href="/host" use:link
      >{t.joinPage.teacherLink}</a
    >
    <a class="text-primary-ink underline-offset-4 hover:underline" href="/help" use:link>{t.help.title}</a>
  </nav>
</main>

<style>
  .en {
    font-family: var(--font);
    font-size: 15px;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
  }
</style>
