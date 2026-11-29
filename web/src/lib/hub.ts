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
  linked_trophy: string;
  step_order: number;
}

/** Een grote trofee met de treden (einddoelen) die ernaartoe leiden. */
export interface Trophy {
  id: string;
  text: string;
  done: number;
  total: number;
  /** Eerstvolgende trede die nog open staat. */
  next: string;
}

export interface JourneyToday {
  goals: Goal[];
  totalXp: number;
  trophies: Trophy[];
  /** Open einddoelen zonder trofee (als er geen trofeeën zijn). */
  openEndGoals: string[];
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
  const trophies = items
    .filter((i) => i.type === 'trofee' && !i.completed)
    .map((t) => {
      const steps = items.filter((i) => i.linked_trophy === t.id).sort((a, b) => (a.step_order || 0) - (b.step_order || 0));
      return {
        id: t.id,
        text: t.text,
        done: steps.filter((s) => s.completed).length,
        total: steps.length,
        next: steps.find((s) => !s.completed)?.text ?? '',
      };
    });
  const openEndGoals = items.filter((i) => i.type === 'einddoel' && !i.completed && !i.linked_trophy).map((i) => i.text);
  return { goals, totalXp: items.reduce((s, i) => s + (i.total_xp_earned || 0), 0), trophies, openEndGoals };
}

// ---- gemiste doelen (strengere journey, zie pb_hooks/strict_lib.js) ----

export interface Penalty {
  id: string;
  date: string;
  text: string;
  xp: number;
  streak_lost: number;
}

/** Straffen van de afgelopen 7 dagen (UTC-dagen, zoals journey telt). */
export async function recentPenalties(): Promise<Penalty[]> {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - 7);
  return pb.collection('penalties').getFullList<Penalty>({
    filter: pb.filter('user = {:u} && date >= {:d}', { u: userId(), d: d.toISOString().slice(0, 10) }),
    sort: '-date',
  });
}

export function utcYesterdayStr() {
  return utcYesterday();
}

// ---- groot doel en dagvraag (journey's FocusBar, in journey_state) ----

export interface DailyFocus {
  /** Lokale datum, zoals journey's FocusBar hem opslaat. */
  date: string;
  text: string;
  goalId?: string;
}

export interface Focus {
  northStar: string;
  today: DailyFocus | null;
}

async function journeyState() {
  const list = await pb.collection('journey_state').getList<{ id: string; data: Record<string, unknown> | null }>(1, 1, {
    filter: pb.filter('owner = {:u}', { u: userId() }),
  });
  return list.items[0] ?? null;
}

export async function journeyFocus(localDate: string): Promise<Focus | null> {
  const rec = await journeyState();
  if (!rec) return null;
  const data = rec.data ?? {};
  const f = data.dailyFocus as DailyFocus | undefined;
  return {
    northStar: String(data.northStar ?? ''),
    today: f && f.date === localDate && String(f.text ?? '').trim() ? f : null,
  };
}

/** Beantwoord de dagvraag. Leest eerst de laatste stand, zodat de rest van journey's data blijft staan. */
export async function saveDailyFocus(localDate: string, text: string): Promise<void> {
  const rec = await journeyState();
  if (!rec) throw new Error('Geen journey-data gevonden');
  const data = { ...(rec.data ?? {}), dailyFocus: { date: localDate, text: text.trim() } };
  await pb.collection('journey_state').update(rec.id, { data });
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
}

export async function getReminder(): Promise<Reminder | null> {
  const list = await pb.collection('reminders').getList<Reminder>(1, 1, { filter: pb.filter('user = {:u}', { u: userId() }) });
  return list.items[0] ?? null;
}

export async function saveReminder(r: Omit<Reminder, 'id' | 'user'>, id?: string): Promise<Reminder> {
  const body = { ...r, user: userId() };
  return id ? pb.collection('reminders').update<Reminder>(id, body) : pb.collection('reminders').create<Reminder>(body);
}

export async function testReminder(): Promise<{ open: string[] }> {
  return pb.send('/api/journey/reminder-test', { method: 'POST' });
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
