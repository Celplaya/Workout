<script lang="ts">
  import JourneyNav from '../components/JourneyNav.svelte';
  import { markStale } from '../components/Embed.svelte';
  import { remove, save, store } from '../lib/data.svelte';
  import { DIFFICULTY_META, TYPE_META, previewXp } from '../lib/goals';
  import { newId } from '../lib/id';
  import { userId } from '../lib/pb';
  import { showToast } from '../lib/toast.svelte';
  import type { Category, Difficulty, Item, ItemType } from '../lib/types';

  // Journey → Beheren: doelen en categorieën toevoegen, wijzigen en verwijderen
  // (wat eerst "Admin" heette in de oude journey-app).

  const TYPES: ItemType[] = ['dagelijks', 'einddoel', 'trofee'];
  const DIFFS: Difficulty[] = ['makkelijk', 'gemiddeld', 'moeilijk'];

  const categories = $derived([...store.categories].sort((a, b) => a.name.localeCompare(b.name)));

  // ---- formulier (nieuw of bewerken) ----
  let editing = $state<Item | null>(null);
  let text = $state('');
  let category = $state('');
  let type = $state<ItemType>('dagelijks');
  let difficulty = $state<Difficulty>('makkelijk');
  let repeatable = $state(false);
  let linkedTrophy = $state('');
  let stepOrder = $state(1);
  let trackLabel = $state('');
  let error = $state('');

  // Standaard de eerste categorie, zodat het veld nooit leeg lijkt.
  $effect(() => {
    if (!category && categories[0]) category = categories[0].id;
  });
  const activeCategory = $derived(category || categories[0]?.id || '');
  const trophyOptions = $derived(store.items.filter((i) => i.type === 'trofee' && i.category === activeCategory && i.id !== editing?.id));

  function reset() {
    editing = null;
    text = '';
    type = 'dagelijks';
    difficulty = 'makkelijk';
    repeatable = false;
    linkedTrophy = '';
    stepOrder = 1;
    trackLabel = '';
    error = '';
  }

  function edit(it: Item) {
    editing = it;
    text = it.text;
    category = it.category;
    type = it.type;
    difficulty = it.difficulty;
    repeatable = it.repeatable;
    linkedTrophy = it.linked_trophy;
    stepOrder = it.step_order || 1;
    trackLabel = it.track_label;
    error = '';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function submit() {
    error = '';
    if (!text.trim()) return (error = 'Geef het doel een naam.');
    if (!activeCategory) return (error = 'Maak eerst een categorie aan.');
    const fields = {
      text: text.trim(),
      category: activeCategory,
      type,
      difficulty,
      repeatable: type === 'dagelijks' ? false : repeatable,
      linked_trophy: type === 'einddoel' ? linkedTrophy : '',
      step_order: type === 'einddoel' && linkedTrophy ? stepOrder : 0,
      track_label: type === 'trofee' ? trackLabel.trim() : '',
      xp_value: previewXp(type, difficulty),
    };
    if (editing) {
      await save('items', { ...editing, ...fields });
      showToast('Doel bijgewerkt');
    } else {
      await save('items', {
        id: newId(),
        owner: userId(),
        completed: false,
        completed_at: '',
        total_xp_earned: 0,
        last_completed_date: '',
        completion_count: 0,
        streak_count: 0,
        ...fields,
      });
      showToast('Doel toegevoegd');
    }
    markStale('journey');
    reset();
  }

  async function del(it: Item) {
    const steps = store.items.filter((i) => i.linked_trophy === it.id).length;
    const extra = steps ? ` De ${steps} treden die erheen leiden blijven bestaan als losse doelen.` : '';
    if (!confirm(`"${it.text}" verwijderen? De XP die het opleverde gaat er ook af.${extra}`)) return;
    for (const s of store.items.filter((i) => i.linked_trophy === it.id)) await save('items', { ...s, linked_trophy: '', step_order: 0 });
    await remove('items', it.id);
    if (editing?.id === it.id) reset();
    markStale('journey');
  }

  // ---- categorieën ----
  let catName = $state('');
  let catIcon = $state('⭐');
  let editCat = $state<Category | null>(null);

  async function saveCategory() {
    if (!catName.trim()) return;
    if (editCat) await save('categories', { ...editCat, name: catName.trim(), icon: catIcon.trim() || '⭐' });
    else await save('categories', { id: newId(), owner: userId(), name: catName.trim(), icon: catIcon.trim() || '⭐' });
    catName = '';
    catIcon = '⭐';
    editCat = null;
    markStale('journey');
  }

  async function delCategory(c: Category) {
    if (store.items.some((i) => i.category === c.id)) {
      showToast('Verplaats of verwijder eerst de doelen in deze categorie', '', 4000);
      return;
    }
    if (!confirm(`Categorie "${c.name}" verwijderen?`)) return;
    await remove('categories', c.id);
    markStale('journey');
  }

  const order = (t: ItemType) => TYPES.indexOf(t);
</script>

<div class="page">
  <JourneyNav />

  <section class="card stack">
    <span class="eyebrow">{editing ? 'Doel bewerken' : 'Nieuw doel'}</span>
    <input class="field" bind:value={text} placeholder="Bijv. 10 min mediteren" onkeydown={(e) => e.key === 'Enter' && submit()} />
    <select class="field" bind:value={category} aria-label="Categorie">
      {#each categories as c (c.id)}<option value={c.id}>{c.icon} {c.name}</option>{/each}
    </select>
    <div class="segmented">
      {#each TYPES as t (t)}
        <button class:on={type === t} onclick={() => (type = t)}>{TYPE_META[t].icon} {t === 'dagelijks' ? 'Dagelijks' : t === 'einddoel' ? 'Einddoel' : 'Trofee'}</button>
      {/each}
    </div>
    <div class="segmented">
      {#each DIFFS as d (d)}
        <button class:on={difficulty === d} onclick={() => (difficulty = d)}>{DIFFICULTY_META[d].icon} {DIFFICULTY_META[d].label}</button>
      {/each}
    </div>
    {#if type !== 'dagelijks'}
      <label class="toggle"><input type="checkbox" bind:checked={repeatable} /> Herhaalbaar (vaker af te vinken, bijv. "klant gesproken")</label>
    {/if}
    {#if type === 'einddoel' && trophyOptions.length}
      <label class="small muted" for="lt">Trede op weg naar trofee (optioneel)</label>
      <select id="lt" class="field" bind:value={linkedTrophy}>
        <option value="">— los einddoel —</option>
        {#each trophyOptions as t (t.id)}<option value={t.id}>🏆 {t.text}</option>{/each}
      </select>
      {#if linkedTrophy}
        <label class="small muted" for="so">Stap nummer</label>
        <input id="so" class="field" type="number" min="1" bind:value={stepOrder} />
      {/if}
    {/if}
    {#if type === 'trofee'}
      <label class="small muted" for="tl">Rijlabel (optioneel, bij meerdere trofeeën in één categorie)</label>
      <input id="tl" class="field" bind:value={trackLabel} placeholder="Bijv. Nederlands" />
    {/if}
    <span class="small muted">Levert {previewXp(type, difficulty)} XP op{type === 'dagelijks' ? ' per dag' : ''}. Een gemiste dag kost hetzelfde.</span>
    {#if error}<p class="small down">{error}</p>{/if}
    <div class="two">
      <button class="btn primary" onclick={submit}>{editing ? 'Opslaan' : 'Toevoegen'}</button>
      {#if editing}<button class="btn" onclick={reset}>Annuleren</button>{/if}
    </div>
  </section>

  {#each categories as c (c.id)}
    {@const list = store.items.filter((i) => i.category === c.id).sort((a, b) => order(a.type) - order(b.type) || a.text.localeCompare(b.text))}
    <section class="list">
      <div class="row head">
        <span class="eyebrow">{c.icon} {c.name}</span>
        <span class="small muted">{list.length}</span>
      </div>
      {#each list as it (it.id)}
        <div class="row item" class:active={editing?.id === it.id}>
          <button class="item-main" onclick={() => edit(it)}>
            <span>{TYPE_META[it.type].icon}</span>
            <span class="text">{it.text}{it.repeatable ? ' ↻' : ''}</span>
            <span class="small muted num">{it.xp_value} XP</span>
          </button>
          <button class="del" onclick={() => del(it)} aria-label="Verwijderen">✕</button>
        </div>
      {:else}
        <div class="row"><span class="small muted">Nog leeg</span></div>
      {/each}
    </section>
  {/each}

  <section class="card stack">
    <span class="eyebrow">{editCat ? 'Categorie bewerken' : 'Categorieën'}</span>
    <div class="cat-row">
      <input class="field icon-field" bind:value={catIcon} maxlength="4" aria-label="Icoon" />
      <input class="field" bind:value={catName} placeholder="Naam, bijv. Gezondheid" onkeydown={(e) => e.key === 'Enter' && saveCategory()} />
    </div>
    <div class="two">
      <button class="btn" onclick={saveCategory} disabled={!catName.trim()}>{editCat ? 'Opslaan' : 'Categorie toevoegen'}</button>
      {#if editCat}<button class="btn ghost" onclick={() => { editCat = null; catName = ''; catIcon = '⭐'; }}>Annuleren</button>{/if}
    </div>
    <div class="chips">
      {#each categories as c (c.id)}
        <span class="chip">
          <button onclick={() => { editCat = c; catName = c.name; catIcon = c.icon || '⭐'; }}>{c.icon} {c.name}</button>
          <button class="x" onclick={() => delCategory(c)} aria-label="Verwijderen">×</button>
        </span>
      {/each}
    </div>
  </section>
</div>

<style>
  .segmented button {
    font-size: 14px;
  }
  .toggle {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 15px;
  }
  .toggle input {
    width: 20px;
    height: 20px;
    accent-color: var(--accent);
  }
  .two {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .two .btn:only-child {
    grid-column: 1 / -1;
  }
  .head {
    min-height: 44px;
  }
  .item {
    padding: 0 8px 0 0;
  }
  .item.active {
    background: var(--surface-2);
  }
  .item-main {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 14px 16px;
    text-align: left;
  }
  .item-main .text {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .del {
    color: var(--muted);
    padding: 10px;
  }
  .cat-row {
    display: flex;
    gap: 8px;
  }
  .icon-field {
    width: 64px;
    flex: none;
    text-align: center;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .x {
    color: var(--muted);
    font-size: 16px;
    padding: 0 2px;
  }
</style>
