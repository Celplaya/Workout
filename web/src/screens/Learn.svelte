<script lang="ts">
  import { markStale } from '../components/Embed.svelte';
  import QuranReader from '../components/QuranReader.svelte';
  import { addDays, isoDate, longDate, parseDate } from '../lib/dates';
  import { save, store } from '../lib/data.svelte';
  import { tickGoalByName } from '../lib/hub';
  import { stableId } from '../lib/id';
  import {
    getGoal,
    getLang,
    learnStreak,
    lessonFor,
    loadLearn,
    quizFor,
    quizLang,
    setLang,
    verseRef,
    type LearnData,
    type LearnLang,
  } from '../lib/learn';
  import { userId } from '../lib/pb';
  import { clock } from '../lib/timers.svelte';
  import { showToast } from '../lib/toast.svelte';
  import type { LearnLog } from '../lib/types';

  const minute = $derived(Math.floor(clock.now / 60000));
  const now = $derived(new Date(minute * 60000));
  const date = $derived(isoDate(now));
  const yesterday = $derived(isoDate(addDays(now, -1)));

  let lang = $state<LearnLang>(getLang());
  let tab = $state<'today' | 'quran'>(location.hash.includes('quran') ? 'quran' : 'today');
  function pickLang(l: LearnLang) {
    lang = l;
    setLang(l);
  }

  let data = $state<LearnData | null>(null);
  let loadError = $state(false);
  loadLearn()
    .then((d) => (data = d))
    .catch(() => (loadError = true));

  const lesson = $derived(data ? lessonFor(date, data) : null);
  const logFor = (d: string) => store.learn_log.find((l) => l.date === d);
  const todayLog = $derived(logFor(date));
  const read = $derived(!!todayLog?.read_at);

  const streak = $derived(
    learnStreak(
      new Set(store.learn_log.filter((l) => l.read_at > 0).map((l) => l.date)),
      date,
      (d) => isoDate(addDays(parseDate(d), -1)),
    ),
  );

  // ---- herhaalvraag over gisteren ----
  const prevLog = $derived(logFor(yesterday));
  const prevLesson = $derived(data ? lessonFor(yesterday, data) : null);
  let answered = $state<string | null>(null);
  // Alleen als je gisteren de les ook echt gelezen hebt; na je antwoord blijft
  // de vraag (met de uitslag) staan tot je het scherm verlaat.
  const quiz = $derived(
    data && prevLesson && prevLog?.read_at && (!prevLog.quiz_date || answered)
      ? quizFor(prevLesson.verse, data.verses, quizLang(lang, yesterday), yesterday)
      : null,
  );

  async function answer(opt: string) {
    if (!quiz || !prevLog || answered) return;
    answered = opt;
    await save('learn_log', { ...prevLog, quiz_date: date, quiz_ok: opt === quiz.answer });
  }

  // ---- gelezen ----
  let marking = false;
  async function markRead() {
    if (!lesson || read || marking) return;
    marking = true;
    const rec: LearnLog = todayLog ?? {
      id: stableId('learn', userId(), date),
      user: userId(),
      date,
      verse: lesson.verse.id,
      hadith: lesson.hadith.id,
      read_at: 0,
      quiz_date: '',
      quiz_ok: false,
    };
    await save('learn_log', { ...rec, read_at: Date.now() });
    marking = false;
    const goal = getGoal();
    try {
      const r = await tickGoalByName(goal);
      if (r === 'ticked') {
        markStale('journey');
        showToast(`"${goal}" afgevinkt in Journey`);
      } else if (r === 'missing') {
        showToast(`Tip: maak in Journey een dagelijks doel "${goal}" voor XP`, '', 5000);
      }
    } catch {
      showToast('Gelezen opgeslagen; Journey afvinken lukt zodra je online bent', '', 4000);
    }
  }

  const multi = $derived(!!lesson && lesson.verse.to > lesson.verse.from);
  const showNl = $derived(lang !== 'tr');
  const showTr = $derived(lang !== 'nl');
</script>

<div class="page">
  <div class="header">
    <span class="eyebrow">{longDate(now)}</span>
    {#if streak > 0}<span class="chip accent num">🔥 {streak} {streak === 1 ? 'dag' : 'dagen'}</span>{/if}
  </div>
  <h1>Leren</h1>

  <div class="segmented tabs">
    <button class:on={tab === 'today'} onclick={() => (tab = 'today')}>Les van vandaag</button>
    <button class:on={tab === 'quran'} onclick={() => (tab = 'quran')}>Koran lezen</button>
  </div>

  <div class="segmented">
    <button class:on={lang === 'nl'} onclick={() => pickLang('nl')}>Nederlands</button>
    <button class:on={lang === 'tr'} onclick={() => pickLang('tr')}>Türkçe</button>
    <button class:on={lang === 'both'} onclick={() => pickLang('both')}>Beide</button>
  </div>

  {#if tab === 'quran'}
    <QuranReader {lang} />
  {:else if loadError}
    <div class="card empty">De lessen konden niet laden. Probeer het opnieuw met verbinding.</div>
  {:else if !lesson || !data}
    <div class="card empty">…</div>
  {:else}
    {#if quiz && prevLesson}
      <section class="card stack quiz">
        <span class="eyebrow">{quiz.lang === 'tr' ? 'Hatırlıyor musun?' : 'Weet je het nog?'} · {verseRef(prevLesson.verse)}</span>
        <p class="verse-text">{quiz.before}<span class="gap">{answered ? quiz.answer : '_____'}</span>{quiz.after}</p>
        <div class="options">
          {#each quiz.options as o (o)}
            <button
              class="btn"
              class:right={answered && o === quiz.answer}
              class:wrong={answered === o && o !== quiz.answer}
              disabled={!!answered && o !== answered && o !== quiz.answer}
              onclick={() => answer(o)}>{o}</button
            >
          {/each}
        </div>
        {#if answered}
          <p class="small {answered === quiz.answer ? 'up' : 'muted'}">
            {answered === quiz.answer ? 'Goed onthouden!' : `Het was "${quiz.answer}". Morgen weer een kans.`}
          </p>
        {/if}
      </section>
    {/if}

    <section class="card stack">
      <span class="eyebrow">Vers van de dag · {verseRef(lesson.verse)}</span>
      {#if lesson.verse.basmala}
        <p class="arabic basmala" dir="rtl" lang="ar">{data.verses.find((v) => v.id === '1:1-7')?.ar[0]}</p>
      {/if}
      <p class="arabic" dir="rtl" lang="ar">
        {#each lesson.verse.ar as a, i (i)}{a} <span class="ayah">﴿{lesson.verse.from + i}﴾</span> {/each}
      </p>
      {#if showNl}
        <p class="verse-text" lang="nl">
          {#each lesson.verse.nl as t, i (i)}{#if multi}<sup>{lesson.verse.from + i}</sup>{/if}{t}{' '}{/each}
        </p>
      {/if}
      {#if showTr}
        <p class="verse-text" lang="tr" class:second={showNl}>
          {#each lesson.verse.tr as t, i (i)}{#if multi}<sup>{lesson.verse.from + i}</sup>{/if}{t}{' '}{/each}
        </p>
      {/if}
      <span class="source">
        {showNl ? 'NL: ' + data.sources.nl : ''}{showNl && showTr ? ' · ' : ''}{showTr ? 'TR: ' + data.sources.tr : ''}
      </span>
    </section>

    <section class="card stack">
      <span class="eyebrow">Hadith van de dag · {lesson.hadith.book} {lesson.hadith.number}</span>
      {#if showTr}
        <p class="hadith" lang="tr">{lesson.hadith.tr}</p>
      {/if}
      {#if lang !== 'tr'}
        <p class="hadith" lang="en" class:second={showTr}>{lesson.hadith.en}</p>
      {/if}
      {#if lesson.hadith.grades.length}<span class="source">Graad: {lesson.hadith.grades.join(', ')}</span>{/if}
      <span class="source">
        {showTr ? 'TR: ' + data.sources.hadith_tr + ' · ' : ''}EN: {data.sources.hadith_en}{lang === 'nl'
          ? ' · Geen Nederlandse vertaling beschikbaar in deze bron.'
          : ''}
      </span>
    </section>

    <button class="btn big" class:primary={!read} disabled={read} onclick={markRead}>
      {read ? 'Gelezen ✓' : 'Gelezen'}
    </button>
    <p class="small muted note">
      De teksten komen ongewijzigd uit de genoemde vertalingen. Een vertaling is geen uitleg (tafsir): bij vragen over
      betekenis of regels kun je beter een imam of een erkende tafsir raadplegen.
    </p>
  {/if}
</div>

<style>
  .arabic {
    margin: 4px 0;
    font-size: 26px;
    line-height: 1.9;
    font-family: 'Geeza Pro', 'Noto Naskh Arabic', 'Amiri', serif;
  }
  .basmala {
    text-align: center;
    color: var(--muted);
    font-size: 22px;
    margin: 0;
  }
  .tabs button {
    font-size: 15px;
  }
  .ayah {
    font-size: 18px;
    color: var(--muted);
  }
  .verse-text,
  .hadith {
    margin: 0;
    font-size: 18px;
    line-height: 1.5;
  }
  .hadith {
    font-size: 16px;
  }
  .second {
    padding-top: 10px;
    border-top: 1px solid var(--line);
    color: color-mix(in srgb, var(--text) 85%, var(--muted));
  }
  sup {
    font-size: 11px;
    color: var(--muted);
    margin-right: 3px;
  }
  .source {
    font-size: 12px;
    color: var(--muted);
  }
  .gap {
    color: var(--accent);
    font-weight: 700;
  }
  .options {
    display: grid;
    gap: 8px;
  }
  .options .btn {
    min-height: 48px;
  }
  .options .right {
    background: var(--accent);
    color: var(--accent-ink);
    opacity: 1;
  }
  .options .wrong {
    color: var(--down);
    opacity: 1;
  }
  .note {
    margin: 0;
  }
</style>
