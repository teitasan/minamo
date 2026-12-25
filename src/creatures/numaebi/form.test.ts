import { expect, test } from 'vitest';
import { castShell, describeShell, points } from '../checks';
import { LIMB, NUMA } from './form';
import { NUMAEBI } from './skin';

describeShell('ヌマエビ', NUMAEBI);

const body = castShell(NUMAEBI, 'near');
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

test('長いはさみ脚はなく、口元に、刷毛の付いた小さなはさみ脚が2対ある', () => {
  expect(of(LIMB.arm)).toHaveLength(0);
  expect(NUMA.claws).toBe(2);
  expect(of(LIMB.brush).length).toBeGreaterThan(0);
  expect(Math.max(...of(LIMB.palp).map((p) => p.z))).toBeLessThan(0.5);
});

test('卵を抱えるのは、育った雌だけ', () => {
  const [mother, other] = [0.1, 0.9];
  expect(NUMAEBI.look(2.5, mother).dress).toBe(1);
  expect(NUMAEBI.look(1.8, mother).dress).toBe(0);
  expect(NUMAEBI.look(2.5, other).dress).toBe(0);
});
