// Koran-voortgang: in welke cüz (juz) je zit en, in je huidige tempo, wanneer
// je de hele Koran uit hebt.

import { addDays, isoDate, parseDate } from './dates';

/** Begin van elke cüz (soera, vers): de gangbare indeling (Medina-mushaf). */
export const JUZ_STARTS: [number, number][] = [
  [1, 1], [2, 142], [2, 253], [3, 93], [4, 24], [4, 148], [5, 82], [6, 111], [7, 88], [8, 41],
  [9, 93], [11, 6], [12, 53], [15, 1], [17, 1], [18, 75], [21, 1], [23, 1], [25, 21], [27, 56],
  [29, 46], [33, 31], [36, 28], [39, 32], [41, 47], [46, 1], [51, 31], [58, 1], [67, 1], [78, 1],
];

/** Cüz (1–30) waarin vers (surah, ayah) staat. */
export function juzOf(surah: number, ayah: number): number {
  let j = 1;
  for (let i = 0; i < JUZ_STARTS.length; i++) {
    const [s, a] = JUZ_STARTS[i];
    if (surah > s || (surah === s && ayah >= a)) j = i + 1;
    else break;
  }
  return j;
}

/** Zet vandaag het totaal in het logboek; houdt de laatste 120 dagen. */
export function withLog(log: Record<string, number> | null | undefined, today: string, done: number): Record<string, number> {
  const out: Record<string, number> = { ...(log ?? {}), [today]: done };
  const keep = Object.keys(out).sort().slice(-120);
  return Object.fromEntries(keep.map((k) => [k, out[k]]));
}

export interface Pace {
  /** Gemiddeld aantal verzen per dag over de afgelopen (max) 14 dagen. */
  perDay: number;
  /** Verwachte datum waarop je de hele Koran uit hebt. */
  finish: string;
}

/**
 * Tempo over de laatste 14 dagen: verschil tussen nu en het oudste logpunt in
 * dat venster, gedeeld door het aantal dagen. Minstens 3 dagen gegevens nodig.
 */
export function pace(log: Record<string, number> | null | undefined, today: string, done: number, total: number): Pace | null {
  const from = isoDate(addDays(parseDate(today), -14));
  const dates = Object.keys(log ?? {}).filter((d) => d >= from && d < today).sort();
  if (!dates.length) return null;
  const d0 = dates[0];
  const days = Math.round((parseDate(today).getTime() - parseDate(d0).getTime()) / 86_400_000);
  if (days < 3) return null;
  const perDay = (done - log![d0]) / days;
  if (perDay <= 0) return null;
  const left = Math.max(0, total - done);
  return { perDay, finish: isoDate(addDays(parseDate(today), Math.ceil(left / perDay))) };
}
