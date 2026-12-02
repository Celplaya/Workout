// Welke gebeden vallen helemaal in een werkdienst?
//
// Een gebed kun je bidden vanaf zijn tijd tot het volgende begint (Sabah tot
// zonsopgang, Yatsı tot Sabah van de volgende dag). Blijft er vóór en na je
// dienst binnen dat venster minder over dan de marge (standaard 15 minuten,
// voor reistijd en wudu), dan kon je het niet bidden: het telt niet als
// gemist. Kun je het vóór of na je dienst nog halen, dan telt het gewoon.
//
// Deze module draait op twee plekken met precies dezelfde code: in de app, en
// gebundeld (web/scripts/build-hook-libs.mjs → pb_hooks/prayer_lib.js) op de
// server voor straffen, reeksen en de herinnering. Tijden: Diyanet-methode
// ("Turkey" in adhan) voor Soest, in Nederlandse tijd.

import { CalculationMethod, Coordinates, HighLatitudeRule, PrayerTimes } from 'adhan';

export type PrayerKey = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export const PRAYER_KEYS: PrayerKey[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

/** Herkent het dagelijkse doel bij een gebed, bijv. "Sabah namaz". */
export const PRAYER_MATCH: Record<PrayerKey, RegExp> = {
  fajr: /^\s*sabah/i,
  dhuhr: /^\s*(ö|o)(ğ|g)le/i,
  asr: /^\s*(i|İ|ı)kindi/i,
  maghrib: /^\s*ak(ş|s)am/i,
  isha: /^\s*yats(ı|i)/i,
};

export function prayerKeyForText(text: string): PrayerKey | null {
  for (const k of PRAYER_KEYS) if (PRAYER_MATCH[k].test(text)) return k;
  return null;
}

export interface Shift {
  /** 1 = maandag … 7 = zondag */
  weekday: number;
  /** "HH:MM", Nederlandse tijd */
  start: string;
  end: string;
}

const SOEST = new Coordinates(52.1733, 5.2925);

// Nederlandse tijd zonder tijdzone-database (de server draait in UTC):
// zomertijd van de laatste zondag van maart tot die van oktober, 01:00 UTC.
function offsetHours(t: number): number {
  const y = new Date(t).getUTCFullYear();
  const lastSunday = (month: number) => {
    const d = new Date(Date.UTC(y, month + 1, 0, 1, 0, 0));
    d.setUTCDate(d.getUTCDate() - d.getUTCDay());
    return d.getTime();
  };
  return t >= lastSunday(2) && t < lastSunday(9) ? 2 : 1;
}

/** Minuten na middernacht (Nederlandse tijd) van een tijdstip op dag `date`. */
function localMinutes(d: Date, date: string): number {
  const t = d.getTime();
  const local = new Date(t + offsetHours(t) * 3600 * 1000);
  const [y, m, day] = date.split('-').map(Number);
  const dayStart = Date.UTC(y, m - 1, day);
  return Math.round((local.getTime() - dayStart) / 60000);
}

function timesFor(date: string) {
  const [y, m, d] = date.split('-').map(Number);
  const params = CalculationMethod.Turkey();
  params.highLatitudeRule = HighLatitudeRule.recommended(SOEST);
  // adhan rekent met de kalenderdag van het Date-object; middag UTC is overal dezelfde dag.
  return new PrayerTimes(SOEST, new Date(Date.UTC(y, m - 1, d, 12)), params);
}

function nextDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const x = new Date(Date.UTC(y, m - 1, d + 1));
  return `${x.getUTCFullYear()}-${String(x.getUTCMonth() + 1).padStart(2, '0')}-${String(x.getUTCDate()).padStart(2, '0')}`;
}

/** Venster per gebed in minuten na middernacht op `date` (Yatsı loopt door na 24:00). */
export function prayerWindows(date: string): Record<PrayerKey, [number, number]> {
  const t = timesFor(date);
  const next = timesFor(nextDate(date));
  const m = (x: Date) => localMinutes(x, date);
  return {
    fajr: [m(t.fajr), m(t.sunrise)],
    dhuhr: [m(t.dhuhr), m(t.asr)],
    asr: [m(t.asr), m(t.maghrib)],
    maghrib: [m(t.maghrib), m(t.isha)],
    isha: [m(t.isha), m(next.fajr)],
  };
}

const toMin = (hhmm: string) => {
  const [h, mm] = hhmm.split(':').map(Number);
  return h * 60 + mm;
};

function weekdayOf(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return ((new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7) + 1;
}

export const DEFAULT_MARGIN = 15;

/** Gebeden die je op `date` door je dienst niet kon halen. */
export function excusedPrayers(date: string, shifts: Shift[], margin = DEFAULT_MARGIN): Set<PrayerKey> {
  const wd = weekdayOf(date);
  const today = shifts.filter((s) => s.weekday === wd && s.start && s.end);
  const out = new Set<PrayerKey>();
  if (!today.length) return out;
  const win = prayerWindows(date);
  const need = Math.max(1, margin);
  for (const k of PRAYER_KEYS) {
    const [a, b] = win[k];
    for (const s of today) {
      const start = toMin(s.start);
      const end = toMin(s.end);
      if (end <= a || start >= b) continue; // dienst raakt dit venster niet
      const before = start - a; // vrije minuten vóór de dienst, binnen het venster
      const after = b - end; // en erna
      if (before < need && after < need) out.add(k);
    }
  }
  return out;
}

/** Kort: telt dit doel (tekst) op `date` niet mee vanwege werk? */
export function excusedByWork(date: string, itemText: string, shifts: Shift[], margin = DEFAULT_MARGIN): boolean {
  const k = prayerKeyForText(itemText);
  return !!k && excusedPrayers(date, shifts, margin).has(k);
}

export function hhmmFromMinutes(min: number): string {
  const x = ((min % 1440) + 1440) % 1440;
  return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
}
