import { expect, test } from 'vitest';
import { castShell, describeShell, points } from '../checks';
import { armAt, LIMB } from './form';
import { TENAGAEBI } from './skin';

describeShell('テナガエビ', TENAGAEBI);

const body = castShell(TENAGAEBI, 'near');
const rig = body.getAttribute('aRig');
const of = (...parts: readonly number[]) => [...points(body)].filter((_, i) => parts.includes(rig.getX(i)));

test('体長は 1 で、額角の先が +Z、尾の扇の先が -Z', () => {
  expect(Math.max(...of(LIMB.beak).map((p) => p.z))).toBeCloseTo(0.5, 2);
  expect(Math.min(...of(LIMB.fan).map((p) => p.z))).toBeCloseTo(-0.5, 1);
});

test('歩く脚の先が水底に着き、ほかの部位は水底より下へ出ない', () => {
  expect(Math.min(...of(LIMB.leg).map((p) => p.y))).toBeCloseTo(-0.12, 2);
  expect(Math.min(...[...points(body)].map((p) => p.y))).toBeGreaterThan(-0.125);
});

test('はさみ脚は体長に近い長さで、図鑑の絵の枠に収まる', () => {
  const lengths = [1, 2, 3, 4].map((joint) => armAt(joint).distanceTo(armAt(joint - 1)));
  expect(lengths.reduce((sum, long) => sum + long)).toBeGreaterThan(0.9);
  expect(Math.max(...of(LIMB.arm).map((p) => p.z))).toBeLessThan(0.68);
});

test('はさみ脚が長く黒くなるのは、育った雄だけ', () => {
  const [male, female] = [0.1, 0.9];
  expect(TENAGAEBI.look(7, male).dress).toBe(1);
  expect(TENAGAEBI.look(4.5, male).dress).toBe(0);
  expect(TENAGAEBI.look(7, female).dress).toBe(0);
});
