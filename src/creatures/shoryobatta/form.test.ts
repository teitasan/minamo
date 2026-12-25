import { expect, test } from 'vitest';
import { castShell, describeShell, points } from '../checks';
import { LEVELS } from '../shoal';
import { PIECE } from './form';
import { SHORYOBATTA } from './skin';

describeShell('ショウリョウバッタ', SHORYOBATTA);

test.each(LEVELS)('頭の先から翅の先までが 1 で、体の下半分と脚が水に浸かる（%s）', (level) => {
  const body = castShell(SHORYOBATTA, level);
  const rig = body.getAttribute('aRig');
  const of = (...pieces: number[]) => [...points(body)].filter((_, i) => pieces.includes(rig.getX(i)));
  const trunk = of(PIECE.trunk, PIECE.head, PIECE.shield, PIECE.wing);
  expect(Math.max(...trunk.map((p) => p.z))).toBeCloseTo(0.5, 2);
  expect(Math.min(...trunk.map((p) => p.z))).toBeCloseTo(-0.5, 2);
  expect(Math.min(...trunk.map((p) => p.y))).toBeCloseTo(-0.06, 1);
  expect(Math.max(...trunk.map((p) => p.y))).toBeLessThan(0.07);
  expect(Math.max(...of(PIECE.leg).map((p) => p.y))).toBeLessThan(0.012);
  expect(Math.min(...[...points(body)].map((p) => p.y))).toBeGreaterThan(-0.15);
  // 触角は、体長の2割ほど前へ出る
  const horn = Math.max(...of(PIECE.horn).map((p) => p.z));
  expect(horn).toBeGreaterThan(0.66);
  expect(horn).toBeLessThan(0.72);
});

test('頭は、前へ向かって細くとがる円錐', () => {
  const body = castShell(SHORYOBATTA, 'near');
  const rig = body.getAttribute('aRig');
  const head = [...points(body)].filter((_, i) => rig.getX(i) === PIECE.head);
  const sizeNear = (s: number) => {
    const ring = head.filter((p) => Math.abs(0.5 - p.z - s) < 0.012);
    return [Math.max(...ring.map((p) => p.x)), Math.max(...ring.map((p) => p.y)) - Math.min(...ring.map((p) => p.y))] as const;
  };
  const [tip, back] = [sizeNear(0.02), sizeNear(0.165)];
  expect(back[0]).toBeGreaterThan(2 * tip[0]);
  expect(back[1]).toBeGreaterThan(3.5 * tip[1]);
});

test('緑の型が約7割で、体長にはよらない', () => {
  const looks = Array.from({ length: 1000 }, (_, i) => SHORYOBATTA.look(5 + (i % 3), i / 1000).dress);
  expect(looks.filter((dress) => dress === 1)).toHaveLength(700);
  expect(looks.filter((dress) => dress === 0)).toHaveLength(300);
});
