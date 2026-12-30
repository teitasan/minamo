// 本体と同じ60Hz。独立した水域を止めずに動かし、10分ごとに集計を出す。
// 死因と餌の減り方は、ゲーム本体に測るための処理を足さず、ここから中の処理に割り込んで数える。
import { Vector3 } from 'three';
import { CONFIG } from '../src/config';
import { SPECIES } from '../src/creatures/species';
import type { Creature } from '../src/ecosystem/creature';
import { Ecosystem } from '../src/ecosystem/ecosystem';
import { skyAt } from '../src/rules/day';
import { FOODS } from '../src/rules/diet';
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
const tally = (): Record<string, number> => Object.fromEntries(SPECIES.map((s) => [s.id, 0]));
const meals = tally(), eaten = tally(), births = tally(), count = tally();
/** 食べられたほかの死に方。spent は子を産んで1分以内、wounded は噛まれて1分以内に、HPが尽きたもの */
const deaths = { starved: tally(), spent: tally(), wounded: tally() };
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

/** 本体の外からは見えない処理。数えるためだけに包む */
interface Inner {
  live(c: Creature, dt: number): boolean;
  perish(c: Creature): void;
  weaken(c: Creature, damage: number): boolean;
}
const inner = eco as unknown as Inner;
let now = 0;
let eater: Creature | null = null;
const bred = new WeakMap<Creature, number>(), bitten = new WeakMap<Creature, number>();
const { live, perish, weaken } = inner;
inner.live = (c, dt) => {
  eater = c;
  const before = c.breedTime;
  const alive = live.call(eco, c, dt);
  if (c.breedTime > before) bred.set(c, now);
  return alive;
};
inner.perish = (c) => {
  const lately = (at?: number) => at !== undefined && now - at < 60;
  // 出産直後・負傷直後は時刻による分類。直接の死因とは限らない。
  const spent = lately(bred.get(c)) || (c.breedTime > 0 && c.breedTime > c.species.life!.rest * 0.79);
  deaths[spent ? 'spent' : lately(bitten.get(c)) ? 'wounded' : 'starved'][c.species.id]!++;
  perish.call(eco, c);
};
inner.weaken = (c, damage) => {
  bitten.set(c, now);
  return weaken.call(eco, c, damage);
};
/** 餌ごとの、食べようとした量と、食べられた量。種ごとの内訳も */
const wanted: Record<string, number> = {}, taken: Record<string, number> = {}, diets: Record<string, Record<string, number>> = {};
for (const food of FOODS) wanted[food] = taken[food] = 0;
const { graze } = eco.larder;
eco.larder.graze = (food, cell, want) => {
  const got = graze.call(eco.larder, food, cell, want);
  wanted[food]! += want;
  taken[food]! += got;
  const diet = (diets[eater!.species.id] ??= {});
  diet[food] = (diet[food] ?? 0) + got;
  return got;
};

eco.populate(visitor);
const tracked = SPECIES.filter((s) => !s.hours && s.id !== 'tadpole' && stockOf(area, s).population > 0);
const start = Object.fromEntries(tracked.map((s) => [s.id, eco.count(s.id)]));
const low = { ...start }, extinct: Record<string, number> = {};
/** 種ごとの、満腹度の合計と数。腹の具合をならして見る */
const fed = tally(), health = tally(), stamina = tally(), seen = tally();
/** 1m 四方にいる、産んで増える生き物の数。いちばん混んだ所を、10秒ごとに足す */
let packed = 0, packs = 0;
let peak = 0;
const began = performance.now();
console.log(
  JSON.stringify({ id, seed, minutes, start, fish: tracked.filter((s) => s.kind === 'fish').map((s) => s.id) }),
);
const round = (values: Record<string, number>, digits = 0) =>
  Object.fromEntries(Object.entries(values).filter(([, v]) => v).map(([k, v]) => [k, +v.toFixed(digits)]));
const mean = (values: Record<string, number>) =>
  Object.fromEntries(Object.keys(seen).filter((k) => seen[k]).map((k) => [k, Math.round(values[k]! / seen[k]!)]));
for (let i = 0; i < +minutes * 3600; ++i) {
  now = i / 60;
  eco.sky = skyAt((CONFIG.day.start + i / 60 / CONFIG.day.length) % 1);
  eco.step(1 / 60, visitor);
  peak = Math.max(peak, eco.creatures.length);
  for (const c of eco.creatures) if (c.age === 0) births[c.species.id]++;
  if ((i + 1) % 30) continue;
  for (const s of SPECIES) count[s.id] = 0;
  for (const c of eco.creatures) count[c.species.id]++;
  for (const s of tracked) {
    const n = count[s.id]!;
    low[s.id] = Math.min(low[s.id]!, n);
    if (!n) extinct[s.id] ??= (i + 1) / 60;
  }
  if (!((i + 1) % 600)) {
    const cells = new Map<string, number>();
    for (const c of eco.creatures) {
      if (!c.species.life) continue;
      fed[c.species.id]! += c.energy.belly;
      health[c.species.id]! += c.energy.health;
      stamina[c.species.id]! += c.energy.stamina;
      seen[c.species.id]!++;
      const key = `${Math.floor(c.position.x / 10)},${Math.floor(c.position.z / 10)}`;
      cells.set(key, (cells.get(key) ?? 0) + 1);
    }
    packed += Math.max(0, ...cells.values());
    packs++;
  }
  if ((i + 1) % 36000 && i + 1 < +minutes * 3600) continue;
  console.log(
    JSON.stringify({
      minute: (i + 1) / 3600,
      low,
      peak,
      extinct,
      count: round(count),
      meals: round(meals),
      eaten: round(eaten),
      births: round(births),
      deaths: Object.fromEntries(Object.entries(deaths).map(([cause, values]) => [cause, round(values)])),
      energy: mean(fed), // 旧形式の集計用
      belly: mean(fed),
      health: mean(health),
      stamina: mean(stamina),
      wanted: round(wanted),
      taken: round(taken),
      diets: Object.fromEntries(Object.entries(diets).map(([k, v]) => [k, round(v)])),
      packed: +(packed / packs).toFixed(1),
      msPerStep: +((performance.now() - began) / (i + 1)).toFixed(4),
    }),
  );
  for (const values of [meals, eaten, births, fed, health, stamina, seen, ...Object.values(deaths)]) for (const s of SPECIES) values[s.id] = 0;
  for (const food in wanted) wanted[food] = taken[food] = 0;
  for (const k in diets) delete diets[k];
  packed = packs = 0;
}
