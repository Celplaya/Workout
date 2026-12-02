<script lang="ts">
  import { save, store } from '../lib/data.svelte';
  import { tickGoalByName } from '../lib/hub';
  import { stableId } from '../lib/id';
  import { advance, loadQuranIndex, loadSurah, versesBefore, type LearnLang, type QuranIndex, type Surah } from '../lib/learn';
  import { userId } from '../lib/pb';
  import { isoDate, parseDate } from '../lib/dates';
  import { juzOf, pace, withLog } from '../lib/quran-pace';
  import { showToast } from '../lib/toast.svelte';

  // Koran lezen in volgorde, een paar verzen per keer, met een leeswijzer die
  // meesynct. Teksten: zelfde edities als de dagelijkse les, ongewijzigd.

  let { lang }: { lang: LearnLang } = $props();

  const PAGE = 5;
  /** Dagelijks journey-doel dat een gelezen stukje afvinkt (als het bestaat). */
  const GOAL = 'Koran lezen';

  let index = $state<QuranIndex | null>(null);
  let surah = $state<Surah | null>(null);
  let error = $state('');

  const mark = $derived(store.quran_progress[0] ?? null);
  const pos = $derived({ surah: mark?.surah || 1, ayah: mark?.ayah || 1 });

  loadQuranIndex()
    .then((i) => (index = i))
    .catch(() => (error = 'De Koran kon niet laden. Probeer het opnieuw met verbinding.'));

  $effect(() => {
    const n = pos.surah;
    if (surah?.n === n) return;
    loadSurah(n)
      .then((s) => (surah = s))
      .catch(() => (error = 'Deze soera kon niet laden. Probeer het opnieuw met verbinding.'));
  });

  const page = $derived(surah && surah.n === pos.surah ? surah.verses.slice(pos.ayah - 1, pos.ayah - 1 + PAGE) : []);
  const done = $derived(index ? versesBefore(index, pos.surah, pos.ayah) : 0);
  const pct = $derived(index ? (done / index.total) * 100 : 0);
  const info = $derived(index?.surahs[pos.surah - 1]);
  const juz = $derived(juzOf(pos.surah, pos.ayah));
  const today = isoDate();
  const tempo = $derived(index ? pace(mark?.log, today, done, index.total) : null);
  const finishText = $derived(
    tempo ? parseDate(tempo.finish).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' }) : '',
  );

  async function setMark(s: number, a: number, logDone?: number) {
    await save('quran_progress', {
      id: mark?.id ?? stableId('quran', userId()),
      user: userId(),
      surah: s,
      ayah: a,
      updated_at: Date.now(),
      log: logDone == null ? (mark?.log ?? null) : withLog(mark?.log, isoDate(), logDone),
    });
    window.scrollTo(0, 0);
  }

  let busy = false;
  async function readPage() {
    if (!index || !page.length || busy) return;
    busy = true;
    const finishedName = info?.name; // vóór het opslaan, daarna wijst info naar de volgende soera
    const juzBefore = juz;
    const next = advance(index, pos.surah, pos.ayah, page.length);
    await setMark(next.surah, next.ayah, next.done ? index.total : versesBefore(index, next.surah, next.ayah));
    busy = false;
    const juzAfter = juzOf(next.surah, next.ayah);
    if (next.done) showToast('De hele Koran uitgelezen. Je begint weer bij Al-Faatiha.', '', 5000);
    else if (juzAfter !== juzBefore) showToast(`🎉 Cüz ${juzBefore} af. Nog ${30 - juzBefore} te gaan.`, '', 4000);
    else if (next.ayah === 1) showToast(`${finishedName} uit`);
    try {
      if ((await tickGoalByName(GOAL)) === 'ticked') {
        showToast(`"${GOAL}" afgevinkt in Journey`);
      }
    } catch {
      /* offline: de leeswijzer is wel opgeslagen */
    }
  }

  function jump(e: Event) {
    const n = Number((e.target as HTMLSelectElement).value);
    if (n && n !== pos.surah) void setMark(n, 1);
  }

  const showNl = $derived(lang !== 'tr');
  const showTr = $derived(lang !== 'nl');
</script>

{#if error}
  <div class="card empty">{error}</div>
{:else if !index || !surah || !info}
  <div class="card empty">…</div>
{:else}
  <div class="card stack">
    <div class="spread">
      <span class="eyebrow">Leeswijzer · {pos.surah}:{pos.ayah}</span>
      <span class="small muted num">{pct < 10 ? pct.toFixed(1) : Math.round(pct)}%</span>
    </div>
    <div class="bar"><span style:width={pct + '%'}></span></div>
    <span class="small muted num">{done} van {index.total} verzen gelezen · cüz {juz} van 30</span>
    <span class="small muted">
      {#if tempo}
        In dit tempo (± {tempo.perDay < 10 ? tempo.perDay.toFixed(1) : Math.round(tempo.perDay)} verzen per dag) heb je de Koran uit rond <b>{finishText}</b>.
      {:else}
        Lees een paar dagen, dan reken ik uit wanneer je de hele Koran uit hebt.
      {/if}
    </span>
    <select class="field" value={pos.surah} onchange={jump} aria-label="Ga naar soera">
      {#each index.surahs as s (s.n)}
        <option value={s.n}>{s.n}. {s.name} ({s.count})</option>
      {/each}
    </select>
  </div>

  <section class="card stack">
    <div class="spread">
      <h2>{info.name}</h2>
      <span class="ar-name" lang="ar">{info.arabicname}</span>
    </div>
    <span class="small muted">Vers {pos.ayah}–{pos.ayah + page.length - 1} van {info.count}</span>

    {#if pos.ayah === 1 && surah.basmala}
      <p class="arabic basmala" dir="rtl" lang="ar">{surah.basmala_text}</p>
    {/if}

    {#each page as v, i (pos.ayah + i)}
      <div class="verse">
        <p class="arabic" dir="rtl" lang="ar">{v.ar} <span class="ayah">﴿{pos.ayah + i}﴾</span></p>
        {#if showNl}<p class="tr-text" lang="nl"><sup>{pos.ayah + i}</sup>{v.nl}</p>{/if}
        {#if showTr}<p class="tr-text" lang="tr" class:second={showNl}><sup>{pos.ayah + i}</sup>{v.tr}</p>{/if}
      </div>
    {/each}

    <span class="source">
      AR: {index.sources.ar}{showNl ? ' · NL: ' + index.sources.nl : ''}{showTr ? ' · TR: ' + index.sources.tr : ''}
    </span>
  </section>

  <button class="btn primary big" onclick={readPage}>Gelezen, verder</button>
  <p class="small muted note">
    Tip: maak in Journey een dagelijks doel "{GOAL}", dan vinkt elk gelezen stukje het af.
  </p>
{/if}

<style>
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
  }
  .ar-name {
    font-size: 20px;
    font-family: 'Geeza Pro', 'Noto Naskh Arabic', 'Amiri', serif;
  }
  .verse {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding-top: 12px;
    border-top: 1px solid var(--line);
  }
  .arabic {
    margin: 0;
    font-size: 26px;
    line-height: 1.9;
    font-family: 'Geeza Pro', 'Noto Naskh Arabic', 'Amiri', serif;
  }
  .basmala {
    text-align: center;
    color: var(--muted);
    font-size: 22px;
  }
  .ayah {
    font-size: 18px;
    color: var(--muted);
  }
  .tr-text {
    margin: 0;
    font-size: 17px;
    line-height: 1.5;
  }
  .second {
    color: color-mix(in srgb, var(--text) 85%, var(--muted));
  }
  sup {
    font-size: 11px;
    color: var(--muted);
    margin-right: 4px;
  }
  .source {
    font-size: 12px;
    color: var(--muted);
  }
  .note {
    margin: 0;
  }
</style>
