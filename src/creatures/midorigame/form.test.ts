import { expect, test } from 'vitest';
import { castShell, describeShell, LONE_SHELL, points } from '../checks';
import { KUSAGAME_SHAPE, PIECE, shellOf } from '../kusagame/form';
import { MIDORIGAME_SHAPE } from './form';
import { MIDORIGAME } from './skin';

describeShell('ミドリガメ', MIDORIGAME, LONE_SHELL);

const body = castShell(MIDORIGAME, 'near');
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

test('甲羅は、クサガメより幅が広く平たい', () => {
  const flat = (shape: Parameters<typeof shellOf>[0]) => {
    const { dome } = shellOf(shape);
    return dome(0.5, 1).x / (dome(0.5, 0).y - dome(0.5, 1).y);
  };
  expect(flat(MIDORIGAME_SHAPE)).toBeGreaterThan(flat(KUSAGAME_SHAPE) * 1.1);
});

test('若いほど鮮やかで、大きな雄は黒ずむ', () => {
  expect(MIDORIGAME.look(6, 0.1).dress).toBe(1);
  expect(MIDORIGAME.look(26, 0.1).dress).toBe(0);
  expect(MIDORIGAME.look(26, 0.9).dress).toBeGreaterThan(0.6);
});
