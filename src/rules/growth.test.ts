import { expect, test } from 'vitest';
import { CONFIG } from '../config';
import { speciesOf } from '../creatures/species';
import { grow, growthTo, vigor } from './growth';
import { relationTo } from './size';

const G = CONFIG.growth;
const player = growthTo(G.playerLimit, CONFIG.size.playerStart, G.playerPeak, G.playerTime);

/** 活力の最大値を保ったまま育ったときの、to に届くまでの分 */
function minutesTo(to: number, energy: number): number {
  let size: number = CONFIG.size.playerStart;
  let t = 0;
  for (; size < to && t < 3 * 3600; t += 0.1) size = grow(size, player, energy, 0.1);
  return t / 60;
}

test('満腹のままなら、決めた時間で頂点に届く', () => {
  expect(minutesTo(G.playerPeak, 100)).toBeCloseTo(G.playerTime / 60, 1);
  expect([20, 25, 40].map((cm) => +minutesTo(cm, 100).toFixed(1))).toEqual([0, 1.5, 5.6]);
});

test('育ち方は一直線ではなく、途中で速くなり、上限に近づくほど緩やかになる', () => {
  const gain = (size: number) => grow(size, player, 100, 1) - size;
  expect(gain(35)).toBeGreaterThan(gain(10) * 1.4);
  expect(gain(62.5)).toBeLessThan(gain(35) * 0.5);
  let size = 10;
  for (let i = 0; i < 100_000; i++) size = grow(size, player, 100, 1);
  expect(size).toBeLessThanOrEqual(G.playerLimit);
});

test('満腹なほど速く育ち、空腹なら止まる', () => {
  expect(minutesTo(G.playerPeak, 80)).toBeCloseTo((G.playerTime / 60) * 2, 1);
  expect(grow(20, player, G.fedAt, 60)).toBe(20);
  expect(grow(20, player, 10, 60)).toBe(20);
  expect(vigor(100)).toBe(1);
});

test('開始時に食べられる種と、逃げるべき種がある', () => {
  const start = CONFIG.size.playerStart;
  expect(relationTo(start, speciesOf('insect').size[1])).toBe('prey');
  expect(relationTo(start, speciesOf('minnow').size[0])).toBe('prey');
  expect(relationTo(start, speciesOf('hunter').size[0])).toBe('prey');
  expect(relationTo(start, speciesOf('apex').size[0])).toBe('predator');
});
