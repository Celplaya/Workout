// Woorden (native versie van Wortschatz). De woordenlijsten komen ongewijzigd
// uit apps/wortschatz/data.js (meegebouwd naar /words/data.js); de voortgang
// staat in words_state.data in hetzelfde formaat als de oude app, zodat niets
// verloren gaat en garmin-sync/de herinnering het gewoon blijven lezen.

import { addDays, isoDate } from './dates';

export type Lang = 'de' | 'tr' | 'nl';
export type Level = 'A1' | 'A2' | 'B1' | 'Alles';
/** [categorie, niveau, lidwoord ("-" = geen), woord, Nederlands, notitie?] */
export type Word = [string, string, string, string, string, string?];

export interface Card {
  iv: number;
  ease: number;
  reps: number;
  due: number;
}

export interface WordsState {
  lang: Lang;
  decks: Record<string, { cards: Record<string, Card>; curNode?: number }>;
  streak: number;
  lastDay: string | null;
  log: Record<string, { n?: number; rev?: number; de?: number; tr?: number; nl?: number }>;
  lvl: Level;
  typeMode: boolean;
  teacher?: string;
  [key: string]: unknown;
}

export interface LangInfo {
  id: Lang;
  name: string;
  flag: string;
  type: 'vertaal' | 'grammatica';
  speechLang: string;
  hasArticles: boolean;
  cats: Record<string, string>;
  catIcon: Record<string, string>;
}

export interface WordsData {
  LANGS: Record<Lang, LangInfo>;
  DECKS: Record<Lang, Word[]>;
  ART: Record<string, [string, string]>;
  LANG_ORDER: Lang[];
  NEW_PER_SESSION: number;
}

let loading: Promise<WordsData> | null = null;
export function loadWords(): Promise<WordsData> {
  loading ??= fetch('/words/data.js')
    .then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.text();
    })
    // data.js is een gewoon script met const-declaraties; zo halen we ze eruit.
    .then((src) => new Function(`${src}\n;return { LANGS, DECKS, ART, LANG_ORDER, NEW_PER_SESSION };`)() as WordsData)
    .catch((e) => {
      loading = null;
      throw e;
    });
  return loading;
}

export const emptyState = (): WordsState => ({
  lang: 'de',
  decks: { de: { cards: {} }, tr: { cards: {} }, nl: { cards: {} } },
  streak: 0,
  lastDay: null,
  log: {},
  lvl: 'Alles',
  typeMode: false,
});

export function normalize(s: Partial<WordsState> | null | undefined): WordsState {
  const base = emptyState();
  const out = { ...base, ...(s ?? {}) } as WordsState;
  out.decks = { ...base.decks, ...(s?.decks ?? {}) };
  for (const l of ['de', 'tr', 'nl']) out.decks[l] = { ...(out.decks[l] ?? {}), cards: out.decks[l]?.cards ?? {} };
  out.log = { ...(s?.log ?? {}) };
  return out;
}

export const todayStr = (now = new Date()) => isoDate(now);
const yesterdayStr = (now = new Date()) => isoDate(addDays(now, -1));

// ---- SRS (vereenvoudigde SM-2, exact zoals de oude app) ----

export const newCard = (): Card => ({ iv: 0, ease: 2.5, reps: 0, due: 0 });

export function preview(c: Card, g: 0 | 1 | 2 | 3): string {
  if (g === 0) return '<10 min';
  let iv: number;
  if (g === 1) iv = c.reps === 0 ? 1 : Math.max(1, Math.round(c.iv * 1.2));
  else if (g === 2) iv = c.reps === 0 ? 1 : c.reps === 1 ? 3 : Math.max(1, Math.round(c.iv * c.ease));
  else iv = c.reps === 0 ? 2 : c.reps === 1 ? 4 : Math.max(1, Math.round(c.iv * c.ease * 1.3));
  return iv + ' d';
}

/** Beoordeel kaart i; geeft een nieuwe state terug (telt ook mee voor reeks en daglog). */
export function grade(s: WordsState, i: number, g: 0 | 1 | 2 | 3, now = new Date()): WordsState {
  const deck = s.decks[s.lang] ?? { cards: {} };
  const c: Card = { ...(deck.cards[i] ?? newCard()) };
  const t = now.getTime();
  if (g === 0) {
    c.ease = Math.max(1.3, c.ease - 0.2);
    c.iv = 0;
    c.due = t + 10 * 60 * 1000;
  } else {
    if (g === 1) {
      c.iv = c.reps === 0 ? 1 : Math.max(1, Math.round(c.iv * 1.2));
      c.ease = Math.max(1.3, c.ease - 0.15);
    }
    if (g === 2) c.iv = c.reps === 0 ? 1 : c.reps === 1 ? 3 : Math.max(1, Math.round(c.iv * c.ease));
    if (g === 3) {
      c.iv = c.reps === 0 ? 2 : c.reps === 1 ? 4 : Math.max(1, Math.round(c.iv * c.ease * 1.3));
      c.ease += 0.1;
    }
    c.due = t + c.iv * 864e5;
  }
  c.reps++;
  const d = todayStr(now);
  const log = { ...s.log };
  let { streak, lastDay } = s;
  if (!log[d]) {
    log[d] = { n: 0, rev: 0 };
    streak = lastDay === yesterdayStr(now) ? streak + 1 : lastDay === d ? streak : 1;
    lastDay = d;
  }
  const day = { ...log[d] };
  day.rev = (day.rev ?? 0) + 1;
  day[s.lang] = (day[s.lang] ?? 0) + 1;
  log[d] = day;
  return { ...s, streak, lastDay, log, decks: { ...s.decks, [s.lang]: { ...deck, cards: { ...deck.cards, [i]: c } } } };
}

// ---- wat er te leren valt ----

const inLvl = (w: Word, lvl: Level) => lvl === 'Alles' || w[1] === lvl;

export function dueIds(words: Word[], cards: Record<string, Card>, lvl: Level, now = Date.now()): number[] {
  return words.map((_, i) => i).filter((i) => cards[i]?.reps > 0 && cards[i].due <= now && inLvl(words[i], lvl));
}

export function newIds(words: Word[], cards: Record<string, Card>, lvl: Level, max: number): number[] {
  return words
    .map((_, i) => i)
    .filter((i) => !cards[i] || cards[i].reps === 0)
    .filter((i) => inLvl(words[i], lvl))
    .slice(0, max);
}

export function catCounts(words: Word[], cards: Record<string, Card>, cat: string, now = Date.now()) {
  const ids = words.map((_, i) => i).filter((i) => words[i][0] === cat);
  return {
    total: ids.length,
    newC: ids.filter((i) => !cards[i] || cards[i].reps === 0).length,
    dueC: ids.filter((i) => cards[i]?.reps > 0 && cards[i].due <= now).length,
    seenC: ids.filter((i) => cards[i]?.reps > 0).length,
    mastered: ids.filter((i) => (cards[i]?.iv ?? 0) >= 21).length,
  };
}

/** Kaarten voor een sessie in één categorie: eerst herhalen, dan nieuwe. */
export function categoryQueue(words: Word[], cards: Record<string, Card>, cat: string, max: number, now = Date.now()): number[] {
  const ids = words.map((_, i) => i).filter((i) => words[i][0] === cat);
  return [
    ...ids.filter((i) => cards[i]?.reps > 0 && cards[i].due <= now),
    ...ids.filter((i) => !cards[i] || cards[i].reps === 0).slice(0, max),
  ];
}

/** Duitse kaarten vandaag (zelfde telling als de oude app en garmin-sync). */
export function germanToday(s: WordsState, now = new Date()): number {
  const l = s.log[todayStr(now)] ?? {};
  return l.de != null ? l.de : s.lang === 'de' ? (l.rev ?? 0) : 0;
}

// ---- antwoord typen ----

export type Check = 'perfect' | 'close' | 'wrong';

export function checkTyped(typed: string, word: Word, art: Record<string, [string, string]>): Check {
  const t = typed.trim();
  if (!t) return 'wrong';
  const strip = (s: string) => s.replace(/[.,!?…'’"“”]/g, '').replace(/\s+/g, ' ').trim();
  const norm = (s: string) => strip(s).toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
  const targets = [word[3]];
  if (art[word[2]]) targets.push(art[word[2]][0] + ' ' + word[3]);
  let k: Check = 'wrong';
  for (const tg of targets) {
    if (strip(t) === strip(tg)) return 'perfect';
    if (norm(t) === norm(tg)) k = 'close';
  }
  return k;
}

/** Woord van de dag: vaste keuze per dag. */
export function wordOfDay(words: Word[], date: string): number {
  let h = 0;
  for (const ch of date) h = (h * 31 + ch.charCodeAt(0)) % 9973;
  return words.length ? h % words.length : 0;
}

// ---- Herr Brandt (alleen Duits), regels letterlijk uit de oude app ----

export const TEACHER_LEVELS = ['uit', 'mild', 'streng', 'meedogenloos'] as const;
export type TeacherLevel = (typeof TEACHER_LEVELS)[number];
export const TEACHER_MIN = 10;
type Line = [string, string];
const TB: Record<string, Partial<Record<TeacherLevel, Line[]>>> = {
  wrong: {
    mild: [['Nicht ganz. Nochmal.', 'Niet helemaal. Nog een keer.'], ['Fast. Konzentrier dich.', 'Bijna. Concentreer je.'], ['Kein Problem – aber merk es dir.', 'Geen probleem – maar onthoud het.']],
    streng: [['Falsch. Das hatten wir doch schon.', 'Fout. Dat hebben we toch al gehad.'], ['Nein. Schreib es dir hinter die Ohren.', 'Nee. Knoop het in je oren.'], ['Hast du überhaupt gelernt?', 'Heb je eigenlijk wel geleerd?'], ['So nicht, mein Freund.', 'Zo niet, vriend.']],
    meedogenloos: [['Falsch. Meine Katze hätte das gewusst.', 'Fout. Mijn kat had dit geweten.'], ['Ich bin enttäuscht. Wirklich.', 'Ik ben teleurgesteld. Echt.'], ['Das war nichts. Gar nichts.', 'Dat was niks. Helemaal niks.'], ['Mit dem Deutsch bestellst du nicht mal ein Brötchen.', 'Met dit Duits bestel je nog geen broodje.']],
  },
  close: {
    mild: [['Fast richtig. Achte auf die Schreibweise.', 'Bijna goed. Let op de spelling.']],
    streng: [['Rechtschreibung zählt auch.', 'Spelling telt ook.'], ['Fast. Aber fast ist nicht richtig.', 'Bijna. Maar bijna is niet goed.']],
    meedogenloos: [['Fast ist auch daneben.', 'Bijna is ook mis.'], ['Groß, klein, Umlaut – alles egal? Nein!', 'Hoofdletter, umlaut – maakt niet uit? Jawel!']],
  },
  home0: {
    mild: [['Heute noch nichts geübt. Fangen wir an?', 'Vandaag nog niks geoefend. Zullen we beginnen?']],
    streng: [["Null Karten heute. Das ändern wir jetzt.", 'Nul kaarten vandaag. Daar gaan we nu wat aan doen.'], ["Ich warte auf dich. Los geht's.", 'Ik wacht op je. Aan de slag.']],
    meedogenloos: [['Null. Ich warte. Ich habe Zeit – du nicht.', 'Nul. Ik wacht. Ik heb tijd – jij niet.'], ['Keine Ausreden. Zehn Karten. Jetzt.', 'Geen smoesjes. Tien kaarten. Nu.']],
  },
  homeDone: {
    mild: [['Sehr gut, Minimum geschafft!', 'Heel goed, minimum gehaald!']],
    streng: [['Minimum geschafft. Nicht schlecht.', 'Minimum gehaald. Niet slecht.']],
    meedogenloos: [['Minimum geschafft. Ich bin … fast beeindruckt.', 'Minimum gehaald. Ik ben … bijna onder de indruk.']],
  },
  gone: {
    mild: [['Schön, dass du wieder da bist.', 'Fijn dat je er weer bent.']],
    streng: [['Ach, du lebst noch?', 'Ach, je leeft nog?']],
    meedogenloos: [['Ach, du lebst noch? Ich dachte, du hast aufgegeben.', 'Ach, je leeft nog? Ik dacht dat je had opgegeven.']],
  },
};

export function teacherLevel(s: WordsState): TeacherLevel {
  return (TEACHER_LEVELS as readonly string[]).includes(s.teacher ?? '') ? (s.teacher as TeacherLevel) : 'streng';
}
export const teacherOn = (s: WordsState) => s.lang === 'de' && teacherLevel(s) !== 'uit';

const pickDay = (a: Line[], date: string) => {
  let h = 0;
  for (const ch of date) h = (h * 31 + ch.charCodeAt(0)) % 9973;
  return a[h % a.length];
};

export function teacherHome(s: WordsState, now = new Date()): Line | null {
  if (!teacherOn(s)) return null;
  const lvl = teacherLevel(s);
  const n = germanToday(s, now);
  const d = todayStr(now);
  if (n >= TEACHER_MIN) return pickDay(TB.homeDone[lvl]!, d);
  if (n === 0 && s.lastDay && s.lastDay < yesterdayStr(now)) {
    const days = Math.round((new Date(d).getTime() - new Date(s.lastDay).getTime()) / 864e5);
    const g = pickDay(TB.gone[lvl]!, d);
    return [`${g[0]} ${days} Tage nichts.`, `${g[1]} ${days} dagen niks.`];
  }
  if (n === 0) return pickDay(TB.home0[lvl]!, d);
  return [`Noch ${TEACHER_MIN - n} Karten bis zum Minimum.`, `Nog ${TEACHER_MIN - n} kaarten tot je minimum.`];
}

export function teacherLine(s: WordsState, kind: 'wrong' | 'close', typed: string, word: Word | null, art: Record<string, [string, string]>): Line | null {
  if (!teacherOn(s)) return null;
  const lvl = teacherLevel(s);
  if (kind === 'wrong' && typed && word && art[word[2]]) {
    const m = typed.trim().toLowerCase().match(/^(der|die|das)\s/);
    const right = art[word[2]][0];
    if (m && m[1] !== right) {
      const R = right.toUpperCase();
      return lvl === 'mild'
        ? [`Nicht ${m[1]}, sondern ${right}: ${right} ${word[3]}.`, `Niet ${m[1]}, maar ${right}.`]
        : [`${m[1]} ${word[3]}?! ${R}! ${R} ${word[3]}!`, `Het lidwoord is ${right}. Altijd. Leer het met de kleur mee.`];
    }
  }
  const pool = TB[kind]?.[lvl];
  return pool ? pool[Math.floor(Math.random() * pool.length)] : null;
}
