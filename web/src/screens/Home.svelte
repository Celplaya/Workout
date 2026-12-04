<script lang="ts">
  import { onMount } from 'svelte';
  import ExperimentCard from '../components/ExperimentCard.svelte';
  import IntervalCard from '../components/IntervalCard.svelte';
  import QuoteCard from '../components/QuoteCard.svelte';
  import ShrinkCard from '../components/ShrinkCard.svelte';
  import SyncDot from '../components/SyncDot.svelte';
  import { isoDate, longDate, weekdayOf } from '../lib/dates';
  import { save, store } from '../lib/data.svelte';
  import { effectiveStreak, isDoneToday, isTrophyUnlocked, toggledLocally, totalXp as sumXp } from '../lib/goals';
  import { excusedItem, loadWork } from '../lib/work.svelte';
  import { focusThisWeek, reviewWeek, type WeekReviewData } from '../lib/week-review';
  import { addRestDays, focusFrom, recentPenalties, removeRestDay, restDays, weekScore, pctOf, yesterdayStr, type Penalty, type RestDay, LANGUAGE_GOAL, saveDailyFocus, tickGoalByName, wordsToday, WORDS_MIN, type Focus, type WordsToday } from '../lib/hub';
  import { getGoal, lessonFor, loadLearn, verseRef, type Verse } from '../lib/learn';
  import { isRestPlan, TRAINING_GOAL } from '../lib/restday';
  import { go } from '../lib/router.svelte';
  import { clock } from '../lib/timers.svelte';

  const minute = $derived(Math.floor(clock.now / 60000));
  const now = $derived(new Date(minute * 60000));
  const date = $derived(isoDate(now));

  // ---- doelen (offline-opslag, zie lib/goals.ts) ----
  let journeyError = $state('');
  const goalItems = $derived(store.items.filter((i) => i.type === 'dagelijks'));
  const goals = $derived(
    goalItems.map((i) => ({
      id: i.id,
      text: i.text,
      doneToday: isDoneToday(i, now),
      streak: effectiveStreak(i, now),
      best: i.best_streak ?? 0,
      atWork: excusedItem(date, i.text) && !isDoneToday(i, now),
      restDay: i.text === TRAINING_GOAL && isRestPlan(store.dayByWeekday.get(weekdayOf(now))) && !isDoneToday(i, now),
      mini: (store.journey_state[0]?.data?.mini as Record<string, { text: string }> | undefined)?.[i.id]?.text ?? '',
    })),
  );
  loadWork();
  // Overzicht: open doelen bovenaan, gedane ingeklapt; gisteren gemist ingeklapt.
  const openGoals = $derived(goals.filter((g) => !g.doneToday));
  const doneGoals = $derived(goals.filter((g) => g.doneToday));
  let showDone = $state(false);
  let showMissed = $state(false);
  const jdata = $derived((store.journey_state[0]?.data ?? {}) as WeekReviewData);
  const weekFocus = $derived(focusThisWeek(jdata, date));
  const reviewDue = $derived(reviewWeek(jdata, date));
  const trophies = $derived(
    store.items
      .filter((t) => t.type === 'trofee' && !isTrophyUnlocked(t, store.items))
      .map((t) => {
        const steps = store.items.filter((i) => i.linked_trophy === t.id).sort((a, b) => (a.step_order || 0) - (b.step_order || 0));
        return { id: t.id, text: t.text, done: steps.filter((x) => x.completed).length, total: steps.length, next: steps.find((x) => !x.completed)?.text ?? '' };
      }),
  );
  const openEndGoals = $derived(store.items.filter((i) => i.type === 'einddoel' && !i.completed && !i.linked_trophy).map((i) => i.text));

  // ---- Wortschatz (direct van de server) ----
  let words = $state<WordsToday | null>(null);
  let wordsLoaded = $state(false);

  // ---- groot doel en dagvraag ----
  const focus = $derived<Focus | null>(focusFrom(store.journey_state[0] ?? null, date));
  let focusDraft = $state('');
  let savingFocus = $state(false);
  let editingFocus = $state(false);
  const xpTotal = $derived(sumXp(store.items, focus?.legacyXp ?? 0));

  async function answerFocus() {
    const text = focusDraft.trim();
    if (!text || savingFocus) return;
    savingFocus = true;
    try {
      await saveDailyFocus(date, text);
      editingFocus = false;
    } catch {
      journeyError = 'Opslaan lukte niet (offline?).';
    } finally {
      savingFocus = false;
    }
  }

  let penalties = $state<Penalty[]>([]);
  const missedYesterday = $derived(penalties.filter((p) => p.date === yesterdayStr()));
  const missedXp = $derived(missedYesterday.reduce((s, p) => s + p.xp, 0));
  const missedWeek = $derived(penalties.length);

  // ---- vrije dag en weekscore ----
  let restToday = $state<RestDay | null>(null);
  let week = $state<{ done: number; missed: number; lastDone: number; lastMissed: number } | null>(null);
  const weekPct = $derived(week ? pctOf(week.done, week.missed) : null);
  // Versla je vorige week: de lat is vorige week + 1 procentpunt (max 100).
  const lastPct = $derived(week ? pctOf(week.lastDone, week.lastMissed) : null);
  const beatTarget = $derived(lastPct == null ? null : Math.min(100, lastPct + 1));

  async function takeRestDay() {
    if (!confirm('Vandaag een vrije dag nemen (ziek, vakantie)? Gemiste doelen kosten dan niks en je reeksen lopen door.')) return;
    try {
      await addRestDays([date], 'vrije dag');
      restToday = (await restDays(date)).find((r) => r.date === date) ?? null;
    } catch {
      journeyError = 'Vrije dag opslaan lukte niet (offline?).';
    }
  }

  async function undoRestDay() {
    if (!restToday) return;
    try {
      await removeRestDay(restToday.id);
      restToday = null;
    } catch {
      journeyError = 'Ongedaan maken lukte niet (offline?).';
    }
  }

  async function refresh() {
    try {
      restToday = (await restDays(date)).find((r) => r.date === date) ?? null;
      week = await weekScore();
    } catch {
      /* offline of collecties nog niet aangemaakt */
    }
    try {
      penalties = await recentPenalties();
    } catch {
      /* collectie nog niet aangemaakt of offline */
    }
    try {
      words = await wordsToday();
      // Minimum gehaald: meteen "Duits oefenen" afvinken (het Garmin-script doet
      // dit ook, maar maar één keer per uur).
      if (words && words.german >= WORDS_MIN) await tickGoalByName(LANGUAGE_GOAL);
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
    const item = store.items.find((i) => i.id === id);
    if (!item) return;
    await save('items', toggledLocally(item, !isDoneToday(item)));
  }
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
  const restPlan = $derived(isRestPlan(day));
  const trainingOpen = $derived(!!day && !restPlan && !trained);

  // ---- totaal ----
  // Les, Duits en training tellen maar één keer: niet apart als er al een doel met die naam is.
  const hasGoal = (name: string) => goals.some((g) => g.text === name);
  const countLesson = $derived(!hasGoal(getGoal()));
  const countWords = $derived(!!words && !hasGoal('Duits oefenen'));
  const countTraining = $derived(!!day && !restPlan && !hasGoal(TRAINING_GOAL));
  const total = $derived(
    goals.filter((g) => !g.atWork && !g.restDay).length +
      (countLesson ? 1 : 0) +
      (focus ? 1 : 0) +
      (countWords ? 1 : 0) +
      (countTraining ? 1 : 0),
  );
  const done = $derived(
    goalsDone +
      (countLesson && lessonRead ? 1 : 0) +
      (focus?.today ? 1 : 0) +
      (countWords && words!.german >= WORDS_MIN ? 1 : 0) +
      (countTraining && trained ? 1 : 0),
  );
</script>

{#snippet goalRow(g: (typeof goals)[number])}
  <button class="goal" class:done={g.doneToday} onclick={() => toggle(g.id)}>
    <span class="check" aria-hidden="true">{g.doneToday ? '✓' : ''}</span>
    <span class="text">{g.text}{#if g.mini && !g.doneToday}<span class="mini">mini: {g.mini} telt ook</span>{/if}</span>
    {#if g.atWork}<span class="small muted" title="Valt in je dienst — telt vandaag niet mee">💼 werk</span>{/if}
    {#if g.restDay}<span class="small muted" title="Rustdag in je schema — telt vandaag niet mee">🌙 rustdag</span>{/if}
    {#if g.streak > 1}<span class="small num" class:muted={!(g.streak >= 3 && g.streak >= g.best)} class:rec={g.streak >= 3 && g.streak >= g.best}>🔥 {g.streak}{g.streak >= 3 && g.streak >= g.best ? ' record' : ''}</span>{/if}
  </button>
{/snippet}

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

  <QuoteCard {date} />

  {#if restToday}
    <div class="card rest spread">
      <span>🌙 Vrije dag — vandaag kost niks en je reeksen lopen door.</span>
      <button class="small muted undo" onclick={undoRestDay}>Ongedaan</button>
    </div>
  {/if}


  {#if missedYesterday.length}
    <section class="card stack missed">
      <button class="missed-head" onclick={() => (showMissed = !showMissed)} aria-expanded={showMissed}>
        <span class="eyebrow down">Gisteren {missedYesterday.length} gemist</span>
        <span class="chip lost num">−{missedXp} XP</span>
        <span class="chev" class:open={showMissed} aria-hidden="true">›</span>
      </button>
      {#if showMissed}
        {#each missedYesterday as p (p.id)}
          <div class="spread small">
            <span>✗ {p.text}</span>
            {#if p.streak_lost > 1}<span class="muted">reeks van {p.streak_lost} kwijt</span>{/if}
          </div>
        {/each}
        {#if missedWeek > missedYesterday.length}
          <span class="small muted">Deze week {missedWeek} keer een doel gemist.</span>
        {/if}
      {/if}
    </section>
  {/if}

  <ShrinkCard {penalties} today={date} />

  <ExperimentCard today={date} />

  {#if weekdayOf(now) === 4 && !restToday}<IntervalCard today={date} compact />{/if}

  {#if focus}
    <section class="card stack north">
      <span class="eyebrow">Waar je het voor doet</span>
      {#if focus.northStar}
        <button class="star" onclick={() => go('journey')}>🎯 {focus.northStar}</button>
      {:else}
        <button class="star muted" onclick={() => go('journey')}>🎯 Stel je grote doel in (in Journey)</button>
      {/if}

      {#if weekFocus}
        <div class="wfocus"><span class="small muted">Focus deze week</span><b>{weekFocus}</b></div>
      {/if}
      {#if reviewDue}
        <button class="btn ghost small" onclick={() => go('journal')}>🗓️ Sluit je week af: 3 vragen in je dagboek ›</button>
      {/if}

      {#if focus.today && !editingFocus}
        <button class="today-focus" onclick={() => { focusDraft = focus?.today?.text ?? ''; editingFocus = true; }}>
          <span class="small muted">Vandaag doe je:</span>
          <span>{focus.today.text}</span>
        </button>
      {:else}
        <label class="ask" for="focus">Wat doe je vandaag voor je doel?</label>
        <div class="focus-row">
          <input
            id="focus"
            class="field"
            bind:value={focusDraft}
            placeholder="Eén concreet ding…"
            onkeydown={(e) => e.key === 'Enter' && answerFocus()}
          />
          <button class="btn primary save" onclick={answerFocus} disabled={!focusDraft.trim() || savingFocus}>Vastleggen</button>
        </div>
      {/if}

      {#if trophies.length}
        <div class="trophies">
          {#each trophies as t (t.id)}
            <div class="trophy">
              <div class="spread">
                <span class="t-name">🏆 {t.text}</span>
                {#if t.total}<span class="small muted num">{t.done}/{t.total}</span>{/if}
              </div>
              {#if t.total}
                <div class="bar"><span style:width={(t.done / t.total) * 100 + '%'}></span></div>
              {/if}
              {#if t.next}<span class="small muted">Volgende stap: {t.next}</span>{/if}
            </div>
          {/each}
        </div>
      {:else if openEndGoals.length}
        <div class="small muted">Open einddoelen: {openEndGoals.slice(0, 3).join(' · ')}</div>
      {/if}
    </section>
  {/if}

  <section class="card stack">
    <div class="spread">
      <span class="eyebrow">Doelen</span>
      <span class="small muted num">{openGoals.length} open · {xpTotal} XP</span>
    </div>
    {#if beatTarget != null}
      <div class="beat" class:ok={weekPct != null && weekPct >= beatTarget}>
        <span>⚔️ Versla vorige week ({lastPct}%)</span>
        <span class="num">{weekPct != null ? `${weekPct}% / ${beatTarget}%${weekPct >= beatTarget ? ' ✓' : ''}` : `doel ${beatTarget}%`}</span>
      </div>
    {/if}
    {#if journeyError}<p class="small down">{journeyError}</p>{/if}
    {#if !goals.length}
      <p class="small muted">Nog geen dagelijkse doelen. Maak ze aan in Journey.</p>
    {/if}
    {#each openGoals as g (g.id)}
      {@render goalRow(g)}
    {/each}
    {#if openGoals.length === 0 && goals.length}<p class="small accent-text">Alle doelen van vandaag gedaan 🎉</p>{/if}
    {#if doneGoals.length}
      <button class="done-toggle small muted" onclick={() => (showDone = !showDone)} aria-expanded={showDone}>
        ✓ Gedaan ({doneGoals.length}) <span class="chev" class:open={showDone} aria-hidden="true">›</span>
      </button>
      {#if showDone}
        {#each doneGoals as g (g.id)}
          {@render goalRow(g)}
        {/each}
      {/if}
    {/if}
    <div class="two-links">
      <button class="btn ghost small" onclick={() => go('journey')}>Naar Journey ›</button>
      {#if !restToday}<button class="btn ghost small" onclick={takeRestDay}>Vrije dag nemen</button>{/if}
    </div>
  </section>

  <div class="tiles">
    <button class="card tile-sm" class:ok={lessonRead} onclick={() => go('learn')}>
      <span class="t-icon">📖</span>
      <span class="t-label">Les</span>
      <span class="t-val">{lessonRead ? 'Gelezen ✓' : verse ? verseRef(verse) : 'Open'}</span>
    </button>
    <button class="card tile-sm" class:ok={!!words && words.german >= WORDS_MIN} onclick={() => go('words')}>
      <span class="t-icon">🇩🇪</span>
      <span class="t-label">Duits</span>
      <span class="t-val num">{words ? `${Math.min(words.german, WORDS_MIN)}/${WORDS_MIN}` : wordsLoaded ? '0/' + WORDS_MIN : '…'}</span>
    </button>
    <button class="card tile-sm" class:ok={trained} onclick={() => go(store.active ? 'session' : 'training')}>
      <span class="t-icon">🏋️</span>
      <span class="t-label">Training</span>
      <span class="t-val">{trained ? 'Gedaan ✓' : store.active ? 'Bezig' : day ? (restPlan ? 'Rustdag' : day.name) : '—'}</span>
    </button>
  </div>
</div>

<style>
  .missed-head {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    text-align: left;
  }
  .missed-head .eyebrow {
    flex: 1;
  }
  .chev {
    color: var(--muted);
    font-size: 20px;
    line-height: 1;
    transition: transform 0.15s;
  }
  .chev.open {
    transform: rotate(90deg);
  }
  .done-toggle {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 0;
  }
  .accent-text {
    color: var(--accent);
    margin: 0;
  }
  .tiles {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px;
  }
  .tile-sm {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
    padding: 12px;
    text-align: left;
    min-width: 0;
  }
  .tile-sm.ok {
    border: 1px solid color-mix(in srgb, var(--accent) 45%, transparent);
  }
  .t-icon {
    font-size: 20px;
  }
  .t-label {
    font-size: 12px;
    color: var(--muted);
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }
  .t-val {
    font-weight: 700;
    font-size: 14px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 100%;
  }
  .tile-sm.ok .t-val {
    color: var(--accent);
  }
  .wfocus {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 8px 12px;
    border-left: 3px solid var(--accent);
    background: var(--surface-2);
    border-radius: 8px;
  }
  .beat {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    font-size: 14px;
    color: var(--muted);
    background: var(--surface-2);
    border-radius: 10px;
    padding: 8px 12px;
  }
  .beat.ok {
    color: var(--accent);
  }
  .rec {
    color: var(--accent);
    font-weight: 700;
  }
  .mini {
    display: block;
    font-size: 13px;
    color: var(--muted);
  }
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
  .rest {
    border: 1px solid var(--line);
    font-size: 15px;
  }
  .undo {
    flex: none;
    text-decoration: underline;
  }
  .two-links {
    display: flex;
    gap: 8px;
  }
  .missed {
    border: 1px solid color-mix(in srgb, var(--down) 45%, transparent);
  }
  .lost {
    background: color-mix(in srgb, var(--down) 18%, transparent);
    color: var(--down);
  }
  .north {
    border: 1px solid color-mix(in srgb, var(--accent) 35%, transparent);
  }
  .star {
    text-align: left;
    font-size: 22px;
    font-weight: 800;
    letter-spacing: -0.01em;
  }
  .today-focus {
    display: flex;
    flex-direction: column;
    gap: 2px;
    text-align: left;
    font-weight: 600;
  }
  .ask {
    font-weight: 700;
    color: var(--accent);
  }
  .focus-row {
    display: flex;
    gap: 8px;
  }
  .focus-row .save {
    width: auto;
    min-height: 50px;
    flex: none;
  }
  .trophies {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding-top: 4px;
  }
  .trophy {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .t-name {
    font-weight: 600;
  }
</style>
