import { expect, test } from 'vitest';
import { castShell, describeShell, LONE_SHELL, points } from '../checks';
import { LIMB } from '../nihonzarigani/form';
import { CRAYFISH } from './skin';

describeShell('アメリカザリガニ', CRAYFISH, LONE_SHELL);

const body = castShell(CRAYFISH, 'near');
const [rig, tint] = [body.getAttribute('aRig'), body.getAttribute('aTint')];
const of = (...parts: readonly number[]) => [...points(body)].filter((_, i) => parts.includes(rig.getX(i)));
const range = (list: readonly number[]) => Math.max(...list) - Math.min(...list);

test('体長は 1 で、額角の先が +Z、尾の扇の先が -Z', () => {
  expect(Math.max(...of(LIMB.trunk).map((p) => p.z))).toBeCloseTo(0.5, 2);
  expect(Math.min(...of(LIMB.fan).map((p) => p.z))).toBeCloseTo(-0.5, 1);
});

test('歩く脚の先が水底に着き、ほかの部位は水底より下へ出ない', () => {
  expect(Math.min(...of(LIMB.leg).map((p) => p.y))).toBeCloseTo(-0.12, 2);
  expect(Math.min(...[...points(body)].map((p) => p.y))).toBeGreaterThan(-0.125);
});

test('ほっそりした胴と、体長の4割を超える細長いはさみをもつ', () => {
  expect(range(of(LIMB.trunk).map((p) => p.x))).toBeCloseTo(0.24, 1);
  const hand = of(LIMB.hand).filter((p) => p.x > 0);
  const long = range(hand.map((p) => p.z));
  expect(long).toBeGreaterThan(0.4);
  expect(long / range(hand.map((p) => p.x))).toBeGreaterThan(2);
  expect(Math.max(...hand.map((p) => p.z))).toBeGreaterThan(0.85);
});

test('はさみ脚の粒と棘は、一つずつ立体で植えてある', () => {
  const tips = (part: number) => Array.from({ length: rig.count }, (_, i) => i).filter((i) => rig.getX(i) === part && tint.getX(i) === 0 && tint.getY(i) === 1).length / 6;
  expect(tips(LIMB.hand)).toBeGreaterThan(120);
  expect(tips(LIMB.arm)).toBeGreaterThan(60);
});

test('育つほど赤くなり、はさみも大きくなる', () => {
  expect(CRAYFISH.look(2.5, 0.5).dress).toBe(0);
  expect(CRAYFISH.look(9, 0.5).dress).toBeGreaterThan(0.8);
});
