<script lang="ts">
  // Donderdag: mag de Zone 2-sessie een Norwegian 4×4 worden? (lib/recovery.ts → intervalCheck)
  import { store } from '../lib/data.svelte';
  import { intervalCheck } from '../lib/recovery';
  import { go as nav } from '../lib/router.svelte';

  let { today, compact = false }: { today: string; compact?: boolean } = $props();
  const r = $derived(intervalCheck(store.daily, store.activities, today));
</script>

<section class="card stack ic" class:yes={r.go === true}>
  <div class="spread">
    <span class="eyebrow">{compact ? 'Donderdag 4×4' : 'Norwegian 4×4 (donderdag)'}</span>
    <span class="chip" class:accent={r.go === true}>{r.go ? 'Ja' : 'Nee'}</span>
  </div>
  <b>{r.title}</b>
  <span class="small muted">{r.reasons.join(' · ')}</span>
  {#if compact}
    <button class="btn ghost small" onclick={() => nav('body')}>Herstel bekijken ›</button>
  {/if}
</section>

<style>
  .yes {
    border: 1px solid color-mix(in srgb, var(--accent) 45%, transparent);
  }
</style>
