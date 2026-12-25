import { expect, test } from 'vitest';
import { DEADLY, edibilityColor } from './edibility';

test('食べられない相手だけが赤く、見込みが上がるほど橙から緑へ移る', () => {
  expect(edibilityColor(0)).toBe(DEADLY);
  const hues = [0.01, 0.25, 0.5, 0.75, 1].map((chance) => Number(/hsl\((\d+)/.exec(edibilityColor(chance))![1]));
  // 色相は、赤が 0、橙が 30 前後、黄が 60、緑が 120
  expect(hues[0]).toBeGreaterThan(28);
  expect(hues[4]).toBeGreaterThan(105);
  expect([...hues].sort((a, b) => a - b)).toEqual(hues);
});
