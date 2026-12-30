import { expect, test } from 'vitest';
import { describeFish, points } from '../checks';
import { createFins } from '../fish/form';
import { FIN } from '../fish/mold';
import { TANAGO } from '../tanago/skin';
import { BARATANAGO } from './skin';

describeFish('タイリクバラタナゴ', BARATANAGO);

const { shape, details, look } = BARATANAGO;
const along = Array.from({ length: 81 }, (_, i) => i / 80);
const tall = ({ top, bottom, end }: typeof shape) => Math.max(...along.map((t) => top(t * end) - bottom(t * end)));

test('体高はタナゴよりずっと高く、体長の 0.33〜0.35。左右に平たい', () => {
  expect(tall(shape)).toBeGreaterThan(tall(TANAGO.shape) * 1.35);
  expect(tall(shape)).toBeGreaterThan(0.33);
  expect(tall(shape)).toBeLessThan(0.35);
  expect(2 * Math.max(...along.map((t) => shape.width(t * shape.end)))).toBeLessThan(tall(shape) * 0.36);
});

test('口は小さく、目の前の縁より手前で終わる。ひげはない', () => {
  expect(shape.lip.end).toBeLessThan(shape.eye.s - shape.eye.radius);
  const rig = createFins(shape, details.near).getAttribute('aRig');
  const kinds = new Set(Array.from({ length: rig.count }, (_, i) => rig.getX(i)));
  expect([...kinds].sort()).toEqual([FIN.soft, FIN.tail, FIN.pectoral, FIN.pelvic, FIN.anal]);
});

test('尻びれは、背びれの真ん中あたりの下から始まる', () => {
  const fins = createFins(shape, details.near);
  const rig = fins.getAttribute('aRig');
  const front = (kind: number) => Math.min(...[...points(fins)].filter((_, i) => rig.getX(i) === kind).map((p) => 0.5 - p.z));
  expect(front(FIN.anal)).toBeGreaterThan(front(FIN.soft) + 0.05);
  expect(front(FIN.pelvic)).toBeLessThan(front(FIN.soft));
});

test('ばら色に染まるのは、5cm を超えた雄だけ', () => {
  const [male, female] = [0.1, 0.9];
  expect(look(8, male).dress).toBe(1);
  expect(look(5, male).dress).toBe(0);
  expect(look(8, female).dress).toBe(0);
});
