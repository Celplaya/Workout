// Leest en schrijft journey's doelen en Wortschatz' voortgang voor het
// gecombineerde Vandaag-scherm. Die data hoort bij de ingebedde apps (tabs
// Journey en Woorden), dus hier gaat alles direct via PocketBase en niet via
// de offline-opslag van de trainingsapp.
//
// Alle dagen in Nederlandse tijd (lokale tijd van het toestel), net als
// journey, Wortschatz en de server-hooks (pb_hooks/time_lib.js).

import { addDays, isoDate, parseDate } from './dates';
import { save, store } from './data.svelte';
import { isDoneToday, toggledLocally } from './goals';
import { newId } from './id';
import type { DailyFocus, JourneyData } from './journal';
import type { JourneyState } from './types';
import { germanToday, normalize } from './words';
import { pb, userId } from './pb';

export const localToday = () => isoDate(new Date());
const localYesterday = () => isoDate(addDays(new Date(), -1));

// ---- gemiste doelen (strengere journey, zie pb_hooks/strict_lib.js) ----

export interface Penalty {
  id: string;
  item_id: string;
  date: string;
  text: string;
  xp: number;
  streak_lost: number;
}

/** Straffen van de afgelopen 7 dagen. */
export async function recentPenalties(): Promise<Penalty[]> {
  return pb.collection('penalties').getFullList<Penalty>({
    filter: pb.filter('user = {:u} && date >= {:d}', { u: userId(), d: isoDate(addDays(new Date(), -7)) }),
    sort: '-date',
  });
}

export function yesterdayStr() {
  return localYesterday();
}

/** Deze week (ma t/m vandaag) en vorige week: afgevinkte dagelijkse doelen vs. gemiste. */
export async function weekScore(): Promise<{ done: number; missed: number; lastDone: number; lastMissed: number }> {
  const now = new Date();
  const monday = isoDate(addDays(now, -((now.getDay() + 6) % 7)));
  const lastMonday = isoDate(addDays(parseDate(monday), -7));
  const f = pb.filter('user = {:u} && date >= {:d}', { u: userId(), d: lastMonday });
  const [comps, pens] = await Promise.all([
    pb.collection('completions').getFullList<{ type: string; date: string }>({ filter: f, fields: 'type,date' }),
    pb.collection('penalties').getFullList<{ date: string }>({ filter: f, fields: 'date' }),
  ]);
  const daily = comps.filter((c) => c.type === 'dagelijks');
  return {
    done: daily.filter((c) => c.date >= monday).length,
    missed: pens.filter((p) => p.date >= monday).length,
    lastDone: daily.filter((c) => c.date < monday).length,
    lastMissed: pens.filter((p) => p.date < monday).length,
  };
}

/** Percentage gehaald, of null zonder gegevens. */
export const pctOf = (done: number, missed: number) => (done + missed ? Math.round((done / (done + missed)) * 100) : null);

// ---- vrije dagen ----

export interface RestDay {
  id: string;
  date: string;
  reason: string;
}

export async function restDays(fromDate: string): Promise<RestDay[]> {
  return pb.collection('rest_days').getFullList<RestDay>({
    filter: pb.filter('user = {:u} && date >= {:d}', { u: userId(), d: fromDate }),
    sort: 'date',
  });
}

export async function addRestDays(dates: string[], reason: string): Promise<void> {
  for (const date of dates) {
    try {
      await pb.collection('rest_days').create({ user: userId(), date, reason });
    } catch (e) {
      // Bestaat al (unieke index): prima.
      const err = e as { status?: number };
      if (err.status !== 400) throw e;
    }
  }
}

export async function removeRestDay(id: string): Promise<void> {
  await pb.collection('rest_days').delete(id);
}

// ---- groot doel en dagvraag (journey_state, via de offline-opslag) ----

export interface Focus {
  northStar: string;
  today: DailyFocus | null;
  /** XP van de "doelen van vandaag" uit het dagboek (telt mee voor je level). */
  legacyXp: number;
}

export function journeyRecord(): JourneyState | null {
  return store.journey_state[0] ?? null;
}

export function focusFrom(rec: JourneyState | null, localDate: string): Focus | null {
  if (!rec) return null;
  const data = rec.data ?? {};
  const f = data.dailyFocus;
  return {
    northStar: String(data.northStar ?? ''),
    today: f && f.date === localDate && String(f.text ?? '').trim() ? f : null,
    legacyXp: Number(data.dailyGoalXp ?? 0) || 0,
  };
}

/** Wijzig journey's data; maakt het record aan als het nog niet bestaat. */
export async function updateJourneyData(fn: (d: JourneyData) => JourneyData): Promise<void> {
  const rec = journeyRecord();
  const data = fn({ ...(rec?.data ?? {}) });
  await save('journey_state', rec ? { ...rec, data } : { id: newId(), owner: userId(), data });
}

export async function saveDailyFocus(localDate: string, text: string): Promise<void> {
  await updateJourneyData((d) => ({ ...d, dailyFocus: { date: localDate, text: text.trim() } }));
}

export async function saveNorthStar(text: string): Promise<void> {
  await updateJourneyData((d) => ({ ...d, northStar: text.trim() || undefined }));
}

// ---- avondherinnering (ntfy) ----

export interface Reminder {
  id: string;
  user: string;
  enabled: boolean;
  time: string;
  ntfy_url: string;
  topic: string;
  token: string;
  app_url: string;
  journal_enabled: boolean;
  journal_time: string;
}

export async function getReminder(): Promise<Reminder | null> {
  const list = await pb.collection('reminders').getList<Reminder>(1, 1, { filter: pb.filter('user = {:u}', { u: userId() }) });
  return list.items[0] ?? null;
}

export async function saveReminder(r: Omit<Reminder, 'id' | 'user'>, id?: string): Promise<Reminder> {
  const body = { ...r, user: userId() };
  return id ? pb.collection('reminders').update<Reminder>(id, body) : pb.collection('reminders').create<Reminder>(body);
}

export async function testMonth(): Promise<unknown> {
  return pb.send('/api/journey/month-test', { method: 'POST' });
}

export async function testReminder(week = false, journal = false): Promise<{ open?: string[]; week?: unknown }> {
  return pb.send('/api/journey/reminder-test', { method: 'POST', body: { week, journal } });
}

/**
 * Vink een dagelijks doel op naam af (via de offline-opslag; de server rekent
 * XP en reeks). Geeft terug of het doel bestaat.
 */
export async function tickGoalByName(name: string): Promise<'ticked' | 'already' | 'missing'> {
  const item = store.items.find((i) => i.type === 'dagelijks' && i.text === name);
  if (!item) return 'missing';
  if (isDoneToday(item)) return 'already';
  await save('items', toggledLocally(item, true));
  return 'ticked';
}

// ---- Wortschatz ----

/** Zelfde minimum als Herr Brandt in Wortschatz (TEACHER_MIN). */
export const WORDS_MIN = 10;
/** Zelfde standaardnaam als JOURNEY_LANGUAGE_ITEM in het Garmin-script. */
export const LANGUAGE_GOAL = 'Duits oefenen';

interface WordsData {
  lang?: string;
  log?: Record<string, { de?: number; rev?: number }>;
  streak?: number;
}

export interface WordsToday {
  german: number;
  streak: number;
}

export async function wordsToday(): Promise<WordsToday | null> {
  const data = store.words_state[0]?.data;
  if (!data) return null;
  const s = normalize(data);
  return { german: germanToday(s), streak: s.streak || 0 };
}

// ---- overstap van de losse apps ----

export interface OldApp {
  url: string;
  email: string;
  password: string;
}

export async function importOldApps(journey: OldApp | null, words: OldApp | null) {
  return pb.send<{ journey?: { categories: number; items: number; state: boolean }; words?: { state: boolean } }>(
    '/api/journey/import',
    { method: 'POST', body: { journey, words } },
  );
}
