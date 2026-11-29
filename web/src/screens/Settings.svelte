<script lang="ts">
  import Stepper from '../components/Stepper.svelte';
  import { patch, resetLocal, store } from '../lib/data.svelte';
  import { clock as fmt } from '../lib/format';
  import { pb } from '../lib/pb';
  import { clearFailed, runSync, sync } from '../lib/sync.svelte';
  import { DEFAULT_GOAL, getGoal, setGoal } from '../lib/learn';
  import { getReminder, importOldApps, saveReminder, testReminder, type Reminder } from '../lib/hub';
  import { markStale } from '../components/Embed.svelte';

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

  async function testRem() {
    if (!(await saveRem())) return;
    remBusy = true;
    try {
      const r = await testReminder();
      remMsg = r.open.length ? `Testmelding verstuurd (${r.open.length} open).` : 'Testmelding verstuurd (alles af).';
      remOk = true;
    } catch (e) {
      remMsg = 'Test mislukt: ' + errText(e);
      remOk = false;
    } finally {
      remBusy = false;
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
      markStale('journey');
      markStale('words');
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
        <button class="btn" onclick={testRem} disabled={remBusy || !remUrl || !remTopic}>Test</button>
      </div>
    {/if}
    {#if remMsg}<p class="small {remOk ? 'up' : 'down'}">{remMsg}</p>{/if}
  </div>

  <div class="card stack">
    <span class="eyebrow">Leren</span>
    <label class="small muted" for="goal">Journey-doel dat de dagelijkse les afvinkt</label>
    <input id="goal" class="field" bind:value={goal} placeholder={DEFAULT_GOAL} onchange={() => setGoal(goal)} />
    <span class="small muted">Maak in Journey een dagelijks doel met precies deze naam.</span>
  </div>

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

  <div class="card stack">
    <span class="eyebrow">Account</span>
    <span class="muted">{pb.authStore.record?.email}</span>
    <button class="btn danger" onclick={logout}>Uitloggen</button>
  </div>
</div>

<style>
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
  .two {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  details[open] summary {
    margin-bottom: 8px;
  }
</style>
