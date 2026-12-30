import { expect, test } from 'vitest';
import { BARATANAGO } from '../baratanago/skin';
import { describeFish, points } from '../checks';
import { createFins } from '../fish/form';
import { lipLine } from '../fish/jaw';
import { TANAGO } from '../tanago/skin';
import { BARBEL } from './form';
import { ABURABOTE } from './skin';

describeFish('アブラボテ', ABURABOTE);

const { shape, details, look } = ABURABOTE;

test('体高は、タナゴより高く、バラタナゴより低い', () => {
  const tall = ({ top, bottom, end }: typeof shape) => Math.max(...Array.from({ length: 81 }, (_, i) => top((i / 80) * end) - bottom((i / 80) * end)));
  expect(tall(shape)).toBeGreaterThan(tall(TANAGO.shape) * 1.15);
  expect(tall(shape)).toBeLessThan(tall(BARATANAGO.shape) * 0.9);
});

test('口角の近くに、目の半径より長いひげが左右に1本ずつ垂れる', () => {
  const fins = createFins(shape, details.near);
  const rig = fins.getAttribute('aRig');
  const barbel = [...points(fins)].filter((_, i) => Math.abs(rig.getX(i) - BARBEL.kind) < 0.01);
  for (const side of [1, -1]) {
    const its = barbel.filter((p) => Math.sign(p.x) === side);
    expect(its.length).toBeGreaterThan(0);
    expect(Math.min(...its.map((p) => p.y))).toBeLessThan(lipLine(shape)(shape.lip.end) - shape.eye.radius * 0.4);
  }
  expect(BARBEL.length).toBeGreaterThan(shape.eye.radius);
  expect(shape.lip.end).toBeLessThan(shape.eye.s - shape.eye.radius);
});

test('黒褐色に染まるのは、育った雄だけ', () => {
  const [male, female] = [0.1, 0.9];
  expect(look(7, male).dress).toBe(1);
  expect(look(4.5, male).dress).toBe(0);
  expect(look(7, female).dress).toBe(0);
});
