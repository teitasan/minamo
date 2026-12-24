// 時間がかかるので、ほかのテストと並んで走るよう別のファイルにしている
import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { CONFIG } from '../config';
import { SPECIES, type SpeciesId } from '../creatures/species';
import { biteChance } from '../rules/bite';
import { skyAt } from '../rules/day';
import { createCover } from '../world/cover';
import { createLayout, seeded } from '../world/layout';
import { createObstacles } from '../world/obstacles';
import { Ecosystem, type Visitor } from './ecosystem';

const DT = 1 / 60;
const layout = createLayout(7);
const obstacles = createObstacles(layout);
const { waterLevel } = CONFIG.world;

function observe(seed: number, minutes: number) {
  const eaten: Partial<Record<string, number>> = {};
  const visitor: Visitor = { position: new Vector3(0, 18, 0), velocity: new Vector3(), size: 10, alive: false };
  const eco = new Ecosystem(obstacles, createCover(layout), seeded(seed), {
    eaten(prey, by) {
      expect(biteChance(by.size, prey.size, true)).toBeGreaterThan(0);
      const key = `${by.species.id}>${prey.species.id}`;
      eaten[key] = (eaten[key] ?? 0) + 1;
    },
  });
  eco.populate(visitor);
  const lowest = Object.fromEntries(SPECIES.map((s) => [s.id, eco.count(s.id)])) as Record<SpeciesId, number>;
  let deepest = Infinity;
  let highest = -Infinity;
  let most = 0;
  let oversize = 0;
  for (let i = 0; i < minutes * 3600; i++) {
    eco.sky = skyAt((CONFIG.day.start + (i * DT) / CONFIG.day.length) % 1);
    eco.step(DT, visitor);
    if (i % 30) continue;
    for (const s of SPECIES) lowest[s.id] = Math.min(lowest[s.id], eco.count(s.id));
    for (const c of eco.creatures) {
      const { x, y, z } = c.position;
      deepest = Math.min(deepest, obstacles.distance(x, y, z));
      if (c.species.motion !== 'surface') highest = Math.max(highest, y);
      oversize = Math.max(oversize, c.size / c.species.size[1]);
    }
    most = Math.max(most, eco.creatures.length);
  }
  return { eaten, lowest, deepest, highest, most, oversize };
}

test('よそからの補充なしで、昼夜をまたいで10分放置しても、どの種も絶えず、増えすぎもせず、食物連鎖が回り続ける', () => {
  const r = observe(1, 10);
  for (const s of SPECIES) expect(r.lowest[s.id], s.name).toBeGreaterThanOrEqual(s.population / 3);
  expect(r.most).toBeLessThan(330);
  expect(r.oversize).toBeLessThanOrEqual(1);
  for (const link of ['minnow>insect', 'dace>minnow', 'hunter>minnow', 'bass>dace', 'apex>dace']) {
    expect(r.eaten[link], link).toBeGreaterThan(0);
  }
  expect(r.deepest).toBeGreaterThan(-0.05);
  expect(r.highest).toBeLessThan(waterLevel);
}, 60_000);
