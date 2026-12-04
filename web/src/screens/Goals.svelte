<script lang="ts">
  import Character from '../components/Character.svelte';
  import ExperimentCard from '../components/ExperimentCard.svelte';
  import JourneyNav from '../components/JourneyNav.svelte';
  import { isoDate, weekdayOf } from '../lib/dates';
  import { save, store } from '../lib/data.svelte';
  import {
    STAGE_LABELS,
    countedLocally,
    effectiveStreak,
    isDoneToday,
    isTrophyUnlocked,
    levelFromXp,
    stageFromLevel,
    toggledLocally,
    totalXp,
    trackFor,
    xpByCategory,
  } from '../lib/goals';
  import { focusFrom, journeyRecord, updateJourneyData } from '../lib/hub';
  import { withoutMini, type ShrinkData } from '../lib/shrink';
  import { clock } from '../lib/timers.svelte';
  import type { Item } from '../lib/types';
  import { excusedItem, loadWork } from '../lib/work.svelte';
  import { isRestPlan, TRAINING_GOAL } from '../lib/restday';

  // Journey → Doelen, nu native: werkt offline, de server rekent XP en reeksen.

  const minute = $derived(Math.floor(clock.now / 60000));
  const now = $derived(new Date(minute * 60000));

  const legacyXp = $derived(focusFrom(store.journey_state[0] ?? journeyRecord(), isoDate(now))?.legacyXp ?? 0);

  const items = $derived(store.items);
  const xp = $derived(totalXp(items, legacyXp));
  const lvl = $derived(levelFromXp(xp));
  const stage = $derived(stageFromLevel(lvl.level));
  const bestStreak = $derived(Math.max(0, ...items.map((i) => effectiveStreak(i, now))));

  const daily = $derived(
    items
      .filter((i) => i.type === 'dagelijks')
      .sort((a, b) => Number(isDoneToday(a, now)) - Number(isDoneToday(b, now)) || a.text.localeCompare(b.text)),
  );
  const dailyDone = $derived(daily.filter((i) => isDoneToday(i, now)).length);
  // Gebeden die helemaal in je dienst vallen tellen vandaag niet mee.
  loadWork();
  const atWork = (i: Item) => !isDoneToday(i, now) && excusedItem(isoDate(now), i.text);
  // "Training" op een rustdag uit je schema telt niet mee.
  const restToday = (i: Item) => i.text === TRAINING_GOAL && !isDoneToday(i, now) && isRestPlan(store.dayByWeekday.get(weekdayOf(now)));
  const dailyNeeded = $derived(daily.filter((i) => !atWork(i) && !restToday(i)).length);
  const openDaily = $derived(daily.filter((i) => !isDoneToday(i, now)));
  const doneDaily = $derived(daily.filter((i) => isDoneToday(i, now)));
  let showDone = $state(false);
  // Mini-versies (kaart "Kleiner maken?" op Vandaag): tellen ook als gedaan.
  const minis = $derived(((store.journey_state[0]?.data ?? {}) as ShrinkData).mini ?? {});
  const dropMini = (id: string) => updateJourneyData((d) => withoutMini(d, id));

  const endGoals = $derived(items.filter((i) => i.type === 'einddoel'));
  const trophies = $derived(items.filter((i) => i.type === 'trofee'));
  const trophiesUnlocked = $derived(trophies.filter((t) => isTrophyUnlocked(t, items)).length);

  const catXp = $derived(xpByCategory(items));
  const categories = $derived([...store.categories].sort((a, b) => a.name.localeCompare(b.name)));
  const catById = $derived(new Map(store.categories.map((c) => [c.id, c])));
  const tracks = $derived(
    categories.map((c) => ({ category: c, track: trackFor(items.filter((i) => i.category === c.id && i.type !== 'dagelijks')) })),
  );

  let open = $state<Record<string, boolean>>({});

  async function toggle(item: Item) {
    if (item.type === 'trofee') return; // trofeeën ontgrendelen vanzelf
    await save('items', toggledLocally(item, !isDoneToday(item, now)));
  }

  async function count(item: Item, delta: 1 | -1) {
    await save('items', countedLocally(item, delta));
  }
</script>

{#snippet dailyRow(item: Item)}
  {@const done = isDoneToday(item, now)}
  {@const streak = effectiveStreak(item, now)}
  <button class="goal" class:done onclick={() => toggle(item)}>
    <span class="check round" aria-hidden="true">{done ? '✓' : ''}</span>
    <span class="icon">{catById.get(item.category)?.icon || '⭐'}</span>
    <span class="text">{item.text}</span>
    {#if atWork(item)}<span class="pill" title="Valt in je dienst — telt vandaag niet mee">💼 werk</span>{/if}
    {#if restToday(item)}<span class="pill" title="Rustdag in je schema — telt vandaag niet mee">🌙 rust</span>{/if}
    {#if streak > 0}<span class="pill" class:rec={streak >= 3 && streak >= (item.best_streak ?? 0)}>🔥 {streak}{streak >= 3 && streak >= (item.best_streak ?? 0) ? ' · record' : ''}</span>{/if}
    {#if (item.best_streak ?? 0) > streak && (item.best_streak ?? 0) >= 3}<span class="pill" title="Langste reeks ooit">🏅 {item.best_streak}</span>{/if}
    <span class="pill xp">{item.xp_value} XP</span>
  </button>
  {#if minis[item.id]}
    <div class="mini-row small muted">
      <span>🧩 mini: {minis[item.id].text} telt ook</span>
      <button class="mini-x" onclick={() => dropMini(item.id)}>weghalen</button>
    </div>
  {/if}
{/snippet}

<div class="page">
  <JourneyNav />

  <section class="card hero">
    <Character {stage} size={104} />
    <div class="stack grow">
      <span class="eyebrow">{STAGE_LABELS[stage]}</span>
      <h1 class="num">Level {lvl.level}</h1>
      <div class="bar"><span style:width={Math.min(100, (lvl.xpIntoLevel / lvl.xpForNext) * 100) + '%'}></span></div>
      <span class="small muted num">{lvl.xpIntoLevel}/{lvl.xpForNext} XP naar level {lvl.level + 1}</span>
      <span class="small muted num">{xp.toLocaleString('nl-NL')} XP totaal{bestStreak > 1 ? ` · beste reeks 🔥 ${bestStreak}` : ''}</span>
    </div>
  </section>

  <div class="stats">
    <div class="card stat">
      <span class="big num">{endGoals.filter((i) => i.completed).length}<span class="muted small"> / {endGoals.length}</span></span>
      <span class="eyebrow">Einddoelen</span>
    </div>
    <div class="card stat">
      <span class="big num">{trophiesUnlocked}<span class="muted small"> / {trophies.length}</span></span>
      <span class="eyebrow">Trofeeën</span>
    </div>
  </div>

  <section class="card stack">
    <div class="spread">
      <span class="eyebrow">Vandaag</span>
      <span class="small muted num">{dailyDone} / {dailyNeeded}</span>
    </div>
    {#each openDaily as item (item.id)}
      {@render dailyRow(item)}
    {:else}
      {#if daily.length}<p class="small accent-text">Alles van vandaag gedaan 🎉</p>{:else}<p class="small muted">Nog geen dagelijkse doelen. Voeg ze toe onder Beheren of kies er een bij Ideeën.</p>{/if}
    {/each}
    {#if doneDaily.length}
      <button class="done-toggle small muted" onclick={() => (showDone = !showDone)} aria-expanded={showDone}>
        ✓ Gedaan ({doneDaily.length}) <span class="chev" class:open={showDone} aria-hidden="true">›</span>
      </button>
      {#if showDone}
        {#each doneDaily as item (item.id)}
          {@render dailyRow(item)}
        {/each}
      {/if}
    {/if}
  </section>

  <ExperimentCard today={isoDate(now)} starter />

  <div class="stack">
    <span class="eyebrow">Tracks</span>
    {#each tracks as { category, track } (category.id)}
      {@const empty = track.total === 0}
      <section class="card track">
        <button class="track-head" onclick={() => !empty && (open[category.id] = !open[category.id])} disabled={empty}>
          <span class="icon big-icon">{category.icon || '⭐'}</span>
          <span class="t-name">{category.name}</span>
          <div class="bar grow"><span style:width={track.total ? (track.done / track.total) * 100 + '%' : '0'}></span></div>
          <span class="t-meta">
            <span class="small num">{track.done}/{track.total} {track.unit}</span>
            <span class="small muted num">{(catXp[category.id] ?? 0).toLocaleString('nl-NL')} XP · {track.trophiesUnlocked}/{track.trophies} 🏅</span>
          </span>
          {#if !empty}<span class="chev" class:on={open[category.id]}>›</span>{/if}
        </button>

        {#if empty}
          <p class="small muted">Nog geen einddoelen. Voeg ze toe onder Beheren.</p>
        {:else if open[category.id]}
          <div class="track-body">
            {#each track.backbones as b (b.trophy.id)}
              <div class="backbone">
                {#if b.trophy.track_label}<span class="small b-label">{b.trophy.track_label}</span>{/if}
                <div class="nodes">
                  {#each b.steps as s, i (s.id)}
                    <div class="node">
                      <button class="dot" class:done={s.completed} onclick={() => toggle(s)} aria-label={s.text}>{s.completed ? '✓' : ''}</button>
                      <span class="n-text" class:done={s.completed}>{s.text}</span>
                    </div>
                    <div class="line" class:done={s.completed} aria-hidden="true"></div>
                    {#if i === b.steps.length - 1}
                      <div class="node">
                        <span class="dot trophy" class:unlocked={b.unlocked} title="Trofee — ontgrendelt vanzelf">🏅</span>
                        <span class="n-text" class:done={b.unlocked}>{b.trophy.text}</span>
                      </div>
                    {/if}
                  {/each}
                </div>
              </div>
            {/each}

            {#if track.loose.length}
              {#if track.backbones.length}<span class="eyebrow small">Los, zonder vaste volgorde</span>{/if}
              {#each track.loose as item (item.id)}
                {@const isTrophy = item.type === 'trofee'}
                {@const done = isTrophy ? isTrophyUnlocked(item, items) : item.completed}
                <div class="loose" class:done={done && !item.repeatable}>
                  {#if isTrophy}
                    <span class="dot small-dot trophy" class:unlocked={done}>🏅</span>
                  {:else if item.repeatable}
                    <button class="plus" onclick={() => count(item, 1)} title="Nog een keer">+1</button>
                  {:else}
                    <button class="dot small-dot" class:done onclick={() => toggle(item)} aria-label={item.text}>{done ? '✓' : ''}</button>
                  {/if}
                  <span class="text">{item.text}</span>
                  {#if item.repeatable && item.completion_count > 0}
                    <span class="pill">×{item.completion_count}</span>
                    <button class="undo" onclick={() => count(item, -1)} title="Laatste keer ongedaan maken">↩</button>
                  {/if}
                  <span class="pill xp">{item.xp_value} XP</span>
                </div>
              {/each}
            {/if}
          </div>
        {/if}
      </section>
    {:else}
      <p class="small muted">Nog geen categorieën. Maak ze aan onder Beheren.</p>
    {/each}
  </div>
</div>

<style>
  .done-toggle {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 0;
  }
  .chev {
    font-size: 18px;
    transition: transform 0.15s;
  }
  .chev.open {
    transform: rotate(90deg);
  }
  .accent-text {
    color: var(--accent);
    margin: 0;
  }
  .pill.rec {
    color: var(--accent);
    font-weight: 700;
  }
  .mini-row {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    padding: 0 0 6px 40px;
    margin-top: -6px;
  }
  .mini-x {
    color: var(--muted);
    text-decoration: underline;
  }
  .hero {
    display: flex;
    gap: 16px;
    align-items: center;
  }
  .grow {
    flex: 1;
    min-width: 0;
  }
  .track-head .bar {
    min-width: 40px;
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
  .stats {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }
  .stat {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .big {
    font-size: 28px;
    font-weight: 800;
    color: var(--accent);
  }
  .goal {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 48px;
    width: 100%;
    text-align: left;
  }
  .goal .text,
  .loose .text {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .goal.done .text,
  .loose.done .text {
    color: var(--muted);
    text-decoration: line-through;
  }
  .check {
    width: 24px;
    height: 24px;
    flex: none;
    border: 2px solid var(--line);
    display: flex;
    align-items: center;
    justify-content: center;
    font-weight: 800;
    font-size: 14px;
    color: var(--accent-ink);
  }
  .round {
    border-radius: 50%;
  }
  .goal.done .check {
    background: var(--accent);
    border-color: var(--accent);
  }
  .icon {
    flex: none;
  }
  .pill {
    flex: none;
    font-size: 12px;
    padding: 2px 8px;
    border-radius: 999px;
    background: var(--surface-2);
    color: var(--muted);
  }
  .pill.xp {
    font-weight: 700;
    color: var(--text);
  }
  .track {
    padding: 0;
    overflow: hidden;
  }
  .track > p {
    padding: 0 16px 16px;
    margin: 0;
  }
  .track-head {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 14px 16px;
    text-align: left;
  }
  .big-icon {
    font-size: 22px;
  }
  .t-name {
    font-weight: 700;
    flex: 0 1 auto;
    max-width: 45%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .t-meta {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    flex: none;
  }
  .chev {
    color: var(--muted);
    transition: transform 0.2s ease;
    font-size: 20px;
  }
  .chev.on {
    transform: rotate(90deg);
  }
  .track-body {
    border-top: 1px solid var(--line);
    padding: 14px 16px 16px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .backbone {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .b-label {
    font-weight: 700;
  }
  .nodes {
    display: flex;
    align-items: flex-start;
    overflow-x: auto;
    padding-bottom: 4px;
  }
  .node {
    width: 64px;
    flex: none;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
  }
  .dot {
    width: 30px;
    height: 30px;
    border-radius: 50%;
    border: 2px solid var(--line);
    display: flex;
    align-items: center;
    justify-content: center;
    font-weight: 800;
    font-size: 14px;
    color: var(--accent-ink);
    flex: none;
  }
  .dot.done {
    background: var(--accent);
    border-color: var(--accent);
  }
  .dot.trophy {
    background: var(--surface-2);
    font-size: 14px;
  }
  .dot.trophy.unlocked {
    background: #f2c94c;
    border-color: #c9971f;
  }
  .small-dot {
    width: 24px;
    height: 24px;
  }
  .n-text {
    font-size: 11px;
    line-height: 1.2;
    text-align: center;
    color: var(--muted);
  }
  .n-text.done {
    color: var(--text);
  }
  .line {
    flex: 1;
    min-width: 14px;
    height: 2px;
    margin-top: 14px;
    background: var(--line);
  }
  .line.done {
    background: var(--accent);
  }
  .loose {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 10px;
    border-radius: 12px;
    background: var(--surface-2);
  }
  .plus {
    flex: none;
    font-size: 12px;
    font-weight: 800;
    padding: 3px 9px;
    border-radius: 999px;
    background: var(--accent);
    color: var(--accent-ink);
  }
  .undo {
    color: var(--muted);
    padding: 0 4px;
  }
</style>
