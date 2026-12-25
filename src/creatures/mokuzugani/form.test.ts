import { expect, test } from 'vitest';
import { castShell, describeShell, points } from '../checks';
import { ARM, GROUND, LIMB } from '../sawagani/form';
import { MOKUZUGANI_SHAPE } from './form';
import { MOKUZUGANI } from './skin';

describeShell('モクズガニ', MOKUZUGANI);

const body = castShell(MOKUZUGANI, 'near');
const rig = body.getAttribute('aRig');
const of = (...parts: readonly number[]) => [...points(body)].filter((_, i) => parts.includes(rig.getX(i)));
const span = (values: readonly number[]) => Math.max(...values) - Math.min(...values);

test('歩脚を広げた端から端までが 1 で、足先が水底に着く', () => {
  expect(Math.max(...[...points(body)].map((p) => p.x))).toBeCloseTo(0.5, 2);
  expect(Math.min(...of(LIMB.leg).map((p) => p.y))).toBeCloseTo(GROUND, 2);
  // 水底に触れてよいのは、はさみの毛の先だけ
  expect(Math.min(...[...points(body)].filter((_, i) => rig.getX(i) !== LIMB.wisp).map((p) => p.y))).toBeGreaterThan(-0.125);
});

test('甲羅は四角く、長さが幅に近い', () => {
  const shield = [...points(body)].filter((_, i) => rig.getX(i) === LIMB.shield && rig.getY(i) === 0);
  const wide = span(shield.map((p) => p.x));
  expect(wide).toBeCloseTo(0.36, 2);
  expect(span(shield.map((p) => p.z)) / wide).toBeGreaterThan(0.9);
});

test('横の縁に3つの棘があり、手を毛の房が包む', () => {
  expect(MOKUZUGANI_SHAPE.shield.spines).toHaveLength(3);
  // 手首と指を除いた、手の真ん中と比べる
  const hand = [...points(body)].filter((_, i) => rig.getX(i) === LIMB.arm && rig.getY(i) === ARM.palm && Math.abs(rig.getZ(i) - 0.3) < 0.15);
  const tuft = of(LIMB.tuft);
  // 房は、手のいちばん太い所より外へふくらむ
  expect(Math.max(...tuft.map((p) => p.x))).toBeGreaterThan(Math.max(...hand.map((p) => p.x)));
  expect(Math.min(...tuft.map((p) => p.y))).toBeLessThan(Math.min(...hand.map((p) => p.y)));
  expect(of(LIMB.wisp).length).toBeGreaterThan(300);
  // 内側を向く指は、毛から出ている
  const finger = [...points(body)].filter((_, i) => rig.getX(i) === LIMB.arm && rig.getY(i) === ARM.finger);
  expect(Math.min(...finger.map((p) => Math.abs(p.x)))).toBeLessThan(Math.min(...tuft.map((p) => Math.abs(p.x))) - 0.05);
});

test('毛の房が大きくなるのは、育った雄だけ', () => {
  expect(MOKUZUGANI.look(19, 0.1).dress).toBe(1);
  expect(MOKUZUGANI.look(5, 0.1).dress).toBe(0);
  expect(MOKUZUGANI.look(19, 0.9).dress).toBe(0);
});
