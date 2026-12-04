<script lang="ts">
  import { route } from '../lib/router.svelte';

  const tabs = [
    { path: '', label: 'Vandaag', icon: 'M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z' },
    { path: 'journey', label: 'Journey', icon: 'M5 21V4M5 4h11l-2 4 2 4H5' },
    { path: 'learn', label: 'Leren', icon: 'M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5zM4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5' },
    { path: 'words', label: 'Woorden', icon: 'M4 5h16v11H9l-5 4zM8 9h8M8 12h5' },
    { path: 'training', label: 'Training', icon: 'M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12' },
  ];
  // Pagina's onder Training (oude Workout-tabs) en Instellingen (via Vandaag).
  const TRAINING = ['training', 'session', 'summary', 'skills', 'history', 'exercise', 'body', 'schedule', 'day', 'plan', 'guides'];
  const JOURNEY = ['journey', 'journal', 'goals-manage', 'month', 'ideas'];
  const active = (p: string) =>
    p === route.name ||
    (p === 'journey' && JOURNEY.includes(route.name)) || (p === 'training' && TRAINING.includes(route.name)) || (p === '' && route.name === 'settings');
</script>

<nav>
  {#each tabs as t (t.path)}
    <a href={'#/' + t.path} class:on={active(t.path)}>
      <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d={t.icon} /></svg>
      <span>{t.label}</span>
    </a>
  {/each}
</nav>

<style>
  nav {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    height: calc(var(--tab-h) + var(--safe-bottom));
    padding-bottom: var(--safe-bottom);
    background: color-mix(in srgb, var(--bg) 88%, transparent);
    backdrop-filter: blur(16px);
    -webkit-backdrop-filter: blur(16px);
    border-top: 1px solid var(--line);
    z-index: 10;
  }
  a {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    font-size: 10.5px;
    font-weight: 600;
    text-decoration: none;
    color: var(--muted);
  }
  a.on {
    color: var(--text);
  }
</style>
