import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { speciesOf, type SpeciesId } from '../creatures/species';
import { seeded } from '../world/layout';
import { createObstacles } from '../world/obstacles';
import { floorHeight, waterAt } from '../world/terrain';
import { createCreature } from './creature';
import { Ecosystem } from './ecosystem';

const open = createObstacles({ rocks: [], logs: [], weeds: [] });
const visitor = { alive: false, position: new Vector3(0, 18, -40), velocity: new Vector3(), size: 10 };
const DT = 1 / 60;

/** 池の真ん中に1匹置いて、跳んだ回数と、跳ぶたびの水面からの高さを測る */
function watch(id: SpeciesId, cm: number, seconds: number) {
  let splashes = 0;
  const eco = new Ecosystem(open, () => false, seeded(1), { ripple: () => splashes++ });
  const c = createCreature(speciesOf(id), cm, -1, new Vector3(0, 18, 0), seeded(5));
  eco.creatures.push(c);
  const heights: number[] = [];
  let before = false;
  for (let t = 0; t < seconds; t += DT) {
    eco.step(DT, visitor);
    if (c.aloft && !before) heights.push(-Infinity);
    before = c.aloft;
    const { x, y, z } = c.position;
    if (c.aloft) heights[heights.length - 1] = Math.max(heights.at(-1)!, y - waterAt(x, z));
    expect(floorHeight(x, z)).toBeLessThan(waterAt(x, z));
  }
  return { jumps: heights.length, heights, splashes, c };
}

test('育ったボラは時々水面から跳び、岸へは落ちず、水に戻る', () => {
  const { jumps, heights, splashes, c } = watch('mullet', 45, 240);
  expect(jumps).toBeGreaterThanOrEqual(3);
  expect(jumps).toBeLessThanOrEqual(12);
  // どの跳躍も、水面で勢いを失わない
  expect(Math.min(...heights)).toBeGreaterThan(3);
  expect(Math.max(...heights)).toBeLessThan(10);
  expect(splashes).toBeGreaterThanOrEqual(2 * jumps - 1);
  expect(c.alive).toBe(true);
});

test('育つ前のボラと、ほかの魚は跳ばない', () => {
  expect(watch('mullet', 15, 60).jumps).toBe(0);
  expect(watch('maruta', 45, 60).jumps).toBe(0);
});
