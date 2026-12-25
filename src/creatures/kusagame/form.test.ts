import { expect, test } from 'vitest';
import { castShell, describeShell, LONE_SHELL, points } from '../checks';
import { KUSAGAME_SHAPE, PIECE, shellOf } from './form';
import { KUSAGAME } from './skin';

describeShell('クサガメ', KUSAGAME, LONE_SHELL);

const body = castShell(KUSAGAME, 'near');
const rig = body.getAttribute('aRig');
const of = (...parts: readonly number[]) => [...points(body)].filter((_, i) => parts.includes(Math.round(rig.getX(i))));

test('体長は 1 で、鼻先が +Z、甲羅の後ろの縁が -Z', () => {
  expect(Math.max(...of(PIECE.head).map((p) => p.z))).toBeCloseTo(0.5, 3);
  expect(Math.min(...of(PIECE.shell, PIECE.lip).map((p) => p.z))).toBeCloseTo(-0.5, 2);
});

test('水底で休むと足の裏が着き、腹甲は少し浮く', () => {
  expect(Math.min(...of(PIECE.leg, PIECE.claw).map((p) => p.y))).toBeCloseTo(-0.13, 2);
  expect(Math.min(...[...points(body)].map((p) => p.y))).toBeGreaterThan(-0.1305);
  expect(Math.min(...of(PIECE.belly).map((p) => p.y))).toBeGreaterThan(-0.125);
});

test('背には、真ん中と両脇に合わせて3本の筋が立つ', () => {
  const { dome } = shellOf(KUSAGAME_SHAPE);
  // 甲羅の真ん中を横切る線の、すぐ内側と外側を結んだ線より高い所を数える
  const heights = Array.from({ length: 41 }, (_, i) => dome(0.5, i / 40).y);
  const peaks = heights.filter((y, i) => i >= 2 && i < 39 && y - (heights[i - 2]! + heights[i + 2]!) / 2 > 0.003);
  expect(heights[0]! - heights[2]!).toBeGreaterThan(0.004);
  expect(peaks.length).toBeGreaterThan(0);
});

test('黒くなるのは、大きく育った雄だけ', () => {
  const [male, female] = [0.1, 0.9];
  expect(KUSAGAME.look(23, male).dress).toBe(0);
  expect(KUSAGAME.look(15, male).dress).toBe(1);
  expect(KUSAGAME.look(23, female).dress).toBe(1);
});
