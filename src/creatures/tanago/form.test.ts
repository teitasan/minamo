import { expect, test } from 'vitest';
import { BLUEGILL } from '../bluegill/skin';
import { describeFish, points } from '../checks';
import { createFins } from '../fish/form';
import { lipLine } from '../fish/jaw';
import { FIN } from '../fish/mold';
import { OIKAWA } from '../oikawa/skin';
import { BARBEL } from './form';
import { TANAGO } from './skin';

describeFish('タナゴ', TANAGO);

const { shape, details, look } = TANAGO;
const fins = createFins(shape, details.near);
const rig = fins.getAttribute('aRig');
const finPoints = (kind: number) => [...points(fins)].filter((_, i) => Math.abs(rig.getX(i) - kind) < 0.01);
const span = (kind: number) => {
  const places = finPoints(kind).map((p) => 0.5 - p.z);
  return [Math.min(...places), Math.max(...places)] as const;
};

test('体はオイカワより高く、ブルーギルよりずっと低い。左右に平たい', () => {
  const along = Array.from({ length: 81 }, (_, i) => i / 80);
  const tall = ({ top, bottom, end }: typeof shape) => Math.max(...along.map((t) => top(t * end) - bottom(t * end)));
  expect(tall(shape)).toBeGreaterThan(tall(OIKAWA.shape) * 1.15);
  expect(tall(shape)).toBeLessThan(tall(BLUEGILL.shape) * 0.65);
  expect(tall(shape) / (2 * Math.max(...along.map((t) => shape.width(t * shape.end))))).toBeGreaterThan(2.1);
});

test('口は小さく、目の前の縁より手前で終わる', () => {
  expect(shape.lip.end).toBeLessThan(shape.eye.s - shape.eye.radius);
});

test('口角の近くに、目の直径より短いひげが左右に1本ずつ垂れる', () => {
  const corner = lipLine(shape)(shape.lip.end);
  const barbel = finPoints(BARBEL.kind);
  for (const side of [1, -1]) {
    const its = barbel.filter((p) => Math.sign(p.x) === side);
    expect(its.length).toBeGreaterThan(0);
    expect(Math.min(...its.map((p) => p.y))).toBeLessThan(corner);
  }
  expect(Math.min(...barbel.map((p) => Math.abs(0.5 - p.z - shape.lip.end)))).toBeLessThan(0.012);
  expect(BARBEL.length).toBeLessThan(shape.eye.radius);
});

test('付け根の長い背びれが体の真ん中に立ち、尻びれは背びれの下から始まる', () => {
  const [dorsal, anal, pelvic] = [span(FIN.soft), span(FIN.anal), span(FIN.pelvic)];
  expect(dorsal[1] - dorsal[0]).toBeGreaterThan(0.2);
  expect(anal[0]).toBeGreaterThan(dorsal[0]);
  expect(anal[0]).toBeLessThan(dorsal[1]);
  expect(pelvic[0]).toBeLessThan(anal[0]);
  expect(anal[1]).toBeLessThan(shape.end);
});

test('青紫に色づくのは、育った雄だけ', () => {
  const [male, female] = [0.1, 0.9];
  expect(look(8, male).dress).toBe(1);
  expect(look(5, male).dress).toBe(0);
  expect(look(8, female).dress).toBe(0);
});
