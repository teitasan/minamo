import { expect, test } from 'vitest';
import { castShell, describeShell, LONE_SHELL, points } from '../checks';
import { PIECE, shellOf } from '../kusagame/form';
import { PEAKS, WANIGAME_SHAPE as SHAPE } from './form';
import { WANIGAME } from './skin';

describeShell('ワニガメ', WANIGAME, LONE_SHELL);

const body = castShell(WANIGAME, 'near');
const rig = body.getAttribute('aRig');
const of = (...parts: readonly number[]) => [...points(body)].filter((_, i) => parts.includes(Math.round(rig.getX(i))));

test('体長は 1 で、鼻先が +Z、甲羅の後ろの縁が -Z。長い尾は、その後ろへ出る', () => {
  expect(Math.max(...of(PIECE.head).map((p) => p.z))).toBeCloseTo(0.5, 3);
  expect(Math.min(...of(PIECE.shell, PIECE.lip).map((p) => p.z))).toBeCloseTo(-0.5, 2);
  expect(Math.min(...of(PIECE.tail).map((p) => p.z))).toBeLessThan(-0.85);
});

test('水底に腹ばいになると足の裏が着き、腹は少し浮く', () => {
  expect(Math.min(...[...points(body)].map((p) => p.y))).toBeCloseTo(-0.13, 2);
  expect(Math.min(...of(PIECE.belly).map((p) => p.y))).toBeGreaterThan(-0.125);
});

test('背には、頂の後ろで急に落ちる突起が、3列に並ぶ', () => {
  const { knobs } = SHAPE.shell;
  for (const [list, across] of [[PEAKS.spine, 0], [PEAKS.rib, PEAKS.aside]] as const) {
    for (const [at] of list) {
      expect(knobs!(at, across)).toBeGreaterThan(knobs!(at + 0.06, across) + 0.012);
      expect(knobs!(at, across)).toBeGreaterThan(knobs!(at - 0.1, across) + 0.008);
    }
  }
  expect(shellOf(SHAPE).dome(0.5, 0).y).toBeGreaterThan(0.14);
});

test('上のくちばしの先は、すぐ後ろの口の線より下へ垂れる', () => {
  const { axis, lips, mouth } = SHAPE.head;
  const line = (s: number) => axis(s) + lips(s);
  expect(line(mouth[0])).toBeLessThan(line(0.045) - 0.02);
});
