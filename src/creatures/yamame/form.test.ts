import { expect, test } from 'vitest';
import { AYU } from '../ayu/skin';
import { describeFish, points } from '../checks';
import { createFins } from '../fish/form';
import { lipLine } from '../fish/jaw';
import { FIN } from '../fish/mold';
import { OIKAWA } from '../oikawa/skin';
import { UGUI } from '../ugui/skin';
import { PARR, SPOTS } from './form';
import { YAMAME } from './skin';

describeFish('ヤマメ', YAMAME);

const { shape } = YAMAME;
const fins = createFins(shape, YAMAME.details.near);
const rig = fins.getAttribute('aRig');
const finPoints = (kind: number) => [...points(fins)].filter((_, i) => rig.getX(i) === kind);
const places = (kind: number) => finPoints(kind).map((p) => 0.5 - p.z);
const deepest = ({ top, bottom }: typeof shape) => Math.max(...Array.from({ length: 60 }, (_, i) => top(i / 70) - bottom(i / 70)));

test('パーマークが7〜10個、側線にまたがって、離れて並ぶ', () => {
  expect(PARR.length).toBeGreaterThanOrEqual(7);
  expect(PARR.length).toBeLessThanOrEqual(10);
  PARR.forEach(([s, y, wide, tall], i) => {
    expect(tall).toBeGreaterThan(wide);
    expect(Math.abs(y - shape.lateral(s))).toBeLessThan(tall);
    const next = PARR[i + 1];
    if (next) expect(s + wide).toBeLessThan(next[0] - next[2]);
  });
  expect(PARR[0]![0]).toBeGreaterThan(shape.gill.s);
  expect(PARR.at(-1)![0]).toBeLessThan(shape.end);
});

test('腹側の小さな斑は、パーマークに重ならず、体からはみ出さない', () => {
  for (const [s, y, radius] of SPOTS) {
    expect(y - radius).toBeGreaterThan(shape.bottom(s));
    for (const [at, middle, wide, tall] of PARR) expect(Math.hypot((s - at) / (wide + radius), (y - middle) / (tall + radius))).toBeGreaterThan(1);
  }
});

test('あぶらびれが、背びれと尾びれの間に離れて、尻びれの上に立つ', () => {
  const fat = places(FIN.adipose);
  expect(Math.min(...fat)).toBeGreaterThan(Math.max(...places(FIN.soft)));
  expect(Math.max(...fat)).toBeLessThan(Math.min(...places(FIN.tail)));
  expect(Math.min(...fat)).toBeGreaterThan(Math.min(...places(FIN.anal)));
  expect(Math.min(...fat)).toBeLessThan(Math.max(...places(FIN.anal)));
});

test('口は、目の後ろの縁の下まで裂ける', () => {
  expect(shape.lip.end).toBeGreaterThan(shape.eye.s + shape.eye.radius);
  const line = lipLine(shape);
  for (let s = 0.001; s < shape.lip.end; s += 0.001) {
    expect(line(s)).toBeGreaterThan(shape.bottom(s));
    expect(line(s)).toBeLessThan(shape.top(s));
  }
});

test('アユやウグイより体高があり、尾びれの切れ込みはオイカワより浅い', () => {
  for (const other of [AYU.shape, UGUI.shape]) expect(deepest(shape)).toBeGreaterThan(deepest(other) * 1.1);
  const forkOf = (plan: typeof YAMAME) => {
    const geometry = createFins(plan.shape, plan.details.near);
    const [kinds, at] = [geometry.getAttribute('aRig'), [...points(geometry)]];
    return Math.min(...at.filter((_, i) => kinds.getX(i) === FIN.tail && kinds.getZ(i) === 1).map((p) => 0.5 - p.z));
  };
  expect(forkOf(YAMAME)).toBeGreaterThan(forkOf(OIKAWA));
});

test('うろこは、オイカワやウグイより細かい', () => {
  const across = ({ scales: { size, shrink } }: typeof YAMAME) => size - shrink * 0.4;
  for (const other of [OIKAWA, UGUI]) expect(across(YAMAME)).toBeLessThan(across(other) * 0.7);
});

test('秋の「さび」を装うのは、育った雄だけ', () => {
  const [male, female] = [0.1, 0.9];
  expect(YAMAME.look(24, male).dress).toBe(1);
  expect(YAMAME.look(14, male).dress).toBe(0);
  expect(YAMAME.look(24, female).dress).toBe(0);
});
