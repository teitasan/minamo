import { expect, test } from 'vitest';
import { describeFish, points } from '../checks';
import { createFins } from '../fish/form';
import { FIN } from '../fish/mold';
import { SHAPE as YOSHINOBORI } from '../yoshinobori/form';
import { SUCKER } from './form';
import { RURIYOSHINOBORI } from './skin';

describeFish('ルリヨシノボリ', RURIYOSHINOBORI);

const { shape, details, look } = RURIYOSHINOBORI;
const fins = createFins(shape, details.near);
const rig = fins.getAttribute('aRig');
const finPoints = (kind: number) => [...points(fins)].flatMap((p, i) => (rig.getX(i) === kind ? [{ y: p.y, s: 0.5 - p.z, u: rig.getY(i), v: rig.getZ(i) }] : []));

test('雄の第1背びれは、2番目の棘だけが長く伸びて、第2背びれの上まで届く', () => {
  const tips = finPoints(FIN.spiny).filter((p) => p.v === 1);
  const high = tips.reduce((a, b) => (b.y > a.y ? b : a));
  expect(high.u).toBeCloseTo(0.2, 1);
  expect(high.s).toBeGreaterThan(Math.min(...finPoints(FIN.soft).filter((p) => p.v === 0).map((p) => p.s)) - 0.01);
  expect(high.y).toBeGreaterThan(Math.max(...finPoints(FIN.soft).map((p) => p.y)) + 0.06);
});

test('トウヨシノボリより口先が長く、尾の付け根が太い', () => {
  const thick = (s: number, { top, bottom } = shape) => top(s) - bottom(s);
  expect(shape.eye.s).toBeGreaterThan(YOSHINOBORI.eye.s + 0.008);
  expect(thick(0.74) / thick(0.35)).toBeGreaterThan((thick(0.74, YOSHINOBORI) / thick(0.35, YOSHINOBORI)) * 1.15);
});

test('吸盤の縁は腹より下にあり、胸びれの付け根をはさんで前後に広がる', () => {
  expect(Math.max(...SUCKER.drop)).toBeLessThan(shape.bottom(SUCKER.s));
  const shoulder = Math.min(...finPoints(FIN.pectoral).map((p) => p.s));
  expect(SUCKER.s - SUCKER.long).toBeLessThan(shoulder);
  expect(SUCKER.s + SUCKER.long).toBeGreaterThan(shoulder);
});

test('暗く染まって青い点が冴えるのは、育った雄だけ', () => {
  const [male, female] = [0.1, 0.9];
  expect(look(9, male).dress).toBe(1);
  expect(look(5, male).dress).toBe(0);
  expect(look(9, female).dress).toBe(0);
});
