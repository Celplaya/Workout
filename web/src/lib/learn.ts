// Dagelijkse les (tab Leren): één Koranvers en één hadith per dag, plus de
// volgende dag een herhaalvraag over het vers van gisteren.
//
// De teksten staan in /learn/*.json en komen ongewijzigd uit de bronnen
// (zie scripts/build-learn-data.py). Hier wordt niets vertaald of verzonnen:
// de herhaalvraag haalt alleen een woord weg uit de brontekst.

import { parseDate } from './dates';

export type LearnLang = 'nl' | 'tr' | 'both';

export interface Verse {
  id: string;
  surah: number;
  from: number;
  to: number;
  name: string;
  arabicname: string;
  ar: string[];
  nl: string[];
  tr: string[];
  /** Begint bij vers 1 van een soera met basmala (die staat dan los als kop). */
  basmala?: boolean;
}

export interface Hadith {
  id: string;
  book: string;
  number: number;
  tr: string;
  en: string;
  grades: string[];
}

export interface LearnData {
  verses: Verse[];
  hadith: Hadith[];
  sources: { ar: string; nl: string; tr: string; hadith_tr: string; hadith_en: string };
}

/** Dag 0 van de lessenreeks; daarna gaat het elke dag één verder. */
export const START = '2026-11-29';

let loading: Promise<LearnData> | null = null;

export function loadLearn(): Promise<LearnData> {
  loading ??= Promise.all([
    fetch('/learn/verses.json').then((r) => r.json()),
    fetch('/learn/hadith.json').then((r) => r.json()),
  ])
    .then(([v, h]) => ({
      verses: v.verses as Verse[],
      hadith: h.hadith as Hadith[],
      sources: { ...v.sources, hadith_tr: h.sources.tr, hadith_en: h.sources.en },
    }))
    .catch((e) => {
      loading = null;
      throw e;
    });
  return loading;
}

/** Aantal dagen sinds START (lokale datums, dus zomer-/wintertijd telt niet mee). */
export function dayIndex(date: string): number {
  return Math.round((parseDate(date).getTime() - parseDate(START).getTime()) / 86_400_000);
}

const mod = (n: number, m: number) => ((n % m) + m) % m;

export function lessonFor(date: string, data: Pick<LearnData, 'verses' | 'hadith'>) {
  const i = dayIndex(date);
  return { verse: data.verses[mod(i, data.verses.length)], hadith: data.hadith[mod(i, data.hadith.length)] };
}

export function verseRef(v: Verse): string {
  return `${v.name} ${v.surah}:${v.from}${v.to !== v.from ? '–' + v.to : ''}`;
}

// ---- Koran lezen ----

export interface SurahInfo {
  n: number;
  name: string;
  arabicname: string;
  englishname: string;
  count: number;
}

export interface QuranIndex {
  total: number;
  surahs: SurahInfo[];
  sources: { ar: string; nl: string; tr: string };
}

export interface Surah {
  n: number;
  name: string;
  arabicname: string;
  basmala: boolean;
  basmala_text: string;
  verses: { ar: string; nl: string; tr: string }[];
}

let indexLoading: Promise<QuranIndex> | null = null;
export function loadQuranIndex(): Promise<QuranIndex> {
  indexLoading ??= fetch('/quran/index.json')
    .then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.json();
    })
    .catch((e) => {
      indexLoading = null;
      throw e;
    });
  return indexLoading;
}

export async function loadSurah(n: number): Promise<Surah> {
  const r = await fetch(`/quran/${n}.json`);
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

/** Hoeveel verzen er vóór (surah, ayah) staan: je voortgang door de hele Koran. */
export function versesBefore(index: Pick<QuranIndex, 'surahs'>, surah: number, ayah: number): number {
  let n = 0;
  for (const s of index.surahs) {
    if (s.n >= surah) break;
    n += s.count;
  }
  return n + Math.max(0, ayah - 1);
}

/** Volgende leeswijzer na het lezen van `read` verzen vanaf (surah, ayah). */
export function advance(index: Pick<QuranIndex, 'surahs'>, surah: number, ayah: number, read: number) {
  const s = index.surahs[surah - 1];
  const next = ayah + read;
  if (next <= s.count) return { surah, ayah: next, done: false };
  if (surah >= 114) return { surah: 1, ayah: 1, done: true }; // hele Koran uit: opnieuw beginnen
  return { surah: surah + 1, ayah: 1, done: false };
}

// ---- herhaalvraag ----

export interface Quiz {
  lang: 'nl' | 'tr';
  before: string;
  after: string;
  answer: string;
  options: string[];
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Kleine deterministische random, zodat de vraag bij herladen hetzelfde blijft. */
function rng(seed: string) {
  let x = hash(seed) || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 4294967296;
  };
}

const WORD = /\p{L}[\p{L}'’-]*/gu;
const MIN_LEN = 5;

function words(text: string): { w: string; at: number }[] {
  return [...text.matchAll(WORD)].map((m) => ({ w: m[0], at: m.index! })).filter((x) => [...x.w].length >= MIN_LEN);
}

/** Taal van de vraag: bij "beide" om de dag Nederlands en Turks. */
export function quizLang(lang: LearnLang, date: string): 'nl' | 'tr' {
  return lang === 'both' ? (mod(dayIndex(date), 2) === 0 ? 'nl' : 'tr') : lang;
}

/**
 * Een invulvraag over een vers: één woord uit de brontekst valt weg en je kiest
 * het juiste uit drie. De andere twee komen uit andere verzen (zelfde taal).
 */
export function quizFor(verse: Verse, all: Verse[], lang: 'nl' | 'tr', seed: string): Quiz | null {
  const text = verse[lang].join(' ');
  const cands = words(text);
  if (!cands.length) return null;
  const rand = rng(seed + verse.id + lang);
  const pick = cands[Math.floor(rand() * cands.length)];
  const own = new Set(cands.map((c) => c.w.toLocaleLowerCase(lang)));

  const pool = [
    ...new Set(
      all
        .filter((v) => v.id !== verse.id)
        .flatMap((v) => words(v[lang].join(' ')).map((x) => x.w))
        .filter((w) => !own.has(w.toLocaleLowerCase(lang))),
    ),
  ];
  const distractors: string[] = [];
  while (distractors.length < 2 && pool.length) {
    const [w] = pool.splice(Math.floor(rand() * pool.length), 1);
    if (!distractors.some((d) => d.toLocaleLowerCase(lang) === w.toLocaleLowerCase(lang))) distractors.push(w);
  }
  const options = [pick.w, ...distractors];
  for (let i = options.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }
  return { lang, before: text.slice(0, pick.at), after: text.slice(pick.at + pick.w.length), answer: pick.w, options };
}

// ---- instellingen (per toestel) ----

const LANG_KEY = 'learn.lang';
const GOAL_KEY = 'learn.goal';
export const DEFAULT_GOAL = 'Dagelijkse les';

function readLocal(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeLocal(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* privémodus: dan geldt het alleen tot herladen */
  }
}

export function getLang(): LearnLang {
  const v = readLocal(LANG_KEY);
  return v === 'nl' || v === 'tr' || v === 'both' ? v : 'both';
}
export const setLang = (l: LearnLang) => writeLocal(LANG_KEY, l);

/** Naam van het dagelijkse journey-doel dat de les afvinkt. */
export function getGoal(): string {
  return readLocal(GOAL_KEY) || DEFAULT_GOAL;
}
export const setGoal = (name: string) => writeLocal(GOAL_KEY, name.trim() || DEFAULT_GOAL);

/** Dagen op rij (t/m vandaag, of t/m gisteren als vandaag nog open is) met een gelezen les. */
export function learnStreak(readDates: Set<string>, today: string, prev: (d: string) => string): number {
  let d = readDates.has(today) ? today : prev(today);
  let n = 0;
  while (readDates.has(d)) {
    n++;
    d = prev(d);
  }
  return n;
}
