// 本体と同じ60Hz。独立した水域を止めずに動かし、10分ごとに集計を出す。
import { Vector3 } from 'three';
import { CONFIG } from '../src/config';
import { SPECIES } from '../src/creatures/species';
import { Ecosystem } from '../src/ecosystem/ecosystem';
import { skyAt } from '../src/rules/day';
import { areaOf, stockOf, type AreaId } from '../src/world/areas';
import { createCover } from '../src/world/cover';
import { createCurrent } from '../src/world/current';
import { createWorldLayout, seeded } from '../src/world/layout';
import { createObstacles } from '../src/world/obstacles';

declare const process: { argv: string[] };
const [, , id, minutes = '60', seed = '1'] = process.argv;
const area = areaOf(id as AreaId);
if (!area || !Number.isInteger(+minutes) || +minutes < 1 || !Number.isInteger(+seed)) {
  throw new Error('水域ID、分数、乱数の種を確認してください');
}
const layout = createWorldLayout();
const obstacles = createObstacles(layout);
const cover = createCover(layout);
const visitor = { position: new Vector3(...area.start), velocity: new Vector3(), size: 10, alive: false };
const tally = () => Object.fromEntries(SPECIES.map((s) => [s.id, 0]));
const meals = tally(),
  eaten = tally(),
  births = tally(),
  count = tally();
const eco = new Ecosystem(
  obstacles,
  cover,
  seeded(+seed),
  {
    eaten(prey, by) {
      meals[by.species.id]++;
      eaten[prey.species.id]++;
    },
  },
  area,
  createCurrent(obstacles, cover),
);
eco.populate(visitor);
const tracked = SPECIES.filter((s) => !s.hours && s.id !== 'tadpole' && stockOf(area, s).population > 0);
const start = Object.fromEntries(tracked.map((s) => [s.id, eco.count(s.id)]));
const low = { ...start },
  extinct: Record<string, number> = {};
let peak = 0;
console.log(
  JSON.stringify({ id, seed, minutes, start, fish: tracked.filter((s) => s.kind === 'fish').map((s) => s.id) }),
);
for (let i = 0; i < +minutes * 3600; ++i) {
  eco.sky = skyAt((CONFIG.day.start + i / 60 / CONFIG.day.length) % 1);
  eco.step(1 / 60, visitor);
  peak = Math.max(peak, eco.creatures.length);
  for (const c of eco.creatures) if (c.age === 0) births[c.species.id]++;
  if ((i + 1) % 30) continue;
  for (const s of SPECIES) count[s.id] = 0;
  for (const c of eco.creatures) count[c.species.id]++;
  for (const s of tracked) {
    const n = count[s.id];
    low[s.id] = Math.min(low[s.id], n);
    if (!n) extinct[s.id] ??= (i + 1) / 60;
  }
  if ((i + 1) % 36000 && i + 1 < +minutes * 3600) continue;
  const nonzero = (values: Record<string, number>) => Object.fromEntries(Object.entries(values).filter(([, v]) => v));
  console.log(
    JSON.stringify({
      minute: (i + 1) / 3600,
      low,
      peak,
      extinct,
      count: nonzero(count),
      meals: nonzero(meals),
      eaten: nonzero(eaten),
      births: nonzero(births),
    }),
  );
  for (const s of SPECIES) meals[s.id] = eaten[s.id] = births[s.id] = 0;
}
