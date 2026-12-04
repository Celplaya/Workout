// Een nieuw dagelijks doel aanmaken (vanuit Ideeën of een gehouden experiment).

import { save, store } from './data.svelte';
import { previewXp } from './goals';
import { newId } from './id';
import { userId } from './pb';

/** Maakt een dagelijks doel aan in de categorie die bij `prefer` past (anders de eerste). Geeft false zonder categorieën. */
export async function addDailyGoal(text: string, prefer?: RegExp): Promise<boolean> {
  const cats = store.categories;
  const category = (prefer && cats.find((c) => prefer.test(c.name))) || cats[0];
  if (!category) return false;
  await save('items', {
    id: newId(),
    owner: userId(),
    category: category.id,
    text: text.trim(),
    type: 'dagelijks',
    difficulty: 'makkelijk',
    completed: false,
    completed_at: '',
    total_xp_earned: 0,
    last_completed_date: '',
    completion_count: 0,
    streak_count: 0,
    repeatable: false,
    linked_trophy: '',
    step_order: 0,
    track_label: '',
    xp_value: previewXp('dagelijks', 'makkelijk'),
  });
  return true;
}
