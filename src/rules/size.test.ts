import { expect, test } from 'vitest';
import { relationTo } from './size';

test('1.25倍ちょうどから一口で食べられる', () => {
  expect(relationTo(12.5, 10)).toBe('prey');
  expect(relationTo(12.4, 10)).toBe('rival');
  expect(relationTo(10, 12.5)).toBe('predator');
});

test('自分から見た獲物は、相手から見ると天敵になる', () => {
  for (let a = 3; a <= 60; a += 0.7) {
    for (let b = 3; b <= 60; b += 0.7) {
      expect(relationTo(a, b) === 'prey').toBe(relationTo(b, a) === 'predator');
    }
  }
});
