import { expect, test } from 'vitest';
import { castShell, describeShell, points } from '../checks';
import { LEVELS } from '../shoal';
import { PIECE } from './form';
import { ABURAZEMI } from './skin';

describeShell('アブラゼミ', ABURAZEMI);

test.each(LEVELS)('頭の先から翅の先までが 1 で、腹と脚が水に浸かり、翅は水面に広がる（%s）', (level) => {
  const body = castShell(ABURAZEMI, level);
  const rig = body.getAttribute('aRig');
  const all = [...points(body)];
  const of = (...pieces: number[]) => all.filter((_, i) => pieces.includes(rig.getX(i)));
  expect(Math.max(...of(PIECE.nose, PIECE.head).map((p) => p.z))).toBeCloseTo(0.5, 2);
  expect(Math.min(...all.map((p) => p.z))).toBeCloseTo(-0.5, 1);
  expect(Math.max(...all.map((p) => Math.abs(p.x)))).toBeLessThan(0.45);
  expect(Math.min(...all.map((p) => p.y))).toBeGreaterThan(-0.125);
  expect(Math.max(...all.map((p) => p.y))).toBeLessThan(0.2);
  // 脚はどれも水の中
  expect(Math.max(...of(PIECE.leg).map((p) => p.y))).toBeLessThan(-0.02);
  // 翅の外側は、水面のすぐ下
  for (const { x, y } of of(PIECE.fore)) if (Math.abs(x) > 0.2) expect(Math.abs(y + 0.012)).toBeLessThan(0.008);
});

test('腹は翅の先よりずっと手前で終わり、大きな腹弁が真ん中で合わさる', () => {
  const body = castShell(ABURAZEMI, 'near');
  const rig = body.getAttribute('aRig');
  const of = (piece: number) => [...points(body)].filter((_, i) => rig.getX(i) === piece);
  expect(0.5 - Math.min(...of(PIECE.belly).map((p) => p.z))).toBeCloseTo(0.66, 1);
  const lids = of(PIECE.lid).map((p) => Math.abs(p.x));
  expect(Math.min(...lids)).toBeLessThan(0.006);
  expect(Math.max(...lids)).toBeGreaterThan(0.1);
});
