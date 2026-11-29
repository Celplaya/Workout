<script lang="ts">
  import Stepper from '../components/Stepper.svelte';
  import { patch, resetLocal, store } from '../lib/data.svelte';
  import { clock as fmt } from '../lib/format';
  import { pb } from '../lib/pb';
  import { clearFailed, runSync, sync } from '../lib/sync.svelte';
  import { DEFAULT_GOAL, getGoal, setGoal } from '../lib/learn';
  import { importOldApps } from '../lib/hub';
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
  details[open] summary {
    margin-bottom: 8px;
  }
</style>
