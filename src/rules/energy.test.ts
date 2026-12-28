import { expect, test } from 'vitest';
import { eat, fullEnergy, hurt, isDead, spend, tick, type Energy } from './energy';

const run = (e: Energy, seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) e = tick(e, 1 / 60);
  return e;
};

test('現在値は常に最大値以下', () => {
  const e = hurt(fullEnergy(), 50);
  expect(e).toMatchObject({ max: 50, current: 50 });
});

test('食べなければ3分以内に餓死する', () => {
  expect(isDead(run(fullEnergy(), 150))).toBe(false);
  expect(isDead(run(fullEnergy(), 180))).toBe(true);
});

test('使い切ると息切れし、20まで戻ると解ける', () => {
  let e = spend(fullEnergy(), 100);
  expect(e.exhausted).toBe(true);
  e = run(e, 1);
  expect(e.exhausted).toBe(true);
  e = run(e, 1);
  expect(e.exhausted).toBe(false);
});

test('最大値が20を下回っていても息切れは解ける', () => {
  const e = run(spend(hurt(fullEnergy(), 85), 100), 2);
  expect(e.max).toBeLessThan(20);
  expect(e.exhausted).toBe(false);
});

test('食べると最大値が戻るが、上限は超えない', () => {
  expect(eat(hurt(fullEnergy(), 60), 10, 8).max).toBeCloseTo(88);
  expect(eat(fullEnergy(), 10, 8).max).toBe(100);
});
