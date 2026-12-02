<script lang="ts">
  // Mis je een doel 3× in 7 dagen: waarom, en een mini-versie die ook telt (lib/shrink.ts).
  import { store } from '../lib/data.svelte';
  import { updateJourneyData, type Penalty } from '../lib/hub';
  import { REASONS, shrinkCandidate, withMini, withSnooze, type Reason, type ShrinkData } from '../lib/shrink';

  let { penalties, today }: { penalties: Penalty[]; today: string } = $props();

  const data = $derived((store.journey_state[0]?.data ?? {}) as ShrinkData);
  const cand = $derived(shrinkCandidate(penalties, store.items, data, today));

  let reason = $state<Reason | null>(null);
  let draft = $state('');
  let forId = '';
  let busy = $state(false);
  $effect(() => {
    if (cand && cand.id !== forId) {
      forId = cand.id;
      reason = null;
      draft = cand.suggestion;
    }
  });
  const hint = $derived(REASONS.find((r) => r.key === reason)?.hint);

  async function accept() {
    if (!cand || !draft.trim()) return;
    busy = true;
    const { id } = cand;
    const r = reason ?? undefined;
    const text = draft;
    try {
      await updateJourneyData((d) => withMini(d, id, text, today, r));
    } finally {
      busy = false;
    }
  }
  async function keep() {
    if (!cand) return;
    busy = true;
    const { id } = cand;
    const r = reason ?? undefined;
    try {
      await updateJourneyData((d) => withSnooze(d, id, today, r));
    } finally {
      busy = false;
    }
  }
</script>

{#if cand}
  <section class="card stack shrink">
    <span class="eyebrow">🧩 Kleiner maken?</span>
    <p class="lead"><b>{cand.text}</b> is {cand.misses}× gemist in de afgelopen week. Wat houdt je tegen?</p>
    <div class="reasons">
      {#each REASONS as r (r.key)}
        <button class="chip" class:on={reason === r.key} onclick={() => (reason = reason === r.key ? null : r.key)}>{r.label}</button>
      {/each}
    </div>
    {#if hint}<p class="small muted">{hint}</p>{/if}
    <label class="small muted" for="mini">Mini-versie (telt ook als gedaan; het doel zelf blijft staan)</label>
    <input id="mini" class="field" bind:value={draft} onkeydown={(e) => e.key === 'Enter' && accept()} />
    <div class="two">
      <button class="btn primary" onclick={accept} disabled={busy || !draft.trim()}>Zo doen</button>
      <button class="btn" onclick={keep} disabled={busy}>Zo laten</button>
    </div>
  </section>
{/if}

<style>
  .shrink {
    border: 1px solid color-mix(in srgb, var(--accent) 35%, transparent);
  }
  .lead {
    margin: 0;
  }
  .reasons {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .chip.on {
    background: var(--accent);
    color: var(--accent-ink);
  }
  .two {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
</style>
