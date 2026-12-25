import { expect, test } from 'vitest';
import { castShell, describeShell, points } from '../checks';
import { GROUND, LIMB, SAWAGANI_SHAPE } from '../sawagani/form';
import { AKATEGANI_SHAPE } from './form';
import { AKATEGANI } from './skin';

describeShell('アカテガニ', AKATEGANI);

const body = castShell(AKATEGANI, 'near');
const rig = body.getAttribute('aRig');
const of = (...parts: readonly number[]) => [...points(body)].filter((_, i) => parts.includes(rig.getX(i)));

test('歩脚を広げた端から端までが 1 で、足先が水底に着く', () => {
  expect(Math.max(...[...points(body)].map((p) => p.x))).toBeCloseTo(0.5, 2);
  expect(Math.min(...of(LIMB.leg).map((p) => p.y))).toBeCloseTo(GROUND, 2);
  expect(Math.min(...[...points(body)].map((p) => p.y))).toBeGreaterThan(-0.125);
});

test('甲羅は台形に近く、前の角の幅が、いちばん広い所の9割を超える', () => {
  const { half } = AKATEGANI_SHAPE.shield;
  expect(2 * half(0.48)).toBeCloseTo(0.35, 2);
  expect(half(0) / half(0.48)).toBeGreaterThan(0.9);
  expect(SAWAGANI_SHAPE.shield.half(0) / SAWAGANI_SHAPE.shield.half(0.38)).toBeLessThan(0.7);
});

test('額は広く折れ下がり、目はサワガニより離れる', () => {
  expect(AKATEGANI_SHAPE.shield.brow).toBeGreaterThan(4 * SAWAGANI_SHAPE.shield.brow);
  const apart = ({ eye, shield }: typeof AKATEGANI_SHAPE) => eye.at.x / shield.half(0.45);
  expect(apart(AKATEGANI_SHAPE)).toBeGreaterThan(1.2 * apart(SAWAGANI_SHAPE));
});

test('赤が鮮やかになるのは、育った雄だけ', () => {
  expect(AKATEGANI.look(10, 0.1).dress).toBe(1);
  expect(AKATEGANI.look(3, 0.1).dress).toBeLessThan(0.5);
  expect(AKATEGANI.look(10, 0.9).dress).toBe(0);
});
