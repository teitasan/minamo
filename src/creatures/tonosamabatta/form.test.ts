import { expect, test } from 'vitest';
import { castShell, describeShell, points } from '../checks';
import { LEVELS } from '../shoal';
import { JOINT, PIECE } from './form';
import { TONOSAMABATTA } from './skin';

describeShell('トノサマバッタ', TONOSAMABATTA);

test.each(LEVELS)('頭の先から翅の先までが 1 で、水面をまたぐ高さに浮く（%s）', (level) => {
  const body = castShell(TONOSAMABATTA, level);
  const rig = body.getAttribute('aRig');
  const of = (...pieces: number[]) => [...points(body)].filter((_, i) => pieces.includes(rig.getX(i)));
  const trunk = of(PIECE.trunk, PIECE.head, PIECE.shield, PIECE.wing);
  expect(Math.max(...trunk.map((p) => p.z))).toBeCloseTo(0.5, 1);
  expect(Math.min(...trunk.map((p) => p.z))).toBeCloseTo(-0.5, 2);
  expect(Math.min(...trunk.map((p) => p.y))).toBeGreaterThan(-0.075);
  expect(Math.min(...trunk.map((p) => p.y))).toBeLessThan(-0.04);
  expect(Math.max(...of(PIECE.horn).map((p) => p.z))).toBeLessThan(0.65);
});

test('後ろ脚は、ほかの脚よりずっと長く、腿が太い。脚はどれも水の中にある', () => {
  const body = castShell(TONOSAMABATTA, 'near');
  const rig = body.getAttribute('aRig');
  const legs = [0, 1, 2].map((leg) => [...points(body)].filter((_, i) => rig.getX(i) === PIECE.leg && rig.getY(i) === leg));
  const reach = legs.map((leg) => Math.max(...leg.map((p) => p.z)) - Math.min(...leg.map((p) => p.z)));
  for (const leg of legs) expect(Math.max(...leg.map((p) => p.y))).toBeLessThan(0.015);
  expect(reach[2]).toBeGreaterThan(2.5 * Math.max(reach[0]!, reach[1]!));
  const thigh = [...points(body)].filter((_, i) => rig.getX(i) === PIECE.leg && rig.getY(i) === 2 && rig.getZ(i) === JOINT.femur).map((p) => p.y);
  expect(Math.max(...thigh) - Math.min(...thigh)).toBeGreaterThan(0.065);
});

test('緑の型が約7割で、体長にはよらない', () => {
  const looks = Array.from({ length: 1000 }, (_, i) => TONOSAMABATTA.look(3 + (i % 3), i / 1000).dress);
  expect(looks.filter((dress) => dress === 1)).toHaveLength(700);
  expect(looks.filter((dress) => dress === 0)).toHaveLength(300);
});
