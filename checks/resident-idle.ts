// 各区間に1人ずつ定点観察者を置く。指定区間だけを実体化し、他は個体群で計算。
import { Vector3 } from 'three';
import assert from 'node:assert/strict';
import { CONFIG } from '../src/config';
import { Population } from '../src/ecosystem/population';
import { Ecosystem } from '../src/ecosystem/ecosystem';
import { createWorldLayout, seeded } from '../src/world/layout';
import { createCover } from '../src/world/cover';
import { createObstacles } from '../src/world/obstacles';
import { createCurrent } from '../src/world/current';
import { areaOf } from '../src/world/areas';
import { skyAt } from '../src/rules/day';
const [, , seed = '1', minutes = '60', id] = process.argv;
const area = areaOf(id);
assert.equal(area.id, id);
const layout = createWorldLayout(),
  obs = createObstacles(layout),
  cover = createCover(layout);
const world = new Population(+seed);
let meals = 0;
const eco = new Ecosystem(
  obs,
  cover,
  seeded(+seed),
  {
    eaten() {
      meals++;
    },
  },
  area,
  createCurrent(obs, cover),
);
const zone = (eco.population = world.areas[id]);
const groups = Object.values(zone.groups);
const visitor = { position: new Vector3(...area.start), velocity: new Vector3(), alive: false, observing: true, size: 20 };
eco.populate(visitor);
let sky = 0;
const zero = new Set(),
  absent = new Map();
for (let i = 0; i <= +minutes * 3600; i++) {
  if (i) {
    sky = (sky + 1 / (60 * CONFIG.day.length)) % 1;
    eco.sky = skyAt(sky);
    eco.step(1 / 60, visitor);
    if (world.step(1 / 60)) eco.replenish(visitor);
  }
  if (i % 300 !== 0) continue;
  const counts = {};
  for (const c of eco.creatures) {
    assert(c.alive && Number.isFinite(c.position.lengthSq() + c.size + c.energy.belly + c.energy.health + c.energy.stamina));
    if (c.species.life) {
      const k = (c.becomes ?? c.species).id;
      counts[k] = (counts[k] ?? 0) + 1;
    }
  }
  for (const g of groups) {
    assert.equal(g.visible, counts[g.speciesId] ?? 0, g.speciesId);
    assert(g.stages.every((u) => Number.isSafeInteger(u.count) && u.count >= 0));
    assert.equal(g.count, g.visible + g.stages.reduce((a, u) => a + u.count, 0));
    if (!g.count) zero.add(g.speciesId);
    if (!g.visible) absent.set(g.speciesId, (absent.get(g.speciesId) || 0) + 1);
  }
  if (i % 3600 === 0)
    console.log(
      JSON.stringify({
        id,
        min: i / 3600,
        meals,
        visible: eco.creatures.length,
        total: groups.reduce((v, g) => v + g.count, 0),
        zero: [...zero],
        absent: groups.filter((g) => !g.visible).map((g) => g.speciesId),
        missingSamples: Object.fromEntries(absent),
        population: Object.fromEntries(groups.map((g) => [g.speciesId, g.count])),
      }),
    );
}
