import { expect, test } from 'vitest';
import { describeFish, points } from '../checks';
import { createFins, surfaceOf } from '../fish/form';
import { FIN } from '../fish/mold';
import { EYESPOT } from './form';
import { OYANIRAMI } from './skin';

describeFish('オヤニラミ', OYANIRAMI);

const { shape, details, look } = OYANIRAMI;
const fins = createFins(shape, details.near);
const rig = fins.getAttribute('aRig');

test('目玉模様は本物の目より大きく、体から浮いて、えらの縁より後ろへ張り出す', () => {
  expect(EYESPOT.tall).toBeGreaterThan(shape.eye.radius);
  const surface = surfaceOf(shape);
  const behind = [...points(fins)].filter((p, i) => Math.abs(rig.getX(i) - EYESPOT.kind) < 0.01 && 0.5 - p.z > shape.gill.s);
  expect(Math.max(...behind.map((p) => 0.5 - p.z))).toBeGreaterThan(shape.gill.s + 0.01);
  for (const p of behind) {
    const s = 0.5 - p.z;
    expect(Math.abs(p.x)).toBeGreaterThan(surface.at(s, surface.angleAt(s, p.y)).x);
  }
});

test('尾びれは切れ込みがなく、真ん中が一番後ろへ出る', () => {
  const edge = [...points(fins)].filter((_, i) => rig.getX(i) === FIN.tail && rig.getZ(i) === 1);
  const middle = edge.filter((p) => Math.abs(p.y) < 0.03).map((p) => 0.5 - p.z);
  const corners = edge.filter((p) => Math.abs(p.y) > 0.125).map((p) => 0.5 - p.z);
  expect(corners.length).toBeGreaterThan(0);
  expect(Math.min(...middle)).toBeGreaterThan(Math.max(...corners) + 0.03);
});

test('縄張りの濃い色になるのは、育った個体の一部だけ', () => {
  const [owner, other] = [0.1, 0.9];
  expect(look(12, owner).dress).toBe(1);
  expect(look(6, owner).dress).toBe(0);
  expect(look(12, other).dress).toBe(0);
});
