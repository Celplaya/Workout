import { CalculationMethod, Coordinates, HighLatitudeRule, PrayerTimes } from 'adhan';
import type { Item } from './types';

// Gebedstijden voor Soest volgens de Diyanet-methode ("Turkey" in adhan),
// overgenomen uit de oude journey-app. Lokaal berekend: ze kunnen een paar
// minuten afwijken van een gebedsapp of moskeekalender, dus een richtlijn.

const SOEST = new Coordinates(52.1733, 5.2925);

export type PrayerKey = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';

export const PRAYERS: { key: PrayerKey; label: string; match: RegExp }[] = [
  { key: 'fajr', label: 'Sabah', match: /^\s*sabah/i },
  { key: 'dhuhr', label: 'Öğle', match: /^\s*(ö|o)(ğ|g)le/i },
  { key: 'asr', label: 'İkindi', match: /^\s*(i|İ|ı)kindi/i },
  { key: 'maghrib', label: 'Akşam', match: /^\s*ak(ş|s)am/i },
  { key: 'isha', label: 'Yatsı', match: /^\s*yats(ı|i)/i },
];

export function prayerTimes(date: Date = new Date()): Record<PrayerKey, Date> {
  const params = CalculationMethod.Turkey();
  params.highLatitudeRule = HighLatitudeRule.recommended(SOEST);
  const t = new PrayerTimes(SOEST, date, params);
  return { fajr: t.fajr, dhuhr: t.dhuhr, asr: t.asr, maghrib: t.maghrib, isha: t.isha };
}

/** Het gebed waarvan de tijd al is aangebroken (de laatste); vóór sabah: null. */
export function currentPrayer(now: Date = new Date()): PrayerKey | null {
  const times = prayerTimes(now);
  let current: PrayerKey | null = null;
  for (const p of PRAYERS) if (times[p.key].getTime() <= now.getTime()) current = p.key;
  return current;
}

/** Koppelt elk gebed aan het dagelijkse doel (bijv. "Sabah namaz"). */
export function findPrayerItems(items: Item[]): Partial<Record<PrayerKey, Item>> {
  const out: Partial<Record<PrayerKey, Item>> = {};
  for (const p of PRAYERS) {
    const item = items.find((i) => i.type === 'dagelijks' && p.match.test(i.text));
    if (item) out[p.key] = item;
  }
  return out;
}

export function hhmm(d: Date): string {
  return d.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });
}
