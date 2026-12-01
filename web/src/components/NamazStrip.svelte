<script lang="ts">
  import { save, store } from '../lib/data.svelte';
  import { isDoneToday, toggledLocally } from '../lib/goals';
  import { PRAYERS, currentPrayer, findPrayerItems, hhmm, prayerTimes } from '../lib/namaz';
  import { clock } from '../lib/timers.svelte';
  import { isoDate } from '../lib/dates';
  import type { Item } from '../lib/types';
  import { excusedOn, loadWork } from '../lib/work.svelte';

  // Snel de vijf gebeden afvinken (uit de oude journey-app). Alleen zichtbaar
  // als je dagelijkse doelen hebt die zo heten (bijv. "Sabah namaz").

  const minute = $derived(Math.floor(clock.now / 60000));
  const now = $derived(new Date(minute * 60000));
  const byPrayer = $derived(findPrayerItems(store.items));
  const times = $derived(prayerTimes(now));
  const current = $derived(currentPrayer(now));
  const shown = $derived(PRAYERS.filter((p) => byPrayer[p.key]));
  // Gebeden die helemaal in je dienst vallen tellen niet mee (Instellingen → Werkrooster).
  loadWork();
  const excused = $derived(excusedOn(isoDate(now)));
  const doneCount = $derived(shown.filter((p) => isDoneToday(byPrayer[p.key]!, now)).length);
  const needed = $derived(shown.filter((p) => !excused.has(p.key as never) || isDoneToday(byPrayer[p.key]!, now)).length);

  async function toggle(item: Item) {
    await save('items', toggledLocally(item, !isDoneToday(item, now)));
  }
</script>

{#if shown.length}
  <div class="strip">
    <span class="count small">🕌 {doneCount}/{needed}</span>
    {#each shown as p (p.key)}
      {@const item = byPrayer[p.key]!}
      {@const done = isDoneToday(item, now)}
      {@const atWork = excused.has(p.key as never) && !done}
      <button
        class="prayer"
        class:done
        class:work={atWork}
        class:current={current === p.key && !done}
        class:future={times[p.key].getTime() > now.getTime()}
        onclick={() => toggle(item)}
        title={done
          ? `${p.label} afgevinkt — tik om ongedaan te maken`
          : atWork
            ? `${p.label} valt in je dienst — telt niet als gemist. Toch gebeden? Tik om af te vinken.`
            : `${p.label} afvinken`}
      >
        <span class="p-name">{done ? '✓ ' : atWork ? '💼 ' : ''}{p.label}</span>
        <span class="p-time num">{hhmm(times[p.key])}</span>
      </button>
    {/each}
  </div>
{/if}

<style>
  .strip {
    display: flex;
    align-items: center;
    gap: 6px;
    overflow-x: auto;
    padding: 2px 0;
  }
  .count {
    flex: none;
    font-weight: 700;
    color: var(--muted);
    margin-right: 2px;
  }
  .prayer {
    flex: none;
    min-width: 60px;
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 6px 8px;
    border-radius: 12px;
    border: 1.5px solid var(--line);
    font-size: 13px;
  }
  .prayer.future {
    color: var(--muted);
  }
  .prayer.current {
    border-color: var(--accent);
    animation: pulse 1.6s ease-in-out infinite;
  }
  .prayer.work {
    border-style: dashed;
    color: var(--muted);
    animation: none;
  }
  .prayer.done {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--accent-ink);
  }
  .p-name {
    font-weight: 700;
  }
  .p-time {
    opacity: 0.75;
  }
  @keyframes pulse {
    50% {
      opacity: 0.55;
    }
  }
</style>
