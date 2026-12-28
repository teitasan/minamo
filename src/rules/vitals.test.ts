import { expect, test } from 'vitest';
import { CONFIG } from '../config';
import { feed, fillOf, fullVitals, hurt, isDead, spend, tick, type Vitals } from './vitals';

const run = (v: Vitals, seconds: number, options = {}) => {
  for (let i = 0; i < seconds * 60; i++) v = tick(v, 1 / 60, options);
  return v;
};

test('空腹でも傷だらけでも、スタミナは満タンまで戻る', () => {
  const v = run({ health: 5, belly: 1, stamina: 0, exhausted: true }, 10);
  expect(v.stamina).toBe(100);
  expect(v.exhausted).toBe(false);
});

test('使い切ると息切れし、少し戻ると解ける', () => {
  let v = spend(fullVitals(), 100);
  expect(v.exhausted).toBe(true);
  v = run(v, 1);
  expect(v.exhausted).toBe(true);
  expect(run(v, 1).exhausted).toBe(false);
});

test('腹が空になってもすぐには死なず、体力が減っていく。食べれば止まる', () => {
  const starved = run({ ...fullVitals(), belly: 0 }, CONFIG.vitals.starveTime * 0.5);
  expect(starved.health).toBeCloseTo(50, 0);
  expect(run(feed(starved, 20), 5).health).toBeCloseTo(starved.health);
  expect(isDead(run(starved, CONFIG.vitals.starveTime * 0.6))).toBe(true);
});

test('傷は、腹が満ちている間だけ治る', () => {
  const wounded = hurt(fullVitals(), 40);
  expect(run(wounded, 10).health).toBeGreaterThan(wounded.health);
  expect(run({ ...wounded, belly: CONFIG.growth.fedAt - 1 }, 10).health).toBe(wounded.health);
});

test('噛まれても、腹とスタミナは減らない', () => {
  expect(hurt(fullVitals(), 30)).toEqual({ ...fullVitals(), health: 70 });
});

test('小さな獲物ほど、腹が膨れない', () => {
  expect(fillOf(40, 40)).toBeCloseTo(CONFIG.energy.mealRestore);
  expect(fillOf(40, 8)).toBeLessThan(CONFIG.energy.mealRestore * 0.1);
  expect(fillOf(10, 100)).toBe(fillOf(10, 10 * CONFIG.vitals.largestMeal));
});
