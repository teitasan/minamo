import { expect, test } from 'vitest';
import { describeFish, points } from '../checks';
import { createFins, surfaceOf } from '../fish/form';
import { FIN } from '../fish/mold';
import { NAMAZU } from '../namazu/skin';
import { ANAL_BASE, ANAL_RAYS, BARBEL, CHIN_BARBEL, DORSAL_BASE, FORK } from './form';
import { BIWAKOONAMAZU } from './skin';

describeFish('ビワコオオナマズ', BIWAKOONAMAZU);

const { shape, details } = BIWAKOONAMAZU;
const surface = surfaceOf(shape);
const plans = shape.fins(surface);
const depth = (one: typeof shape, s: number) => one.top(s) - one.bottom(s);
const finOf = (kind: number) => plans.find((plan) => plan.kind === kind)!;
const whiskers = (kind: number) => plans.filter((plan) => plan.kind === kind).map(({ base, tip }) => {
  const [root, end] = [base(0).add(base(0.5)).multiplyScalar(0.5), tip(0)];
  return { root, end, long: end.distanceTo(root) };
});

test('尾びれは二股で、上の葉が下の葉より明らかに長い', () => {
  const { tip } = finOf(FIN.tail);
  const ends = Array.from({ length: 101 }, (_, i) => 0.5 - tip(i / 100).z);
  const [upper, lower] = [Math.max(...ends.slice(0, 50)), Math.max(...ends.slice(51))];
  expect(upper).toBeCloseTo(FORK.upper, 3);
  expect(upper - lower).toBeGreaterThan(0.025);
  expect(lower - ends[50]!).toBeGreaterThan(0.02);
});

test('頭はナマズより長く平たく、下あごがはっきり前へ出る', () => {
  expect(shape.gill.s).toBeGreaterThan(NAMAZU.shape.gill.s);
  for (const s of [0.05, 0.08, 0.12]) expect(depth(shape, s)).toBeLessThan(0.9 * depth(NAMAZU.shape, s));
  const under = shape.jaw.under!;
  expect(under).toBeGreaterThan(0.018);
  // 下あごの先では、口の線が上の輪郭に重なり、その後ろから上あごがかぶさる
  expect(shape.lip.line!(under * 0.5)).toBeGreaterThan(shape.top(under * 0.5) - 0.001);
  expect(shape.lip.line!(0.024)).toBeLessThan(shape.top(0.024) - 0.008);
});

test('口ひげは2対。上あごのひげは胸びれに届かず、下あごのひげはその4分の1に満たない', () => {
  const [upper, lower] = [whiskers(BARBEL), whiskers(CHIN_BARBEL)];
  expect([upper.length, lower.length]).toEqual([2, 2]);
  for (const { root, end, long } of upper) {
    expect(0.5 - end.z).toBeLessThan(shape.gill.s);
    // 原記載では、頭の長さの58〜88%
    expect(long / shape.gill.s).toBeGreaterThan(0.58);
    expect(long / shape.gill.s).toBeLessThan(0.88);
    expect(root.y).toBeGreaterThan(shape.lip.line!(0.5 - root.z));
  }
  for (const { long } of lower) expect(long).toBeLessThan(upper[0]!.long / 4);
  for (const { root } of [...upper, ...lower]) {
    const s = 0.5 - root.z;
    expect(Math.abs(root.x)).toBeLessThan(surface.at(s, surface.angleAt(s, root.y)).x);
  }
});

test('背びれは小さな旗で、尻びれは77〜82本の条で尾びれまで続く', () => {
  expect(DORSAL_BASE[1] - DORSAL_BASE[0]).toBeLessThan((ANAL_BASE[1] - ANAL_BASE[0]) / 15);
  const rays = (ANAL_RAYS.made - 1) * ANAL_RAYS.drawn + 1;
  expect(rays).toBeGreaterThanOrEqual(77);
  expect(rays).toBeLessThanOrEqual(82);
  expect(finOf(FIN.anal).rays).toBe(ANAL_RAYS.made);
  expect(ANAL_BASE[1]).toBeGreaterThan(0.5 - finOf(FIN.tail).base(0.5).z);
});

test('若い体だけに斑があり、育つと消える。どの個体も 0〜1 に収まる', () => {
  const looks = (size: number) => Array.from({ length: 50 }, (_, i) => BIWAKOONAMAZU.look(size, i / 50).dress);
  expect(Math.min(...looks(15))).toBeGreaterThan(0.9);
  expect(Math.max(...looks(80))).toBeLessThan(0.15);
  for (const dress of [...looks(15), ...looks(35), ...looks(120)]) {
    expect(dress).toBeGreaterThanOrEqual(0);
    expect(dress).toBeLessThanOrEqual(1);
  }
});

test('水底に伏せても、尻びれより下へ出るひれがない', () => {
  const rig = createFins(shape, details.near);
  const kinds = rig.getAttribute('aRig');
  const lowest = Math.min(...[...points(rig)].filter((_, i) => Number.isInteger(kinds.getX(i))).map(({ y }) => y));
  expect(lowest).toBeGreaterThan(-0.14);
});
