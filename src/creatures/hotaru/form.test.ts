import { expect, test } from 'vitest';
import { castShell, describeShell, points } from '../checks';
import { LEVELS, type Level } from '../shoal';
import { LAMP, PIECE, RINGS } from './form';
import { HOTARU } from './skin';

describeShell('ホタル', HOTARU);

const pick = (level: Level, ...pieces: number[]) => {
  const body = castShell(HOTARU, level);
  const rig = body.getAttribute('aRig');
  return [...points(body)].filter((_, i) => pieces.includes(rig.getX(i)));
};

test.each(LEVELS)('頭の先から翅の鞘の先までが 1 で、平たく、腹を水に浸けて浮く（%s）', (level) => {
  const trunk = pick(level, PIECE.trunk, PIECE.head, PIECE.shield, PIECE.sheath);
  const [ys, zs] = [trunk.map((p) => p.y), trunk.map((p) => p.z)];
  expect(Math.max(...zs)).toBeCloseTo(0.5, 2);
  expect(Math.min(...zs)).toBeCloseTo(-0.5, 2);
  expect(Math.min(...ys)).toBeLessThan(-0.06);
  expect(Math.min(...[...ys, ...pick(level, PIECE.leg).map((p) => p.y)])).toBeGreaterThan(-0.13);
  expect(Math.max(...ys)).toBeLessThan(0.15);
});

test('光る節は、鞘より下の、水の中にある。にじみは暗い時だけ、その真ん中から広がる', () => {
  const lit = pick('near', PIECE.trunk).filter((p) => 0.5 - p.z > RINGS[4] && 0.5 - p.z < RINGS[6] && Math.abs(p.x) < 0.02 && p.y < 0);
  expect(lit.length).toBeGreaterThan(3);
  for (const p of lit) expect(p.y).toBeLessThan(-0.02);
  expect(0.5 - LAMP.z).toBeGreaterThan(RINGS[4]);
  expect(0.5 - LAMP.z).toBeLessThan(RINGS[6]);
  expect(HOTARU.surface).toContain('uGlow > 0.45');
});

test('雄は約7割で、光の時は個体ごとにずれる', () => {
  const looks = Array.from({ length: 1000 }, (_, i) => HOTARU.look(1.5, i / 1000));
  expect(looks.filter(({ dress }) => dress === 1)).toHaveLength(700);
  // 光のひと回りを10に分けた、どの時にも偏らない
  const beats = Array.from({ length: 10 }, () => 0);
  for (const { tone } of looks) beats[Math.floor(((tone * 37) % 1) * 10)]!++;
  expect(Math.min(...beats)).toBeGreaterThan(70);
});
