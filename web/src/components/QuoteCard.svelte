<script lang="ts">
  // Quote van de dag (lib/quotes.ts). Taal volgt de instelling van Leren (NL, TR of beide).
  import { getLang } from '../lib/learn';
  import { quoteFor } from '../lib/quotes';

  let { date }: { date: string } = $props();
  const q = $derived(quoteFor(date));
  const lang = getLang();
</script>

<section class="card stack quote">
  <span class="eyebrow">Quote van de dag</span>
  {#if lang !== 'tr'}<p class="q">“{q.nl}”</p>{/if}
  {#if lang !== 'nl'}<p class="q" class:second={lang === 'both'}>“{q.tr}”</p>{/if}
  <span class="small muted">— {q.who} · {q.src}</span>
</section>

<style>
  .quote {
    border-left: 3px solid var(--accent);
  }
  .q {
    margin: 0;
    font-size: 19px;
    font-weight: 700;
    line-height: 1.4;
    letter-spacing: -0.01em;
  }
  .q.second {
    font-size: 16px;
    font-weight: 500;
    color: var(--muted);
  }
</style>
