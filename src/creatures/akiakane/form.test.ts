import { expect, test } from 'vitest';
import { castShell, describeShell, points } from '../checks';
import { LEVELS } from '../shoal';
import { PIECE } from './form';
import { AKIAKANE } from './skin';

describeShell('アキアカネ', AKIAKANE);

const cut = (level: (typeof LEVELS)[number]) => {
  const body = castShell(AKIAKANE, level);
  const rig = body.getAttribute('aRig');
  return (...pieces: number[]) => [...points(body)].filter((_, i) => pieces.includes(rig.getX(i)));
};

test.each(LEVELS)('頭の先から腹の先までが 1 で、体と脚は水に浸かる（%s）', (level) => {
  const of = cut(level);
  const trunk = of(PIECE.trunk, PIECE.face, PIECE.tail);
  expect(Math.max(...trunk.map((p) => p.z))).toBeCloseTo(0.5, 2);
  expect(Math.min(...trunk.map((p) => p.z))).toBeLessThan(-0.46);
  expect(Math.min(...trunk.map((p) => p.z))).toBeGreaterThan(-0.505);
  expect(Math.min(...of(PIECE.leg).map((p) => p.y))).toBeGreaterThan(-0.145);
  expect(Math.max(...of(PIECE.leg).map((p) => p.y))).toBeLessThan(-0.04);
});

test('翅は体長に近い長さで左右へ開き、付け根のほかは水面に張り付く', () => {
  const wing = cut('near')(PIECE.wing);
  expect(Math.max(...wing.map((p) => p.x))).toBeGreaterThan(0.7);
  expect(Math.max(...wing.map((p) => p.x))).toBeLessThan(0.8);
  for (const p of wing.filter(({ x }) => Math.abs(x) > 0.18)) expect(Math.abs(p.y)).toBeLessThan(0.012);
});

test('赤い雄と、橙がかった雌や若い個体が半々', () => {
  const looks = Array.from({ length: 1000 }, (_, i) => AKIAKANE.look(3.5 + (i % 2), i / 1000).dress);
  expect(looks.filter((dress) => dress === 1)).toHaveLength(500);
  expect(looks.filter((dress) => dress === 0)).toHaveLength(500);
});
