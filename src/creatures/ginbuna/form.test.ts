import { expect, test } from 'vitest';
import { BLUEGILL } from '../bluegill/skin';
import { describeFish, points } from '../checks';
import { createFins, surfaceOf } from '../fish/form';
import { lipLine } from '../fish/jaw';
import { FIN } from '../fish/mold';
import { KAWAMUTSU } from '../kawamutsu/skin';
import { OIKAWA } from '../oikawa/skin';
import { TANAGO } from '../tanago/skin';
import { GINBUNA } from './skin';

describeFish('ギンブナ', GINBUNA);

const { shape } = GINBUNA;
type Shape = typeof shape;
const steps = Array.from({ length: 81 }, (_, i) => i / 80);
const tallest = ({ top, bottom, end }: Shape) => Math.max(...steps.map((t) => top(t * end) - bottom(t * end)));
const thickest = ({ width, end }: Shape) => 2 * Math.max(...steps.map((t) => width(t * end)));
/** ひれの付け根や先が、鼻先からどこまでの間にあるか */
const span = (of: Shape, kind: number, name: 'position' | 'aBase' = 'aBase') => {
  const fins = createFins(of, GINBUNA.details.near);
  const rig = fins.getAttribute('aRig');
  const places = [...points(fins, name)].filter((_, i) => rig.getX(i) === kind).map((p) => 0.5 - p.z);
  return [Math.min(...places), Math.max(...places)] as const;
};

test('体は、オイカワやタナゴより高く厚く、ブルーギルほど高くない', () => {
  for (const other of [OIKAWA.shape, TANAGO.shape]) {
    expect(tallest(shape)).toBeGreaterThan(tallest(other) * 1.2);
    expect(thickest(shape)).toBeGreaterThan(thickest(other) * 1.2);
  }
  expect(tallest(shape)).toBeLessThan(tallest(BLUEGILL.shape) * 0.75);
});

test('背は、背びれの始まりで一番高く、そこから尾へ下りる', () => {
  const peak = steps.map((t) => t * shape.end).reduce((a, b) => (shape.top(b) > shape.top(a) ? b : a));
  expect(Math.abs(peak - span(shape, FIN.soft)[0])).toBeLessThan(0.03);
});

test('背びれの付け根は、体長の4分の1より長く、前が高く後ろが低い', () => {
  const [from, to] = span(shape, FIN.soft);
  expect(to - from).toBeGreaterThan(0.25);
  for (const other of [OIKAWA.shape, KAWAMUTSU.shape, TANAGO.shape]) {
    const [start, end] = span(other, FIN.soft);
    expect(to - from).toBeGreaterThan((end - start) * 1.4);
  }
  const dorsal = shape.fins(surfaceOf(shape)).find(({ kind }) => kind === FIN.soft)!;
  const height = (u: number) => dorsal.tip(u).y - dorsal.base(u).y;
  expect(height(0.1)).toBeGreaterThan(height(1) * 4);
});

test('尻びれは短く、背びれが終わる手前から始まる', () => {
  const [dorsal, anal] = [span(shape, FIN.soft), span(shape, FIN.anal)];
  expect(anal[1] - anal[0]).toBeLessThan((dorsal[1] - dorsal[0]) / 3);
  expect(anal[0]).toBeLessThan(dorsal[1]);
  expect(span(shape, FIN.anal, 'position')[1]).toBeLessThan(0.75);
});

test('腹びれは、背びれの始まりのほぼ真下に付く', () => {
  expect(Math.abs(span(shape, FIN.pelvic)[0] - span(shape, FIN.soft)[0])).toBeLessThan(0.03);
});

test('口は小さく、輪郭の内側を通って、目のずっと手前で終わる', () => {
  const line = lipLine(shape);
  for (let s = 0.001; s < shape.lip.end; s += 0.001) {
    expect(line(s)).toBeGreaterThan(shape.bottom(s));
    expect(line(s)).toBeLessThan(shape.top(s));
  }
  expect(shape.lip.end).toBeLessThan(shape.eye.s - shape.eye.radius - 0.015);
});

test('うろこは大きく、えらの後ろから尾の付け根までに26〜31枚が並ぶ', () => {
  const { size, shrink } = GINBUNA.scales;
  let count = 0;
  for (let s = shape.gill.s; s < shape.end - 0.02; s += size - shrink * s) count++;
  expect(count).toBeGreaterThanOrEqual(26);
  expect(count).toBeLessThanOrEqual(31);
  expect(size - shrink * 0.4).toBeGreaterThan((OIKAWA.scales.size - OIKAWA.scales.shrink * 0.4) * 1.25);
});

test('婚姻色はなく、明るさだけが個体ごとに違う', () => {
  const looks = [0.05, 0.3, 0.6, 0.95].map((quirk) => GINBUNA.look(20, quirk));
  for (const { dress } of looks) expect(dress).toBe(0);
  expect(new Set(looks.map(({ tone }) => tone)).size).toBe(looks.length);
});
