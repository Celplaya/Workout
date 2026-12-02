<script lang="ts">
  import { onDestroy } from 'svelte';
  import Character from '../components/Character.svelte';
  import JourneyNav from '../components/JourneyNav.svelte';
  import NamazStrip from '../components/NamazStrip.svelte';
  import WeekReviewCard from '../components/WeekReviewCard.svelte';
  import InsightsCard from '../components/InsightsCard.svelte';
  import { addDays, isoDate, parseDate } from '../lib/dates';
  import { store } from '../lib/data.svelte';
  import { STAGE_LABELS, levelFromXp, stageFromLevel, totalXp, xpByCategory } from '../lib/goals';
  import { focusFrom, saveDailyFocus, saveNorthStar, updateJourneyData } from '../lib/hub';
  import {
    DAILY_GOAL_XP,
    MAX_DAILY_GOALS,
    MOODS,
    byMonth,
    countWords,
    onThisDay,
    searchEntries,
    snippet,
    dailyGoalsFor,
    longDateNl,
    promptFor,
    realEntries,
    shortDateNl,
    withEntry,
    writingStreak,
    type JournalEntry,
    type Mood,
  } from '../lib/journal';
  import { go } from '../lib/router.svelte';
  import { clock } from '../lib/timers.svelte';

  // Journey → Dagboek, native. Zelfde data als de oude app (journey_state).

  let mode = $state<'write' | 'entries' | 'insights'>('write');

  const minute = $derived(Math.floor(clock.now / 60000));
  const today = $derived(isoDate(new Date(minute * 60000)));

  const rec = $derived(store.journey_state[0] ?? null);
  const data = $derived(rec?.data ?? {});
  const entries = $derived(realEntries(data));
  const focus = $derived(focusFrom(rec, today));

  // ---- schrijven (automatisch opslaan na 1 s stilte) ----
  const todayEntry = $derived(entries.find((e) => e.date === today));
  let title = $state('');
  let content = $state('');
  let mood = $state<Mood>('😊');
  let loadedFor = '';
  let saveState = $state<'' | 'busy' | 'saved'>('');
  let timer: ReturnType<typeof setTimeout> | undefined;

  // Vul het formulier één keer per dag uit de opgeslagen tekst (ook na een pull).
  $effect(() => {
    if (loadedFor === today) return;
    // Nog niet opgehaald: wachten, tenzij je al aan het typen bent (dan nooit overschrijven).
    if (!rec && !title && !content) return;
    loadedFor = today;
    if (title || content) return;
    title = todayEntry?.title ?? '';
    content = todayEntry?.content ?? '';
    mood = todayEntry?.mood ?? '😊';
  });

  function changed() {
    clearTimeout(timer);
    saveState = 'busy';
    timer = setTimeout(saveEntry, 1000);
  }

  async function saveEntry() {
    clearTimeout(timer);
    if (!title.trim() && !content.trim()) {
      saveState = '';
      return;
    }
    const date = today;
    await updateJourneyData((d) => withEntry(d, { date, title, content, mood }));
    saveState = 'saved';
  }

  function pickMood(m: Mood) {
    mood = m;
    changed();
  }

  onDestroy(() => {
    if (saveState === 'busy') void saveEntry();
  });

  // Het schrijfvak groeit mee met je tekst (geen klein vak met een eigen scrollbalk),
  // en met ⤢ schrijf je schermvullend, zoals in de oude journey-app.
  function autogrow(el: HTMLTextAreaElement, _text?: string) {
    const fit = () => {
      const y = window.scrollY;
      el.style.height = 'auto';
      el.style.height = el.scrollHeight + 2 + 'px';
      window.scrollTo(0, y);
    };
    fit();
    return { update: fit };
  }

  let full = $state(false);
  let fullArea = $state<HTMLTextAreaElement>();
  function openFull() {
    full = true;
    history.pushState({ journalFull: true }, '');
  }
  function closeFull() {
    if (!full) return;
    full = false;
    if (history.state?.journalFull) history.back();
    if (saveState === 'busy') void saveEntry();
  }
  $effect(() => {
    if (!full) return;
    document.body.style.overflow = 'hidden';
    fullArea?.focus();
    // Terugknop of terugveeg sluit het schermvullende vak in plaats van de pagina te verlaten.
    const onPop = () => (full = false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeFull();
    window.addEventListener('popstate', onPop);
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('keydown', onKey);
    };
  });

  // ---- groot doel en dagvraag ----
  let editingStar = $state(false);
  let starDraft = $state('');
  let focusDraft = $state('');

  async function saveStar() {
    await saveNorthStar(starDraft);
    editingStar = false;
  }
  async function answerFocus() {
    if (!focusDraft.trim()) return;
    await saveDailyFocus(today, focusDraft);
    focusDraft = '';
  }

  // ---- doelen van vandaag (vrije lijst, +10 XP per stuk) ----
  const dailyGoals = $derived(dailyGoalsFor(data, today));
  let goalDraft = $state('');

  async function addGoal() {
    const text = goalDraft.trim();
    if (!text || dailyGoals.length >= MAX_DAILY_GOALS) return;
    const date = today;
    await updateJourneyData((d) => ({
      ...d,
      dailyGoalsDate: date,
      dailyGoals: [...dailyGoalsFor(d, date), { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, text, done: false }],
    }));
    goalDraft = '';
  }

  async function toggleGoal(id: string) {
    const date = today;
    await updateJourneyData((d) => {
      const goals = dailyGoalsFor(d, date);
      const g = goals.find((x) => x.id === id);
      if (!g) return d;
      const done = !g.done;
      return {
        ...d,
        dailyGoalsDate: date,
        dailyGoals: goals.map((x) => (x.id === id ? { ...x, done } : x)),
        dailyGoalXp: Math.max(0, (d.dailyGoalXp ?? 0) + (done ? DAILY_GOAL_XP : -DAILY_GOAL_XP)),
      };
    });
  }

  async function removeGoal(id: string) {
    const date = today;
    await updateJourneyData((d) => {
      const goals = dailyGoalsFor(d, date);
      const g = goals.find((x) => x.id === id);
      return {
        ...d,
        dailyGoalsDate: date,
        dailyGoals: goals.filter((x) => x.id !== id),
        dailyGoalXp: Math.max(0, (d.dailyGoalXp ?? 0) - (g?.done ? DAILY_GOAL_XP : 0)),
      };
    });
  }

  // ---- terugkijken: maandbubbels, zoeken, op deze dag ----
  let openEntry = $state<string | null>(null);
  let query = $state('');
  const months = $derived(byMonth(entries));
  const found = $derived(searchEntries(entries, query));
  const memories = $derived(onThisDay(entries, today));
  // De nieuwste maand staat open; tikken klapt een maand open of dicht.
  let toggled = $state<Record<string, boolean>>({});
  const monthOpen = (key: string) => (key === months[0]?.key) !== !!toggled[key];
  const toggleMonth = (key: string) => (toggled = { ...toggled, [key]: !toggled[key] });
  const headline = (e: JournalEntry) => e.title.trim() || e.content.trim().split('\n')[0].slice(0, 60) || 'Zonder titel';
  const achievedOn = (date: string) => ({
    dailies: store.items.filter((i) => i.type === 'dagelijks' && i.last_completed_date === date),
    milestones: store.items.filter((i) => i.type !== 'dagelijks' && i.completed && i.completed_at.slice(0, 10) === date),
  });

  // ---- inzichten ----
  const xp = $derived(totalXp(store.items, focus?.legacyXp ?? 0));
  const lvl = $derived(levelFromXp(xp));
  const stage = $derived(stageFromLevel(lvl.level));
  const streak = $derived(writingStreak(entries, today));
  const totalWords = $derived(entries.reduce((s, e) => s + (e.wordCount || 0), 0));
  const moodCounts = $derived(MOODS.map((m) => ({ ...m, count: entries.filter((e) => e.mood === m.emoji).length })));
  const maxMood = $derived(Math.max(1, ...moodCounts.map((m) => m.count)));
  const last14 = $derived(
    Array.from({ length: 14 }, (_, i) => {
      const d = isoDate(addDays(parseDate(today), i - 13));
      return { date: d, entry: entries.find((e) => e.date === d), day: parseDate(d).toLocaleDateString('nl-NL', { weekday: 'narrow' }) };
    }),
  );
  const catXp = $derived(xpByCategory(store.items));
  const catRows = $derived(
    store.categories.map((c) => ({ ...c, xp: catXp[c.id] ?? 0 })).filter((c) => c.xp > 0).sort((a, b) => b.xp - a.xp),
  );
  const maxCat = $derived(Math.max(1, ...catRows.map((c) => c.xp)));
</script>

{#snippet entryRow(e: JournalEntry, q: string)}
  {@const open = openEntry === e.id}
  <button class="entry-head" onclick={() => (openEntry = open ? null : e.id)} aria-expanded={open}>
    <span class="emoji">{e.mood}</span>
    <span class="grow">
      <span class="small muted">{shortDateNl(e.date)}{e.date.slice(0, 4) !== today.slice(0, 4) ? ' ' + e.date.slice(0, 4) : ''}</span>
      <span class="e-title">{headline(e)}</span>
      {#if q && !open}
        {@const sn = snippet(e.content, q)}
        <span class="small muted sn">{sn.before}<mark>{sn.hit}</mark>{sn.after}</span>
      {/if}
    </span>
    <span class="small muted num">{e.wordCount} w</span>
  </button>
  {#if open}
    <p class="e-content">{e.content}</p>
    {@const a = achievedOn(e.date)}
    {#if a.dailies.length || a.milestones.length}
      <div class="achieved small muted">
        {#each a.milestones as m (m.id)}<span class="chip accent">🏆 {m.text}</span>{/each}
        {#each a.dailies as d (d.id)}<span class="chip">✓ {d.text}</span>{/each}
      </div>
    {/if}
  {/if}
{/snippet}

<div class="page">
  <JourneyNav />

  <div class="segmented">
    <button class:on={mode === 'write'} onclick={() => (mode = 'write')}>Schrijven</button>
    <button class:on={mode === 'entries'} onclick={() => (mode = 'entries')}>Terugkijken</button>
    <button class:on={mode === 'insights'} onclick={() => (mode = 'insights')}>Inzichten</button>
  </div>

  {#if mode === 'write'}
    <NamazStrip />

    <section class="card stack north">
      {#if editingStar || !focus?.northStar}
        <label class="small muted" for="star">Waar doe je het allemaal voor?</label>
        <div class="row-input">
          <input id="star" class="field" bind:value={starDraft} placeholder="Bijv. huis, M3, weg bij AH" onkeydown={(e) => e.key === 'Enter' && saveStar()} />
          <button class="btn primary fit" onclick={saveStar} disabled={!starDraft.trim()}>Opslaan</button>
        </div>
      {:else}
        <button class="star" onclick={() => { starDraft = focus?.northStar ?? ''; editingStar = true; }}>🎯 {focus.northStar}</button>
      {/if}
      {#if focus?.today}
        <span class="small muted">Vandaag doe je: <b class="text">{focus.today.text}</b></span>
      {:else}
        <label class="ask" for="fq">Wat doe je vandaag voor je doel?</label>
        <div class="row-input">
          <input id="fq" class="field" bind:value={focusDraft} placeholder="Eén concreet ding…" onkeydown={(e) => e.key === 'Enter' && answerFocus()} />
          <button class="btn primary fit" onclick={answerFocus} disabled={!focusDraft.trim()}>Vastleggen</button>
        </div>
      {/if}
    </section>

    <WeekReviewCard {today} />

    <section class="card stack">
      <div class="spread">
        <span class="eyebrow">{longDateNl(today)}</span>
        <button class="expand small" onclick={openFull} aria-label="Schermvullend schrijven">⤢ Groot</button>
      </div>
      <div class="moods">
        {#each MOODS as m (m.emoji)}
          <button class="mood" class:on={mood === m.emoji} onclick={() => pickMood(m.emoji)} title={m.label}>
            <span class="emoji">{m.emoji}</span><span class="small">{m.label}</span>
          </button>
        {/each}
      </div>
      <input class="field title" bind:value={title} oninput={changed} placeholder="Titel (optioneel)" />
      <textarea class="field writing" bind:value={content} oninput={changed} placeholder={promptFor(today)} rows="10" use:autogrow={content}></textarea>
      <span class="small muted num status">{countWords(content)} woorden{saveState === 'busy' ? ' · opslaan…' : saveState === 'saved' ? ' · opgeslagen ✓' : ''}</span>
    </section>

    {#if full}
      <div class="writer" role="dialog" aria-modal="true" aria-label="Dagboek schrijven">
        <div class="w-top">
          <span class="small muted num">{mood} {countWords(content)} woorden{saveState === 'busy' ? ' · opslaan…' : saveState === 'saved' ? ' · opgeslagen ✓' : ''}</span>
          <button class="btn primary w-done" onclick={closeFull}>Klaar</button>
        </div>
        <input class="w-title" bind:value={title} oninput={changed} placeholder={longDateNl(today)} />
        <textarea class="w-text ruled" bind:this={fullArea} bind:value={content} oninput={changed} placeholder={promptFor(today)}></textarea>
      </div>
    {/if}

    <section class="card stack">
      <div class="spread">
        <span class="eyebrow">Doelen van vandaag</span>
        <span class="small muted">+{DAILY_GOAL_XP} XP per stuk · max {MAX_DAILY_GOALS}</span>
      </div>
      {#each dailyGoals as g (g.id)}
        <div class="dgoal" class:done={g.done}>
          <button class="check" onclick={() => toggleGoal(g.id)} aria-label={g.text}>{g.done ? '✓' : ''}</button>
          <span class="text">{g.text}</span>
          <button class="x" onclick={() => removeGoal(g.id)} aria-label="Verwijderen">×</button>
        </div>
      {/each}
      {#if dailyGoals.length < MAX_DAILY_GOALS}
        <div class="row-input">
          <input class="field" bind:value={goalDraft} placeholder="Wat wil je vandaag af hebben?" onkeydown={(e) => e.key === 'Enter' && addGoal()} />
          <button class="btn fit" onclick={addGoal} disabled={!goalDraft.trim()}>+</button>
        </div>
      {/if}
    </section>
  {:else if mode === 'entries'}
    <input class="field search" type="search" bind:value={query} placeholder="🔍 Zoek in je dagboek" aria-label="Zoek in je dagboek" />

    {#if query.trim()}
      <span class="small muted">{found.length} {found.length === 1 ? 'stukje' : 'stukjes'} gevonden</span>
      {#each found as e (e.id)}
        <section class="card stack">{@render entryRow(e, query)}</section>
      {/each}
    {:else}
      {#if memories.length}
        <section class="card stack mem">
          <span class="eyebrow">Op deze dag</span>
          {#each memories as m (m.label)}
            <div class="stack">
              <span class="small accent-text">{m.label}</span>
              {@render entryRow(m.entry, '')}
            </div>
          {/each}
        </section>
      {/if}

      {#each months as g (g.key)}
        {@const open = monthOpen(g.key)}
        <section class="card month" class:open>
          <button class="m-head" onclick={() => toggleMonth(g.key)} aria-expanded={open}>
            <span class="grow">
              <span class="m-title">{g.label}</span>
              <span class="small muted num">{g.entries.length} {g.entries.length === 1 ? 'stukje' : 'stukjes'} · {g.words.toLocaleString('nl-NL')} woorden</span>
            </span>
            <span class="m-moods" aria-hidden="true">{g.entries.slice(0, 8).map((e) => e.mood).join('')}</span>
            <span class="chev" aria-hidden="true">›</span>
          </button>
          {#if open}
            <div class="m-list">
              {#each g.entries as e (e.id)}
                <div class="m-item">{@render entryRow(e, '')}</div>
              {/each}
            </div>
          {/if}
        </section>
      {:else}
        <div class="card empty">Nog niks geschreven. Begin bij Schrijven.</div>
      {/each}
    {/if}
  {:else}
    <button class="card stack tile month-link" onclick={() => go('month')}>
      <span class="eyebrow">📅 Maandrapport</span>
      <span class="small muted">Deze maand naast vorige maand: wat ging beter, wat slechter, en één werkpunt.</span>
    </button>

    <InsightsCard {today} />

    <section class="card hero">
      <Character {stage} size={88} />
      <div class="stack grow">
        <span class="eyebrow">{STAGE_LABELS[stage]}</span>
        <span class="big num">Level {lvl.level}</span>
        <span class="small muted num">{xp.toLocaleString('nl-NL')} XP · {streak} {streak === 1 ? 'dag' : 'dagen'} op rij geschreven</span>
      </div>
    </section>

    <div class="stats">
      <div class="card stat"><span class="big num">{entries.length}</span><span class="eyebrow">Stukjes</span></div>
      <div class="card stat"><span class="big num">{streak}</span><span class="eyebrow">Reeks</span></div>
      <div class="card stat"><span class="big num">{totalWords.toLocaleString('nl-NL')}</span><span class="eyebrow">Woorden</span></div>
      <div class="card stat">
        <span class="big num">{entries.length ? Math.round(totalWords / entries.length) : 0}</span><span class="eyebrow">Gem. woorden</span>
      </div>
    </div>

    <section class="card stack">
      <span class="eyebrow">Laatste 14 dagen</span>
      <div class="days">
        {#each last14 as d (d.date)}
          <div class="day" class:has={!!d.entry} title={shortDateNl(d.date)}>
            <span class="d-mood">{d.entry?.mood ?? '·'}</span>
            <span class="d-name">{d.day}</span>
          </div>
        {/each}
      </div>
    </section>

    <section class="card stack">
      <span class="eyebrow">Stemming</span>
      {#each moodCounts as m (m.emoji)}
        <div class="hrow">
          <span class="h-label">{m.emoji} {m.label}</span>
          <div class="bar grow"><span style:width={(m.count / maxMood) * 100 + '%'}></span></div>
          <span class="small muted num">{m.count}</span>
        </div>
      {/each}
    </section>

    {#if catRows.length}
      <section class="card stack">
        <span class="eyebrow">XP per categorie</span>
        {#each catRows as c (c.id)}
          <div class="hrow">
            <span class="h-label">{c.icon} {c.name}</span>
            <div class="bar grow"><span style:width={(c.xp / maxCat) * 100 + '%'}></span></div>
            <span class="small muted num">{c.xp.toLocaleString('nl-NL')}</span>
          </div>
        {/each}
      </section>
    {/if}
  {/if}
</div>

<style>
  .segmented button {
    font-size: 15px;
  }
  .north {
    border: 1px solid color-mix(in srgb, var(--accent) 35%, transparent);
  }
  .star {
    text-align: left;
    font-size: 20px;
    font-weight: 800;
  }
  .ask {
    font-weight: 700;
    color: var(--accent);
  }
  .text {
    color: var(--text);
  }
  .row-input {
    display: flex;
    gap: 8px;
  }
  .fit {
    width: auto;
    flex: none;
    min-height: 50px;
  }
  .moods {
    display: grid;
    grid-template-columns: repeat(6, 1fr);
    gap: 4px;
  }
  .mood {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 6px 0;
    border-radius: 12px;
    color: var(--muted);
  }
  .mood .small {
    font-size: 11px;
  }
  .mood.on {
    background: var(--surface-2);
    color: var(--text);
    outline: 1.5px solid var(--accent);
  }
  .emoji {
    font-size: 22px;
  }
  .title {
    font-weight: 700;
  }
  .writing {
    min-height: 45vh;
    line-height: 1.55;
    resize: none;
    overflow: hidden;
  }
  .expand {
    color: var(--accent);
    font-weight: 700;
    padding: 4px 2px;
  }
  .status {
    text-align: right;
  }
  .writer {
    position: fixed;
    inset: 0;
    z-index: 50;
    background: var(--bg);
    display: flex;
    flex-direction: column;
    padding: calc(env(safe-area-inset-top) + 12px) 20px calc(env(safe-area-inset-bottom) + 12px);
  }
  .w-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  .w-done {
    width: auto;
    min-height: 40px;
    padding: 0 20px;
  }
  .w-title {
    margin: 18px 0 12px;
    background: transparent;
    border: none;
    outline: none;
    color: var(--text);
    font: inherit;
    font-size: 26px;
    font-weight: 800;
    letter-spacing: -0.02em;
  }
  .w-title::placeholder,
  .w-text::placeholder {
    color: var(--muted);
    opacity: 0.5;
  }
  .w-text {
    flex: 1;
    width: 100%;
    background-color: transparent;
    border: none;
    outline: none;
    resize: none;
    color: var(--text);
    font: inherit;
    font-size: 17px;
    line-height: 28px;
  }
  .ruled {
    background-image: repeating-linear-gradient(transparent, transparent 27px, var(--line) 27px, var(--line) 28px);
    background-attachment: local;
  }
  .dgoal {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 44px;
  }
  .dgoal .text {
    flex: 1;
  }
  .dgoal.done .text {
    color: var(--muted);
    text-decoration: line-through;
  }
  .check {
    width: 24px;
    height: 24px;
    border-radius: 7px;
    border: 2px solid var(--line);
    flex: none;
    font-weight: 800;
    color: var(--accent-ink);
  }
  .dgoal.done .check {
    background: var(--accent);
    border-color: var(--accent);
  }
  .x {
    color: var(--muted);
    font-size: 18px;
    padding: 0 4px;
  }
  .entry-head {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    text-align: left;
  }
  .grow {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .e-title {
    font-weight: 700;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .month-link {
    text-align: left;
    width: 100%;
  }
  .search {
    width: 100%;
  }
  .mem {
    border: 1px solid color-mix(in srgb, var(--accent) 35%, transparent);
  }
  .accent-text {
    color: var(--accent);
    font-weight: 700;
  }
  .month {
    padding: 0;
    overflow: hidden;
  }
  .m-head {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    padding: 16px;
    text-align: left;
  }
  .m-title {
    font-size: 18px;
    font-weight: 800;
    text-transform: capitalize;
  }
  .m-moods {
    font-size: 14px;
    letter-spacing: -2px;
    max-width: 40%;
    overflow: hidden;
    white-space: nowrap;
  }
  .chev {
    color: var(--muted);
    font-size: 22px;
    transition: transform 0.15s;
  }
  .month.open .chev {
    transform: rotate(90deg);
  }
  .m-list {
    border-top: 1px solid var(--line);
  }
  .m-item {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px 16px;
  }
  .m-item + .m-item {
    border-top: 1px solid var(--line);
  }
  .sn {
    display: block;
    margin-top: 2px;
  }
  mark {
    background: color-mix(in srgb, var(--accent) 35%, transparent);
    color: var(--text);
    border-radius: 3px;
  }
  .e-content {
    margin: 0;
    white-space: pre-wrap;
    line-height: 1.55;
  }
  .achieved {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .hero {
    display: flex;
    gap: 16px;
    align-items: center;
  }
  .big {
    font-size: 26px;
    font-weight: 800;
    color: var(--accent);
  }
  .stats {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }
  .stat {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .days {
    display: grid;
    grid-template-columns: repeat(14, 1fr);
    gap: 2px;
  }
  .day {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    color: var(--muted);
  }
  .d-mood {
    font-size: 16px;
  }
  .d-name {
    font-size: 11px;
  }
  .hrow {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .h-label {
    width: 42%;
    flex: none;
    font-size: 15px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .bar {
    height: 8px;
    border-radius: 4px;
    background: var(--surface-2);
    overflow: hidden;
  }
  .bar span {
    display: block;
    height: 100%;
    background: var(--accent);
  }
</style>
