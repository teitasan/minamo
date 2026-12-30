import { expect, test } from 'vitest';
import { AKAZA } from '../akaza/skin';
import { describeFish, points } from '../checks';
import { createFins, surfaceOf } from '../fish/form';
import { FIN } from '../fish/mold';
import { ADIPOSE_BASE, ANAL_BASE, BARBEL, CHIN_BARBEL, DORSAL_BASE, FORK } from './form';
import { GIGI } from './skin';

describeFish('ギギ', GIGI);

const { shape, details } = GIGI;
const surface = surfaceOf(shape);
const plans = shape.fins(surface);
const depth = (s: number) => shape.top(s) - shape.bottom(s);
const finOf = (kind: number) => plans.find((plan) => plan.kind === kind)!;

test('尾びれは深い二股で、上下の葉の長さがそろう', () => {
  const { tip } = finOf(FIN.tail);
  const ends = Array.from({ length: 101 }, (_, i) => 0.5 - tip(i / 100).z);
  const long = (from: number, to: number) => Math.max(...ends.slice(from, to));
  // 葉の長さに対する切れ込みの深さ。尾の浅いギバチやネコギギと取り違えない
  expect((FORK.tip - ends[50]!) / (FORK.tip - 0.85)).toBeGreaterThan(0.55);
  expect(long(0, 50)).toBeCloseTo(long(51, 101), 2);
});

test('背びれと胸びれの前の縁に棘が1本ずつあり、背びれは胴の高さに近いほど高い', () => {
  for (const kind of [FIN.soft, FIN.pectoral]) expect(finOf(kind).spines).toBe(1);
  const peak = Math.max(...Array.from({ length: 51 }, (_, i) => finOf(FIN.soft).tip(i / 50).y));
  expect(peak - shape.top(DORSAL_BASE[0])).toBeGreaterThan(0.8 * depth(0.3));
});

test('口ひげは4対で、付け根は皮の下にあり、上あごの1対は胸びれまで届く', () => {
  const whiskers = plans.filter(({ kind }) => kind === BARBEL || kind === CHIN_BARBEL);
  expect(whiskers).toHaveLength(8);
  for (const { kind, base } of whiskers) {
    const root = base(0).add(base(0.5)).multiplyScalar(0.5);
    const s = 0.5 - root.z;
    expect(Math.abs(root.x)).toBeLessThan(surface.at(s, surface.angleAt(s, root.y)).x);
    // 下あごと一緒に回る皮は、関節の1.5倍の所で終わる
    if (kind === CHIN_BARBEL) expect(s).toBeGreaterThan(shape.jaw.joint[0] * 1.45);
  }
  expect(Math.max(...whiskers.map(({ tip }) => 0.5 - tip(0).z))).toBeGreaterThan(shape.gill.s);
});

test('脂びれは尻びれの真上にあり、アカザより短く、尾びれと離れている', () => {
  expect(ADIPOSE_BASE[0]).toBeGreaterThan(ANAL_BASE[0]);
  expect(ADIPOSE_BASE[1] - ADIPOSE_BASE[0]).toBeLessThan(0.16);
  expect(0.82 - ADIPOSE_BASE[1]).toBeGreaterThan(0.08);
  // 尾の付け根がくびれるのも、アカザとの違い
  expect(depth(0.76)).toBeLessThan(0.55 * depth(0.3));
  expect(AKAZA.shape.top(0.76) - AKAZA.shape.bottom(0.76)).toBeGreaterThan(depth(0.76) * 1.4);
});

test('鼻先は口より前へ出て、口は目の手前で終わる', () => {
  expect(shape.lip.line!(0)).toBeLessThan(shape.widest(0));
  expect(shape.lip.end).toBeLessThan(shape.eye.s - shape.eye.radius);
});

test('斑は若いほどはっきりし、育つと薄れる。どの個体も 0〜1 に収まる', () => {
  const looks = (size: number) => Array.from({ length: 50 }, (_, i) => GIGI.look(size, i / 50).dress);
  expect(Math.min(...looks(6))).toBeGreaterThan(Math.max(...looks(25)));
  for (const dress of [...looks(6), ...looks(14), ...looks(28)]) {
    expect(dress).toBeGreaterThanOrEqual(0);
    expect(dress).toBeLessThanOrEqual(1);
  }
});

test('水底に伏せても、ひれが腹より大きく下へ出ない', () => {
  const rig = createFins(shape, details.near);
  const kinds = rig.getAttribute('aRig');
  const lowest = Math.min(...[...points(rig)].filter((_, i) => Number.isInteger(kinds.getX(i)) && kinds.getX(i) !== FIN.tail).map(({ y }) => y));
  expect(lowest).toBeGreaterThan(-0.12);
});
