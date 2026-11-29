<script lang="ts">
  import { route } from '../lib/router.svelte';

  // De vier hoofdschermen van de trainingsapp, nu onder de tab Training.
  const items = [
    { path: 'training', label: 'Vandaag' },
    { path: 'skills', label: 'Skills' },
    { path: 'history', label: 'Voortgang' },
    { path: 'schedule', label: 'Schema' },
  ];
</script>

<nav class="segmented">
  {#each items as it (it.path)}
    <a href={'#/' + it.path} class:on={route.name === it.path}>{it.label}</a>
  {/each}
</nav>

<style>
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
