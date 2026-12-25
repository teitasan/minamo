import { expect, test } from 'vitest';
import { describeFish, points } from '../checks';
import { createFins, surfaceOf } from '../fish/form';
import { EAR } from './form';
import { BLUEGILL } from './skin';

describeFish('ブルーギル', BLUEGILL);

const { shape, details, look } = BLUEGILL;
const along = Array.from({ length: 81 }, (_, i) => (i / 80) * shape.end);

test('体高は体長の4割を超え、幅の2倍以上ある', () => {
  const tall = Math.max(...along.map((s) => shape.top(s) - shape.bottom(s)));
  const thick = 2 * Math.max(...along.map((s) => shape.width(s)));
  expect(tall).toBeGreaterThan(0.4);
  expect(tall / thick).toBeGreaterThan(2);
});

test('黒い耳は、えらの縁より後ろへ、体から浮いて張り出す', () => {
  const surface = surfaceOf(shape);
  const fins = createFins(shape, details.near);
  const rig = fins.getAttribute('aRig');
  const ear = [...points(fins)].filter((_, i) => Math.abs(rig.getX(i) - EAR.kind) < 0.01);
  const behind = ear.filter((p) => 0.5 - p.z > shape.gill.s);
  expect(Math.max(...behind.map((p) => 0.5 - p.z))).toBeGreaterThan(shape.gill.s + 0.015);
  for (const p of behind) {
    const s = 0.5 - p.z;
    expect(Math.abs(p.x)).toBeGreaterThan(surface.at(s, surface.angleAt(s, p.y)).x);
  }
});

test('胸が赤く染まるのは、育った雄だけ', () => {
  const [male, female] = [0.1, 0.9];
  expect(look(20, male).dress).toBe(1);
  expect(look(14, male).dress).toBe(0);
  expect(look(20, female).dress).toBe(0);
});
