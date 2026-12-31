import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { CONFIG } from '../config';
import { speciesOf, type SpeciesId } from '../creatures/species';
import { DAYTIME, huntingMood } from '../rules/day';
import { FOODS } from '../rules/diet';
import { POND } from '../world/areas';
import { seeded } from '../world/layout';
import { createObstacles } from '../world/obstacles';
import { floorHeight } from '../world/terrain';
import { createCreature, type Creature } from './creature';
import { Ecosystem, type Visitor } from './ecosystem';
import type { Larder } from './food';

const DT = 1 / 60;
const { width, depth } = CONFIG.world;
const { cell, stock } = CONFIG.life.pasture;
const open = createObstacles({ rocks: [], logs: [], weeds: [] });
const nobody: Visitor = { position: new Vector3(0, 18, 0), velocity: new Vector3(), size: 10, alive: false };

function setup(seed: number, stream = 0) {
  const eco = new Ecosystem(open, () => false, seeded(seed), {}, POND, (_x, _y, _z, out) => out.set(0, 0, stream));
  // 群れの行き先は、初めの配置で決まる。群れだけを残し、生き物は置き直す
  eco.populate(nobody);
  eco.creatures.length = 0;
  const put = (id: SpeciesId, size: number, x: number, z: number, max: number, school = -1) => {
    const y = id === 'shrimp' ? floorHeight(x, z) + 0.1 : 18;
    const c = createCreature(speciesOf(id), size, school, new Vector3(x, y, z), seeded(seed));
    c.energy = { health: 100, belly: max, stamina: 100, exhausted: false };
    eco.creatures.push(c);
    return c;
  };
  /** 満腹や空腹のまま seconds 秒過ごさせる */
  const run = (seconds: number, each?: () => void) => {
    const held = eco.creatures.map((c) => [c, c.energy.belly] as const);
    for (let i = 0; i < seconds * 60; i++) {
      for (const [c, max] of held) c.energy = { health: 100, belly: max, stamina: 100, exhausted: false };
      eco.step(DT, nobody);
      each?.();
    }
  };
  return { eco, put, run };
}

/** x が負の側の餌を食べ尽くす */
function stripWest(larder: Larder): void {
  for (let x = -width / 2 + cell / 2; x < 0; x += cell) {
    for (let z = -depth / 2 + cell / 2; z < depth / 2; z += cell) for (const food of FOODS) larder.graze(food, larder.cellOf(x, z), 2 * stock);
  }
}

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];

/** 西側から始めて、東側で過ごした時間の割合。strip なら、西側の餌を食べ尽くしておく */
function timeInEast(id: SpeciesId, size: number, count: number, seconds: number, strip = true): number {
  let east = 0;
  let total = 0;
  for (const seed of SEEDS) {
    const s = setup(seed);
    const group: Creature[] = [];
    for (let i = 0; i < count; i++) group.push(s.put(id, size, -12 + (i % 3), (i - count / 2) * 0.8, 60, count > 1 ? 0 : -1));
    s.run(seconds, () => {
      if (strip) stripWest(s.eco.larder);
      for (const c of group) {
        total++;
        if (c.position.x > 0) east++;
      }
    });
  }
  return east / total;
}

test('小魚の群れは、餌のある側へ移って過ごす', () => {
  // 群れの行き先しだいで割合そのものは大きくばらつくので、餌に偏りがないときと比べる
  expect(timeInEast('minnow', 8, 6, 40)).toBeGreaterThan(timeInEast('minnow', 8, 6, 40, false) + 0.05);
});

test('群れは、流れの中でも、上流へずれていかない', () => {
  let drift = 0;
  for (const seed of SEEDS) {
    const s = setup(seed, 5);
    const group = Array.from({ length: 8 }, (_, i) => s.put('whitecrucian', 24, (i % 3) * 3, (i - 4) * 3, 100, 0));
    s.run(25);
    for (const c of group) drift += c.position.z / group.length / SEEDS.length;
  }
  expect(Math.abs(drift)).toBeLessThan(20);
});

test('腹の減ったエビは、餌のある方へ歩いていく', () => {
  const travel = (hungry: boolean) => {
    let sum = 0;
    for (const seed of SEEDS) {
      const s = setup(seed);
      const shrimp = s.put('shrimp', 6, -4, 0, hungry ? 60 : 100);
      s.run(20, () => stripWest(s.eco.larder));
      sum += shrimp.position.x + 4;
    }
    return sum / SEEDS.length;
  };
  expect(travel(true)).toBeGreaterThan(3);
  expect(travel(true)).toBeGreaterThan(travel(false) + 2);
});

test('狩りをする魚は、腹が減ると獲物の多い所へ向かい、満腹なら近場をゆっくり漂う', () => {
  const roam = (max: number) => {
    const trials = 24;
    let speed = 0;
    let near = 0;
    for (let seed = 1; seed <= trials; seed++) {
      const s = setup(seed);
      const apex = s.put('apex', 45, -30, 0, max);
      // 噛みつき始める手前の空腹なので、獲物は減らない
      for (let i = 0; i < 12; i++) s.put('minnow', 8, 25 + (i % 4), (i - 6) * 1.5, 100, 0);
      s.run(25, () => {
        speed += apex.velocity.length() / (25 * 60 * trials);
      });
      if (apex.position.x > 0) near += 1 / trials;
    }
    return { speed, near };
  };
  const from = speciesOf('apex').hunt!.from + huntingMood(DAYTIME);
  const full = roam(100);
  const peckish = roam(from + 1);
  expect(full.speed).toBeLessThan(peckish.speed * 0.75);
  // 獲物の側へ移っていた割合
  expect(peckish.near).toBeGreaterThan(full.near + 0.4);
});
