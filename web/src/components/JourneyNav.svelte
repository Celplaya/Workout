<script lang="ts">
  import { route } from '../lib/router.svelte';

  // Subtabs van Journey. Dagboek is (nog) de oude journey-app, zie Embed.
  const items = [
    { path: 'journey', label: 'Doelen' },
    { path: 'journal', label: 'Dagboek' },
    { path: 'goals-manage', label: 'Beheren' },
  ];
</script>

<nav class="segmented">
  {#each items as it (it.path)}
    <a href={'#/' + it.path} class:on={route.name === it.path}>{it.label}</a>
  {/each}
</nav>

<style>
  nav {
    position: relative;
    z-index: 6;
  }
  a {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 40px;
    border-radius: 10px;
    font-weight: 600;
    font-size: 15px;
    color: var(--muted);
    text-decoration: none;
  }
  a.on {
    background: var(--line);
    color: var(--text);
  }
</style>
