<script lang="ts">
  import { save, store } from '../lib/data.svelte';
  import { newId } from '../lib/id';
  import { userId } from '../lib/pb';
  import { clock } from '../lib/timers.svelte';
  import {
    TEACHER_LEVELS,
    TEACHER_MIN,
    catCounts,
    categoryQueue,
    checkTyped,
    dueIds,
    germanToday,
    grade,
    loadWords,
    newIds,
    normalize,
    preview,
    teacherHome,
    teacherLevel,
    teacherLine,
    teacherOn,
    todayStr,
    wordOfDay,
    type Check,
    type Lang,
    type Level,
    type WordsData,
    type WordsState,
  } from '../lib/words';

  // Woorden, native (was Wortschatz). Zelfde woordenlijsten en voortgang.

  let data = $state<WordsData | null>(null);
  let loadError = $state(false);
  loadWords()
    .then((d) => (data = d))
    .catch(() => (loadError = true));

  const minute = $derived(Math.floor(clock.now / 60000));
  const now = $derived(new Date(minute * 60000));

  const rec = $derived(store.words_state[0] ?? null);
  const S = $derived(normalize(rec?.data));
  const lang = $derived(data?.LANGS[S.lang]);
  const W = $derived(data?.DECKS[S.lang] ?? []);
  const cards = $derived(S.decks[S.lang]?.cards ?? {});

  async function commit(next: WordsState) {
    await save('words_state', rec ? { ...rec, data: next } : { id: newId(), owner: userId(), data: next });
  }

  const setLang = (l: Lang) => commit({ ...S, lang: l });
  const setLvl = (l: Level) => commit({ ...S, lvl: l });
  const toggleType = () => commit({ ...S, typeMode: !S.typeMode });
  function cycleTeacher() {
    const i = TEACHER_LEVELS.indexOf(teacherLevel(S));
    void commit({ ...S, teacher: TEACHER_LEVELS[(i + 1) % TEACHER_LEVELS.length] });
  }

  const due = $derived(dueIds(W, cards, S.lvl, minute * 60000).length);
  const fresh = $derived(data ? newIds(W, cards, S.lvl, data.NEW_PER_SESSION).length : 0);
  const doneToday = $derived(S.log[todayStr(now)]?.[S.lang] ?? 0);
  const german = $derived(germanToday(S, now));
  const tHome = $derived(teacherHome(S, now));
  const wotd = $derived(W.length ? W[wordOfDay(W, todayStr(now))] : null);
  const catKeys = $derived(lang ? Object.keys(lang.cats).filter((k) => W.some((w) => w[0] === k)) : []);

  function speak(text: string) {
    if (!lang || !('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(text.replace(/…/g, ''));
    u.lang = lang.speechLang;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  }

  // ---- sessie ----
  let view = $state<'home' | 'sess' | 'done'>('home');
  let queue = $state<number[]>([]);
  let total = $state(0);
  let done = $state(0);
  let flipped = $state(false);
  let typed = $state('');
  let result = $state<{ k: Check; t: string } | null>(null);
  let line = $state<[string, string] | null>(null);
  let combo = $state(0);
  let best = $state(0);
  let started = 0;
  let sessCat = $state<string | null>(null);

  function start(cat: string | null = null) {
    if (!data) return;
    const q = cat ? categoryQueue(W, cards, cat, data.NEW_PER_SESSION, Date.now()) : [...dueIds(W, cards, S.lvl), ...newIds(W, cards, S.lvl, data.NEW_PER_SESSION)];
    if (!q.length) return;
    queue = q;
    total = q.length;
    done = 0;
    combo = best = 0;
    started = Date.now();
    sessCat = cat;
    resetCard();
    view = 'sess';
    window.scrollTo(0, 0);
  }

  function resetCard() {
    flipped = false;
    typed = '';
    result = null;
  }

  const cur = $derived(queue.length ? W[queue[0]] : null);
  const curCard = $derived(queue.length ? (cards[queue[0]] ?? { iv: 0, ease: 2.5, reps: 0, due: 0 }) : null);

  function check() {
    if (!cur || !data) return;
    const k = checkTyped(typed, cur, data.ART);
    result = { k, t: typed.trim() };
    line = k === 'perfect' ? null : teacherLine(S, k === 'close' ? 'close' : 'wrong', typed, cur, data.ART);
    flipped = true;
  }

  function dontKnow() {
    result = { k: 'wrong', t: '' };
    line = teacherLine(S, 'wrong', '', null, data!.ART);
    flipped = true;
  }

  async function answer(g: 0 | 1 | 2 | 3) {
    const i = queue[0];
    if (g === 0) {
      combo = 0;
      if (!result) line = teacherLine(S, 'wrong', '', null, data!.ART);
    } else {
      combo++;
      best = Math.max(best, combo);
      line = null;
    }
    await commit(grade(S, i, g));
    queue = g === 0 ? [...queue.slice(1), i] : queue.slice(1);
    if (g !== 0) done++;
    resetCard();
    if (!queue.length) view = 'done';
  }

  const ART_CLASS: Record<string, string> = { r: 'der', e: 'die', s: 'das', d: 'der', h: 'das' };
  const minutes = $derived(Math.max(1, Math.round((Date.now() - started) / 60000)));
</script>

<div class="page">
  {#if loadError}
    <div class="card empty">De woordenlijsten konden niet laden. Probeer het opnieuw met verbinding.</div>
  {:else if !data || !lang}
    <div class="card empty">…</div>
  {:else if view === 'home'}
    <div class="header">
      <h1>Woorden</h1>
      <span class="chip accent">🔥 {S.streak} {S.streak === 1 ? 'dag' : 'dagen'}</span>
    </div>

    <div class="segmented">
      {#each data.LANG_ORDER as l (l)}
        <button class:on={S.lang === l} onclick={() => setLang(l)}>{data.LANGS[l].flag} {data.LANGS[l].name}</button>
      {/each}
    </div>

    {#if teacherOn(S) && tHome}
      <section class="card teacher">
        <span class="face">👨‍🏫</span>
        <div class="stack grow">
          <b>{tHome[0]}</b><span class="small muted">{tHome[1]}</span>
          <div class="bar"><span style:width={Math.min(100, (german / TEACHER_MIN) * 100) + '%'}></span></div>
          <span class="small muted num">{Math.min(german, TEACHER_MIN)}/{TEACHER_MIN} minimum vandaag</span>
        </div>
      </section>
    {/if}

    {#if wotd}
      <section class="card stack">
        <span class="eyebrow">Woord van de dag</span>
        <div class="spread">
          <span class="wotd"><span class="art {ART_CLASS[wotd[2]] ?? ''}">{data.ART[wotd[2]]?.[0] ?? ''}</span> {wotd[3]}</span>
          <button class="speak" onclick={() => speak(wotd[3])} aria-label="Uitspreken">🔊</button>
        </div>
        <span class="small muted">{wotd[4]} · {lang.cats[wotd[0]]}</span>
      </section>
    {/if}

    <section class="card stack">
      <div class="nums">
        <div><span class="n num">{due}</span><span class="eyebrow">Herhalen</span></div>
        <div><span class="n num">{fresh}</span><span class="eyebrow">Nieuw</span></div>
        <div><span class="n num">{doneToday}</span><span class="eyebrow">Vandaag</span></div>
      </div>
      <div class="segmented lvls">
        {#each ['Alles', 'A1', 'A2', 'B1'] as l (l)}
          <button class:on={S.lvl === l} onclick={() => setLvl(l as Level)}>{l}</button>
        {/each}
      </div>
      <button class="btn primary big" onclick={() => start()} disabled={!due && !fresh}>
        {due || fresh ? `Start sessie (${due + fresh} kaarten)` : 'Alles gedaan voor nu'}
      </button>
      <div class="opts">
        <button class="chip" onclick={toggleType}>Antwoord typen: {S.typeMode ? 'aan' : 'uit'}</button>
        {#if S.lang === 'de'}<button class="chip" onclick={cycleTeacher}>👨‍🏫 Herr Brandt: {teacherLevel(S)}</button>{/if}
      </div>
    </section>

    <div class="stack">
      <span class="eyebrow">Categorieën</span>
      <div class="list">
        {#each catKeys as k (k)}
          {@const c = catCounts(W, cards, k, minute * 60000)}
          <button class="row cat" onclick={() => start(k)} disabled={!c.dueC && !c.newC}>
            <span class="c-icon">{lang.catIcon[k] ?? '📘'}</span>
            <span class="c-main">
              <span class="c-name">{lang.cats[k]}</span>
              <span class="bar"><span style:width={(c.seenC / c.total) * 100 + '%'}></span></span>
            </span>
            <span class="c-meta small muted num">
              {c.seenC}/{c.total}{c.dueC ? ` · ${c.dueC} herh.` : ''}{c.mastered === c.total ? ' · ⭐' : ''}
            </span>
          </button>
        {/each}
      </div>
    </div>
  {:else if view === 'sess' && cur && curCard}
    <div class="sess-top">
      <span class="small muted num">{sessCat ? lang.cats[sessCat] + ' · ' : ''}{done} / {total}</span>
      <div class="bar grow"><span style:width={(done / total) * 100 + '%'}></span></div>
      <button class="small muted" onclick={() => (view = 'home')}>stoppen</button>
    </div>

    {#if line && !flipped}
      <div class="card teacher small-t"><span class="face">👨‍🏫</span><div class="stack"><b>{line[0]}</b><span class="small muted">{line[1]}</span></div></div>
    {/if}

    <section class="card flash" class:flipped>
      {#if combo >= 2}<span class="combo">🔥 {combo} op rij</span>{/if}
      <span class="small muted">{lang.cats[cur[0]]} · {cur[1]}{curCard.reps === 0 ? ' · nieuw' : ''}</span>
      <p class="prompt" class:small-p={flipped}>{cur[4]}</p>
      {#if flipped}
        <div class="answer">
          {#if data.ART[cur[2]]}<span class="art {ART_CLASS[cur[2]] ?? ''}">{data.ART[cur[2]][0]}</span>{/if}
          <span>{cur[3]}</span>
          <button class="speak" onclick={() => speak(cur[3])} aria-label="Uitspreken">🔊</button>
        </div>
        {#if cur[5]}<p class="note small">💡 {cur[5]}</p>{/if}
        {#if result}
          <p class="small fb {result.k}">
            {result.k === 'perfect' ? 'Perfect — ook de spelling klopt' : result.k === 'close' ? 'Bijna goed — let op spelling of hoofdletters.' : 'Nog niet.'}
            {#if result.t && result.k !== 'perfect'}<br />Jij typte: “{result.t}”{/if}
          </p>
        {/if}
        {#if line}<div class="teacher-inline small"><b>👨‍🏫 {line[0]}</b><br /><span class="muted">{line[1]}</span></div>{/if}
      {:else if !S.typeMode}
        <span class="small muted">Zeg het antwoord hardop, tik dan om te checken</span>
      {/if}
    </section>

    {#if flipped}
      <div class="grades">
        <button class="grade g0" onclick={() => answer(0)}>Opnieuw<small>{preview(curCard, 0)}</small></button>
        <button class="grade g1" onclick={() => answer(1)}>Moeilijk<small>{preview(curCard, 1)}</small></button>
        <button class="grade g2" onclick={() => answer(2)}>Goed<small>{preview(curCard, 2)}</small></button>
        <button class="grade g3" onclick={() => answer(3)}>Makkelijk<small>{preview(curCard, 3)}</small></button>
      </div>
    {:else if S.typeMode}
      <input
        class="field"
        bind:value={typed}
        placeholder={lang.type === 'grammatica' ? 'Typ het antwoord' : `Typ het ${lang.name}${S.lang === 'de' ? ' (ae/oe/ue mag)' : ''}`}
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        onkeydown={(e) => e.key === 'Enter' && check()}
      />
      <div class="two">
        <button class="btn primary" onclick={check}>Controleer</button>
        <button class="btn" onclick={dontKnow}>Weet ik niet</button>
      </div>
    {:else}
      <button class="btn primary big" onclick={() => (flipped = true)}>Toon antwoord</button>
    {/if}
  {:else}
    <section class="card stack done-card">
      <span class="eyebrow">Sessie klaar</span>
      <h1 class="num">{done} kaarten</h1>
      <span class="muted num">{minutes} min · beste reeks {best} op rij</span>
      {#if S.lang === 'de'}
        <span class="num">{Math.min(german, TEACHER_MIN)}/{TEACHER_MIN} Duitse kaarten vandaag{german >= TEACHER_MIN ? ' — minimum gehaald ✓' : ''}</span>
      {/if}
      <button class="btn primary" onclick={() => (view = 'home')}>Terug</button>
    </section>
  {/if}
</div>

<style>
  .segmented button {
    font-size: 14px;
  }
  .teacher {
    display: flex;
    gap: 12px;
    align-items: flex-start;
  }
  .face {
    font-size: 28px;
  }
  .grow {
    flex: 1;
    min-width: 0;
  }
  .bar {
    display: block;
    height: 6px;
    border-radius: 3px;
    background: var(--surface-2);
    overflow: hidden;
  }
  .bar span {
    display: block;
    height: 100%;
    background: var(--accent);
  }
  .wotd {
    font-size: 26px;
    font-weight: 800;
  }
  .art {
    font-weight: 700;
    margin-right: 2px;
  }
  .art.der {
    color: #7fa5c4;
  }
  .art.die {
    color: #d08f9c;
  }
  .art.das {
    color: #5cc98f;
  }
  .speak {
    font-size: 20px;
    padding: 6px;
  }
  .nums {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    text-align: center;
  }
  .nums div {
    display: flex;
    flex-direction: column;
  }
  .n {
    font-size: 30px;
    font-weight: 800;
  }
  .opts {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .cat {
    gap: 12px;
  }
  .cat:disabled {
    opacity: 0.55;
  }
  .c-icon {
    font-size: 22px;
    flex: none;
  }
  .c-main {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .c-name {
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .c-meta {
    flex: none;
  }
  .sess-top {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .flash {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    text-align: center;
    padding: 28px 16px;
    min-height: 260px;
    justify-content: center;
    position: relative;
  }
  .combo {
    position: absolute;
    top: 10px;
    right: 12px;
    font-size: 13px;
    font-weight: 700;
    color: var(--accent);
  }
  .prompt {
    margin: 0;
    font-size: 26px;
    font-weight: 700;
  }
  .prompt.small-p {
    font-size: 17px;
    color: var(--muted);
  }
  .answer {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 34px;
    font-weight: 800;
  }
  .answer .art {
    font-size: 22px;
  }
  .note {
    margin: 0;
    color: var(--muted);
  }
  .fb {
    margin: 0;
  }
  .fb.perfect {
    color: #5cc98f;
  }
  .fb.close {
    color: var(--accent);
  }
  .fb.wrong {
    color: var(--down);
  }
  .teacher-inline {
    text-align: left;
    background: var(--surface-2);
    border-radius: 12px;
    padding: 10px 12px;
  }
  .grades {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 6px;
  }
  .grade {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    padding: 12px 4px;
    border-radius: 14px;
    background: var(--surface-2);
    font-weight: 700;
    font-size: 14px;
  }
  .grade small {
    font-weight: 500;
    color: var(--muted);
    font-size: 12px;
  }
  .g0 {
    color: var(--down);
  }
  .g3 {
    background: color-mix(in srgb, var(--accent) 18%, transparent);
    color: var(--accent);
  }
  .two {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .done-card {
    text-align: center;
    align-items: center;
  }
</style>
