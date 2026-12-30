// 時間がかかるので、水域ごとに別のテストファイルから呼び、並んで走らせる
import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { CONFIG } from '../config';
import { SPECIES } from '../creatures/species';
import { biteChance } from '../rules/bite';
import { skyAt } from '../rules/day';
import { stockOf, type Area } from '../world/areas';
import { createCover } from '../world/cover';
import { createCurrent } from '../world/current';
import { createWorldLayout, seeded } from '../world/layout';
import { createObstacles } from '../world/obstacles';
import { waterAt } from '../world/terrain';
import { Population } from './population';
import { Ecosystem, type Visitor } from './ecosystem';

const DT = 1 / 60;

function observe(area: Area, seed: number, minutes: number) {
  const layout = createWorldLayout();
  const obstacles = createObstacles(layout);
  const cover = createCover(layout);
  /** 種ごとの、食べた回数 */
  const meals: Record<string, number> = {};
  const visitor: Visitor = { position: new Vector3(...area.start), velocity: new Vector3(), size: 10, alive: false };
  const eco = new Ecosystem(obstacles, cover, seeded(seed), {
    eaten(prey, by) {
      expect(biteChance(by.size, prey.size, prey.energy.health)).toBeGreaterThan(0);
      meals[by.species.id] = (meals[by.species.id] ?? 0) + 1;
    },
  }, area, createCurrent(obstacles, cover));
  const world = new Population(seed);
  const zone = world.areas[area.id]!;
  eco.population = zone;
  eco.populate(visitor);
  // 実体がいない間も、背景を含む実数で絶滅を判定する。
  const census = (s: typeof SPECIES[number]) => {
    const g = zone.groups[s.id];
    return g ? g.count : eco.count(s.id);
  };
  const lowest: Record<string, number> = Object.fromEntries(SPECIES.map((s) => [s.id, census(s)]));
  const initial = { ...lowest };
  let deepest = Infinity;
  let highest = -Infinity;
  let farthest = 0;
  const inside = new Vector3();
  let most = 0;
  let oversize = 0;
  for (let i = 0; i < minutes * 3600; i++) {
    eco.sky = skyAt((CONFIG.day.start + (i * DT) / CONFIG.day.length) % 1);
    eco.step(DT, visitor);
    if (world.step(DT)) eco.replenish(visitor);
    if (i % 30) continue;
    for (const s of SPECIES) lowest[s.id] = Math.min(lowest[s.id]!, census(s));
    for (const c of eco.creatures) {
      const { x, y, z } = c.position;
      if (!c.leaving && !c.aloft && y <= waterAt(x, z) + 0.01) deepest = Math.min(deepest, obstacles.distance(x, y, z));
      if (c.species.motion !== 'surface' && c.species.motion !== 'sink') {
        if (!c.aloft) highest = Math.max(highest, y - waterAt(x, z));
        // 水域の外へ出ていれば、中へ戻すのに動かした長さ
        area.fence(inside.copy(c.position));
        farthest = Math.max(farthest, inside.distanceTo(c.position));
      }
      oversize = Math.max(oversize, c.size / (c.species.giant ?? c.species.size[1]));
    }
    most = Math.max(most, eco.creatures.length);
  }
  // 実体同士の捕食が成立し、個体群との合算でも各捕食者が食べていること。
  expect(Object.values(meals).reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
  for (const g of Object.values(zone.groups)) meals[g.speciesId] = (meals[g.speciesId] ?? 0) + g.meals;
  return { meals, initial, lowest, deepest, highest, farthest, most, oversize };
}

/** 普段は代表区間だけを動かす。配置を変えたら、地形の違う区間も同じ基準で調べる。 */
export function testReaches(reaches: readonly Area[], representative: number): void {
  if (import.meta.env.MINAMO_ALL_REACHES === '1') reaches.forEach(testIdle);
  else testIdle(reaches[representative]!);
}

export function testIdle(area: Area): void {
  test(`${area.name}（${area.id}）：個体群と実体を連動して、昼夜をまたいで10分放置しても、どの種も絶えず、増えすぎもせず、食物連鎖が回り続ける`, () => {
    const r = observe(area, 1, 10);
    /** 一番減ったときの数を、乱数を変えた3回で平均する。1回では、わずかな違いで大きく揺れる。時間がかかるので、足りない種があるときだけ動かす */
    let runs: Record<string, number>[] | null = null;
    const usual = (id: string) => {
      runs ??= [r, observe(area, 2, 10), observe(area, 3, 10)].map((run) => run.lowest);
      return runs.reduce((sum, lowest) => {
        expect(lowest[id], `${id}が絶えずに残った数`).toBeGreaterThan(0);
        return sum + lowest[id]!;
      }, 0) / runs.length;
    };
    for (const s of SPECIES) {
      const { population } = stockOf(area, s);
      // 時間帯の決まった虫は、ほかの時間にはいない。オタマジャクシは、カエルになると減り、卵が産まれるとまた増える
      if (s.hours || s.id === 'tadpole') continue;
      const least = r.lowest[s.id]!;
      // 一度でも絶えたら、ほかの回がどうであっても落とす
      expect(least, s.name).toBeGreaterThanOrEqual(Math.min(1, population));
      const third = r.initial[s.id]! / 3;
      if (least < third) expect(usual(s.id), `${s.name}（3回の平均）`).toBeGreaterThanOrEqual(third);
      // 大きな魚は10分に数回しか食べないので、相手の種までは問わない。
      // 藻だけで生きられるものは、広い川や、数匹しかいない種では、一度も狩らないことがある
      const grazer = (area.id !== 'pond' || population <= 3) && s.life?.graze.until === Infinity && s.life.graze.rate > 0;
      if (population > 0 && s.hunt && !grazer) expect(r.meals[s.id] ?? 0, `${s.name}が食べた回数`).toBeGreaterThan(0);
    }
    expect(r.most).toBeLessThan(540);
    expect(r.oversize).toBeLessThanOrEqual(1);
    expect(r.deepest).toBeGreaterThan(-0.05);
    expect(r.highest).toBeLessThan(0);
    expect(r.farthest).toBeLessThan(0.5);
    // 速さは見ていない。ほかの作業と重なっても時間切れにならないよう、長めに待つ
  }, 480_000);
}
