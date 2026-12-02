<script lang="ts">
  import Stepper from '../components/Stepper.svelte';
  import { patch, resetLocal, store } from '../lib/data.svelte';
  import { clock as fmt } from '../lib/format';
  import { pb } from '../lib/pb';
  import { clearFailed, runSync, sync } from '../lib/sync.svelte';
  import { DEFAULT_GOAL, getGoal, setGoal } from '../lib/learn';
  import { addRestDays, getReminder, importOldApps, removeRestDay, restDays, saveReminder, testMonth, testReminder, type Reminder, type RestDay } from '../lib/hub';
  import { addDays, isoDate, parseDate, shortDate } from '../lib/dates';
  import { loadWork, saveWork, work } from '../lib/work.svelte';
  import { PRAYER_KEYS, excusedPrayers, prayerWindows, hhmmFromMinutes, type Shift } from '../lib/prayer-windows';

  let { needRefresh = false, onupdate }: { needRefresh?: boolean; onupdate?: () => void } = $props();

  const settings = $derived(store.settings[0]);
  let rest = $state(120);
  let increment = $state(2.5);
  $effect(() => {
    rest = settings?.rest_seconds || 120;
    increment = settings?.increment || 2.5;
  });

  async function save() {
    if (!settings) return;
    if (rest !== settings.rest_seconds || increment !== settings.increment)
      await patch('settings', settings.id, { rest_seconds: rest, increment });
  }

  async function logout() {
    const msg = sync.pending
      ? `Er staan nog ${sync.pending} wijzigingen klaar die niet gesynchroniseerd zijn. Die gaan verloren. Toch uitloggen?`
      : 'Uitloggen?';
    if (!confirm(msg)) return;
    pb.authStore.clear();
    await resetLocal();
    localStorage.removeItem('uid');
    location.hash = '';
    location.reload();
  }

  // ---- avondherinnering ----
  let rem = $state<Reminder | null>(null);
  let remLoaded = $state(false);
  let remEnabled = $state(false);
  let remTime = $state('20:00');
  let remUrl = $state('');
  let remTopic = $state('');
  let remToken = $state('');
  let jEnabled = $state(true);
  let jTime = $state('21:30');
  let remBusy = $state(false);
  let remMsg = $state('');
  let remOk = $state(false);

  getReminder()
    .then((r) => {
      rem = r;
      if (r) {
        remEnabled = r.enabled;
        remTime = r.time || '20:00';
        remUrl = r.ntfy_url;
        remTopic = r.topic;
        remToken = r.token;
        jEnabled = r.journal_time ? r.journal_enabled : true;
        jTime = r.journal_time || '21:30';
      }
    })
    .catch(() => (remMsg = 'Herinnering niet bereikbaar (server nog niet herstart?).'))
    .finally(() => (remLoaded = true));

  function errText(e: unknown) {
    const err = e as { response?: { message?: string; data?: Record<string, { message?: string }> }; message?: string };
    const field = err.response?.data && Object.entries(err.response.data)[0];
    return field ? `${field[0]}: ${field[1]?.message}` : err.response?.message || err.message || 'onbekende fout';
  }

  async function saveRem(): Promise<boolean> {
    remBusy = true;
    remMsg = '';
    try {
      rem = await saveReminder(
        {
          enabled: remEnabled,
          time: remTime,
          ntfy_url: remUrl.trim(),
          topic: remTopic.trim(),
          token: remToken.trim(),
          app_url: location.origin + '/',
          journal_enabled: jEnabled,
          journal_time: jTime,
        },
        rem?.id,
      );
      remMsg = remEnabled ? `Opgeslagen. Je krijgt om ${remTime} een melding als er nog iets open staat.` : 'Opgeslagen (herinnering staat uit).';
      remOk = true;
      return true;
    } catch (e) {
      remMsg = 'Opslaan mislukt: ' + errText(e);
      remOk = false;
      return false;
    } finally {
      remBusy = false;
    }
  }

  async function testMonthRem() {
    if (!(await saveRem())) return;
    remBusy = true;
    try {
      await testMonth();
      remMsg = 'Maandrapport van vorige maand verstuurd.';
      remOk = true;
    } catch (e) {
      remMsg = 'Test mislukt: ' + errText(e);
      remOk = false;
    } finally {
      remBusy = false;
    }
  }

  async function testRem(week = false, journal = false) {
    if (!(await saveRem())) return;
    remBusy = true;
    try {
      const r = await testReminder(week, journal);
      const n = r.open?.length ?? 0;
      remMsg = journal ? 'Dagboek-herinnering verstuurd.' : week ? 'Weekoverzicht verstuurd.' : n ? `Testmelding verstuurd (${n} open).` : 'Testmelding verstuurd (alles af).';
      remOk = true;
    } catch (e) {
      remMsg = 'Test mislukt: ' + errText(e);
      remOk = false;
    } finally {
      remBusy = false;
    }
  }

  // ---- werkrooster (gebeden die in je dienst vallen) ----
  const WEEKDAYS = ['Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za', 'Zo'];
  const PRAYER_LABEL: Record<string, string> = { fajr: 'Sabah', dhuhr: 'Öğle', asr: 'İkindi', maghrib: 'Akşam', isha: 'Yatsı' };
  let rows = $state(WEEKDAYS.map(() => ({ start: '', end: '' })));
  let margin = $state(15);
  let workMsg = $state('');
  let workOk = $state(false);
  function fillRows() {
    rows = WEEKDAYS.map((_, i) => {
      const s = work.shifts.find((x) => x.weekday === i + 1);
      return { start: s?.start ?? '', end: s?.end ?? '' };
    });
    margin = work.margin;
  }
  fillRows();
  loadWork().then(fillRows);
  const draft = $derived<Shift[]>(
    rows.flatMap((r, i) => (r.start && r.end && r.end > r.start ? [{ weekday: i + 1, start: r.start, end: r.end }] : [])),
  );
  // Voorbeeld voor de komende 7 dagen: welke gebeden tellen dan niet mee?
  const preview = $derived(
    Array.from({ length: 7 }, (_, n) => {
      const d = isoDate(addDays(new Date(), n));
      const set = excusedPrayers(d, draft, margin);
      return { d, names: PRAYER_KEYS.filter((k) => set.has(k)).map((k) => PRAYER_LABEL[k]) };
    }).filter((x) => x.names.length),
  );
  const todayWin = prayerWindows(isoDate(new Date()));
  async function saveSchedule() {
    workMsg = '';
    if (rows.some((r) => (r.start || r.end) && !(r.start && r.end && r.end > r.start))) {
      workMsg = 'Vul per dag een begin- én eindtijd in (eind na begin), of laat beide leeg.';
      workOk = false;
      return;
    }
    try {
      await saveWork(draft, Math.max(0, Math.min(120, Math.round(margin || 0))));
      workMsg = 'Opgeslagen.';
      workOk = true;
    } catch (e) {
      workMsg = 'Opslaan mislukt: ' + errText(e);
      workOk = false;
    }
  }

  // ---- vrije dagen / vakantie ----
  const today = isoDate(new Date());
  let rests = $state<RestDay[]>([]);
  let vacFrom = $state(today);
  let vacTo = $state(today);
  let vacMsg = $state('');
  const loadRests = () =>
    restDays(today)
      .then((r) => (rests = r))
      .catch(() => {});
  loadRests();

  async function planVacation() {
    vacMsg = '';
    if (!vacFrom || !vacTo || vacTo < vacFrom) {
      vacMsg = 'Kies een geldige periode.';
      return;
    }
    const dates: string[] = [];
    for (let d = parseDate(vacFrom); isoDate(d) <= vacTo && dates.length < 60; d = addDays(d, 1)) dates.push(isoDate(d));
    try {
      await addRestDays(dates, 'vakantie');
      vacMsg = `${dates.length} ${dates.length === 1 ? 'dag' : 'dagen'} vrij gepland.`;
      await loadRests();
    } catch {
      vacMsg = 'Opslaan lukte niet (offline?).';
    }
  }

  async function dropRest(id: string) {
    try {
      await removeRestDay(id);
      await loadRests();
    } catch {
      vacMsg = 'Verwijderen lukte niet (offline?).';
    }
  }

  // ---- wachtwoord ----
  let pwOld = $state('');
  let pwNew = $state('');
  let pwNew2 = $state('');
  let pwMsg = $state('');
  let pwOk = $state(false);
  let pwBusy = $state(false);

  async function changePassword() {
    pwMsg = '';
    if (pwNew.length < 10) {
      pwMsg = 'Kies minstens 10 tekens.';
      pwOk = false;
      return;
    }
    if (pwNew !== pwNew2) {
      pwMsg = 'De twee nieuwe wachtwoorden zijn niet gelijk.';
      pwOk = false;
      return;
    }
    pwBusy = true;
    const email = pb.authStore.record?.email ?? '';
    try {
      await pb.collection('users').update(pb.authStore.record!.id, { oldPassword: pwOld, password: pwNew, passwordConfirm: pwNew2 });
      // Na een wachtwoordwijziging is de oude sessie ongeldig: meteen opnieuw inloggen.
      await pb.collection('users').authWithPassword(email, pwNew);
      pwOld = pwNew = pwNew2 = '';
      pwMsg = 'Wachtwoord gewijzigd. Pas het ook aan in de Garmin-app (PB_PASSWORD), anders stopt het automatisch afvinken.';
      pwOk = true;
    } catch (e) {
      pwMsg = 'Wijzigen mislukt: ' + errText(e);
      pwOk = false;
    } finally {
      pwBusy = false;
    }
  }

  // ---- Leren ----
  let goal = $state(getGoal());

  // ---- overstap van de losse apps (eenmalig) ----
  const ipHost = /^\d+\.\d+\.\d+\.\d+$/.test(location.hostname) ? location.hostname : '';
  let jUrl = $state(ipHost ? `http://${ipHost}:8091` : '');
  let wUrl = $state(ipHost ? `http://${ipHost}:8090` : '');
  let email = $state(pb.authStore.record?.email ?? '');
  let jPass = $state('');
  let wPass = $state('');
  let importing = $state(false);
  let importMsg = $state('');
  let importOk = $state(false);

  async function runImport() {
    if (importing) return;
    importing = true;
    importMsg = '';
    try {
      const r = await importOldApps(
        jUrl.trim() ? { url: jUrl.trim(), email: email.trim(), password: jPass } : null,
        wUrl.trim() ? { url: wUrl.trim(), email: email.trim(), password: wPass || jPass } : null,
      );
      const parts = [];
      if (r.journey) parts.push(`journey: ${r.journey.items} doelen, ${r.journey.categories} categorieën${r.journey.state ? ', dagboek' : ''}`);
      if (r.words) parts.push(`Wortschatz: ${r.words.state ? 'voortgang' : 'geen voortgang gevonden'}`);
      importMsg = 'Overgezet — ' + parts.join(' · ');
      importOk = true;
      jPass = wPass = '';
    } catch (e) {
      const err = e as { response?: { message?: string }; message?: string };
      importMsg = 'Mislukt: ' + (err.response?.message || err.message || 'onbekende fout');
      importOk = false;
    } finally {
      importing = false;
    }
  }

  const last = $derived(sync.lastSync ? new Date(sync.lastSync).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' }) : '—');
</script>

<div class="page">
  <div class="header"><h1>Instellingen</h1></div>

  {#if needRefresh}
    <button class="btn primary" onclick={onupdate}>Nieuwe versie beschikbaar — vernieuwen</button>
  {/if}

  <div class="card stack" onfocusout={save} onclick={() => setTimeout(save)} role="presentation">
    <span class="eyebrow">Rusttimer · {fmt(rest)}</span>
    <Stepper bind:value={rest} step={15} min={15} unit="s" integer />
    <span class="eyebrow" style="margin-top:8px">Standaard stapgrootte gewicht</span>
    <Stepper bind:value={increment} step={0.25} min={0.25} unit="kg" />
  </div>

  <div class="card stack">
    <span class="eyebrow">Avondherinnering</span>
    <p class="small muted">
      Op het gekozen tijdstip krijg je via ntfy een melding met wat er vandaag nog open staat: doelen, de dagvraag, de
      les. Staat alles af, dan krijg je niks.
    </p>
    {#if remLoaded}
      <label class="toggle"><input type="checkbox" bind:checked={remEnabled} /> Herinnering aan</label>
      <label class="small muted" for="rt">Tijd</label>
      <input id="rt" class="field" type="time" bind:value={remTime} />
      <label class="small muted" for="ru">ntfy-server (zoals de NAS hem bereikt)</label>
      <input id="ru" class="field" bind:value={remUrl} placeholder="http://192.168.1.3:8080" inputmode="url" autocapitalize="off" />
      <label class="small muted" for="rtp">Topic (hetzelfde als in de ntfy-app op je iPhone)</label>
      <input id="rtp" class="field" bind:value={remTopic} placeholder="journey" autocapitalize="off" />
      <label class="small muted" for="rtk">Toegangstoken (alleen als je ntfy een login heeft)</label>
      <input id="rtk" class="field" bind:value={remToken} type="password" placeholder="tk_…" autocomplete="off" />
      <div class="two">
        <button class="btn primary" onclick={saveRem} disabled={remBusy}>Opslaan</button>
        <button class="btn" onclick={() => testRem()} disabled={remBusy || !remUrl || !remTopic}>Test</button>
      </div>
      <button class="btn ghost small" onclick={() => testRem(true)} disabled={remBusy || !remUrl || !remTopic}>
        Weekoverzicht nu sturen (komt anders elke zondag)
      </button>
      <button class="btn ghost small" onclick={testMonthRem} disabled={remBusy || !remUrl || !remTopic}>
        Maandrapport nu sturen (komt anders op de 1e)
      </button>
      <div class="jrem stack">
        <label class="toggle"><input type="checkbox" bind:checked={jEnabled} /> Dagboek-herinnering</label>
        <p class="small muted">Heb je om deze tijd nog niets geschreven, dan krijg je de dagvraag als melding. Eén keer per dag.</p>
        <div class="row-in">
          <input class="field" type="time" bind:value={jTime} aria-label="Tijd dagboek-herinnering" />
          <button class="btn" onclick={saveRem} disabled={remBusy}>Opslaan</button>
          <button class="btn" onclick={() => testRem(false, true)} disabled={remBusy || !remUrl || !remTopic}>Test</button>
        </div>
      </div>
    {/if}
    {#if remMsg}<p class="small {remOk ? 'up' : 'down'}">{remMsg}</p>{/if}
  </div>

  <div class="card stack">
    <span class="eyebrow">Werkrooster</span>
    <p class="small muted">
      Kun je een gebed door je dienst niet halen, dan telt het niet als gemist: geen straf, je reeks blijft staan en het zit niet in
      de avondherinnering. Een gebed kun je bidden tot het volgende begint (Sabah tot zonsopgang). Blijft er vóór of na je dienst
      genoeg tijd over, dan telt het gewoon.
    </p>
    <div class="shifts">
      {#each WEEKDAYS as wd, i (wd)}
        <span class="wd">{wd}</span>
        <input class="field" type="time" bind:value={rows[i].start} aria-label="{wd} begin" />
        <span class="muted">–</span>
        <input class="field" type="time" bind:value={rows[i].end} aria-label="{wd} eind" />
        <button class="x" aria-label="{wd} leegmaken" onclick={() => (rows[i] = { start: '', end: '' })}>×</button>
      {/each}
    </div>
    <label class="small muted">Minuten die je minstens nodig hebt vóór of na je dienst (reizen, wudu)
      <input class="field marg" type="number" min="0" max="120" bind:value={margin} />
    </label>
    {#if preview.length}
      <div class="small">
        <span class="muted">Telt niet mee de komende week:</span>
        {#each preview as p (p.d)}
          <div>{shortDate(parseDate(p.d))}: {p.names.join(', ')}</div>
        {/each}
      </div>
    {:else if draft.length}
      <p class="small muted">De komende week valt geen enkel gebed helemaal in je dienst.</p>
    {/if}
    <p class="small muted">
      Vandaag: Sabah {hhmmFromMinutes(todayWin.fajr[0])}–{hhmmFromMinutes(todayWin.fajr[1])} · Öğle {hhmmFromMinutes(todayWin.dhuhr[0])} ·
      İkindi {hhmmFromMinutes(todayWin.asr[0])} · Akşam {hhmmFromMinutes(todayWin.maghrib[0])} · Yatsı {hhmmFromMinutes(todayWin.isha[0])}
    </p>
    <button class="btn" onclick={saveSchedule}>Rooster opslaan</button>
    {#if workMsg}<p class="small {workOk ? 'up' : 'down'}">{workMsg}</p>{/if}
  </div>

  <div class="card stack">
    <span class="eyebrow">Vrije dagen & vakantie</span>
    <p class="small muted">Op een vrije dag kosten gemiste doelen niks, krijg je geen herinnering en lopen je reeksen door.</p>
    <div class="two">
      <label class="small muted">Van<input class="field" type="date" bind:value={vacFrom} min={today} /></label>
      <label class="small muted">Tot en met<input class="field" type="date" bind:value={vacTo} min={vacFrom} /></label>
    </div>
    <button class="btn" onclick={planVacation}>Vrij plannen</button>
    {#if vacMsg}<p class="small muted">{vacMsg}</p>{/if}
    {#if rests.length}
      <div class="rests">
        {#each rests as r (r.id)}
          <span class="chip">{shortDate(parseDate(r.date))} <button class="x" aria-label="Verwijderen" onclick={() => dropRest(r.id)}>×</button></span>
        {/each}
      </div>
    {/if}
  </div>

  <div class="card stack">
    <span class="eyebrow">Leren</span>
    <label class="small muted" for="goal">Journey-doel dat de dagelijkse les afvinkt</label>
    <input id="goal" class="field" bind:value={goal} placeholder={DEFAULT_GOAL} onchange={() => setGoal(goal)} />
    <span class="small muted">Maak in Journey een dagelijks doel met precies deze naam.</span>
  </div>

  <a class="card row-link" href="/journey/">
    <span>Oude journey-app (reserve)<br /><span class="small muted">Alleen als er in Journey iets mist. Niet tegelijk gebruiken.</span></span><span class="muted">›</span>
  </a>

  <a class="card row-link" href="/words/">
    <span>Oude Wortschatz (reserve)<br /><span class="small muted">Met het pad, de badges en de grammaticagids. Niet tegelijk gebruiken.</span></span><span class="muted">›</span>
  </a>

  <a class="card row-link" href="#/plan">
    <span>Trainingsplan</span><span class="muted">›</span>
  </a>

  <a class="card row-link" href="#/guides">
    <span>Uitleg per oefening</span><span class="muted">›</span>
  </a>

  <div class="card stack">
    <span class="eyebrow">Synchronisatie</span>
    <div class="spread"><span>Server</span><span class={sync.online ? 'up' : 'down'}>{sync.online ? 'Bereikbaar' : 'Offline'}</span></div>
    <div class="spread"><span>Wachtend</span><span class="num">{sync.pending}</span></div>
    <div class="spread"><span>Laatst gesynchroniseerd</span><span class="num muted">{last}</span></div>
    {#if sync.needsLogin}<p class="down small">Opnieuw inloggen nodig om te synchroniseren.</p>{/if}
    <button class="btn" onclick={() => runSync({ pull: true })} disabled={sync.busy}>{sync.busy ? 'Bezig…' : 'Nu synchroniseren'}</button>
    {#if sync.failed.length}
      <p class="small down">{sync.failed.length} wijziging(en) door de server geweigerd:</p>
      {#each sync.failed as f (f.at + f.id)}
        <code class="small muted">{f.collection}/{f.id}: {f.message}</code>
      {/each}
      <button class="btn ghost small" onclick={clearFailed}>Lijst wissen</button>
    {/if}
  </div>

  <details class="card stack">
    <summary class="eyebrow">Data uit oude apps overzetten</summary>
    <p class="small muted">
      Eenmalig: haalt je doelen, XP en dagboek uit de oude journey (:8091) en je voortgang uit de oude Wortschatz (:8090)
      en zet ze in deze app. Opnieuw doen is veilig: het neemt dan opnieuw de stand van de oude apps over. Gebruik het
      IP-adres van de NAS (hetzelfde als bij de Garmin-app), niet de Tailscale-naam.
    </p>
    <label class="small muted" for="ju">journey-adres</label>
    <input id="ju" class="field" bind:value={jUrl} placeholder="http://192.168.1.3:8091" inputmode="url" autocapitalize="off" />
    <label class="small muted" for="wu">Wortschatz-adres</label>
    <input id="wu" class="field" bind:value={wUrl} placeholder="http://192.168.1.3:8090" inputmode="url" autocapitalize="off" />
    <label class="small muted" for="em">E-mail in de oude apps</label>
    <input id="em" class="field" bind:value={email} type="email" autocapitalize="off" />
    <label class="small muted" for="jp">Wachtwoord oude journey</label>
    <input id="jp" class="field" bind:value={jPass} type="password" autocomplete="off" />
    <label class="small muted" for="wp">Wachtwoord oude Wortschatz (leeg = zelfde)</label>
    <input id="wp" class="field" bind:value={wPass} type="password" autocomplete="off" />
    <button class="btn primary" onclick={runImport} disabled={importing || !email || !jPass || (!jUrl && !wUrl)}>
      {importing ? 'Bezig…' : 'Overzetten'}
    </button>
    {#if importMsg}<p class="small {importOk ? 'up' : 'down'}">{importMsg}</p>{/if}
  </details>

  <details class="card stack">
    <summary class="eyebrow">Wachtwoord wijzigen</summary>
    <label class="small muted" for="pwo">Huidig wachtwoord</label>
    <input id="pwo" class="field" type="password" bind:value={pwOld} autocomplete="current-password" />
    <label class="small muted" for="pwn">Nieuw wachtwoord (minstens 10 tekens)</label>
    <input id="pwn" class="field" type="password" bind:value={pwNew} autocomplete="new-password" />
    <label class="small muted" for="pwn2">Nieuw wachtwoord nog een keer</label>
    <input id="pwn2" class="field" type="password" bind:value={pwNew2} autocomplete="new-password" />
    <button class="btn primary" onclick={changePassword} disabled={pwBusy || !pwOld || !pwNew}>Wijzigen</button>
    {#if pwMsg}<p class="small {pwOk ? 'up' : 'down'}">{pwMsg}</p>{/if}
  </details>

  <div class="card stack">
    <span class="eyebrow">Account</span>
    <span class="muted">{pb.authStore.record?.email}</span>
    <button class="btn danger" onclick={logout}>Uitloggen</button>
  </div>
</div>

<style>
  .jrem {
    border-top: 1px solid var(--line);
    padding-top: 12px;
    margin-top: 4px;
  }
  .row-in {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto auto;
    gap: 8px;
  }
  .row-in .btn {
    width: auto;
    padding: 0 16px;
  }
  .shifts {
    display: grid;
    grid-template-columns: 2em minmax(0, 1fr) auto minmax(0, 1fr) auto;
    gap: 6px;
    align-items: center;
  }
  .shifts .field {
    min-width: 0;
    width: 100%;
    padding: 8px 10px;
  }
  .marg {
    display: block;
    width: 6em;
    margin-top: 4px;
  }
  .wd {
    font-weight: 700;
  }
  .row-link {
    display: flex;
    justify-content: space-between;
    text-decoration: none;
    font-weight: 600;
  }
  code {
    word-break: break-all;
  }
  summary {
    cursor: pointer;
  }
  .toggle {
    display: flex;
    align-items: center;
    gap: 10px;
    font-weight: 600;
    min-height: 40px;
  }
  .toggle input {
    width: 22px;
    height: 22px;
    accent-color: var(--accent);
  }
  .rests {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .x {
    color: var(--muted);
    font-size: 16px;
    padding: 0 2px;
  }
  .two label {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }
  .two .field {
    min-width: 0;
    width: 100%;
  }
  .two {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 8px;
  }
  details[open] summary {
    margin-bottom: 8px;
  }
</style>
