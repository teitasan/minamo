import { expect, test } from 'vitest';
import { skyAt } from '../rules/day';
import { ringAngle, ringColor } from './dayRing';

/** 輪の上の位置。画面の右と下が正 */
const at = (time: number) => [Math.cos(ringAngle(time)), Math.sin(ringAngle(time))] as const;

test('正午が上、夕方が右、真夜中が下、朝が左に来て、時計回りに進む', () => {
  const places = [[0.5, 0, -1], [0.75, 1, 0], [0, 0, 1], [0.25, -1, 0]] as const;
  for (const [time, right, down] of places) {
    expect(at(time)[0]).toBeCloseTo(right);
    expect(at(time)[1]).toBeCloseTo(down);
  }
});

test('輪の色は、昼は明るく、朝夕は赤みが強く、夜は青く暗い', () => {
  const [day, dusk, night] = [0.5, 0.79, 0].map((time) => ringColor(skyAt(time)));
  const sum = (color: readonly number[]) => color.reduce((a, b) => a + b);
  expect(sum(day!)).toBeGreaterThan(sum(dusk!));
  expect(sum(dusk!)).toBeGreaterThan(sum(night!));
  expect(dusk![0] - dusk![2]).toBeGreaterThan(150);
  expect(night![2]).toBeGreaterThan(night![0]);
});
