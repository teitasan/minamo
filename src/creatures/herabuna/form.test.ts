import { expect, test } from 'vitest';
import { BLUEGILL } from '../bluegill/skin';
import { describeFish, points } from '../checks';
import { createFins } from '../fish/form';
import { FIN } from '../fish/mold';
import { TANAGO } from '../tanago/skin';
import { DORSAL } from './form';
import { HERABUNA } from './skin';

describeFish('ヘラブナ', HERABUNA);

const { shape, details, build, look } = HERABUNA;
const { top, bottom, width, eye, lip } = shape;
const fins = createFins(shape, details.near);
const rig = fins.getAttribute('aRig');
const span = (kind: number) => {
  const places = [...points(fins)].filter((_, i) => Math.abs(rig.getX(i) - kind) < 0.01).map((p) => 0.5 - p.z);
  return [Math.min(...places), Math.max(...places)] as const;
};
const along = Array.from({ length: 101 }, (_, i) => i / 100);
const tall = ({ top, bottom, end }: typeof shape) => Math.max(...along.map((t) => top(t * end) - bottom(t * end)));

test('体は高く、左右に平たい。タナゴよりずっと高く、ブルーギルには届かない', () => {
  expect(tall(shape)).toBeGreaterThan(0.34);
  expect(tall(shape)).toBeGreaterThan(tall(TANAGO.shape) * 1.4);
  expect(tall(shape)).toBeLessThan(tall(BLUEGILL.shape) * 0.9);
  expect(tall(shape) / (2 * Math.max(...along.map((t) => width(t * shape.end))))).toBeGreaterThan(2.2);
});

test('肩は、頭の後ろで一段と急に盛り上がり、背びれのすぐ前で一番高くなる', () => {
  const slope = (from: number, to: number) => (top(to) - top(from)) / (to - from);
  expect(slope(0.12, 0.18)).toBeGreaterThan(slope(0.05, 0.1) * 1.3);
  const peak = along.reduce((best, s) => (top(s) > top(best) ? s : best), 0);
  expect(peak).toBeGreaterThan(0.33);
  expect(peak).toBeLessThanOrEqual(DORSAL.from + 0.01);
});

test('目は頭の低い所にあり、小さな口は目の前の縁より手前で終わる', () => {
  // 目の中心は、その位置での体の高さの真ん中より上へ外れない
  expect(eye.y).toBeLessThan((top(eye.s) + bottom(eye.s)) / 2 + 0.002);
  expect(lip.end).toBeLessThan(eye.s - eye.radius);
});

test('背びれの付け根は長く、尻びれは短い。腹びれは背びれの始まりのほぼ真下', () => {
  const [anal, pelvic] = [span(FIN.anal), span(FIN.pelvic)];
  expect(DORSAL.to - DORSAL.from).toBeGreaterThan(0.22);
  expect(span(FIN.soft)[0]).toBeCloseTo(DORSAL.from, 1);
  expect(anal[1] - anal[0]).toBeLessThan((DORSAL.to - DORSAL.from) * 0.55);
  expect(anal[0]).toBeGreaterThan(DORSAL.from + 0.15);
  expect(Math.abs(pelvic[0] - DORSAL.from)).toBeLessThan(0.05);
  expect(pelvic[1]).toBeLessThan(anal[0]);
});

test('若い魚は、育った魚より体高が低い', () => expect(build.low).toBeLessThan(0.88));

test('黒褐色に染まるのは、大きく育った居着きの個体だけ', () => {
  const [settled, stocked] = [0.1, 0.9];
  expect(look(30, settled).dress).toBe(1);
  expect(look(12, settled).dress).toBe(0);
  expect(look(30, stocked).dress).toBe(0);
});
