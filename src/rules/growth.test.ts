import { expect, test } from 'vitest';
import { CONFIG } from '../config';
import { speciesOf } from '../creatures/species';
import { grow, growthTo, vigor } from './growth';
import { relationTo } from './size';
import { thrive } from './vitals';

const G = CONFIG.growth;
const player = growthTo(G.playerLimit, CONFIG.size.playerStart, G.playerPeak, G.playerTime);

/** 満腹度を保ったまま育ったときの、to に届くまでの分 */
function minutesTo(to: number, belly: number): number {
  let size: number = CONFIG.size.playerStart;
  let t = 0;
  for (; size < to && t < 3 * 3600; t += 0.1) size = grow(size, player, thrive(belly), 0.1);
  return t / 60;
}

test('満腹のままなら、決めた時間で頂点に届く', () => {
  expect(minutesTo(G.playerPeak, 100)).toBeCloseTo(G.playerTime / 60, 1);
  expect([20, 25, 40].map((cm) => +minutesTo(cm, 100).toFixed(1))).toEqual([4.9, 5.9, 8.5]);
});

test('育ち方は一直線ではなく、途中で速くなり、上限に近づくほど緩やかになる', () => {
  const gain = (size: number) => grow(size, player, 1, 1) - size;
  expect(gain(35)).toBeGreaterThan(gain(10) * 1.4);
  expect(gain(62.5)).toBeLessThan(gain(35) * 0.5);
  let size = 10;
  for (let i = 0; i < 100_000; i++) size = grow(size, player, 1, 1);
  expect(size).toBeLessThanOrEqual(G.playerLimit);
});

test('プレイヤーは満腹なほど速く育ち、腹が減っても、境目で急に止まらない', () => {
  const times = [100, 80, 60, 40].map((belly) => minutesTo(40, belly));
  for (let i = 1; i < times.length; i++) expect(times[i]).toBeGreaterThan(times[i - 1]! * 1.2);
  for (let belly = 1; belly <= 100; belly++) {
    const step = thrive(belly) - thrive(belly - 1);
    expect(step).toBeGreaterThan(0);
    expect(step).toBeLessThan(0.02);
  }
  expect(thrive(100)).toBe(1);
  expect(thrive(0)).toBe(0);
});

test('生き物は、空腹なら育たない', () => {
  expect(vigor(100)).toBe(1);
  expect(vigor(G.fedAt)).toBe(0);
  expect(vigor(10)).toBe(0);
});

test('開始時に食べられる種と、逃げるべき種がある', () => {
  const start = CONFIG.size.playerStart;
  expect(relationTo(start, speciesOf('insect').size[0])).toBe('prey');
  expect(relationTo(start, speciesOf('minnow').size[0])).toBe('rival');
  expect(relationTo(start, speciesOf('eyespotperch').size[0])).toBe('predator');
  expect(relationTo(start, speciesOf('hunter').size[0])).toBe('predator');
  expect(relationTo(start, speciesOf('apex').size[0])).toBe('predator');
});
