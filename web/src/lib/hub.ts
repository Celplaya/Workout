// Leest en schrijft journey's doelen en Wortschatz' voortgang voor het
// gecombineerde Vandaag-scherm. Die data hoort bij de ingebedde apps (tabs
// Journey en Woorden), dus hier gaat alles direct via PocketBase en niet via
// de offline-opslag van de trainingsapp.
//
// Let op: journey en Wortschatz rekenen "vandaag" in UTC (toISOString), en
// xp.pb.js op de server ook. Hier doen we hetzelfde, anders lopen ze uit de pas.

import { pb, userId } from './pb';

export interface Goal {
  id: string;
  text: string;
  category: string;
  doneToday: boolean;
  streak: number;
}

export const utcToday = () => new Date().toISOString().slice(0, 10);

const utcYesterday = () => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};

interface ItemRec {
  id: string;
  text: string;
  type: string;
  category: string;
  completed: boolean;
  last_completed_date: string;
  streak_count: number;
  total_xp_earned: number;
}

export interface JourneyToday {
  goals: Goal[];
  totalXp: number;
}

export async function journeyToday(): Promise<JourneyToday> {
  const items = await pb.collection('items').getFullList<ItemRec>({
    filter: pb.filter('owner = {:u}', { u: userId() }),
    sort: 'created',
  });
  const today = utcToday();
  const yesterday = utcYesterday();
  const goals = items
    .filter((i) => i.type === 'dagelijks')
    .map((i) => {
      const doneToday = i.completed && i.last_completed_date === today;
      // Zelfde regel als journey: een reeks leeft zolang gisteren of vandaag gedaan.
      const alive = i.last_completed_date === today || i.last_completed_date === yesterday;
      return { id: i.id, text: i.text, category: i.category, doneToday, streak: alive ? i.streak_count || 0 : 0 };
    });
  return { goals, totalXp: items.reduce((s, i) => s + (i.total_xp_earned || 0), 0) };
}

/** Af- of aanvinken; xp.pb.js op de server rekent XP en reeks. */
export async function setGoalDone(id: string, done: boolean): Promise<void> {
  await pb.collection('items').update(id, { completed: done });
}

/**
 * Vink een dagelijks doel op naam af (zoals het Garmin-script doet).
 * Geeft terug of het doel bestaat.
 */
export async function tickGoalByName(name: string): Promise<'ticked' | 'already' | 'missing'> {
  const list = await pb.collection('items').getList<ItemRec>(1, 1, {
    filter: pb.filter('owner = {:u} && type = "dagelijks" && text = {:t}', { u: userId(), t: name }),
  });
  const item = list.items[0];
  if (!item) return 'missing';
  if (item.completed && item.last_completed_date === utcToday()) return 'already';
  await pb.collection('items').update(item.id, { completed: true });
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
  const list = await pb.collection('words_state').getList<{ data: WordsData }>(1, 1, {
    filter: pb.filter('owner = {:u}', { u: userId() }),
  });
  const data = list.items[0]?.data;
  if (!data) return null;
  // Zelfde telling als deCountToday() in Wortschatz' app.js.
  const l = data.log?.[utcToday()] ?? {};
  const german = l.de != null ? l.de : data.lang === 'de' ? l.rev || 0 : 0;
  return { german, streak: data.streak || 0 };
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
