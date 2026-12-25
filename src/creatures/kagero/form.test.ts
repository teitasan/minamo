import { expect, test } from 'vitest';
import { castShell, describeShell, points } from '../checks';
import { LEVELS, type Level } from '../shoal';
import { LEGS, PIECE, TAIL } from './form';
import { KAGERO } from './skin';

describeShell('カゲロウ', KAGERO);

const pick = (level: Level, ...pieces: number[]) => {
  const body = castShell(KAGERO, level);
  const rig = body.getAttribute('aRig');
  return [...points(body)].filter((_, i) => pieces.includes(rig.getX(i)));
};

test.each(LEVELS)('頭の先から腹の先までが 1 で、腹を水面に着けて浮く（%s）', (level) => {
  const trunk = pick(level, PIECE.trunk, PIECE.head);
  expect(Math.max(...trunk.map((p) => p.z))).toBeCloseTo(0.5, 2);
  expect(Math.min(...trunk.map((p) => p.z))).toBeCloseTo(-0.5, 2);
  expect(Math.min(...trunk.map((p) => p.y))).toBeGreaterThan(-0.08);
  expect(Math.min(...trunk.map((p) => p.y))).toBeLessThan(-0.04);
});

test.each(LEVELS)('翅は背の上に高く立ち、尾は体より長い（%s）', (level) => {
  const wing = pick(level, PIECE.wing);
  expect(Math.max(...wing.map((p) => p.y))).toBeGreaterThan(0.65);
  expect(Math.max(...wing.map((p) => p.y))).toBeLessThan(0.77);
  expect(Math.max(...wing.map((p) => Math.abs(p.x)))).toBeLessThan(0.05);
  expect(Math.min(...pick(level, PIECE.tail).map((p) => p.z))).toBeCloseTo(-0.485 - TAIL, 2);
});

test('尾は3本で、前脚は中と後ろの脚の2倍より長い。脚の先と尾は水面のすぐ下にある', () => {
  const body = castShell(KAGERO, 'near');
  const rig = body.getAttribute('aRig');
  expect(new Set([...points(body)].flatMap((_, i) => (rig.getX(i) === PIECE.tail ? [rig.getW(i)] : [])))).toEqual(new Set([0, 1, -1]));
  const reach = LEGS.map(({ hip, knee, ankle, toe }) => hip.distanceTo(knee) + knee.distanceTo(ankle) + ankle.distanceTo(toe));
  expect(reach[0]).toBeGreaterThan(2 * Math.max(reach[1]!, reach[2]!));
  for (const { toe } of LEGS) expect(toe.y).toBeLessThan(-0.02);
  for (const p of pick('near', PIECE.tail)) expect(p.y).toBeLessThan(0);
});

test('雄は約6割で、体長にはよらない', () => {
  const looks = Array.from({ length: 1000 }, (_, i) => KAGERO.look(1.5 + (i % 3) * 0.5, i / 1000).dress);
  expect(looks.filter((dress) => dress === 1)).toHaveLength(600);
  expect(looks.filter((dress) => dress === 0)).toHaveLength(400);
});
