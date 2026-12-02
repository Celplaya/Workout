<script lang="ts">
  // 7-dagen-experiment (lib/experiment.ts). Op Vandaag: lopend experiment afvinken
  // en na 7 dagen kiezen. Met `starter` (Journey → Doelen) ook een nieuw starten.
  import { save, store } from '../lib/data.svelte';
  import { previewXp } from '../lib/goals';
  import { updateJourneyData } from '../lib/hub';
  import { newId } from '../lib/id';
  import { userId } from '../lib/pb';
  import { showToast } from '../lib/toast.svelte';
  import {
    EXPERIMENT_DAYS,
    activeExperiment,
    dayOf,
    finish,
    score,
    startExperiment,
    toggleToday,
    verdictDue,
    week,
    type ExperimentData,
  } from '../lib/experiment';

  let { today, starter = false }: { today: string; starter?: boolean } = $props();

  const data = $derived((store.journey_state[0]?.data ?? {}) as ExperimentData);
  const exp = $derived(activeExperiment(data));
  const due = $derived(exp ? verdictDue(exp, today) : false);
  const days = $derived(exp ? week(exp, today) : []);

  let draft = $state('');
  let adjusting = $state(false);
  let busy = $state(false);

  async function start(text = draft) {
    if (!text.trim()) return;
    busy = true;
    const t = text;
    await updateJourneyData((d) => startExperiment(d, t, today, newId()));
    draft = '';
    adjusting = false;
    busy = false;
    showToast('Experiment gestart: 7 dagen');
  }
  async function toggle() {
    if (!exp) return;
    const id = exp.id;
    await updateJourneyData((d) => toggleToday(d, id, today));
  }
  async function keep() {
    if (!exp) return;
    busy = true;
    const { id, text } = exp;
    const category = store.categories[0]?.id;
    if (category) {
      await save('items', {
        id: newId(),
        owner: userId(),
        category,
        text,
        type: 'dagelijks',
        difficulty: 'makkelijk',
        completed: false,
        completed_at: '',
        total_xp_earned: 0,
        last_completed_date: '',
        completion_count: 0,
        streak_count: 0,
        repeatable: false,
        linked_trophy: '',
        step_order: 0,
        track_label: '',
        xp_value: previewXp('dagelijks', 'makkelijk'),
      });
    }
    await updateJourneyData((d) => finish(d, id, 'kept', today));
    busy = false;
    showToast(category ? `"${text}" is nu een dagelijks doel` : 'Gehouden (maak eerst een categorie aan voor het doel)');
  }
  async function stop() {
    if (!exp) return;
    const id = exp.id;
    await updateJourneyData((d) => finish(d, id, 'stopped', today));
  }
  async function adjust() {
    if (!exp || !draft.trim()) return;
    const id = exp.id;
    await updateJourneyData((d) => finish(d, id, 'adjusted', today));
    await start(draft);
  }
</script>

{#if exp}
  <section class="card stack ex">
    <div class="spread">
      <span class="eyebrow">🧪 Experiment · dag {Math.min(dayOf(exp, today), EXPERIMENT_DAYS)}/{EXPERIMENT_DAYS}</span>
      <span class="small muted num">{score(exp)}/{EXPERIMENT_DAYS}</span>
    </div>
    <b>{exp.text}</b>
    <div class="dots">
      {#each days as d (d.date)}
        <span class="dot" class:on={d.done} class:future={d.done === null} class:today={d.date === today}></span>
      {/each}
    </div>
    {#if !due}
      {#if dayOf(exp, today) <= EXPERIMENT_DAYS}
        <button class="btn" class:primary={!exp.checks[today]} onclick={toggle}>
          {exp.checks[today] ? '✓ Vandaag gedaan (tik om terug te zetten)' : 'Vandaag gedaan'}
        </button>
      {/if}
    {:else if adjusting}
      <input class="field" bind:value={draft} placeholder="Nieuwe versie van het experiment" onkeydown={(e) => e.key === 'Enter' && adjust()} />
      <div class="two">
        <button class="btn primary" onclick={adjust} disabled={busy || !draft.trim()}>Opnieuw 7 dagen</button>
        <button class="btn" onclick={() => (adjusting = false)}>Terug</button>
      </div>
    {:else}
      <p class="small">Klaar: {score(exp)} van de {EXPERIMENT_DAYS} dagen gedaan. Wat doe je ermee?</p>
      <div class="three">
        <button class="btn primary" onclick={keep} disabled={busy}>Houden</button>
        <button class="btn" onclick={() => { draft = exp?.text ?? ''; adjusting = true; }} disabled={busy}>Aanpassen</button>
        <button class="btn" onclick={stop} disabled={busy}>Stoppen</button>
      </div>
      <span class="small muted">Houden = wordt een vast dagelijks doel.</span>
    {/if}
  </section>
{:else if starter}
  <section class="card stack ex">
    <span class="eyebrow">🧪 7-dagen-experiment</span>
    <span class="small muted">Test één ding een week. Werkt het, dan wordt het een vast doel. Bijv. geen telefoon na 22:00, of Sabah direct bij het opstaan.</span>
    <div class="row-input">
      <input class="field" bind:value={draft} placeholder="Wat ga je 7 dagen proberen?" onkeydown={(e) => e.key === 'Enter' && start()} />
      <button class="btn primary fit" onclick={() => start()} disabled={busy || !draft.trim()}>Start</button>
    </div>
  </section>
{/if}

<style>
  .ex {
    border: 1px solid color-mix(in srgb, var(--accent) 30%, transparent);
  }
  .dots {
    display: grid;
    grid-template-columns: repeat(7, 1fr);
    gap: 6px;
  }
  .dot {
    height: 10px;
    border-radius: 5px;
    background: var(--surface-2);
    outline: 1px solid var(--line);
  }
  .dot.on {
    background: var(--accent);
    outline: none;
  }
  .dot.future {
    opacity: 0.4;
  }
  .dot.today {
    outline: 1.5px solid var(--text);
  }
  .two,
  .three {
    display: grid;
    gap: 8px;
  }
  .two {
    grid-template-columns: 1fr 1fr;
  }
  .three {
    grid-template-columns: 1fr 1fr 1fr;
  }
  .row-input {
    display: flex;
    gap: 8px;
  }
  .fit {
    width: auto;
    flex: none;
  }
</style>
