import { expect, test } from 'vitest';
import { GAITS } from './gait';

test('全力で振っても、背骨は折れて見えるほど傾かない', () => {
  for (const [name, { waves, slow, fast, still }] of Object.entries(GAITS)) {
    // 尾の先での、体の向きに対する傾き（tan）。light.ts の波の式から求める
    expect((0.012 + fast) * waves * 2 * Math.PI, name).toBeLessThan(1);
    expect(slow, name).toBeLessThan(fast);
    expect(still, name).toBeLessThanOrEqual(1);
  }
});
