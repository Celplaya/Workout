import { describe, expect, it } from 'vitest';
import { QUOTES, quoteFor } from './quotes';
import { addDays, isoDate, parseDate } from './dates';

describe('quote van de dag', () => {
  it('elke quote heeft tekst, taal en bron; Turks alleen bij Turkse spreekwoorden', () => {
    for (const q of QUOTES) {
      expect(q.text.length).toBeGreaterThan(10);
      expect(q.who).toBeTruthy();
      if (q.lang === 'en') expect(q.src).toBeTruthy();
      expect(q.lang === 'tr').toBe(q.who === 'Türk atasözü');
    }
  });
  it('geen herhaling voordat alle quotes geweest zijn', () => {
    const seen = new Set<string>();
    for (let i = 0; i < QUOTES.length; i++) seen.add(quoteFor(isoDate(addDays(parseDate('2026-12-02'), i))).text);
    expect(seen.size).toBe(QUOTES.length);
  });
});
