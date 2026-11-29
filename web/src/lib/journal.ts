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

export const PROMPTS = [
  'Waar moest je vandaag om glimlachen?',
  'Waar ben je nu dankbaar voor?',
  'Wat was vandaag lastig, en wat heb je ervan geleerd?',
  'Beschrijf één kleine overwinning van vandaag.',
  'Wat zou je vandaag anders doen?',
  'Waar kijk je morgen naar uit?',
  'Hoe voel je je nu echt?',
  'Wat heb je vandaag voor iemand anders gedaan?',
  'Wat bracht je vandaag dichter bij je grote doel?',
];

export function promptFor(date: string): string {
  let h = 0;
  for (const ch of date) h = (h * 31 + ch.charCodeAt(0)) % 9973;
  return PROMPTS[h % PROMPTS.length];
}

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
