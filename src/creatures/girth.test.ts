import { expect, test } from 'vitest';
import { PLANS } from './plans';
import { SPECIES } from './species';

test('泳ぐ魚の胴の太さは、作った形と合っている', () => {
  for (const { id, kind, motion, girth } of SPECIES) {
    if (kind !== 'fish' || motion !== 'swim') continue;
    const plan = PLANS[id];
    if (!('shape' in plan)) throw new Error(`${id} に魚の形がない`);
    const { width, top, bottom, end } = plan.shape;
    const along = Array.from({ length: 101 }, (_, i) => (i / 100) * end);
    const most = (of: (s: number) => number) => Math.max(...along.map(of));
    expect(girth, id).toBeDefined();
    expect(Math.abs(girth![0] - most(width)), `${id} の幅`).toBeLessThan(0.008);
    expect(Math.abs(girth![1] - (most(top) + most((s) => -bottom(s))) / 2), `${id} の高さ`).toBeLessThan(0.008);
  }
});
