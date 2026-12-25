import { expect, test } from 'vitest';
import { castShell, describeShell, points } from '../checks';
import { LEVELS } from '../shoal';
import { hollowAt, PIECE } from './form';
import { AMENBO } from './skin';

describeShell('アメンボ', AMENBO);

test.each(LEVELS)('体長は 1 で、体は水面から浮き、足先とくぼみだけが水面に触れる（%s）', (level) => {
  const body = castShell(AMENBO, level);
  const rig = body.getAttribute('aRig');
  const of = (...pieces: number[]) => [...points(body)].filter((_, i) => pieces.includes(rig.getX(i)));
  const trunk = of(PIECE.trunk, PIECE.head, PIECE.spine);
  expect(Math.max(...trunk.map((p) => p.z))).toBeCloseTo(0.5, 2);
  expect(Math.min(...trunk.map((p) => p.z))).toBeCloseTo(-0.5, 2);
  expect(Math.min(...trunk.map((p) => p.y))).toBeGreaterThan(0.05);
  for (const leg of [0, 1, 2]) {
    const y = [...points(body)].filter((_, i) => rig.getX(i) === PIECE.leg && rig.getY(i) === leg).map((p) => p.y);
    expect(Math.min(...y)).toBeLessThan(-0.005);
    expect(Math.min(...y)).toBeGreaterThan(-0.06);
  }
  const hollow = of(PIECE.dimple).map((p) => p.y);
  expect(Math.max(...hollow)).toBeLessThan(0);
  expect(Math.min(...hollow)).toBeGreaterThan(-0.05);
});

test('中脚がいちばん長く、後ろ脚が続き、どれも決めた枠に収まる', () => {
  const body = castShell(AMENBO, 'near');
  const rig = body.getAttribute('aRig');
  const reach = [0, 1, 2].map((leg) => {
    const at = [...points(body)].filter((_, i) => rig.getX(i) === PIECE.leg && rig.getY(i) === leg);
    for (const p of at) expect(Math.abs(p.x) < 1.31 && Math.abs(p.z) < 1.2).toBe(true);
    return Math.max(...at.map((p) => p.x));
  });
  expect(reach[1]).toBeGreaterThan(reach[2]!);
  expect(reach[2]).toBeGreaterThan(3 * reach[0]!);
});

test('くぼみは6か所で、足先の真下にある', () => {
  const body = castShell(AMENBO, 'far');
  const rig = body.getAttribute('aRig');
  for (const leg of [0, 1, 2] as const) {
    for (const side of [1, -1]) {
      const at = [...points(body)].filter((_, i) => rig.getX(i) === PIECE.dimple && rig.getY(i) === leg && rig.getW(i) === side);
      expect(at.length).toBeGreaterThan(8);
      const centre = hollowAt(leg);
      for (const p of at) expect(Math.hypot(p.x - centre.x * side, p.z - centre.z)).toBeLessThan(0.23);
    }
  }
});
