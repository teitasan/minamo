import { expect, test } from 'vitest';
import { AYU } from '../ayu/skin';
import { describeFish, points } from '../checks';
import { createFins } from '../fish/form';
import { lipLine } from '../fish/jaw';
import { FIN } from '../fish/mold';
import { UGUI } from '../ugui/skin';
import { IWANA } from './skin';

describeFish('イワナ', IWANA);

const { shape } = IWANA;
const fins = createFins(shape, IWANA.details.near);
const rig = fins.getAttribute('aRig');
const all = [...points(fins)];
const places = (kind: number) => all.filter((_, i) => rig.getX(i) === kind).map((p) => 0.5 - p.z);

test('口は、目の後ろの縁より奥まで裂ける', () => {
  const { eye, lip } = shape;
  expect(lip.end).toBeGreaterThan(eye.s + eye.radius);
  // 口の線は、どこでも輪郭の内側を通る
  const line = lipLine(shape);
  for (let s = 0; s <= lip.end; s += 0.001) {
    expect(line(s)).toBeGreaterThan(shape.bottom(s));
    expect(line(s)).toBeLessThan(shape.top(s));
  }
});

test('あぶらびれが、背びれと尾びれの間、尻びれの真上に離れて立つ', () => {
  const [fat, dorsal, tail, anal] = [FIN.adipose, FIN.soft, FIN.tail, FIN.anal].map(places) as [number[], number[], number[], number[]];
  expect(Math.min(...fat)).toBeGreaterThan(Math.max(...dorsal));
  expect(Math.max(...fat)).toBeLessThan(Math.min(...tail));
  expect(Math.min(...fat)).toBeGreaterThan(Math.min(...anal));
  expect(Math.max(...fat)).toBeLessThan(Math.max(...anal) + 0.02);
});

test('アユやウグイより胴が太く、尾びれの切れ込みが浅い', () => {
  const girth = ({ top, bottom, width }: typeof shape) => (top(0.35) - bottom(0.35)) * width(0.35);
  // 尾びれの真ん中の条の先
  const notch = (of: typeof shape) => of.fins({ at: () => all[0]!.clone(), angleAt: () => 0, bellyPath: () => 0 }).find(({ kind }) => kind === FIN.tail)!.tip(0.5);
  for (const other of [AYU.shape, UGUI.shape]) {
    expect(girth(shape)).toBeGreaterThan(girth(other));
    expect(0.5 - notch(shape).z).toBeGreaterThan(0.5 - notch(other).z + 0.02);
  }
});

test('秋に色づくのは、育った一部の個体だけ', () => {
  const [spawning, resting] = [0.1, 0.9];
  expect(IWANA.look(25, spawning).dress).toBe(1);
  expect(IWANA.look(15, spawning).dress).toBe(0);
  expect(IWANA.look(30, resting).dress).toBe(0);
});
