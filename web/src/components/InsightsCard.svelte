<script lang="ts">
  // "Wat helpt jou echt" (lib/insights.ts): samenhang in je eigen gegevens.
  import { store } from '../lib/data.svelte';
  import { addDays, isoDate, parseDate } from '../lib/dates';
  import { GOOD_MOODS, insights, MIN_PER_GROUP, type DayFacts } from '../lib/insights';
  import { realEntries } from '../lib/journal';
  import { pb, userId } from '../lib/pb';
  import { isCardio } from '../lib/recovery';

  let { today }: { today: string } = $props();

  const SPAN = 180;
  let goals = $state<Record<string, { done: number; missed: number }> | null>(null);

  $effect(() => {
    const t = today;
    const from = isoDate(addDays(parseDate(t), -SPAN));
    const f = pb.filter('user = {:u} && date >= {:d} && date < {:t}', { u: userId(), d: from, t });
    Promise.all([
      pb.collection('completions').getFullList<{ date: string; type: string }>({ filter: f, fields: 'date,type' }),
      pb.collection('penalties').getFullList<{ date: string }>({ filter: f, fields: 'date' }),
    ])
      .then(([c, p]) => {
        const g: Record<string, { done: number; missed: number }> = {};
        for (const x of c) if (x.type === 'dagelijks') (g[x.date] ??= { done: 0, missed: 0 }).done++;
        for (const x of p) (g[x.date] ??= { done: 0, missed: 0 }).missed++;
        goals = g;
      })
      .catch(() => (goals = {}));
  });

  const results = $derived.by(() => {
    const entries = realEntries(store.journey_state[0]?.data);
    const moodBy = new Map(entries.map((e) => [e.date, GOOD_MOODS.has(e.mood)]));
    const sleepBy = new Map(store.daily.filter((d) => d.sleep_minutes > 0).map((d) => [d.date, d.sleep_minutes >= 420]));
    const trainedDates = new Set([
      ...store.finished.map((s) => s.date),
      ...store.activities.filter(isCardio).map((a) => a.date),
    ]);
    const firstTraining = [...trainedDates].sort()[0] ?? today;
    const days: Record<string, DayFacts> = {};
    for (let i = SPAN; i >= 1; i--) {
      const d = isoDate(addDays(parseDate(today), -i));
      const g = goals?.[d];
      days[d] = {
        trained: d >= firstTraining ? trainedDates.has(d) : undefined,
        slept7: sleepBy.get(d),
        goodMood: moodBy.get(d),
        goalsPct: g && g.done + g.missed ? (g.done / (g.done + g.missed)) * 100 : undefined,
      };
    }
    return insights(days);
  });
  const found = $derived(results.filter((r) => r.verdict === 'more' || r.verdict === 'less'));
  const same = $derived(results.filter((r) => r.verdict === 'same'));
  const few = $derived(results.filter((r) => r.verdict === 'few'));
</script>

<section class="card stack">
  <span class="eyebrow">💡 Wat helpt jou echt</span>
  {#if goals === null}
    <span class="small muted">…</span>
  {:else}
    {#each found as r (r.factor + r.outcome)}
      <p class="hit">{r.text} <span class="small muted">({r.nWith} + {r.nWithout} dagen)</span></p>
    {/each}
    {#each same as r (r.factor + r.outcome)}
      <p class="small muted">{r.text}</p>
    {/each}
    {#if few.length}
      <p class="small muted">
        Nog te weinig gegevens voor {few.length === results.length ? 'alles' : `${few.length} van de ${results.length} vergelijkingen`}. Er zijn
        minstens {MIN_PER_GROUP} dagen mét en {MIN_PER_GROUP} zonder nodig (dagboek met stemming, Garmin-slaap, afgevinkte doelen). Blijf
        schrijven en afvinken; dit vult zich vanzelf.
      </p>
    {/if}
    <p class="small muted">Let op: dit laat samenhang zien, geen bewijs dat het één het ander veroorzaakt.</p>
  {/if}
</section>

<style>
  .hit {
    margin: 0;
    font-weight: 600;
  }
  p {
    margin: 0;
  }
</style>
