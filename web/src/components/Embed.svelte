<script lang="ts" module>
  // Ingebedde apps (zelfde origin, dus dezelfde login). Een iframe blijft na
  // het eerste bezoek bestaan, zodat wisselen tussen tabs direct gaat en je
  // niet terug naar het begin valt. Na een wijziging elders (bijv. een doel
  // afgevinkt op Vandaag) laadt de app opnieuw zodra je de tab opent.

  export type EmbedName = 'journey' | 'words';

  export const embed = $state({ stale: { journey: false, words: false } as Record<EmbedName, boolean> });

  export function markStale(name: EmbedName) {
    embed.stale[name] = true;
  }
</script>

<script lang="ts">
  let { show }: { show: EmbedName | null } = $props();

  const APPS: Record<EmbedName, { src: string; title: string; bg: string }> = {
    journey: { src: '/journey/', title: 'journey', bg: '#0e0f11' },
    words: { src: '/words/', title: 'Wortschatz', bg: '#0e0f11' },
  };

  const visited = $state<Record<EmbedName, boolean>>({ journey: false, words: false });
  const frames: Partial<Record<EmbedName, HTMLIFrameElement>> = {};

  $effect(() => {
    if (!show) return;
    if (!visited[show]) {
      visited[show] = true;
      embed.stale[show] = false;
    } else if (embed.stale[show]) {
      embed.stale[show] = false;
      try {
        frames[show]?.contentWindow?.location.reload();
      } catch {
        /* nooit verwacht: zelfde origin */
      }
    }
  });
</script>

{#each Object.entries(APPS) as [name, app] (name)}
  {#if visited[name as EmbedName]}
    <div class="embed" class:on={show === name} style:background={app.bg} style:--embed-top={name === 'journey' ? '56px' : '0px'}>
      <iframe bind:this={frames[name as EmbedName]} src={app.src} title={app.title}></iframe>
    </div>
  {/if}
{/each}

<style>
  .embed {
    position: fixed;
    left: 0;
    right: 0;
    top: 0;
    bottom: calc(var(--tab-h) + var(--safe-bottom));
    /* Ruimte voor de Journey-subtabs bovenaan (Dagboek). */
    padding-top: calc(var(--safe-top) + var(--embed-top, 0px));
    display: none;
    z-index: 5;
  }
  .embed.on {
    display: block;
  }
  iframe {
    display: block;
    width: 100%;
    height: 100%;
    border: 0;
  }
</style>
