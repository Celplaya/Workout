// Journey-doelen: dezelfde regels als de oude journey-app (apps/journey/src/App.tsx)
// en de server (pb_hooks/xp.pb.js). De server is de bron van waarheid voor XP,
// reeksen en straffen; hier staat alleen wat de app nodig heeft om te tonen en
// om een afvinkactie alvast lokaal (offline) te laten zien.

import { addDays, isoDate } from './dates';
import type { Item, ItemType, Difficulty } from './types';

export const BASE_XP: Record<ItemType, number> = { dagelijks: 5, einddoel: 200, trofee: 400 };
export const DIFFICULTY_MULTIPLIER: Record<Difficulty, number> = { makkelijk: 1, gemiddeld: 2, moeilijk: 3 };

export const TYPE_META: Record<ItemType, { label: string; icon: string }> = {
  dagelijks: { label: 'Dagelijks doel', icon: '✅' },
  einddoel: { label: 'Einddoel (trede)', icon: '🌟' },
  trofee: { label: 'Trofee', icon: '🏆' },
};

export const DIFFICULTY_META: Record<Difficulty, { label: string; icon: string }> = {
  makkelijk: { label: 'Makkelijk', icon: '🙂' },
  gemiddeld: { label: 'Gemiddeld', icon: '😐' },
  moeilijk: { label: 'Moeilijk', icon: '🔥' },
};

export function previewXp(type: ItemType, difficulty: Difficulty): number {
  return BASE_XP[type] * DIFFICULTY_MULTIPLIER[difficulty];
}

export const today = (now = new Date()) => isoDate(now);
const yesterday = (now = new Date()) => isoDate(addDays(now, -1));

/** Dagelijks: vandaag gedaan. Herhaalbaar: altijd "beschikbaar". Anders: `completed`. */
export function isDoneToday(item: Item, now = new Date()): boolean {
  if (item.repeatable) return true;
  if (item.type !== 'dagelijks') return item.completed;
  return item.completed && item.last_completed_date === today(now);
}

/**
 * Reeks zoals de app hem toont: geldig als het doel vandaag of gisteren is
 * gedaan. (De server zet hem bij een gemiste dag op 0, zie strict_lib.js; vrije
 * dagen overbrugt de server al bij het afvinken.)
 */
export function effectiveStreak(item: Item, now = new Date()): number {
  if (item.type !== 'dagelijks') return 0;
  const last = item.last_completed_date;
  return last === today(now) || last === yesterday(now) ? item.streak_count || 0 : 0;
}

/** Een trofee met treden ontgrendelt als alle treden af zijn; zonder treden telt zijn eigen vinkje. */
export function isTrophyUnlocked(trophy: Item, all: Item[]): boolean {
  const steps = all.filter((i) => i.linked_trophy === trophy.id);
  return steps.length ? steps.every((s) => s.completed) : trophy.completed;
}

// ---- level en stadium ----

const XP_CURVE_BASE = 100;
export function xpForLevel(n: number): number {
  return Math.round(XP_CURVE_BASE * Math.pow(n, 1.5));
}

export function levelFromXp(totalXp: number) {
  let level = 0;
  while (xpForLevel(level + 1) <= totalXp) level++;
  return { level, xpIntoLevel: totalXp - xpForLevel(level), xpForNext: xpForLevel(level + 1) - xpForLevel(level) };
}

const STAGE_SIZE = 5;
export const MAX_STAGE = 4;
export function stageFromLevel(level: number): number {
  return Math.min(MAX_STAGE, Math.floor(level / STAGE_SIZE));
}

export const STAGE_LABELS = ['Stadium 1 — Basis', 'Stadium 2 — Oplading', 'Stadium 3 — Super', 'Stadium 4 — Max', 'Stadium 5 — Legendarisch'];

export function totalXp(items: Item[], legacyDailyXp = 0): number {
  return items.reduce((s, i) => s + (i.total_xp_earned || 0), 0) + legacyDailyXp;
}

export function xpByCategory(items: Item[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const i of items) out[i.category] = (out[i.category] ?? 0) + (i.total_xp_earned || 0);
  return out;
}

// ---- tracks per categorie ----

export interface Backbone {
  trophy: Item;
  steps: Item[];
  unlocked: boolean;
}

export interface Track {
  backbones: Backbone[];
  loose: Item[];
  done: number;
  total: number;
  /** "treden" als er backbones zijn, anders "doelen" */
  unit: 'treden' | 'doelen';
  trophiesUnlocked: number;
  trophies: number;
}

/** Zelfde indeling als CategoryTrackCard in de oude app. `items` = niet-dagelijkse doelen van één categorie. */
export function trackFor(items: Item[]): Track {
  const trophies = items.filter((i) => i.type === 'trofee');
  const steps = items.filter((i) => i.type === 'einddoel');
  const byTrophy = new Map<string, Item[]>();
  for (const s of steps) {
    if (!s.linked_trophy) continue;
    byTrophy.set(s.linked_trophy, [...(byTrophy.get(s.linked_trophy) ?? []), s]);
  }
  const backbones = trophies
    .filter((t) => byTrophy.has(t.id))
    .map((t) => ({
      trophy: t,
      steps: [...byTrophy.get(t.id)!].sort((a, b) => (a.step_order || 0) - (b.step_order || 0)),
      unlocked: isTrophyUnlocked(t, items),
    }));
  const backboneIds = new Set(backbones.map((b) => b.trophy.id));
  const loose = items.filter((i) => (i.type === 'einddoel' ? !i.linked_trophy : !backboneIds.has(i.id)));
  const has = backbones.length > 0;
  const total = has ? backbones.reduce((s, b) => s + b.steps.length + 1, 0) : items.length;
  const done = has
    ? backbones.reduce((s, b) => s + b.steps.filter((t) => t.completed).length + (b.unlocked ? 1 : 0), 0)
    : items.filter((i) => i.completed).length;
  return {
    backbones,
    loose,
    done,
    total,
    unit: has ? 'treden' : 'doelen',
    trophiesUnlocked: trophies.filter((t) => isTrophyUnlocked(t, items)).length,
    trophies: trophies.length,
  };
}

// ---- lokale (optimistische) afvinkacties; de server rekent het echt uit ----

export function toggledLocally(item: Item, done: boolean, now = new Date()): Item {
  const d = today(now);
  if (item.type === 'dagelijks') {
    const already = item.completed && item.last_completed_date === d;
    if (done && !already) {
      const continues = item.last_completed_date === yesterday(now);
      return {
        ...item,
        completed: true,
        last_completed_date: d,
        total_xp_earned: (item.total_xp_earned || 0) + item.xp_value,
        streak_count: continues ? (item.streak_count || 0) + 1 : 1,
      };
    }
    if (!done && already) {
      return {
        ...item,
        completed: false,
        last_completed_date: '',
        total_xp_earned: Math.max(0, (item.total_xp_earned || 0) - item.xp_value),
        streak_count: Math.max(0, (item.streak_count || 0) - 1),
      };
    }
    return item;
  }
  return { ...item, completed: done, total_xp_earned: done ? item.xp_value : 0 };
}

export function countedLocally(item: Item, delta: 1 | -1): Item {
  const count = Math.max(0, (item.completion_count || 0) + delta);
  return { ...item, completion_count: count, completed: count > 0, total_xp_earned: item.xp_value * count };
}
