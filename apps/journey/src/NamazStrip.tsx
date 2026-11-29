import { Coordinates, CalculationMethod, HighLatitudeRule, PrayerTimes } from "adhan";
import type { Item } from "./data";

// Snel afvinken van de vijf gebeden: één tik per gebed, altijd bovenaan.
// De tijden worden lokaal berekend voor Soest met de Diyanet-methode
// ("Turkey" in adhan). Ze kunnen een paar minuten afwijken van een
// gebedsapp of moskeekalender, dus ze zijn een richtlijn, geen bron.

const SOEST = new Coordinates(52.1733, 5.2925);

export type PrayerKey = "fajr" | "dhuhr" | "asr" | "maghrib" | "isha";

export const PRAYERS: { key: PrayerKey; label: string; match: RegExp }[] = [
  { key: "fajr", label: "Sabah", match: /^\s*sabah/i },
  { key: "dhuhr", label: "Öğle", match: /^\s*(ö|o)(ğ|g)le/i },
  { key: "asr", label: "İkindi", match: /^\s*(i|İ|ı)kindi/i },
  { key: "maghrib", label: "Akşam", match: /^\s*ak(ş|s)am/i },
  { key: "isha", label: "Yatsı", match: /^\s*yats(ı|i)/i },
];

export function prayerTimes(date: Date = new Date()): Record<PrayerKey, Date> {
  const params = CalculationMethod.Turkey();
  params.highLatitudeRule = HighLatitudeRule.recommended(SOEST);
  const t = new PrayerTimes(SOEST, date, params);
  return { fajr: t.fajr, dhuhr: t.dhuhr, asr: t.asr, maghrib: t.maghrib, isha: t.isha };
}

// Het gebed waarvan de tijd nu is aangebroken (de laatste die al begonnen
// is). Vóór sabah is er vandaag nog geen gebed: dan null.
export function currentPrayer(now: Date = new Date()): PrayerKey | null {
  const times = prayerTimes(now);
  let current: PrayerKey | null = null;
  for (const p of PRAYERS) {
    if (times[p.key].getTime() <= now.getTime()) current = p.key;
  }
  return current;
}

// Koppelt elk gebed aan het dagelijkse doel in journey (bijv. "Sabah namaz").
export function findPrayerItems(items: Item[]): Partial<Record<PrayerKey, Item>> {
  const out: Partial<Record<PrayerKey, Item>> = {};
  for (const p of PRAYERS) {
    const item = items.find((i) => i.type === "dagelijks" && p.match.test(i.text));
    if (item) out[p.key] = item;
  }
  return out;
}

function hhmm(d: Date) {
  return d.toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit" });
}

export default function NamazStrip({
  items,
  isDone,
  onToggle,
}: {
  items: Item[];
  isDone: (item: Item) => boolean;
  onToggle: (item: Item) => void;
}) {
  const byPrayer = findPrayerItems(items);
  if (Object.keys(byPrayer).length === 0) return null;

  const now = new Date();
  const times = prayerTimes(now);
  const current = currentPrayer(now);
  const doneCount = PRAYERS.filter((p) => byPrayer[p.key] && isDone(byPrayer[p.key]!)).length;

  return (
    <div
      className="flex items-center gap-1 px-2 sm:px-6 py-2 border-b overflow-x-auto"
      style={{ borderColor: "var(--border)", backgroundColor: "var(--card)" }}
    >
      <span className="text-xs font-semibold shrink-0 mr-1" style={{ color: "var(--muted-foreground)" }}>
        🕌 {doneCount}/5
      </span>
      {PRAYERS.map((p) => {
        const item = byPrayer[p.key];
        if (!item) return null;
        const done = isDone(item);
        const isCurrent = current === p.key;
        const started = times[p.key].getTime() <= now.getTime();
        return (
          <button
            key={p.key}
            onClick={() => onToggle(item)}
            className={`shrink-0 flex flex-col items-center rounded-xl px-2 py-1 text-xs transition-all ${
              isCurrent && !done ? "animate-pulse" : ""
            }`}
            style={{
              minWidth: 54,
              backgroundColor: done ? "var(--primary)" : "transparent",
              color: done ? "var(--primary-foreground)" : started ? "var(--foreground)" : "var(--muted-foreground)",
              border: `1.5px solid ${done ? "var(--primary)" : isCurrent ? "var(--primary)" : "var(--border)"}`,
            }}
            title={done ? `${p.label} afgevinkt — tik om ongedaan te maken` : `${p.label} afvinken`}
          >
            <span className="font-semibold">
              {done ? "✓ " : ""}
              {p.label}
            </span>
            <span style={{ opacity: 0.75 }}>{hhmm(times[p.key])}</span>
          </button>
        );
      })}
    </div>
  );
}
