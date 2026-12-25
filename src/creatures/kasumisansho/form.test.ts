import { expect, test } from 'vitest';
import { castShell, describeShell, points } from '../checks';
import { IMORI_SHAPE, PART } from '../imori/form';
import { KASUMISANSHO_SHAPE } from './form';
import { KASUMISANSHO } from './skin';

describeShell('カスミサンショウウオ', KASUMISANSHO);

const body = castShell(KASUMISANSHO, 'near');
const rig = body.getAttribute('aRig');
const skin = [...points(body)].flatMap((p, i) => (rig.getX(i) === PART.skin ? [{ p, leg: rig.getY(i) }] : []));

test('体長は 1 で、鼻先が +Z、尾の先が -Z', () => {
  expect(Math.max(...skin.map(({ p }) => p.z))).toBeCloseTo(0.5, 2);
  expect(Math.min(...skin.map(({ p }) => p.z))).toBeCloseTo(-0.5, 2);
});

test('4本の足の裏が水底に着き、腹はそれより下へ出ない', () => {
  for (const leg of [1, 2]) expect(Math.min(...skin.filter((v) => v.leg === leg).map(({ p }) => p.y))).toBeCloseTo(-0.06, 2);
  expect(Math.min(...skin.map(({ p }) => p.y))).toBeGreaterThan(-0.0625);
});

test('イモリより目が大きく、尾が短く、指は前足に4本、後ろ足に5本', () => {
  const { eye, limbs } = KASUMISANSHO_SHAPE;
  expect(eye.radius).toBeGreaterThan(IMORI_SHAPE.eye.radius);
  expect(limbs[1].path[0].z).toBeLessThan(IMORI_SHAPE.limbs[1].path[0].z);
  expect(limbs.map(({ digits }) => digits.length)).toEqual([4, 5]);
});

test('尾の黄色い線がはっきりするのは、育った個体の一部だけ', () => {
  expect(KASUMISANSHO.look(9, 0.1).dress).toBe(1);
  expect(KASUMISANSHO.look(4, 0.1).dress).toBe(0);
  expect(KASUMISANSHO.look(9, 0.9).dress).toBeLessThan(0.2);
});
