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
  expect(run(feed(starved, 20), 5).health).toBeGreaterThan(starved.health);
  expect(isDead(run(starved, CONFIG.vitals.starveTime * 0.6))).toBe(true);
});

test('傷は、満腹なほど早く治り、空腹でも少しずつは治る', () => {
  const wounded = hurt(fullVitals(), 40);
  const healed = (belly: number) => run({ ...wounded, belly }, 10).health - wounded.health;
  expect(healed(100)).toBeGreaterThan(healed(60) * 1.5);
  expect(healed(60)).toBeGreaterThan(healed(30) * 1.5);
  expect(healed(30)).toBeGreaterThan(0);
});

test('隠れて休めば傷は早く治る。腹が空なら、隠れていても体力は減る', () => {
  const wounded = hurt(fullVitals(), 40);
  const rested = tick(wounded, 1, { healing: CONFIG.energy.hiddenRest }).health - wounded.health;
  expect(rested).toBeCloseTo((tick(wounded, 1).health - wounded.health) * CONFIG.energy.hiddenRest);
  expect(tick({ ...wounded, belly: 0 }, 1, { healing: CONFIG.energy.hiddenRest }).health).toBeLessThan(wounded.health);
});

test('噛まれても、腹とスタミナは減らない', () => {
  expect(hurt(fullVitals(), 30)).toEqual({ ...fullVitals(), health: 70 });
});

test('小さな獲物ほど、腹が膨れない', () => {
  expect(fillOf(40, 40)).toBeCloseTo(CONFIG.energy.mealRestore);
  expect(fillOf(40, 8)).toBeLessThan(CONFIG.energy.mealRestore * 0.1);
  expect(fillOf(10, 100)).toBe(fillOf(10, 10 * CONFIG.vitals.largestMeal));
});
