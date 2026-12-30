import { expect, test } from 'vitest';
import { describeFish, points } from '../checks';
import { createFins } from '../fish/form';
import { FIN } from '../fish/mold';
import { KAJIKA } from './skin';

describeFish('カジカ', KAJIKA);

const { shape, details, look } = KAJIKA;
const fins = createFins(shape, details.near);
const rig = fins.getAttribute('aRig');
const finPoints = (kind: number) => [...points(fins)].flatMap((p, i) => (rig.getX(i) === kind ? [{ x: p.x, y: p.y, v: rig.getZ(i) }] : []));

test('頭は胴よりずっと幅が広く、縦より横に平たい', () => {
  expect(shape.width(0.18)).toBeGreaterThan(shape.width(0.4) * 1.4);
  expect(2 * shape.width(0.12)).toBeGreaterThan((shape.top(0.12) - shape.bottom(0.12)) * 1.2);
});

test('腹びれは左右に離れ、吸盤にならない', () => {
  const pelvic = finPoints(FIN.pelvic);
  expect(Math.min(...pelvic.map((p) => Math.abs(p.x)))).toBeGreaterThan(0.012);
});

test('黒ずむのは、育った雄だけ', () => {
  const [male, female] = [0.1, 0.9];
  expect(look(14, male).dress).toBe(1);
  expect(look(6, male).dress).toBe(0);
  expect(look(14, female).dress).toBe(0);
});
