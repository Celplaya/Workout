// Dagboek (Journey → Dagboek): dezelfde gegevens en hetzelfde formaat als de
// oude journey-app, in het record `journey_state` (veld `data`). Zo hoeft er
// niets omgezet te worden en blijft de oude app als reserve werken.

import { addDays, isoDate, parseDate } from './dates';

export type Mood = '😊' | '😌' | '😔' | '😤' | '🥱' | '🤩';

export interface JournalEntry {
  /** Gelijk aan de datum: één stuk per dag. */
  id: string;
  date: string;
  title: string;
  content: string;
  mood: Mood;
  wordCount: number;
}

/** "Doelen van vandaag": vrije lijst die elke dag leeg begint, +10 XP per stuk. */
export interface DailyGoal {
  id: string;
  text: string;
  done: boolean;
}

export interface DailyFocus {
  date: string;
  text: string;
  goalId?: string;
}

export interface JourneyData {
  entries?: JournalEntry[];
  dailyGoals?: DailyGoal[];
  dailyGoalsDate?: string;
  dailyGoalXp?: number;
  northStar?: string;
  dailyFocus?: DailyFocus;
  [key: string]: unknown;
}

export const MAX_DAILY_GOALS = 5;
export const DAILY_GOAL_XP = 10;

export const MOODS: { emoji: Mood; label: string }[] = [
  { emoji: '🤩', label: 'Top' },
  { emoji: '😊', label: 'Goed' },
  { emoji: '😌', label: 'Rustig' },
  { emoji: '🥱', label: 'Moe' },
  { emoji: '😔', label: 'Down' },
  { emoji: '😤', label: 'Gestrest' },
];

export { PROMPTS, promptFor } from './journal-prompts';

// De oude app zette bij een lege start vier voorbeeldstukjes (Engels) in je
// dagboek. Die tonen we niet; ze blijven wel in de data staan.
const SAMPLE_TITLES = new Set(['A quieter Tuesday', 'Productive and proud', 'Rough around the edges', 'Weekend reset']);
export function isSample(e: JournalEntry): boolean {
  return ['1', '2', '3', '4'].includes(e.id) && SAMPLE_TITLES.has(e.title);
}

export function realEntries(data: JourneyData | null | undefined): JournalEntry[] {
  return (data?.entries ?? []).filter((e) => !isSample(e)).sort((a, b) => b.date.localeCompare(a.date));
}

export function countWords(text: string): number {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}

/** Dagen op rij geschreven, tot en met vandaag (of gisteren als vandaag nog leeg is). */
export function writingStreak(entries: JournalEntry[], today: string): number {
  const dates = new Set(entries.filter((e) => e.content.trim() || e.title.trim()).map((e) => e.date));
  let d = dates.has(today) ? today : isoDate(addDays(parseDate(today), -1));
  let n = 0;
  while (dates.has(d)) {
    n++;
    d = isoDate(addDays(parseDate(d), -1));
  }
  return n;
}

export function longDateNl(date: string): string {
  return parseDate(date).toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' });
}

export function shortDateNl(date: string): string {
  return parseDate(date).toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short' });
}

/** Stuk van vandaag opslaan (of bijwerken). Leeg = niet opslaan. */
export function withEntry(data: JourneyData, entry: Omit<JournalEntry, 'id' | 'wordCount'>): JourneyData {
  const wordCount = countWords(entry.content);
  const full: JournalEntry = { ...entry, id: entry.date, title: entry.title.trim() || longDateNl(entry.date), wordCount };
  const rest = (data.entries ?? []).filter((e) => e.date !== entry.date);
  return { ...data, entries: [full, ...rest] };
}

/** Doelen van vandaag; een lijst van een andere dag telt als leeg. */
export function dailyGoalsFor(data: JourneyData | null | undefined, today: string): DailyGoal[] {
  return data?.dailyGoalsDate === today ? (data.dailyGoals ?? []) : [];
}

// ---- terugkijken: per maand, zoeken, op deze dag ----

export interface MonthGroup {
  /** YYYY-MM */
  key: string;
  label: string;
  entries: JournalEntry[];
  words: number;
}

/** Stukjes per maand, nieuwste maand eerst (binnen een maand nieuwste eerst). */
export function byMonth(entries: JournalEntry[]): MonthGroup[] {
  const map = new Map<string, JournalEntry[]>();
  for (const e of [...entries].sort((a, b) => b.date.localeCompare(a.date))) {
    const k = e.date.slice(0, 7);
    if (!map.has(k)) map.set(k, []);
    map.get(k)!.push(e);
  }
  return [...map.entries()].map(([key, list]) => ({
    key,
    label: parseDate(key + '-01').toLocaleDateString('nl-NL', { month: 'long', year: 'numeric' }),
    entries: list,
    words: list.reduce((s, e) => s + (e.wordCount || countWords(e.content)), 0),
  }));
}

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Zoekt in titel en tekst (hoofdletters en accenten maken niet uit). Alle woorden moeten voorkomen. */
export function searchEntries(entries: JournalEntry[], query: string): JournalEntry[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return entries.filter((e) => {
    const hay = fold(`${e.title} ${e.content}`);
    return words.every((w) => hay.includes(w));
  });
}

/** Stukje tekst rond de eerste treffer, voor in de zoekresultaten. */
export function snippet(text: string, query: string, size = 90): { before: string; hit: string; after: string } {
  const w = fold(query).split(/\s+/).filter(Boolean)[0] ?? '';
  // fold() kan de lengte veranderen (ligaturen e.d.); daarom op de gefolde tekst zoeken per teken.
  const f = fold(text);
  const at = w ? f.indexOf(w) : -1;
  if (at < 0 || f.length !== text.length) return { before: text.slice(0, size) + (text.length > size ? '…' : ''), hit: '', after: '' };
  const start = Math.max(0, at - Math.floor(size / 2));
  const end = Math.min(text.length, at + w.length + Math.floor(size / 2));
  return {
    before: (start > 0 ? '…' : '') + text.slice(start, at),
    hit: text.slice(at, at + w.length),
    after: text.slice(at + w.length, end) + (end < text.length ? '…' : ''),
  };
}

/** Wat je een week, een maand en een jaar geleden op deze dag schreef. */
export function onThisDay(entries: JournalEntry[], today: string): { label: string; entry: JournalEntry }[] {
  const t = parseDate(today);
  const monthAgo = new Date(t.getFullYear(), t.getMonth() - 1, t.getDate());
  const yearAgo = new Date(t.getFullYear() - 1, t.getMonth(), t.getDate());
  const out: { label: string; entry: JournalEntry }[] = [];
  const add = (label: string, d: Date, wantDay: number) => {
    if (d.getDate() !== wantDay) return; // bv. 31 maart → geen 31 februari
    const e = entries.find((x) => x.date === isoDate(d) && (x.content.trim() || x.title.trim()));
    if (e) out.push({ label, entry: e });
  };
  add('Een week geleden', addDays(t, -7), addDays(t, -7).getDate());
  add('Een maand geleden', monthAgo, t.getDate());
  add('Een jaar geleden', yearAgo, t.getDate());
  return out;
}
