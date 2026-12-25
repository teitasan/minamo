import { expect, test } from 'vitest';
import { castShell, describeShell, points } from '../checks';
import { PART, REACH } from './form';
import { IMORI } from './skin';

describeShell('イモリ', IMORI);

const body = castShell(IMORI, 'near');
const rig = body.getAttribute('aRig');
const skin = [...points(body)].flatMap((p, i) => (rig.getX(i) === PART.skin ? [{ p, leg: rig.getY(i), reach: rig.getZ(i) }] : []));

test('体長は 1 で、鼻先が +Z、尾の先が -Z', () => {
  expect(Math.max(...skin.map(({ p }) => p.z))).toBeCloseTo(0.5, 2);
  expect(Math.min(...skin.map(({ p }) => p.z))).toBeCloseTo(-0.5, 2);
});

test('4本の足の裏が水底に着き、腹はそれより下へ出ない', () => {
  for (const leg of [1, 2]) expect(Math.min(...skin.filter((v) => v.leg === leg).map(({ p }) => p.y))).toBeCloseTo(-0.06, 2);
  expect(Math.min(...skin.map(({ p }) => p.y))).toBeGreaterThan(-0.0625);
});

test('尾は、厚みの3倍より高い、縦に平たいひれになる', () => {
  const tail = skin.filter(({ p }) => Math.abs(p.z + 0.3) < 0.03);
  const [wide, tall] = [Math.max(...tail.map(({ p }) => p.x)) * 2, Math.max(...tail.map(({ p }) => p.y)) - Math.min(...tail.map(({ p }) => p.y))];
  expect(tall / wide).toBeGreaterThan(3);
});

test('脚は、付け根から指の先まで胴の皮とつながる', () => {
  const reaches = skin.filter(({ leg }) => leg === 1).map(({ reach }) => reach);
  expect(Math.min(...reaches)).toBeLessThan(0.5);
  expect(Math.max(...reaches)).toBe(REACH.tip);
});

test('尾が青紫になるのは、育った雄だけ', () => {
  const [male, female] = [0.1, 0.9];
  expect(IMORI.look(11, male).dress).toBe(1);
  expect(IMORI.look(6, male).dress).toBe(0);
  expect(IMORI.look(11, female).dress).toBe(0);
});
