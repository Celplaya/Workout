<script lang="ts">
  import { STAGE_SVGS } from '../lib/character';
  import { MAX_STAGE } from '../lib/goals';

  // Het journey-poppetje; de tekeningen komen ongewijzigd uit de oude app.
  let { stage, size = 120 }: { stage: number; size?: number } = $props();
  const svg = $derived(STAGE_SVGS[Math.max(0, Math.min(MAX_STAGE, stage))]);
</script>

<div class="character" style:width="{size}px" style:height="{size * 1.375}px" aria-hidden="true">
  {@html svg}
</div>

<style>
  .character {
    flex: none;
  }
</style>
