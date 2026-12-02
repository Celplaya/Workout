// Zondag-weekreflectie in het dagboek: wat ging goed, wat niet, en je ene focus
// voor volgende week. Die focus staat de hele week op Vandaag.
// Opslag: journey_state.data.weekReviews[maandag van de week] en data.weekFocus.

import { addDays, isoDate, parseDate, weekStart } from './dates';
import type { JourneyData } from './journal';

export interface WeekReview {
  good: string;
  bad: string;
  focus: string;
}
export interface WeekFocus {
  /** Maandag van de week waarvoor de focus geldt. */
  from: string;
  text: string;
}
export interface WeekReviewData {
  weekReviews?: Record<string, WeekReview>;
  weekFocus?: WeekFocus;
}

/**
 * Welke week je nu kunt afsluiten: op zondag de huidige week; op maandag de
 * vorige, als je die nog niet had afgesloten. Anders null.
 */
export function reviewWeek(data: WeekReviewData | null | undefined, today: string): { week: string; next: string } | null {
  const d = parseDate(today);
  const wd = ((d.getDay() + 6) % 7) + 1;
  const monday = weekStart(d);
  if (wd === 7) return { week: monday, next: isoDate(addDays(parseDate(monday), 7)) };
  if (wd === 1) {
    const prev = isoDate(addDays(parseDate(monday), -7));
    const r = data?.weekReviews?.[prev];
    if (!r || !(r.good.trim() || r.bad.trim() || r.focus.trim())) return { week: prev, next: monday };
  }
  return null;
}

/** De focus van deze week (of null). */
export function focusThisWeek(data: WeekReviewData | null | undefined, today: string): string | null {
  const f = data?.weekFocus;
  return f && f.from === weekStart(parseDate(today)) && f.text.trim() ? f.text.trim() : null;
}

export function withReview(d: JourneyData, week: string, next: string, r: WeekReview): JourneyData & WeekReviewData {
  const s = d as JourneyData & WeekReviewData;
  return {
    ...d,
    weekReviews: { ...(s.weekReviews ?? {}), [week]: r },
    weekFocus: r.focus.trim() ? { from: next, text: r.focus.trim() } : s.weekFocus?.from === next ? undefined : s.weekFocus,
  };
}
