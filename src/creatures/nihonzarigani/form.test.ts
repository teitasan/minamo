import { expect, test } from 'vitest';
import { castShell, describeShell, points } from '../checks';
import { LIMB } from './form';
import { NIHONZARIGANI } from './skin';

describeShell('ニホンザリガニ', NIHONZARIGANI);

const body = castShell(NIHONZARIGANI, 'near');
const rig = body.getAttribute('aRig');
const of = (...parts: readonly number[]) => [...points(body)].filter((_, i) => parts.includes(rig.getX(i)));
const width = (list: readonly { x: number }[]) => 2 * Math.max(...list.map((p) => p.x));

test('体長は 1 で、額角の先が +Z、尾の扇の先が -Z', () => {
  expect(Math.max(...of(LIMB.trunk).map((p) => p.z))).toBeCloseTo(0.5, 2);
  expect(Math.min(...of(LIMB.fan).map((p) => p.z))).toBeCloseTo(-0.5, 1);
});

test('歩く脚の先が水底に着き、ほかの部位は水底より下へ出ない', () => {
  expect(Math.min(...of(LIMB.leg).map((p) => p.y))).toBeCloseTo(-0.12, 2);
  expect(Math.min(...[...points(body)].map((p) => p.y))).toBeGreaterThan(-0.125);
});

test('ずんぐりした胴と、短く太いはさみをもつ', () => {
  expect(width(of(LIMB.trunk))).toBeGreaterThan(0.25);
  const hand = of(LIMB.hand).filter((p) => p.x > 0);
  const long = Math.max(...hand.map((p) => p.z)) - Math.min(...hand.map((p) => p.z));
  const wide = Math.max(...hand.map((p) => p.x)) - Math.min(...hand.map((p) => p.x));
  expect(long).toBeLessThan(0.29);
  expect(long / wide).toBeLessThan(2.4);
});

test('はさみが大きくなるのは、育った雄だけ', () => {
  const [male, female] = [0.1, 0.9];
  expect(NIHONZARIGANI.look(6, male).dress).toBe(1);
  expect(NIHONZARIGANI.look(4.5, male).dress).toBe(0);
  expect(NIHONZARIGANI.look(6, female).dress).toBe(0);
});
