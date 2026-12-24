import { expect, test } from 'vitest';
import { CONFIG } from '../config';
import { GaugeGrowth } from './gaugeGrowth';

const DT = 1 / 60;
const run = (g: GaugeGrowth, max: number, seconds: number) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) g.update(max, DT);
};

test('食べると、一拍おいてから伸び、伸びた分が光って、やがて消える', () => {
  const g = new GaugeGrowth(40);
  run(g, 70, CONFIG.gauge.hold - 0.05);
  expect(g.shown).toBe(40);
  run(g, 70, 0.2);
  expect(g.shown).toBeGreaterThan(41);
  expect(g.shown).toBeLessThan(70);
  expect(g.glow).toBe(1);
  expect(g.from).toBe(40);
  run(g, 70, 1);
  expect(g.shown).toBe(70);
  run(g, 70, 1.5);
  expect(g.glow).toBe(0);
});

test('噛まれて減るときは遅れない', () => {
  const g = new GaugeGrowth(90);
  g.update(55, DT);
  expect(g.shown).toBe(55);
  // 伸びている途中で噛まれても、実際の値より多く見せない
  run(g, 85, 0.45);
  g.update(30, DT);
  expect(g.shown).toBe(30);
  expect(g.from).toBeLessThanOrEqual(30);
});

test('伸びている途中で続けて食べると、止まらずにつながる', () => {
  const g = new GaugeGrowth(20);
  run(g, 50, CONFIG.gauge.hold + 0.1);
  const before = g.shown;
  g.update(80, DT);
  expect(g.shown).toBeGreaterThan(before);
  expect(g.from).toBe(20);
});
