<script lang="ts">
  import Brand from '../lib/ui/Brand.svelte';
  import LangSwitch from '../lib/ui/LangSwitch.svelte';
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

<main class="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-4 py-8">
  <h1 class="sr-only">{t.brand} {t.brandEn}</h1>
  <div class="flex items-start justify-between gap-3"><Brand size={56} tagline /><LangSwitch /></div>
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
  <p class="text-center">
    <a class="text-primary-ink underline" href="/host" use:link>{t.joinPage.teacherLink}</a>
    ·
    <a class="text-primary-ink underline" href="/help" use:link>{t.help.title}</a>
  </p>
</main>
