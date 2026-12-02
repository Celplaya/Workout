import { describe, expect, it } from 'vitest';
import { QUOTES, quoteFor } from './quotes';
import { addDays, isoDate, parseDate } from './dates';

describe('quote van de dag', () => {
  it('elke quote heeft tekst in beide talen en een bron', () => {
    for (const q of QUOTES) {
      expect(q.nl.length).toBeGreaterThan(10);
      expect(q.tr.length).toBeGreaterThan(10);
      expect(q.who && q.src).toBeTruthy();
    }
  });
  it('geen herhaling voordat alle quotes geweest zijn', () => {
    const seen = new Set<string>();
    for (let i = 0; i < QUOTES.length; i++) seen.add(quoteFor(isoDate(addDays(parseDate('2026-12-02'), i))).nl);
    expect(seen.size).toBe(QUOTES.length);
  });
});
