import { expect, test } from 'vitest';
import { CONFIG } from '../config';
import { courseOf, turnRate } from './turn';

const { lead, pace, still, drift } = CONFIG.ecosystem.turn;

test('行きたい向きがほぼ正面なら、そのまま泳ぐ', () => {
  expect(courseOf(1, 1 + lead / 2, 2, 3)).toEqual({ yaw: 1 + lead / 2, speed: 2, hold: false });
});

test('後ろへ行きたいときは、体の向きから少しずつ、進みながら曲がる', () => {
  const { yaw, speed, hold } = courseOf(0, 3, 1, 3);
  expect(yaw).toBeCloseTo(lead);
  expect(speed).toBeCloseTo(pace * 3);
  expect(hold).toBe(false);
  expect(courseOf(0, -3, 1, 3).yaw).toBeCloseTo(-lead);
});

test('わずかに下がりたいだけなら、振り向かない', () => {
  const { speed, hold } = courseOf(0, 3, still * 3 * 0.9, 3);
  expect(hold).toBe(true);
  expect(speed).toBeLessThanOrEqual(drift);
});

test('大きい魚ほど、ゆっくり向きを変える', () => {
  expect(turnRate(2, 3, 8)).toBeCloseTo(turnRate(2, 3, 2) / 4);
  expect(turnRate(0, 3, 5)).toBeGreaterThan(0);
});
