import type { RecordModel } from "pocketbase";
import { pb } from "./sync";

export type ItemType = "dagelijks" | "einddoel" | "trofee";
export type Difficulty = "makkelijk" | "gemiddeld" | "moeilijk";

export interface Category {
  id: string;
  name: string;
  icon: string;
}

export interface Item {
  id: string;
  category: string;
  text: string;
  type: ItemType;
  difficulty: Difficulty;
  xp_value: number;
  completed: boolean;
  completed_at: string;
  // Running total of XP this item has ever earned — see pb_hooks/xp.pb.js.
  // Unlike `completed`, this survives a "dagelijks" item resetting for a new
  // day, so it's what the frontend sums for a user's total XP.
  total_xp_earned: number;
  // "YYYY-MM-DD" — for a "dagelijks" item, whether it's done *today* is
  // `completed && last_completed_date === today`, compared as plain
  // strings (not parsed as dates — see pb_hooks/xp.pb.js for why).
  last_completed_date: string;
  // A repeatable item (usually an einddoel/trofee that can genuinely be
  // done more than once) can be logged again and again — completion_count
  // tracks how many times, and total_xp_earned is always xp_value *
  // completion_count for it (see pb_hooks/xp.pb.js).
  repeatable: boolean;
  completion_count: number;
  // Consecutive-day counter for a "dagelijks" item, maintained by
  // pb_hooks/xp.pb.js. Reflects the streak as of the last save — a gap
  // since then isn't zeroed out here (no cron), so the frontend derives
  // whether it's still "alive" the same lazy way it derives "done today"
  // (see isDoneToday/effectiveStreak in App.tsx).
  streak_count: number;
  // Backbone linking for the Doelen page's track view (see
  // pb_hooks/xp.pb.js and App.tsx's TracksSection): an einddoel "trede"
  // points at the trofee item it's a step toward via linked_trophy, and
  // step_order places it within that backbone. Empty for a "los" item
  // with no fixed backbone position.
  linked_trophy: string;
  step_order: number;
  // Optional left-hand row label for a trofee that anchors a backbone
  // (e.g. "Nederlands"), used when a category has several backbones side
  // by side. Meaningless on a non-trofee item.
  track_label: string;
  created: string;
}

const DEFAULT_CATEGORIES: { name: string; icon: string }[] = [
  { name: "Gezondheid", icon: "💪" },
  { name: "Werk", icon: "💼" },
  { name: "Leren", icon: "📚" },
  { name: "Financieel", icon: "💰" },
];

export async function listCategories(): Promise<Category[]> {
  const userId = pb.authStore.record?.id;
  if (!userId) throw new Error("Not authenticated");
  const records = await pb.collection("categories").getFullList({
    filter: pb.filter("owner = {:userId}", { userId }),
    sort: "name",
  });
  return records.map((r) => ({ id: r.id, name: r.name, icon: r.icon }));
}

// Creates the starter category set for a user who has none yet. Safe to
// call every login — it only acts when the list is empty.
export async function ensureDefaultCategories(): Promise<Category[]> {
  const existing = await listCategories();
  if (existing.length > 0) return existing;

  const userId = pb.authStore.record?.id;
  if (!userId) throw new Error("Not authenticated");

  const created = await Promise.all(
    DEFAULT_CATEGORIES.map((c) =>
      pb.collection("categories").create({ owner: userId, name: c.name, icon: c.icon }),
    ),
  );
  return created.map((r) => ({ id: r.id, name: r.name, icon: r.icon }));
}

export async function createCategory(name: string, icon: string): Promise<Category> {
  const userId = pb.authStore.record?.id;
  if (!userId) throw new Error("Not authenticated");
  const record = await pb.collection("categories").create({ owner: userId, name, icon });
  return { id: record.id, name: record.name, icon: record.icon };
}

export async function updateCategory(id: string, patch: { name?: string; icon?: string }): Promise<Category> {
  const record = await pb.collection("categories").update(id, patch);
  return { id: record.id, name: record.name, icon: record.icon };
}

export async function deleteCategory(id: string): Promise<void> {
  await pb.collection("categories").delete(id);
}

function toItem(r: RecordModel): Item {
  return {
    id: r.id,
    category: r.category,
    text: r.text,
    type: r.type,
    difficulty: r.difficulty,
    xp_value: r.xp_value,
    completed: r.completed,
    completed_at: r.completed_at,
    total_xp_earned: r.total_xp_earned || 0,
    last_completed_date: r.last_completed_date || "",
    repeatable: !!r.repeatable,
    completion_count: r.completion_count || 0,
    streak_count: r.streak_count || 0,
    linked_trophy: r.linked_trophy || "",
    step_order: r.step_order || 0,
    track_label: r.track_label || "",
    created: r.created,
  };
}

export async function listItems(): Promise<Item[]> {
  const userId = pb.authStore.record?.id;
  if (!userId) throw new Error("Not authenticated");
  const records = await pb.collection("items").getFullList({
    filter: pb.filter("owner = {:userId}", { userId }),
    sort: "-created",
  });
  return records.map(toItem);
}

export async function createItem(input: {
  category: string;
  text: string;
  type: ItemType;
  difficulty: Difficulty;
  repeatable?: boolean;
  linked_trophy?: string;
  step_order?: number;
  track_label?: string;
}): Promise<Item> {
  const userId = pb.authStore.record?.id;
  if (!userId) throw new Error("Not authenticated");
  const record = await pb.collection("items").create({
    owner: userId,
    category: input.category,
    text: input.text,
    type: input.type,
    difficulty: input.difficulty,
    repeatable: input.repeatable ?? false,
    completed: false,
    linked_trophy: input.linked_trophy || null,
    step_order: input.step_order ?? 0,
    track_label: input.track_label || "",
  });
  return toItem(record);
}

// xp_value, completed_at and total_xp_earned are recomputed/stamped
// server-side by pb_hooks/xp.pb.js — the frontend only ever toggles
// `completed`, and for a "dagelijks" item that means "done today", not
// "done forever" (see the hook for how daily resets work).
export async function setItemCompleted(id: string, completed: boolean): Promise<Item> {
  const record = await pb.collection("items").update(id, { completed });
  return toItem(record);
}

// For a repeatable item: log one more completion (or undo the last one by
// passing count - 1). total_xp_earned is recomputed server-side from
// completion_count * xp_value — the frontend never sends XP directly.
export async function setItemCompletionCount(id: string, completion_count: number): Promise<Item> {
  const record = await pb.collection("items").update(id, { completion_count: Math.max(0, completion_count) });
  return toItem(record);
}

// xp_value is still recomputed server-side even on a plain content edit,
// since type/difficulty may have changed too.
export async function updateItem(
  id: string,
  patch: Partial<{
    text: string;
    category: string;
    type: ItemType;
    difficulty: Difficulty;
    repeatable: boolean;
    linked_trophy: string;
    step_order: number;
    track_label: string;
  }>,
): Promise<Item> {
  const { linked_trophy, ...rest } = patch;
  const record = await pb.collection("items").update(id, {
    ...rest,
    ...(linked_trophy !== undefined ? { linked_trophy: linked_trophy || null } : {}),
  });
  return toItem(record);
}

export async function deleteItem(id: string): Promise<void> {
  await pb.collection("items").delete(id);
}
