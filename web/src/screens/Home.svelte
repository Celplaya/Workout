<script lang="ts">
  import { onMount } from 'svelte';
  import SyncDot from '../components/SyncDot.svelte';
  import { markStale } from '../components/Embed.svelte';
  import { isoDate, longDate, weekdayOf } from '../lib/dates';
  import { store } from '../lib/data.svelte';
  import { journeyToday, LANGUAGE_GOAL, setGoalDone, tickGoalByName, wordsToday, WORDS_MIN, type JourneyToday, type WordsToday } from '../lib/hub';
  import { lessonFor, loadLearn, verseRef, type Verse } from '../lib/learn';
  import { go } from '../lib/router.svelte';
  import { clock } from '../lib/timers.svelte';

  const minute = $derived(Math.floor(clock.now / 60000));
  const now = $derived(new Date(minute * 60000));
  const date = $derived(isoDate(now));

  // ---- journey & Wortschatz (direct van de server) ----
  let journey = $state<JourneyToday | null>(null);
  let journeyError = $state('');
  let words = $state<WordsToday | null>(null);
  let wordsLoaded = $state(false);
  const busy = new Set<string>();

  async function refresh() {
    try {
      journey = await journeyToday();
      journeyError = '';
    } catch {
      journeyError = journey ? '' : 'Doelen niet bereikbaar (offline?).';
    }
    try {
      words = await wordsToday();
      // Minimum gehaald: meteen "Duits oefenen" afvinken (het Garmin-script doet
      // dit ook, maar maar één keer per uur).
      const g = journey?.goals.find((x) => x.text === LANGUAGE_GOAL);
      if (words && words.german >= WORDS_MIN && g && !g.doneToday) {
        await tickGoalByName(LANGUAGE_GOAL);
        markStale('journey');
        journey = await journeyToday();
      }
    } catch {
      /* offline: laat de vorige stand staan */
    }
    wordsLoaded = true;
  }

  onMount(() => {
    void refresh();
    const onVis = () => document.visibilityState === 'visible' && void refresh();
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  });

  async function toggle(id: string) {
    if (!journey || busy.has(id)) return;
    const g = journey.goals.find((x) => x.id === id);
    if (!g) return;
    busy.add(id);
    const done = !g.doneToday;
    g.doneToday = done;
    try {
      await setGoalDone(id, done);
      markStale('journey');
      journey = await journeyToday();
    } catch {
      g.doneToday = !done;
      journeyError = 'Afvinken lukte niet (offline?).';
    } finally {
      busy.delete(id);
    }
  }

  const goals = $derived(journey?.goals ?? []);
  const goalsDone = $derived(goals.filter((g) => g.doneToday).length);

  // ---- les ----
  let verse = $state<Verse | null>(null);
  $effect(() => {
    const d = date;
    loadLearn()
      .then((data) => (verse = lessonFor(d, data).verse))
      .catch(() => (verse = null));
  });
  const lessonRead = $derived(store.learn_log.some((l) => l.date === date && l.read_at > 0));

  // ---- training ----
  const day = $derived(store.dayByWeekday.get(weekdayOf(now)));
  const trained = $derived(store.finished.some((s) => s.date === date));
  const trainingOpen = $derived(!!day && day.kind !== 'rest' && !trained);

  // ---- totaal ----
  const total = $derived(goals.length + 1 + (words ? 1 : 0) + (day && day.kind !== 'rest' ? 1 : 0));
  const done = $derived(
    goalsDone + (lessonRead ? 1 : 0) + (words && words.german >= WORDS_MIN ? 1 : 0) + (day && day.kind !== 'rest' && trained ? 1 : 0),
  );
</script>

<div class="page">
  <div class="header">
    <span class="eyebrow">{longDate(now)}</span>
    <div class="tools">
      <SyncDot />
      <a href="#/settings" class="gear" aria-label="Instellingen">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="3" /><path d="M19 12h2M3 12h2M12 3v2M12 19v2M17 7l1.5-1.5M5.5 18.5L7 17M17 17l1.5 1.5M5.5 5.5L7 7" /></svg>
      </a>
    </div>
  </div>

  <div class="stack">
    <h1>Vandaag</h1>
    <span class="muted">{done} van {total} gedaan{done === total && total > 0 ? ' — alles af 🎉' : ''}</span>
    <div class="bar"><span style:width={total ? (done / total) * 100 + '%' : '0'}></span></div>
  </div>

  <section class="card stack">
    <div class="spread">
      <span class="eyebrow">Doelen</span>
      {#if journey}<span class="small muted num">{journey.totalXp} XP</span>{/if}
    </div>
    {#if journeyError}<p class="small down">{journeyError}</p>{/if}
    {#if journey && !goals.length}
      <p class="small muted">Nog geen dagelijkse doelen. Maak ze aan in Journey.</p>
    {/if}
    {#each goals as g (g.id)}
      <button class="goal" class:done={g.doneToday} onclick={() => toggle(g.id)}>
        <span class="check" aria-hidden="true">{g.doneToday ? '✓' : ''}</span>
        <span class="text">{g.text}</span>
        {#if g.streak > 1}<span class="small muted num">🔥 {g.streak}</span>{/if}
      </button>
    {/each}
    <button class="btn ghost small" onclick={() => go('journey')}>Naar Journey ›</button>
  </section>

  <button class="card stack tile" onclick={() => go('learn')}>
    <div class="spread">
      <span class="eyebrow">Les van vandaag</span>
      <span class={lessonRead ? 'chip accent' : 'chip'}>{lessonRead ? 'Gelezen ✓' : 'Open'}</span>
    </div>
    <span class="big">{verse ? verseRef(verse) : '…'}</span>
    <span class="small muted">Koranvers en hadith van de dag</span>
  </button>

  <button class="card stack tile" onclick={() => go('words')}>
    <div class="spread">
      <span class="eyebrow">Woorden</span>
      {#if words && words.german >= WORDS_MIN}<span class="chip accent">Gehaald ✓</span>{/if}
    </div>
    {#if words}
      <span class="big num">{words.german} / {WORDS_MIN} <span class="muted small">Duitse kaarten</span></span>
      <div class="bar"><span style:width={Math.min(100, (words.german / WORDS_MIN) * 100) + '%'}></span></div>
    {:else if wordsLoaded}
      <span class="small muted">Nog geen voortgang. Open Woorden om te beginnen.</span>
    {:else}
      <span class="small muted">…</span>
    {/if}
  </button>

  <button class="card stack tile" onclick={() => go(store.active ? 'session' : 'training')}>
    <div class="spread">
      <span class="eyebrow">Training</span>
      {#if trained}<span class="chip accent">Gedaan ✓</span>{:else if store.active}<span class="chip">Bezig</span>{/if}
    </div>
    <span class="big">{day ? (day.kind === 'rest' ? 'Rustdag' : day.name) : 'Geen schema'}</span>
    {#if trainingOpen && !store.active}<span class="small muted">Tik om te starten</span>{/if}
  </button>
</div>

<style>
  .tools {
    display: flex;
    align-items: center;
    gap: 14px;
  }
  .gear {
    color: var(--muted);
    display: flex;
  }
  .bar {
    height: 6px;
    border-radius: 3px;
    background: var(--surface-2);
    overflow: hidden;
  }
  .bar span {
    display: block;
    height: 100%;
    background: var(--accent);
    transition: width 0.3s ease;
  }
  .goal {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 48px;
    text-align: left;
    width: 100%;
  }
  .goal .text {
    flex: 1;
  }
  .goal.done .text {
    color: var(--muted);
    text-decoration: line-through;
  }
  .check {
    width: 26px;
    height: 26px;
    flex: none;
    border-radius: 8px;
    border: 2px solid var(--line);
    display: flex;
    align-items: center;
    justify-content: center;
    font-weight: 800;
    color: var(--accent-ink);
  }
  .goal.done .check {
    background: var(--accent);
    border-color: var(--accent);
  }
  .tile {
    text-align: left;
    width: 100%;
  }
  .big {
    font-size: 20px;
    font-weight: 700;
  }
</style>
