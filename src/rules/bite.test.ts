import { expect, test } from 'vitest';
import { biteChance, biteDamage } from './bite';

test('体長の比に応じて確率が上がる', () => {
  // docs/design.md の表と同じ値
  const table = [0.8, 0.9, 1, 1.1, 1.25].map((ratio) => Math.round(biteChance(ratio * 10, 10) * 100));
  expect(table).toEqual([0, 22, 44, 67, 100]);
});

test('空腹なだけの相手は変わらず、ゲージが減りきるほど、大きな相手でも食べられるようになる', () => {
  expect(biteChance(10, 10, 60)).toBe(biteChance(10, 10));
  expect(biteChance(10, 45, 100)).toBe(0);
  expect(biteChance(10, 45, 20)).toBe(0);
  expect(biteChance(10, 45, 14)).toBeGreaterThan(0);
  expect(biteChance(10, 45, 14)).toBeLessThan(1);
  expect(biteChance(10, 45, 10)).toBe(1);
  const chances = [60, 50, 40, 30, 20, 10, 0].map((gauge) => biteChance(10, 14, gauge));
  expect([...chances].sort((a, b) => a - b)).toEqual(chances);
});

test('削れる量は体格の比で決まり、大きな相手ほど歯が立たない', () => {
  const damage = (size: number) => biteDamage(10, size);
  expect(damage(10)).toBe(35);
  expect(damage(14)).toBeGreaterThan(15);
  expect(damage(45)).toBeGreaterThan(1);
  expect(damage(45)).toBeLessThan(6);
  expect(biteDamage(20, 28)).toBeCloseTo(damage(14));
});
