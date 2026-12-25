import { expect, test } from 'vitest';
import { castShell, describeShell, LONE_SHELL, points } from '../checks';
import { PIECE } from '../kusagame/form';
import { SUPPON_SHAPE } from './form';
import { SUPPON } from './skin';

describeShell('スッポン', SUPPON, LONE_SHELL);

const body = castShell(SUPPON, 'near');
const rig = body.getAttribute('aRig');
const of = (...parts: readonly number[]) => [...points(body)].filter((_, i) => parts.includes(Math.round(rig.getX(i))));

test('体長は 1 で、鼻先が +Z、甲羅の後ろの縁が -Z', () => {
  expect(Math.max(...of(PIECE.head).map((p) => p.z))).toBeCloseTo(0.5, 3);
  expect(Math.min(...of(PIECE.shell, PIECE.lip).map((p) => p.z))).toBeCloseTo(-0.5, 2);
});

test('水底に腹ばいになると足の裏が着き、腹は少し浮く', () => {
  expect(Math.min(...of(PIECE.leg, PIECE.claw).map((p) => p.y))).toBeCloseTo(-0.07, 2);
  expect(Math.min(...[...points(body)].map((p) => p.y))).toBeGreaterThan(-0.0705);
  expect(Math.min(...of(PIECE.belly).map((p) => p.y))).toBeGreaterThan(-0.066);
});

test('鼻は、太さの変わらない細い管になって口より前へ突き出す', () => {
  const { head } = SUPPON_SHAPE;
  expect(head.wide(0.02) / head.wide(0.005)).toBeLessThan(1.1);
  expect(head.wide(0.02) * 4).toBeLessThan(head.wide(0.14));
  expect(head.mouth[0]).toBeGreaterThan(0.02);
});

test('甲羅は平たい円盤で、硬い橋を持たない', () => {
  const shell = of(PIECE.shell);
  const [high, wide] = [Math.max(...shell.map((p) => p.y)), Math.max(...shell.map((p) => p.x))];
  expect(high / wide).toBeLessThan(0.35);
  expect(of(PIECE.bridge)).toHaveLength(0);
});
