<script lang="ts">
  // Quote van de dag (lib/quotes.ts): Engels, of Turks bij Turkse spreekwoorden.
  import { quoteFor } from '../lib/quotes';

  let { date }: { date: string } = $props();
  const q = $derived(quoteFor(date));
</script>

<section class="card stack quote">
  <span class="eyebrow">Quote of the day</span>
  <p class="q" lang={q.lang}>“{q.text}”</p>
  <span class="small muted">— {q.who}{q.src ? ` · ${q.src}` : ''}</span>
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
</style>
