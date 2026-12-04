<script lang="ts">
  // Ideeën voor je dag (lib/ideas.ts): als vast dagelijks doel toevoegen, of eerst 7 dagen proberen.
  import JourneyNav from '../components/JourneyNav.svelte';
  import { addDailyGoal } from '../lib/add-goal';
  import { store } from '../lib/data.svelte';
  import { isoDate } from '../lib/dates';
  import { activeExperiment, startExperiment, type ExperimentData } from '../lib/experiment';
  import { updateJourneyData } from '../lib/hub';
  import { newId } from '../lib/id';
  import { IDEA_GROUPS, hasGoal, type Idea, type IdeaGroup } from '../lib/ideas';
  import { go } from '../lib/router.svelte';
  import { showToast } from '../lib/toast.svelte';

  const texts = $derived(store.items.filter((i) => i.type === 'dagelijks').map((i) => i.text));
  const exp = $derived(activeExperiment((store.journey_state[0]?.data ?? {}) as ExperimentData));
  let group = $state(IDEA_GROUPS[0].key);
  let open = $state<string | null>(null);
  let busy = $state(false);
  const current = $derived(IDEA_GROUPS.find((g) => g.key === group)!);
  const countNew = (g: IdeaGroup) => g.ideas.filter((i) => !hasGoal(i, texts)).length;

  async function add(idea: Idea, g: IdeaGroup) {
    busy = true;
    try {
      const ok = await addDailyGoal(idea.text, g.category);
      showToast(ok ? `“${idea.text}” staat nu bij je dagelijkse doelen` : 'Maak eerst een categorie aan onder Beheren');
    } finally {
      busy = false;
    }
  }
  async function trial(idea: Idea) {
    busy = true;
    try {
      await updateJourneyData((d) => startExperiment(d, idea.text, isoDate(), newId()));
      showToast('7 dagen proberen: staat op Vandaag');
    } finally {
      busy = false;
    }
  }
</script>

<div class="page">
  <JourneyNav />

  <div class="stack">
    <h1>Ideeën</h1>
    <span class="muted">Kleine dingen voor je dag. Voeg toe als vast doel, of probeer het eerst 7 dagen.</span>
  </div>

  <div class="groups">
    {#each IDEA_GROUPS as g (g.key)}
      <button class="chip grp" class:on={group === g.key} onclick={() => { group = g.key; open = null; }}>
        {g.icon} {g.label}{#if countNew(g)}<span class="n">{countNew(g)}</span>{/if}
      </button>
    {/each}
  </div>

  {#if exp}
    <p class="small muted">Je doet nu al een experiment (“{exp.text}”). Rond dat eerst af op Vandaag; toevoegen als doel kan wel.</p>
  {/if}

  <section class="card list">
    {#each current.ideas as idea (idea.id)}
      {@const have = hasGoal(idea, texts)}
      {@const isOpen = open === idea.id}
      <div class="idea" class:have>
        <button class="head" onclick={() => (open = isOpen ? null : idea.id)} aria-expanded={isOpen}>
          <span class="grow">{idea.text}</span>
          {#if have}<span class="chip accent">✓ doel</span>{:else}<span class="chev" class:open={isOpen}>›</span>{/if}
        </button>
        {#if isOpen}
          <p class="small">{idea.why}</p>
          <p class="small muted">Klein beginnen: {idea.start}</p>
          {#if !have}
            <div class="two">
              <button class="btn primary" onclick={() => add(idea, current)} disabled={busy}>+ Dagelijks doel</button>
              <button class="btn" onclick={() => trial(idea)} disabled={busy || !!exp}>7 dagen proberen</button>
            </div>
          {:else}
            <button class="btn ghost small" onclick={() => go('journey')}>Staat al bij je doelen ›</button>
          {/if}
        {/if}
      </div>
    {/each}
  </section>
</div>

<style>
  .groups {
    display: flex;
    gap: 6px;
    overflow-x: auto;
    padding-bottom: 2px;
    scrollbar-width: none;
  }
  .grp {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .grp.on {
    background: var(--accent);
    color: var(--accent-ink);
  }
  .n {
    font-size: 11px;
    font-weight: 800;
    min-width: 18px;
    height: 18px;
    border-radius: 9px;
    display: inline-grid;
    place-items: center;
    background: color-mix(in srgb, currentColor 18%, transparent);
  }
  .list {
    padding: 0;
    overflow: hidden;
  }
  .idea {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 14px 16px;
  }
  .idea + .idea {
    border-top: 1px solid var(--line);
  }
  .idea p {
    margin: 0;
  }
  .head {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    text-align: left;
    font-weight: 600;
    font-size: 16px;
  }
  .head .grow {
    flex: 1;
    min-width: 0;
  }
  .have .head {
    color: var(--muted);
  }
  .chev {
    color: var(--muted);
    font-size: 20px;
    transition: transform 0.15s;
  }
  .chev.open {
    transform: rotate(90deg);
  }
  .two {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
</style>
