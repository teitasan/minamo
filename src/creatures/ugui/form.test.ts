import { expect, test } from 'vitest';
import { describeFish, points } from '../checks';
import { createFins } from '../fish/form';
import { lipLine } from '../fish/jaw';
import { FIN } from '../fish/mold';
import { KAWAMUTSU } from '../kawamutsu/skin';
import { OIKAWA } from '../oikawa/skin';
import { UGUI } from './skin';

describeFish('ウグイ', UGUI);

const { shape } = UGUI;
const fins = createFins(shape, UGUI.details.near);
const finPoints = (kind: number) => {
  const rig = fins.getAttribute('aRig');
  return [...points(fins)].filter((_, i) => rig.getX(i) === kind);
};
const deepest = ({ top, bottom }: typeof shape) => Math.max(...Array.from({ length: 60 }, (_, i) => top(i / 70) - bottom(i / 70)));

test('オイカワやカワムツより細長く、頭が小さい', () => {
  for (const other of [OIKAWA.shape, KAWAMUTSU.shape]) {
    expect(deepest(shape)).toBeLessThan(deepest(other) * 0.97);
    expect(shape.gill.s).toBeLessThan(other.gill.s);
  }
});

test('鼻先が下あごにかぶさり、口は目の手前で終わる', () => {
  const line = lipLine(shape);
  // 口の線は、鼻先の裏まで輪郭の内側を通る
  for (let s = 0.001; s < shape.lip.end; s += 0.001) {
    expect(line(s)).toBeGreaterThan(shape.bottom(s));
    expect(line(s)).toBeLessThan(shape.top(s));
  }
  expect(line(0.0125)).toBeLessThan(OIKAWA.shape.lip.start - OIKAWA.shape.lip.fall * 0.0125);
  // 鼻先の裏はなだらかで、その後ろで下あごが段になって下りる
  const drop = (from: number, to: number) => (shape.bottom(from) - shape.bottom(to)) / (to - from);
  expect(drop(0.0088, 0.0125)).toBeGreaterThan(2 * drop(0.0065, 0.0088));
  expect(shape.lip.end).toBeLessThan(shape.eye.s - shape.eye.radius);
});

test('側線は、オイカワのように腹へ下がらず、体の中ほどを通る', () => {
  const lowest = ({ lateral }: typeof shape) => Math.min(...Array.from({ length: 60 }, (_, i) => lateral(0.24 + i * 0.01)));
  expect(lowest(shape)).toBeGreaterThan(-0.012);
  expect(lowest(shape)).toBeGreaterThan(lowest(OIKAWA.shape) / 2);
});

test('うろこは、オイカワやカワムツより細かい', () => {
  const across = ({ scales: { size, shrink } }: typeof UGUI) => size - shrink * 0.4;
  expect(across(UGUI)).toBeLessThan(across(OIKAWA) * 0.8);
  expect(across(UGUI)).toBeLessThan(across(KAWAMUTSU) * 0.85);
});

test('尻びれは背びれより後ろから始まり、尾の付け根に届かない', () => {
  const [dorsal, anal] = [finPoints(FIN.soft), finPoints(FIN.anal)];
  const place = (list: typeof dorsal) => list.map((p) => 0.5 - p.z);
  expect(Math.min(...place(anal))).toBeGreaterThan(Math.max(...place(dorsal)));
  expect(Math.max(...place(anal))).toBeLessThan(0.75);
});

test('春の装いは、育った個体のうち、産卵に加わるものだけ', () => {
  const [spawning, resting] = [0.1, 0.9];
  expect(UGUI.look(25, spawning).dress).toBe(1);
  expect(UGUI.look(10, spawning).dress).toBe(0);
  expect(UGUI.look(25, resting).dress).toBe(0);
});
