import { expect, test } from 'vitest';
import { frameStats } from './frameStats';

test('コマの間隔から、毎秒の数と平均、一番長いコマを出す', () => {
  const { fps, mean, worst } = frameStats([10, 10, 10, 50]);
  expect(mean).toBe(20);
  expect(fps).toBe(50);
  expect(worst).toBe(50);
});

test('まだ描いていなければ、どれも0', () => {
  expect(frameStats([])).toEqual({ fps: 0, mean: 0, worst: 0 });
});
