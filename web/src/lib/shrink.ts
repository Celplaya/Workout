// "Kleiner maken in plaats van missen": mis je een dagelijks doel 3× in 7 dagen,
// dan vraagt de app waarom en stelt hij een mini-versie voor die óók telt.
//
// Het doel zelf wordt NIET hernoemd: automatisch afvinken gaat op naam (Garmin:
// "10 min mediteren", Wortschatz: "Duits oefenen", Training, Koran lezen, de les).
// De mini-versie staat ernaast in journey_state.data.mini; afvinken doe je zelf.

import { addDays, isoDate, parseDate } from './dates';
import type { JourneyData } from './journal';
import { prayerKeyForText } from './prayer-windows';

export const SHRINK_AFTER = 3; // keer gemist
export const SHRINK_DAYS = 7; // binnen zoveel dagen
export const SNOOZE_DAYS = 7; // na "zo laten" of na een mini-versie: zo lang niet opnieuw vragen

export const REASONS = [
  { key: 'tijd', label: 'Geen tijd', hint: 'Een mini-versie past bijna altijd nog ergens tussen.' },
  { key: 'vergeten', label: 'Vergeten', hint: 'Koppel het aan iets vasts, bijv. direct na Sabah of na het tandenpoetsen.' },
  { key: 'groot', label: 'Te groot', hint: 'Begin klein. Doe je meer, dan is dat bonus.' },
  { key: 'zin', label: 'Geen zin', hint: 'Spreek af dat je alleen begint. Twee minuten, daarna mag je stoppen.' },
] as const;
export type Reason = (typeof REASONS)[number]['key'];

export interface MiniGoal {
  text: string;
  since: string;
  reason?: Reason;
}

export interface ShrinkData {
  /** Mini-versies per item-id. */
  mini?: Record<string, MiniGoal>;
  /** Item-id → datum tot wanneer we niet opnieuw vragen. */
  shrinkSnooze?: Record<string, string>;
  /** Kort logboek van gekozen redenen (voor later inzicht). */
  missReasons?: { item: string; date: string; reason: Reason }[];
}

interface MissLike {
  item_id: string;
  date: string;
  text: string;
}
interface ItemLike {
  id: string;
  text: string;
  type: string;
}

export interface ShrinkCandidate {
  id: string;
  text: string;
  misses: number;
  suggestion: string;
}

/** Kleinere versie van een doel: getallen gedeeld door 3 (10 → 3), anders een mini van 2 minuten. */
export function smaller(text: string): string {
  const m = text.match(/\d+/);
  if (m) {
    const n = Number(m[0]);
    const k = n <= 2 ? 1 : Math.max(1, Math.round(n / 3));
    if (k < n) return text.slice(0, m.index) + k + text.slice(m.index! + m[0].length);
  }
  return `${text} — 2 minuten`;
}

/** Het doel dat nu een kleinere versie verdient (meest gemist eerst), of null. */
export function shrinkCandidate(misses: MissLike[], items: ItemLike[], data: ShrinkData | null | undefined, today: string): ShrinkCandidate | null {
  const from = isoDate(addDays(parseDate(today), -SHRINK_DAYS));
  const count = new Map<string, number>();
  for (const p of misses) {
    if (p.date < from || p.date >= today) continue;
    const since = data?.mini?.[p.item_id]?.since;
    if (since && p.date < since) continue; // gemist vóórdat er een mini-versie was
    count.set(p.item_id, (count.get(p.item_id) ?? 0) + 1);
  }
  const ranked = [...count.entries()].sort((a, b) => b[1] - a[1]);
  for (const [id, n] of ranked) {
    if (n < SHRINK_AFTER) break;
    const item = items.find((i) => i.id === id && i.type === 'dagelijks');
    if (!item) continue;
    if (prayerKeyForText(item.text)) continue; // gebeden maak je niet kleiner; werk telt al apart
    const snooze = data?.shrinkSnooze?.[id];
    if (snooze && snooze > today) continue;
    const current = data?.mini?.[id]?.text;
    return { id, text: item.text, misses: n, suggestion: smaller(current ?? item.text) };
  }
  return null;
}

const snoozeUntil = (today: string) => isoDate(addDays(parseDate(today), SNOOZE_DAYS));

export function withMini(d: JourneyData, id: string, text: string, today: string, reason?: Reason): JourneyData & ShrinkData {
  const s = d as JourneyData & ShrinkData;
  return {
    ...d,
    mini: { ...(s.mini ?? {}), [id]: { text: text.trim(), since: today, ...(reason ? { reason } : {}) } },
    shrinkSnooze: { ...(s.shrinkSnooze ?? {}), [id]: snoozeUntil(today) },
    missReasons: reason ? [...(s.missReasons ?? []), { item: id, date: today, reason }].slice(-100) : s.missReasons,
  };
}

export function withSnooze(d: JourneyData, id: string, today: string, reason?: Reason): JourneyData & ShrinkData {
  const s = d as JourneyData & ShrinkData;
  return {
    ...d,
    shrinkSnooze: { ...(s.shrinkSnooze ?? {}), [id]: snoozeUntil(today) },
    missReasons: reason ? [...(s.missReasons ?? []), { item: id, date: today, reason }].slice(-100) : s.missReasons,
  };
}

export function withoutMini(d: JourneyData, id: string): JourneyData & ShrinkData {
  const s = d as JourneyData & ShrinkData;
  const mini = { ...(s.mini ?? {}) };
  delete mini[id];
  return { ...d, mini };
}
