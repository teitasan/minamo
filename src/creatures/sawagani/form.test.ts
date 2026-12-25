import { expect, test } from 'vitest';
import { castShell, describeShell, points } from '../checks';
import { GROUND, legPoints, LIMB, SAWAGANI_SHAPE } from './form';
import { SAWAGANI } from './skin';

describeShell('サワガニ', SAWAGANI);

const body = castShell(SAWAGANI, 'near');
const rig = body.getAttribute('aRig');
const of = (...parts: readonly number[]) => [...points(body)].filter((_, i) => parts.includes(rig.getX(i)));

test('歩脚を広げた端から端までが 1 で、甲羅の幅はその4割', () => {
  expect(Math.max(...of(LIMB.leg).map((p) => p.x))).toBeCloseTo(0.5, 2);
  expect(Math.max(...[...points(body)].map((p) => p.x))).toBeCloseTo(0.5, 2);
  expect(2 * Math.max(...of(LIMB.shield).map((p) => p.x))).toBeCloseTo(0.4, 2);
});

test('4対の足先が水底に着き、ほかの部位は水底より下へ出ない', () => {
  for (let order = 0; order < 4; order++) expect(legPoints(SAWAGANI_SHAPE, order).at(-1)!.y).toBe(GROUND);
  expect(Math.min(...of(LIMB.leg).map((p) => p.y))).toBeCloseTo(GROUND, 2);
  expect(Math.min(...[...points(body)].map((p) => p.y))).toBeGreaterThan(-0.125);
});

test('腹は水底から浮き、はさみと目は前にある', () => {
  expect(Math.min(...of(LIMB.shield, LIMB.under, LIMB.apron).map((p) => p.y))).toBeGreaterThan(GROUND + 0.02);
  expect(Math.min(...of(LIMB.eye).map((p) => p.z))).toBeGreaterThan(0.1);
  expect(Math.max(...of(LIMB.arm).map((p) => p.z))).toBeGreaterThan(0.25);
});

test('脚に毛はなく、横の縁に棘もない', () => {
  expect(of(LIMB.fringe, LIMB.tuft, LIMB.wisp)).toHaveLength(0);
  expect(SAWAGANI_SHAPE.shield.spines).toHaveLength(0);
});

test('約7割が朱色で、残りは褐色と青白に分かれる', () => {
  const dresses = Array.from({ length: 1000 }, (_, i) => SAWAGANI.look(7, i / 1000).dress);
  expect(dresses.filter((d) => d === 1).length / 1000).toBeCloseTo(0.7, 1);
  expect(dresses).toContain(0.5);
  expect(dresses).toContain(0);
});
