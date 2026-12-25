import { expect, test } from 'vitest';
import { describeFish, points } from '../checks';
import { createBody, createFins } from '../fish/form';
import { FIN, PART } from '../fish/mold';
import { SUCKER } from './form';
import { YOSHINOBORI } from './skin';

describeFish('ヨシノボリ', YOSHINOBORI);

const { shape, details, look } = YOSHINOBORI;
const fins = createFins(shape, details.near);
const rig = fins.getAttribute('aRig');
/** ある種類のひれの点を、左右の位置 x、高さ y、鼻先からの距離 s、付け根から先への位置 v で返す */
const finPoints = (kind: number) => [...points(fins)].flatMap((p, i) => (rig.getX(i) === kind ? [{ x: p.x, y: p.y, s: 0.5 - p.z, v: rig.getZ(i) }] : []));
const range = (values: readonly number[]) => [Math.min(...values), Math.max(...values)] as const;

test('背びれは2枚に分かれ、第1背びれは第2背びれより高い', () => {
  const [first, second] = [finPoints(FIN.spiny), finPoints(FIN.soft)];
  const root = (fin: typeof first) => range(fin.filter((p) => p.v === 0).map((p) => p.s));
  // 付け根どうしの間があく
  expect(root(second)[0]).toBeGreaterThan(root(first)[1] + 0.02);
  expect(Math.max(...first.map((p) => p.y))).toBeGreaterThan(Math.max(...second.map((p) => p.y)) + 0.03);
});

test('腹びれは左右が真ん中でつながり、腹の下で1枚の丸い吸盤になる', () => {
  const rim = finPoints(FIN.pelvic).filter((p) => p.v === 1);
  const [from, to] = range(rim.map((p) => p.s));
  const [left, right] = range(rim.map((p) => p.x));
  // 縁はほぼ円で、腹より下にある
  expect((to - from) / (right - left)).toBeGreaterThan(0.95);
  expect((to - from) / (right - left)).toBeLessThan(1.35);
  expect(Math.max(...rim.map((p) => p.y))).toBeLessThan(shape.bottom(SUCKER.s));
  // 前と後ろの端は、左右とも体の真ん中にある
  for (const end of [from, to]) {
    const seam = rim.filter((p) => Math.abs(p.s - end) < 1e-5);
    expect(seam.length).toBe(2);
    for (const { x } of seam) expect(Math.abs(x)).toBeLessThan(1e-3);
  }
  // 胸びれの付け根の真下あたりに付く
  const [shoulder] = range(finPoints(FIN.pectoral).map((p) => p.s));
  expect(from).toBeLessThan(shoulder);
  expect(to).toBeGreaterThan(shoulder);
});

test('頭は胴より幅が広く、目の球は頭の上へ飛び出す', () => {
  expect(shape.width(0.18)).toBeGreaterThan(shape.width(0.4) * 1.2);
  const body = createBody(shape, details.near);
  const part = body.getAttribute('aRig');
  const eyes = [...points(body)].filter((_, i) => part.getZ(i) === PART.eye);
  expect(Math.max(...eyes.map((p) => p.y))).toBeGreaterThan(shape.top(shape.eye.s) + 0.004);
});

test('尾びれは切れ込みのない丸い形で、真ん中が一番後ろへ出る', () => {
  const edge = finPoints(FIN.tail).filter((p) => p.v === 1);
  const middle = edge.filter((p) => Math.abs(p.y) < 0.02).map((p) => p.s);
  const corners = edge.filter((p) => Math.abs(p.y) > 0.085).map((p) => p.s);
  expect(corners.length).toBeGreaterThan(0);
  expect(Math.min(...middle)).toBeGreaterThan(Math.max(...corners) + 0.03);
});

test('黒ずんで尾の付け根が橙に染まるのは、育った雄だけ', () => {
  const [male, female] = [0.1, 0.9];
  expect(look(7, male).dress).toBe(1);
  expect(look(4, male).dress).toBe(0);
  expect(look(7, female).dress).toBe(0);
});
