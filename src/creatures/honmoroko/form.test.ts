import { expect, test } from 'vitest';
import { describeFish, points } from '../checks';
import { createFins } from '../fish/form';
import { BARBEL as LONGER } from '../tamoroko/form';
import { TAMOROKO } from '../tamoroko/skin';
import { BARBEL } from './form';
import { HONMOROKO } from './skin';

describeFish('ホンモロコ', HONMOROKO);

const { shape, details, look } = HONMOROKO;
const along = Array.from({ length: 81 }, (_, i) => i / 80);
const tall = ({ top, bottom, end }: typeof shape) => Math.max(...along.map((t) => top(t * end) - bottom(t * end)));
const wide = ({ width, end }: typeof shape) => Math.max(...along.map((t) => width(t * end)));

test('体はタモロコより低く、幅も細い', () => {
  expect(tall(shape)).toBeLessThan(tall(TAMOROKO.shape) * 0.87);
  expect(wide(shape)).toBeLessThan(wide(TAMOROKO.shape) * 0.85);
});

test('口はタモロコより上を向き、目の手前で終わる', () => {
  expect(shape.lip.fall).toBeGreaterThan(TAMOROKO.shape.lip.fall * 1.3);
  expect(shape.lip.end).toBeLessThan(shape.eye.s - shape.eye.radius);
});

test('ひげは左右に1本ずつあり、タモロコの半分より短い', () => {
  const fins = createFins(shape, details.near);
  const rig = fins.getAttribute('aRig');
  const barbel = [...points(fins)].filter((_, i) => Math.abs(rig.getX(i) - BARBEL.kind) < 0.01);
  for (const side of [1, -1]) expect(barbel.some((p) => Math.sign(p.x) === side)).toBe(true);
  expect(BARBEL.length).toBeLessThan(LONGER.length * 0.5);
});

test('育っても装わない', () => {
  for (const quirk of [0.1, 0.9]) expect(look(13, quirk).dress).toBe(0);
});
