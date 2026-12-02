import { describe, expect, it } from 'vitest';
import { activeExperiment, dayOf, finish, score, startExperiment, toggleToday, verdictDue, week } from './experiment';

describe('7-dagen-experiment', () => {
  it('start, vinkt af en telt', () => {
    let d = startExperiment({}, 'Geen telefoon na 22:00', '2026-12-02', 'x1');
    const e = activeExperiment(d)!;
    expect(dayOf(e, '2026-12-02')).toBe(1);
    d = toggleToday(d, 'x1', '2026-12-02');
    d = toggleToday(d, 'x1', '2026-12-04');
    const e2 = activeExperiment(d)!;
    expect(score(e2)).toBe(2);
    expect(week(e2, '2026-12-04').map((x) => x.done)).toEqual([true, false, true, null, null, null, null]);
    expect(verdictDue(e2, '2026-12-07')).toBe(false);
    expect(verdictDue(e2, '2026-12-09')).toBe(true);
  });
  it('een nieuw experiment stopt het vorige; afronden bewaart het', () => {
    let d = startExperiment({}, 'A', '2026-12-02', 'a');
    d = startExperiment(d, 'B', '2026-12-03', 'b');
    expect(activeExperiment(d)?.text).toBe('B');
    expect(d.experiments?.find((e) => e.id === 'a')?.status).toBe('stopped');
    d = finish(d, 'b', 'kept', '2026-12-10');
    expect(activeExperiment(d)).toBeNull();
    expect(d.experiments?.length).toBe(2);
  });
});
