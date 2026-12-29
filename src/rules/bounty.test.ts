import { expect, test } from 'vitest';
import { bountyOf, type Setting } from './bounty';

const bare: Setting = { depth: 10, speed: 0, rock: 0, gravel: 0, sand: 0, mud: 0, litter: 0, weed: 0, beside: 0 };
const riffle = bountyOf({ ...bare, depth: 5, speed: 5, gravel: 0.8, sand: 0.2 });
const offing = bountyOf({ ...bare, depth: 40, mud: 1 });
const pool = bountyOf({ ...bare, depth: 16, mud: 0.8, sand: 0.2, litter: 0.8 });
const run = bountyOf({ ...bare, depth: 12, speed: 4, sand: 1 });

test('明るい瀬の石には藻が、開けた静かな水にはプランクトンが、よどみの落ち葉には有機物が多い', () => {
  expect(riffle.algae).toBeGreaterThan(2 * Math.max(offing.algae, pool.algae));
  expect(offing.plankton).toBeGreaterThan(3 * riffle.plankton);
  expect(pool.detritus).toBeGreaterThan(2 * riffle.detritus);
});

test('底生小動物は、泥にも石の隙間にも多く、砂だけの底には少ない', () => {
  expect(pool.benthos).toBeGreaterThan(1.5 * run.benthos);
  expect(riffle.benthos).toBeGreaterThan(1.5 * run.benthos);
});

test('向かない所でも、少しは採れる', () => {
  for (const found of [riffle, offing, pool, run]) for (const value of Object.values(found)) {
    expect(value).toBeGreaterThan(0.1);
    expect(value).toBeLessThan(1.4);
  }
});
