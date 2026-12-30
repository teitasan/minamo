import { expect, test } from 'vitest';
import { describeFish, points } from '../checks';
import { createFins } from '../fish/form';
import { lipLine } from '../fish/jaw';
import { MOTSUGO } from '../motsugo/skin';
import { OIKAWA } from '../oikawa/skin';
import { BARBEL } from './form';
import { TAMOROKO } from './skin';

describeFish('タモロコ', TAMOROKO);

const { shape, details, look } = TAMOROKO;
const fins = createFins(shape, details.near);
const rig = fins.getAttribute('aRig');
const barbel = [...points(fins)].filter((_, i) => Math.abs(rig.getX(i) - BARBEL.kind) < 0.01);

test('口角の近くに、目の直径より短いひげが左右に1本ずつ垂れる', () => {
  const corner = lipLine(shape)(shape.lip.end);
  for (const side of [1, -1]) {
    const its = barbel.filter((p) => Math.sign(p.x) === side);
    expect(its.length).toBeGreaterThan(0);
    expect(Math.min(...its.map((p) => p.y))).toBeLessThan(corner);
  }
  expect(Math.min(...barbel.map((p) => Math.abs(0.5 - p.z - shape.lip.end)))).toBeLessThan(0.012);
  expect(BARBEL.length).toBeLessThan(shape.eye.radius * 2);
});

test('口は目の手前で終わり、モツゴのように上を向かない', () => {
  const steep = (plan: typeof shape) => {
    const line = lipLine(plan);
    return (line(0.009) - line(plan.lip.end)) / (plan.lip.end - 0.009);
  };
  expect(shape.lip.end).toBeLessThan(shape.eye.s - shape.eye.radius);
  expect(steep(shape)).toBeLessThan(steep(MOTSUGO.shape) * 0.7);
});

test('尾の付け根は、オイカワより太い', () => {
  const root = ({ top, bottom }: typeof shape) => top(0.79) - bottom(0.79);
  expect(root(shape)).toBeGreaterThan(root(OIKAWA.shape) * 1.15);
});

test('育っても装わない', () => {
  for (const quirk of [0.1, 0.9]) expect(look(11, quirk).dress).toBe(0);
});
