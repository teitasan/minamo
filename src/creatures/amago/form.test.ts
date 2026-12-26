import { expect, test } from 'vitest';
import { AYU } from '../ayu/skin';
import { describeFish, points } from '../checks';
import { createFins } from '../fish/form';
import { lipLine } from '../fish/jaw';
import { FIN } from '../fish/mold';
import { UGUI } from '../ugui/skin';
import { ADIPOSE_BASE, ANAL_BASE, DORSAL_BASE, LIP_BOW } from './form';
import { AMAGO, PARR } from './skin';

describeFish('アマゴ', AMAGO);

const { shape } = AMAGO;
const fins = createFins(shape, AMAGO.details.near);
const rig = fins.getAttribute('aRig');
const finPoints = (kind: number) => [...points(fins)].filter((_, i) => rig.getX(i) === kind);
const places = (kind: number) => finPoints(kind).map((p) => 0.5 - p.z);

test('体高、頭、尾の付け根の割合が、計測された範囲に収まる', () => {
  const depths = Array.from({ length: 160 }, (_, i) => 0.005 * (i + 1)).map((s) => ({ s, tall: shape.top(s) - shape.bottom(s) }));
  // 論文の値は、尾びれを含まない体長に対する割合
  const standard = shape.end;
  const deepest = Math.max(...depths.map(({ tall }) => tall)) / standard;
  expect(deepest).toBeGreaterThan(0.202);
  expect(deepest).toBeLessThan(0.269);
  expect(shape.gill.s / standard).toBeGreaterThan(0.239);
  expect(shape.gill.s / standard).toBeLessThan(0.309);
  const root = Math.min(...depths.filter(({ s }) => s > 0.65).map(({ tall }) => tall)) / standard;
  expect(root).toBeGreaterThan(0.085);
  expect(root).toBeLessThan(0.11);
});

test('あぶらびれが、背びれと尾びれの間に離れて立ち、尻びれの真上から後ろにある', () => {
  const fat = places(FIN.adipose);
  expect(Math.min(...fat)).toBeGreaterThan(Math.max(...places(FIN.soft)) + 0.05);
  expect(Math.max(...fat)).toBeLessThan(Math.min(...places(FIN.tail)));
  expect(ADIPOSE_BASE[0]).toBeGreaterThan(ANAL_BASE[0]);
});

test('背びれは体の真ん中にあり、腹びれはその下から始まる', () => {
  const hip = Math.min(...places(FIN.pelvic));
  expect(hip).toBeGreaterThan(DORSAL_BASE[0]);
  expect(hip).toBeLessThan(DORSAL_BASE[1]);
});

test('口は大きく、目の後ろの縁の下まで裂ける', () => {
  const { eye, lip } = shape;
  expect(lip.end).toBeGreaterThan(eye.s + eye.radius * 0.9);
  expect(lip.end).toBeGreaterThan(UGUI.shape.lip.end * 2);
  // 肌の絵の口の線は、start と fall に弓なりの分を足して描く。形と同じ線になる
  const line = lipLine(shape);
  for (let s = 0; s <= lip.end; s += 0.005) {
    const t = s / lip.end;
    expect(line(s)).toBeCloseTo(lip.start - lip.fall * s + LIP_BOW * t * (1 - t), 6);
    expect(line(s)).toBeLessThan(eye.y - eye.radius * 0.2);
  }
});

test('尾びれの切れ込みは、アユより浅い', () => {
  const fork = (plan: typeof AMAGO) => {
    const made = createFins(plan.shape, plan.details.near);
    const kinds = made.getAttribute('aRig');
    const tail = [...points(made)].filter((_, i) => kinds.getX(i) === FIN.tail);
    const reach = (near: (y: number) => boolean) => 0.5 - Math.min(...tail.filter((p) => near(p.y)).map((p) => p.z));
    return reach((y) => Math.abs(y) > 0.08) - reach((y) => Math.abs(y) < 0.01);
  };
  expect(fork(AMAGO)).toBeGreaterThan(0.03);
  expect(fork(AMAGO)).toBeLessThan(fork(AYU));
});

test('パーマークの数は、7〜11個に収まる', () => {
  expect(PARR).toBeGreaterThanOrEqual(7);
  expect(PARR).toBeLessThanOrEqual(11);
});

test('赤くさびた婚姻色は、育った雄だけ', () => {
  const [male, female] = [0.1, 0.9];
  expect(AMAGO.look(23, male).dress).toBe(1);
  expect(AMAGO.look(15, male).dress).toBe(0);
  expect(AMAGO.look(23, female).dress).toBe(0);
});
