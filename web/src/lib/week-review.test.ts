import { describe, expect, it } from 'vitest';
import { focusThisWeek, reviewWeek, withReview } from './week-review';

describe('weekreflectie', () => {
  it('zondag de huidige week, maandag alleen als vorige week nog open is', () => {
    expect(reviewWeek({}, '2026-12-06')).toEqual({ week: '2026-11-30', next: '2026-12-07' });
    expect(reviewWeek({}, '2026-12-07')).toEqual({ week: '2026-11-30', next: '2026-12-07' });
    expect(reviewWeek({}, '2026-12-08')).toBeNull();
    const done = withReview({}, '2026-11-30', '2026-12-07', { good: 'x', bad: '', focus: 'Elke dag Sabah' });
    expect(reviewWeek(done, '2026-12-07')).toBeNull();
  });
  it('focus staat de hele volgende week', () => {
    const d = withReview({}, '2026-11-30', '2026-12-07', { good: '', bad: '', focus: 'Elke dag Sabah' });
    expect(focusThisWeek(d, '2026-12-06')).toBeNull();
    expect(focusThisWeek(d, '2026-12-07')).toBe('Elke dag Sabah');
    expect(focusThisWeek(d, '2026-12-13')).toBe('Elke dag Sabah');
    expect(focusThisWeek(d, '2026-12-14')).toBeNull();
  });
});
