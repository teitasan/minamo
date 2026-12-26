import { expect, test } from 'vitest';
import { describeFish, points } from '../checks';
import { DOJO } from '../dojo/skin';
import { createFins, surfaceOf } from '../fish/form';
import { FIN } from '../fish/mold';
import { ANAL_START, DORSAL_START, NOSTRIL, PLUG, UNDER, UPPER } from './form';
import { UNAGI } from './skin';

describeFish('ウナギ', UNAGI);

const { shape, details } = UNAGI;
const places = Array.from({ length: 180 }, (_, i) => 0.005 * (i + 1));
const depth = ({ top, bottom }: typeof shape, s: number) => top(s) - bottom(s);
const deepest = (of: typeof shape) => Math.max(...places.map((s) => depth(of, s)));
const plans = shape.fins(surfaceOf(shape));
const one = (kind: number) => plans.find((plan) => plan.kind === kind)!;
const place = (s: number) => 0.5 - s;

test('体は、ドジョウよりずっと細長い', () => {
  expect(deepest(shape)).toBeGreaterThan(0.052);
  expect(deepest(shape)).toBeLessThan(0.066);
  expect(deepest(shape)).toBeLessThan(deepest(DOJO.shape) * 0.65);
});

test('前半は丸太のように丸く、尾は左右に平たい', () => {
  const flat = (s: number) => (2 * shape.width(s)) / depth(shape, s);
  expect(flat(0.25)).toBeGreaterThan(0.85);
  expect(flat(0.8)).toBeLessThan(0.75);
});

test('背びれ、尾びれ、尻びれは、切れ目のない1枚につながる', () => {
  const [upper, under] = [one(UPPER), one(UNDER)];
  for (const end of ['base', 'tip'] as const) expect(upper[end](1).distanceTo(under[end](1))).toBeLessThan(1e-6);
  // 付け根はどこも体の中にあり、先は途中で皮に沈まない
  for (const [plan, edge, side] of [[upper, shape.top, 1], [under, shape.bottom, -1]] as const) {
    for (let u = 0.05; u < 0.86; u += 0.02) {
      const [base, tip] = [plan.base(u), plan.tip(u)];
      expect((edge(place(base.z)) - base.y) * side).toBeGreaterThan(0);
      expect((tip.y - edge(Math.min(shape.end, place(tip.z)))) * side).toBeGreaterThan(0.006);
    }
  }
  const tail = [...points(createFins(shape, details.near))].filter((p) => p.z < place(0.985));
  expect(tail.length).toBeGreaterThan(20);
});

test('つながったひれは、別に揺れて倒れないように、胴に固定する', () => {
  for (const kind of [UPPER, UNDER]) {
    // fish/material.ts で対のひれとして動く範囲。左右が 0 なら羽ばたかない
    expect(Math.abs(kind - 3.5)).toBeLessThan(1);
    expect(one(kind).side).toBe(0);
  }
});

test('背びれは胸びれよりずっと後ろから、尻びれはさらに後ろから始まる', () => {
  const pectoral = plans.filter(({ kind }) => kind === FIN.pectoral);
  expect(pectoral).toHaveLength(2);
  expect(DORSAL_START).toBeGreaterThan(place(pectoral[0]!.tip(0.4).z) + 0.1);
  // 背びれの始まりから肛門までは、体長の 9.0〜13.5%
  expect(ANAL_START - DORSAL_START).toBeGreaterThan(0.09);
  expect(ANAL_START - DORSAL_START).toBeLessThan(0.135);
});

test('腹びれはない', () => {
  expect(plans.map(({ kind }) => kind).sort()).toEqual([FIN.pectoral, FIN.pectoral, UPPER, PLUG, UNDER, NOSTRIL, NOSTRIL]);
});

test('下あごが前へ出て、口は小さな目の後ろの縁の下まで裂ける', () => {
  const { lip, eye, top, bottom } = shape;
  // 口先の先端は、口の線より下が厚い
  expect(lip.start - bottom(0.003)).toBeGreaterThan(2 * (top(0.003) - lip.start));
  expect(lip.end).toBeGreaterThan(eye.s + eye.radius);
  expect(lip.end).toBeLessThan(eye.s + eye.radius * 2.5);
  expect(eye.radius).toBeLessThan(DOJO.shape.eye.radius);
});

test('のどの奥の栓は、体の外へはみ出さない', () => {
  const [plan, surface] = [one(PLUG), surfaceOf(shape)];
  for (const end of [plan.base, plan.tip]) {
    for (const u of [0, 0.5, 1]) {
      const p = end(u);
      const s = 0.5 - p.z;
      expect(p.y).toBeGreaterThan(shape.bottom(s));
      expect(p.y).toBeLessThan(shape.top(s));
      expect(Math.abs(p.x)).toBeLessThan(surface.at(s, surface.angleAt(s, p.y)).x - 0.001);
    }
  }
});

test('銀ウナギになるのは、大きく育った一部の個体だけ', () => {
  expect(UNAGI.look(70, 0.1).dress).toBe(1);
  expect(UNAGI.look(40, 0.1).dress).toBe(0);
  expect(UNAGI.look(70, 0.8).dress).toBe(0);
});
