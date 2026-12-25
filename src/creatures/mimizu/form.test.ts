import { expect, test } from 'vitest';
import { castShell, describeShell, points } from '../checks';
import { BAND } from './form';
import { MIMIZU } from './skin';

describeShell('ミミズ', MIMIZU);

const body = castShell(MIMIZU, 'near');
const rig = body.getAttribute('aRig');
const at = [...points(body)];

test('まっすぐ伸ばした長さは 1 で、太さは体長の 0.045〜0.06', () => {
  expect(Math.max(...at.map((p) => p.z))).toBeCloseTo(0.5, 5);
  expect(Math.min(...at.map((p) => p.z))).toBeCloseTo(-0.5, 5);
  const wide = 2 * Math.max(...at.map((p) => p.x));
  expect(wide).toBeGreaterThan(0.045);
  expect(wide).toBeLessThan(0.06);
});

test('水底に置いても、体がめり込まない高さに収まる', () => {
  expect(Math.min(...at.map((p) => p.y))).toBeGreaterThan(-0.03);
});

test('環帯は、頭の先から体長の約1/6〜1/4にある', () => {
  const places = at.flatMap((p, i) => (rig.getY(i) >= BAND[0] && rig.getY(i) <= BAND[1] ? [0.5 - p.z] : []));
  expect(Math.min(...places)).toBeCloseTo(0.165, 2);
  expect(Math.max(...places)).toBeCloseTo(0.222, 2);
});

test('環帯がはっきりするのは、育った個体だけ', () => {
  expect(MIMIZU.look(5, 0.5).dress).toBe(0);
  expect(MIMIZU.look(8, 0.5).dress).toBe(1);
});
