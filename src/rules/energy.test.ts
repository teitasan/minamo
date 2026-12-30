import { expect, test } from 'vitest';
import { CONFIG } from '../config';
import { eat, reproduce } from './energy';
import { fullVitals, hurt, isDead, spend, tick } from './vitals';

test('食べても傷と息切れはその場で治らず、体長比に応じて腹だけが満たされる', () => {
  const hungry = { ...spend(hurt(fullVitals(), 60), 100), belly: 40 };
  expect(eat(hungry, 10, 8)).toEqual({ ...hungry, belly: 88 });
  expect(eat(hungry, 10, 10).belly).toBe(CONFIG.energy.cap);
});

test('出産の消耗は満腹度だけに反映し、空腹になった瞬間には死なない', () => {
  const parent = spend(hurt(fullVitals(), 40), 70);
  const hungry = reproduce(parent, 120);
  expect(hungry).toEqual({ ...parent, belly: 0 });
  expect(isDead(hungry)).toBe(false);
  expect(tick(hungry, 1).health).toBeLessThan(parent.health);
});

test('空腹でもスタミナが全快し、餓死の前に食べればHPが回復し始める', () => {
  const empty = spend(reproduce(fullVitals(), 100), 100);
  const weak = tick(empty, CONFIG.vitals.starveTime / 2);
  expect(weak).toMatchObject({ health: 50, stamina: 100, exhausted: false });
  expect(tick(eat(weak, 30, 10), 1).health).toBeGreaterThan(weak.health);
  expect(isDead(tick(weak, CONFIG.vitals.starveTime / 2))).toBe(true);
});
