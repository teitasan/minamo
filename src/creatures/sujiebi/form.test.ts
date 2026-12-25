import { expect, test } from 'vitest';
import { castShell, describeShell, points } from '../checks';
import { LIMB } from '../numaebi/form';
import { SUJI } from './form';
import { SUJIEBI } from './skin';

describeShell('スジエビ', SUJIEBI);

const body = castShell(SUJIEBI, 'near');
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

test('はさみ脚は体長の半分くらいで、テナガエビより短い', () => {
  const lengths = SUJI.arm.slice(1).map((joint, i) => joint.distanceTo(SUJI.arm[i]!));
  const long = lengths.reduce((sum, part) => sum + part);
  expect(long).toBeGreaterThan(0.4);
  expect(long).toBeLessThan(0.55);
});

test('筋が濃くなるのは、育った個体の一部だけ', () => {
  const [dark, clear] = [0.1, 0.9];
  expect(SUJIEBI.look(5, dark).dress).toBe(1);
  expect(SUJIEBI.look(3, dark).dress).toBe(0);
  expect(SUJIEBI.look(5, clear).dress).toBe(0);
});
