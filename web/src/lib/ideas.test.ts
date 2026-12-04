import { describe, expect, it } from 'vitest';
import { IDEA_GROUPS, hasGoal } from './ideas';

describe('ideeën', () => {
  it('unieke ids en complete teksten', () => {
    const all = IDEA_GROUPS.flatMap((g) => g.ideas);
    expect(new Set(all.map((i) => i.id)).size).toBe(all.length);
    for (const i of all) expect(i.text && i.why && i.start).toBeTruthy();
  });
  it('herkent bestaande doelen', () => {
    const bed = IDEA_GROUPS[0].ideas.find((i) => i.id === 'bed')!;
    expect(hasGoal(bed, ['Bed opmaken', 'Duits oefenen'])).toBe(true);
    const acq = IDEA_GROUPS.find((g) => g.key === 'bedrijf')!.ideas[0];
    expect(hasGoal(acq, ['Bed opmaken'])).toBe(false);
  });
});
