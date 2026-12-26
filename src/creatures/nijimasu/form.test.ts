import { expect, test } from 'vitest';
import { AYU } from '../ayu/skin';
import { describeFish, points } from '../checks';
import { createFins } from '../fish/form';
import { lipLine } from '../fish/jaw';
import { FIN } from '../fish/mold';
import { UGUI } from '../ugui/skin';
import { NIJIMASU } from './skin';

describeFish('ニジマス', NIJIMASU);

const { shape } = NIJIMASU;
const fins = createFins(shape, NIJIMASU.details.near);
const finPoints = (kind: number) => {
  const rig = fins.getAttribute('aRig');
  return [...points(fins)].filter((_, i) => rig.getX(i) === kind);
};
const places = (kind: number) => finPoints(kind).map((p) => 0.5 - p.z);
const deepest = ({ top, bottom }: typeof shape) => Math.max(...Array.from({ length: 60 }, (_, i) => top(i / 70) - bottom(i / 70)));

test('小さなあぶらびれが、背びれと尾びれの間、尻びれの上に離れて立つ', () => {
  const fat = places(FIN.adipose);
  expect(Math.min(...fat)).toBeGreaterThan(Math.max(...places(FIN.soft)) + 0.05);
  expect(Math.max(...fat)).toBeLessThan(Math.min(...places(FIN.tail)) - 0.03);
  expect(Math.min(...fat)).toBeGreaterThan(Math.min(...places(FIN.anal)));
  // 背びれよりずっと低い
  const height = (kind: number) => Math.max(...finPoints(kind).map((p) => p.y - shape.top(0.5 - p.z)));
  expect(height(FIN.adipose)).toBeLessThan(height(FIN.soft) * 0.4);
});

test('口は、目の後ろの縁のあたりまで裂ける', () => {
  const { lip, eye } = shape;
  expect(lip.end).toBeGreaterThan(eye.s + eye.radius * 0.9);
  expect(lip.end).toBeLessThan(eye.s + eye.radius * 1.5);
  // 口の線は、口角まで輪郭の内側を通る
  const line = lipLine(shape);
  for (let s = 0.002; s < lip.end; s += 0.002) {
    expect(line(s)).toBeGreaterThan(shape.bottom(s));
    expect(line(s)).toBeLessThan(shape.top(s));
  }
});

test('アユやウグイより胴が太く、尾の付け根も太い', () => {
  const thinnest = ({ top, bottom, end }: typeof shape) => Math.min(...Array.from({ length: 30 }, (_, i) => top(end - i * 0.005) - bottom(end - i * 0.005)));
  for (const other of [AYU.shape, UGUI.shape]) expect(deepest(shape)).toBeGreaterThan(deepest(other) * 1.1);
  expect(thinnest(shape)).toBeGreaterThan(thinnest(AYU.shape) * 1.1);
});

test('尾びれは幅が広く、切れ込みがアユより浅い', () => {
  const tail = finPoints(FIN.tail);
  const fork = (plan: typeof shape) => {
    const made = createFins(plan, NIJIMASU.details.near);
    const rig = made.getAttribute('aRig');
    const tips = [...points(made)].flatMap((p, i) => (rig.getX(i) === FIN.tail && rig.getZ(i) === 1 ? [{ at: 0.5 - p.z, y: Math.abs(p.y) }] : []));
    return Math.max(...tips.map(({ at }) => at)) - Math.min(...tips.map(({ at }) => at));
  };
  expect(Math.max(...tail.map((p) => p.y)) - Math.min(...tail.map((p) => p.y))).toBeGreaterThan(0.2);
  expect(fork(shape)).toBeLessThan(0.055);
  expect(fork(shape)).toBeLessThan(fork(AYU.shape) * 0.7);
});

test('紅に染まるのは、育った個体のうち、産卵に加わるものだけ', () => {
  const [spawning, resting] = [0.1, 0.9];
  expect(NIJIMASU.look(40, spawning).dress).toBe(1);
  expect(NIJIMASU.look(25, spawning).dress).toBe(0);
  expect(NIJIMASU.look(40, resting).dress).toBe(0);
});
