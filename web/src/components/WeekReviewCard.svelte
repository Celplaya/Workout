<script lang="ts">
  // Zondag (of maandag als je het vergat): je week afsluiten met 3 vragen. Zie lib/week-review.ts.
  import { store } from '../lib/data.svelte';
  import { updateJourneyData } from '../lib/hub';
  import { reviewWeek, withReview, type WeekReviewData } from '../lib/week-review';

  let { today }: { today: string } = $props();
  const data = $derived((store.journey_state[0]?.data ?? {}) as WeekReviewData);
  const target = $derived(reviewWeek(data, today));

  let good = $state('');
  let bad = $state('');
  let focus = $state('');
  let loadedFor = '';
  let saveState = $state<'' | 'busy' | 'saved'>('');
  let timer: ReturnType<typeof setTimeout> | undefined;

  $effect(() => {
    if (!target || loadedFor === target.week || !store.journey_state[0]) return;
    loadedFor = target.week;
    const r = data.weekReviews?.[target.week];
    good = r?.good ?? '';
    bad = r?.bad ?? '';
    focus = r?.focus ?? '';
  });

  function changed() {
    clearTimeout(timer);
    saveState = 'busy';
    timer = setTimeout(save, 1000);
  }
  async function save() {
    if (!target) return;
    const t = target;
    const r = { good, bad, focus };
    await updateJourneyData((d) => withReview(d, t.week, t.next, r));
    saveState = 'saved';
  }
</script>

{#if target}
  <section class="card stack wr">
    <div class="spread">
      <span class="eyebrow">🗓️ Weekreflectie</span>
      <span class="small muted">{saveState === 'busy' ? 'opslaan…' : saveState === 'saved' ? 'opgeslagen ✓' : ''}</span>
    </div>
    <label class="small muted" for="wr-good">Wat ging goed deze week?</label>
    <textarea id="wr-good" class="field" rows="2" bind:value={good} oninput={changed}></textarea>
    <label class="small muted" for="wr-bad">Wat ging niet goed, en waarom?</label>
    <textarea id="wr-bad" class="field" rows="2" bind:value={bad} oninput={changed}></textarea>
    <label class="ask" for="wr-focus">Je ene focus voor volgende week</label>
    <input id="wr-focus" class="field" bind:value={focus} oninput={changed} placeholder="Eén ding. Bijv. elke dag Sabah op tijd" />
    <span class="small muted">Deze focus staat volgende week elke dag op Vandaag.</span>
  </section>
{/if}

<style>
  .wr {
    border: 1px solid color-mix(in srgb, var(--accent) 35%, transparent);
  }
  .ask {
    font-weight: 700;
    color: var(--accent);
  }
  textarea {
    resize: vertical;
    line-height: 1.45;
  }
</style>
