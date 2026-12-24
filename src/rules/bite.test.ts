import { expect, test } from 'vitest';
import { biteChance } from './bite';

test('体長の比に応じて確率が上がる', () => {
  // docs/design.md の表と同じ値
  const table = [0.8, 0.9, 1, 1.1, 1.25].map((ratio) => Math.round(biteChance(ratio * 10, 10, false) * 100));
  expect(table).toEqual([0, 22, 44, 67, 100]);
});

test('傷ついた相手は食べやすくなるが、大きすぎる相手には効かない', () => {
  expect(biteChance(10, 10, true) - biteChance(10, 10, false)).toBeCloseTo(0.25);
  expect(biteChance(7, 10, true)).toBe(0);
  expect(biteChance(12, 10, true)).toBe(1);
});
