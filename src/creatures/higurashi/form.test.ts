import { expect, test } from 'vitest';
import { PIECE } from '../aburazemi/form';
import { ABURAZEMI } from '../aburazemi/skin';
import { castShell, describeShell, points } from '../checks';
import { LEVELS } from '../shoal';
import { HIGURASHI } from './skin';

describeShell('ヒグラシ', HIGURASHI);

test.each(LEVELS)('頭の先から翅の先までが 1 で、腹と脚が水に浸かる（%s）', (level) => {
  const all = [...points(castShell(HIGURASHI, level))];
  expect(Math.max(...all.map((p) => Math.abs(p.x)))).toBeLessThan(0.45);
  expect(Math.min(...all.map((p) => p.z))).toBeCloseTo(-0.5, 1);
  expect(Math.min(...all.map((p) => p.y))).toBeGreaterThan(-0.125);
  expect(Math.max(...all.map((p) => p.y))).toBeLessThan(0.2);
});

test('アブラゼミより、雄の腹が長く、腹弁は小さく左右に離れる', () => {
  const [mine, other] = [HIGURASHI, ABURAZEMI].map((plan) => {
    const body = castShell(plan, 'near');
    const rig = body.getAttribute('aRig');
    const of = (piece: number) => [...points(body)].filter((_, i) => rig.getX(i) === piece);
    const lids = of(PIECE.lid).map((p) => Math.abs(p.x));
    return { belly: 0.5 - Math.min(...of(PIECE.belly).map((p) => p.z)), gap: Math.min(...lids), wide: Math.max(...lids) - Math.min(...lids) };
  });
  expect(mine!.belly).toBeGreaterThan(other!.belly + 0.08);
  expect(mine!.gap).toBeGreaterThan(0.03);
  expect(mine!.wide).toBeLessThan(other!.wide * 0.7);
});

test('雄と雌が半々で、体長にはよらない', () => {
  const looks = Array.from({ length: 1000 }, (_, i) => HIGURASHI.look(4 + (i % 2), i / 1000).dress);
  expect(looks.filter((dress) => dress === 1)).toHaveLength(500);
});
