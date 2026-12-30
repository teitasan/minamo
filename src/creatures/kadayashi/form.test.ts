import { expect, test } from 'vitest';
import { describeFish, points } from '../checks';
import { createFins } from '../fish/form';
import { FIN } from '../fish/mold';
import type { FishPlan } from '../fish/plan';
import { MEDAKA } from '../medaka/skin';
import { ANAL, DORSAL_BASE } from './form';
import { KADAYASHI } from './skin';

describeFish('カダヤシ', KADAYASHI);

/** ある種類のひれの点を、鼻先からの距離 s と高さ y で返す */
const finPoints = ({ shape, details }: FishPlan, kind: number) => {
  const fins = createFins(shape, details.near);
  const rig = fins.getAttribute('aRig');
  return [...points(fins)].flatMap((p, i) => (rig.getX(i) === kind ? [{ s: 0.5 - p.z, y: p.y, v: rig.getZ(i) }] : []));
};
/** 尾びれの後ろの縁が、真ん中から上下の角までに前へ下がる量 */
const curl = (plan: FishPlan) => {
  const edge = finPoints(plan, FIN.tail).filter((p) => p.v === 1).map((p) => p.s);
  return Math.max(...edge) - Math.min(...edge);
};

test('尾びれの縁は、メダカよりはっきり丸い', () => expect(curl(KADAYASHI)).toBeGreaterThan(curl(MEDAKA) * 3));

test('尻びれは短く、背びれより前から始まる', () => {
  const root = finPoints(MEDAKA, FIN.anal).filter((p) => p.v === 0).map((p) => p.s);
  expect(ANAL[1] - ANAL[0]).toBeLessThan((Math.max(...root) - Math.min(...root)) * 0.5);
  expect(ANAL[0]).toBeLessThan(DORSAL_BASE[0] - 0.04);
});

test('腹はメダカより深く張り、尻びれの前で急に細る', () => {
  const { bottom } = KADAYASHI.shape;
  expect(bottom(0.34)).toBeLessThan(MEDAKA.shape.bottom(0.39) * 1.25);
  expect(bottom(0.52)).toBeGreaterThan(bottom(0.34) * 0.62);
});

test('口は上向きで、下あごの先が上あごより前へ出る', () => {
  const { lip, top, bottom } = KADAYASHI.shape;
  expect(top(0.002) - lip.start).toBeLessThan((lip.start - bottom(0.002)) * 0.6);
});
