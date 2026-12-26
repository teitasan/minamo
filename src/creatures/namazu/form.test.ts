import { expect, test } from 'vitest';
import { describeFish, points } from '../checks';
import { createFins, surfaceOf } from '../fish/form';
import { FIN } from '../fish/mold';
import { KAMURUCHI } from '../kamuruchi/skin';
import { ANAL_BASE, ANAL_RAYS, BARBEL, CHIN_BARBEL, DORSAL_BASE } from './form';
import { NAMAZU } from './skin';

describeFish('ナマズ', NAMAZU);

const { shape, details } = NAMAZU;
const surface = surfaceOf(shape);
const plans = shape.fins(surface);
const fins = createFins(shape, details.near);
const rig = fins.getAttribute('aRig');
/** 決まった種類のひれの頂点 */
const finPoints = (kind: number) => [...points(fins)].filter((_, i) => Math.abs(rig.getX(i) - kind) < 0.01);
/** 決まった種類のひれが、鼻先からどこまでの範囲にあるか */
const span = (kind: number) => {
  const s = finPoints(kind).map((p) => 0.5 - p.z);
  return [Math.min(...s), Math.max(...s)] as const;
};
const whiskers = (kind: number) => plans.filter((plan) => plan.kind === kind).map(({ base, tip, side }) => {
  const [root, end] = [base(0).add(base(0.5)).multiplyScalar(0.5), tip(0)];
  return { side, root, end, long: end.distanceTo(root) };
});

test('口ひげは、上あごに長い1対、下あごに短い1対の4本', () => {
  const [upper, lower] = [whiskers(BARBEL), whiskers(CHIN_BARBEL)];
  for (const pair of [upper, lower]) expect(pair.map(({ side }) => side).sort()).toEqual([-1, 1]);
  for (const { long } of upper) expect(long).toBeGreaterThan(shape.gill.s);
  // 資料では、上あごのひげの5分の1から3分の1
  for (const { long } of lower) {
    expect(long).toBeGreaterThan(upper[0]!.long / 5);
    expect(long).toBeLessThan(upper[0]!.long / 3);
  }
});

test('口ひげは皮の下から生え、上のひげは口より上、下のひげはあごの下にある', () => {
  for (const { root } of [...whiskers(BARBEL), ...whiskers(CHIN_BARBEL)]) {
    const s = 0.5 - root.z;
    expect(s).toBeLessThan(shape.jaw.joint[0]);
    expect(Math.abs(root.x)).toBeLessThan(surface.at(s, surface.angleAt(s, root.y)).x);
  }
  const line = shape.lip.line!;
  for (const { root } of whiskers(BARBEL)) expect(root.y).toBeGreaterThan(line(0.5 - root.z));
  for (const { root } of whiskers(CHIN_BARBEL)) expect(root.y).toBeLessThan(line(0.5 - root.z));
});

test('頭は上下に平たく、口先は上から見て丸く幅が広い', () => {
  const depth = (s: number) => shape.top(s) - shape.bottom(s);
  for (const s of [0.03, 0.05, shape.eye.s]) expect(2 * shape.width(s)).toBeGreaterThan(1.3 * depth(s));
  expect(shape.width(0.03)).toBeGreaterThan(KAMURUCHI.shape.width(0.03));
});

test('腹びれより後ろは、左右に平たい', () => {
  for (const s of [0.55, 0.7, 0.85]) expect(2 * shape.width(s)).toBeLessThan(0.65 * (shape.top(s) - shape.bottom(s)));
});

test('目はごく小さく、頭の上寄りにある', () => {
  const { s, y, radius } = shape.eye;
  expect(radius).toBeLessThan(KAMURUCHI.shape.eye.radius);
  expect(y).toBeGreaterThan(shape.widest(s) + (shape.top(s) - shape.widest(s)) * 0.4);
});

test('背びれは小さな旗で、尻びれは体の半分近くを占めて尾びれに届く', () => {
  const [[from, to], [under, end], [tail]] = [span(FIN.soft), span(FIN.anal), span(FIN.tail)];
  expect(to - from).toBeLessThan(0.08);
  expect(DORSAL_BASE[1] - DORSAL_BASE[0]).toBeLessThan((ANAL_BASE[1] - ANAL_BASE[0]) / 15);
  expect(end - under).toBeGreaterThan(0.45);
  expect(end).toBeGreaterThan(tail);
});

test('尻びれの条は、描き足した分も合わせて71〜85本', () => {
  const rays = (ANAL_RAYS.made - 1) * ANAL_RAYS.drawn + 1;
  expect(rays).toBeGreaterThanOrEqual(71);
  expect(rays).toBeLessThanOrEqual(85);
  expect(plans.find(({ kind }) => kind === FIN.anal)!.rays).toBe(ANAL_RAYS.made);
});

test('まだらの強さは個体ごとに違い、0〜1 に収まる', () => {
  const looks = Array.from({ length: 50 }, (_, i) => NAMAZU.look(45, i / 50).dress);
  expect(Math.min(...looks)).toBeLessThan(0.15);
  expect(Math.max(...looks)).toBeGreaterThan(0.85);
  for (const dress of looks) {
    expect(dress).toBeGreaterThanOrEqual(0);
    expect(dress).toBeLessThanOrEqual(1);
  }
});
