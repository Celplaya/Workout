<script lang="ts">
  // Maandrapport: deze maand vs. vorige maand (berekend op de server,
  // pb_hooks/reminder_lib.js → monthReport, zodat melding en scherm gelijk zijn).
  import JourneyNav from '../components/JourneyNav.svelte';
  import { pb } from '../lib/pb';
  import { go } from '../lib/router.svelte';

  let { month }: { month?: string } = $props();

  interface Metric {
    label: string;
    unit: string;
    cur: number | null;
    prev: number | null;
  }
  interface Stats {
    days: number;
    complete: boolean;
    dailyDone: number;
    missed: number;
    xpPlus: number;
    xpMin: number;
    worst: string;
    worstCount: number;
    journalDays: number;
    moods: Record<string, number>;
    trainings: number;
    lessons: number;
    germanDays: number;
    restDays: number;
    quranVerses: number | null;
  }
  interface Report {
    month: string;
    name: string;
    cur: Stats;
    prev: Stats | null;
    metrics: Metric[];
    lines: string[];
  }

  const thisMonth = new Date().toISOString().slice(0, 7);
  const ym = $derived(month && /^\d{4}-\d{2}$/.test(month) ? month : thisMonth);
  let report = $state<Report | null>(null);
  let error = $state('');

  $effect(() => {
    const m = ym;
    report = null;
    error = '';
    pb.send<Report>(`/api/journey/month?m=${m}`, {})
      .then((r) => (report = r))
      .catch((e) => (error = e?.response?.message || 'Maandrapport niet bereikbaar (offline?).'));
  });

  const shift = (n: number) => {
    const [y, m] = ym.split('-').map(Number);
    const d = new Date(Date.UTC(y, m - 1 + n, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  };
  const fmt = (v: number | null, unit: string) =>
    v == null ? '—' : unit === '%' ? `${Math.round(v)}%` : (Math.round(v * 10) / 10).toLocaleString('nl-NL');
  const unitLabel = (unit: string) => (unit === '%' ? '' : unit.trim());
  const arrow = (m: Metric) => (m.cur == null || m.prev == null ? '' : m.cur > m.prev + 0.05 ? '▲' : m.cur < m.prev - 0.05 ? '▼' : '=');
  const MOOD_ORDER = ['🤩', '😊', '😌', '🥱', '😔', '😤'];
</script>

<div class="page">
  <JourneyNav />

  <div class="spread nav">
    <button class="btn ghost small" onclick={() => go('month/' + shift(-1), true)}>‹</button>
    <h1>{report?.name ?? '…'}</h1>
    <button class="btn ghost small" onclick={() => go('month/' + shift(1), true)} disabled={ym >= thisMonth}>›</button>
  </div>

  {#if error}
    <div class="card empty">{error}</div>
  {:else if report}
    {@const c = report.cur}
    {#if !c.complete}<p class="small muted">Lopende maand: {c.days} dagen tot nu toe. Alles is per dag/week omgerekend.</p>{/if}

    <section class="card stack lines">
      {#each report.lines as l (l)}<p>{l}</p>{/each}
    </section>

    <section class="card stack">
      <div class="row head small muted"><span>Vs. vorige maand</span><span>vorige</span><span>nu</span></div>
      {#each report.metrics as m (m.label)}
        <div class="row">
          <span>{m.label}{#if unitLabel(m.unit)}<span class="unit">{unitLabel(m.unit)}</span>{/if}</span>
          <span class="muted num">{fmt(m.prev, m.unit)}</span>
          <span class="num" class:up={arrow(m) === '▲'} class:down={arrow(m) === '▼'}>{fmt(m.cur, m.unit)} {arrow(m)}</span>
        </div>
      {/each}
    </section>

    <section class="card stack">
      <span class="eyebrow">Deze maand</span>
      <div class="facts small">
        <span>✓ {c.dailyDone} doelen afgevinkt</span>
        <span>✗ {c.missed} gemist</span>
        <span>XP +{c.xpPlus}{c.xpMin ? ` / −${c.xpMin}` : ''}</span>
        <span>📓 {c.journalDays} {c.journalDays === 1 ? 'dag' : 'dagen'} geschreven</span>
        <span>🏋️ {c.trainings}× getraind</span>
        <span>📖 {c.lessons} lessen</span>
        <span>🇩🇪 {c.germanDays} {c.germanDays === 1 ? 'dag' : 'dagen'} Duits</span>
        {#if c.quranVerses != null}<span>🕋 {c.quranVerses} verzen Koran</span>{/if}
        {#if c.restDays}<span>🌙 {c.restDays} vrije dagen</span>{/if}
      </div>
      {#if c.worst}<span class="small muted">Meest gemist: <b class="text">{c.worst}</b> ({c.worstCount}×)</span>{/if}
      {#if c.journalDays}
        <div class="moods">
          {#each MOOD_ORDER.filter((e) => c.moods[e]) as e (e)}<span class="chip">{e} {c.moods[e]}</span>{/each}
        </div>
      {/if}
    </section>
  {:else}
    <div class="card empty">…</div>
  {/if}
</div>

<style>
  .nav h1 {
    text-transform: capitalize;
    margin: 0;
    font-size: 24px;
  }
  .nav .btn {
    width: auto;
    min-width: 44px;
    font-size: 22px;
  }
  .lines p {
    margin: 0;
    font-weight: 600;
  }
  .row {
    display: grid;
    grid-template-columns: 1fr 4em 5em;
    gap: 8px;
    align-items: baseline;
  }
  .row span:not(:first-child) {
    text-align: right;
  }
  .unit {
    display: block;
    font-size: 12px;
    color: var(--muted);
  }
  .row.head {
    border-bottom: 1px solid var(--line);
    padding-bottom: 6px;
  }
  .facts {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px 12px;
  }
  .moods {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .text {
    color: var(--text);
  }
</style>
