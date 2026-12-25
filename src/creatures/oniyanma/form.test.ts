import { expect, test } from 'vitest';
import { PIECE, SHAPE as DARTER } from '../akiakane/form';
import { castShell, describeShell, points } from '../checks';
import { LEVELS } from '../shoal';
import { SHAPE } from './form';
import { ONIYANMA } from './skin';

describeShell('オニヤンマ', ONIYANMA);

test.each(LEVELS)('頭の先から腹の先までが 1 で、体と脚は水に浸かる（%s）', (level) => {
  const body = castShell(ONIYANMA, level);
  const rig = body.getAttribute('aRig');
  const of = (...pieces: number[]) => [...points(body)].filter((_, i) => pieces.includes(rig.getX(i)));
  const trunk = of(PIECE.trunk, PIECE.face, PIECE.tail);
  expect(Math.max(...trunk.map((p) => p.z))).toBeCloseTo(0.5, 2);
  expect(Math.min(...trunk.map((p) => p.z))).toBeLessThan(-0.46);
  expect(Math.min(...trunk.map((p) => p.z))).toBeGreaterThan(-0.505);
  expect(Math.min(...of(PIECE.leg).map((p) => p.y))).toBeGreaterThan(-0.14);
  for (const p of of(PIECE.wing).filter(({ x }) => Math.abs(x) > 0.16)) expect(Math.abs(p.y)).toBeLessThan(0.012);
});

test('左右の複眼は一点で接し、アキアカネの複眼は線で接する', () => {
  // 頭の中心の面より内側へ、どれだけ入り込むか
  const across = ({ eye: { at, radii: [a, b], lean } }: typeof SHAPE) => Math.hypot(a * Math.cos(lean), b * Math.sin(lean)) - at.x;
  expect(Math.abs(across(SHAPE))).toBeLessThan(0.001);
  expect(across(DARTER)).toBeGreaterThan(0.003);
});

test('アキアカネより、腹が長く細く、翅が短い', () => {
  const long = ({ seams }: typeof SHAPE) => seams.at(-1)! - seams[0]!;
  expect(long(SHAPE)).toBeGreaterThan(long(DARTER) + 0.08);
  expect(SHAPE.girth(0.6)).toBeLessThan(0.8 * DARTER.girth(0.6));
  expect(SHAPE.wings[1].length).toBeLessThan(0.85 * DARTER.wings[1].length);
});

test('大きい個体ほど、雌が多い', () => {
  const share = (size: number) => Array.from({ length: 100 }, (_, i) => ONIYANMA.look(size, i / 100).dress).reduce((sum, dress) => sum + dress) / 100;
  expect(share(9)).toBeLessThan(0.3);
  expect(share(11)).toBeGreaterThan(0.7);
});
