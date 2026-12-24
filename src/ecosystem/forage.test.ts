import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { CONFIG } from '../config';
import { speciesOf, type SpeciesId } from '../creatures/species';
import { DAYTIME, huntingMood } from '../rules/day';
import { seeded } from '../world/layout';
import { createObstacles } from '../world/obstacles';
import { floorHeight } from '../world/terrain';
import { createCreature, type Creature } from './creature';
import { Ecosystem, type Visitor } from './ecosystem';
import type { Pasture } from './food';

const DT = 1 / 60;
const { width, depth } = CONFIG.world;
const { cell, stock } = CONFIG.life.pasture;
const open = createObstacles({ rocks: [], logs: [], weeds: [] });
const nobody: Visitor = { position: new Vector3(0, 18, 0), velocity: new Vector3(), size: 10, alive: false };

function setup(seed: number) {
  const eco = new Ecosystem(open, () => false, seeded(seed));
  const put = (id: SpeciesId, size: number, x: number, z: number, max: number, school = -1) => {
    const y = id === 'shrimp' ? floorHeight(x, z) + 0.1 : 18;
    const c = createCreature(speciesOf(id), size, school, new Vector3(x, y, z), seeded(seed));
    c.energy = { max, current: max, exhausted: false };
    eco.creatures.push(c);
    return c;
  };
  /** 満腹や空腹のまま seconds 秒過ごさせる */
  const run = (seconds: number, each?: () => void) => {
    const held = eco.creatures.map((c) => [c, c.energy.max] as const);
    for (let i = 0; i < seconds * 60; i++) {
      for (const [c, max] of held) c.energy = { max, current: max, exhausted: false };
      eco.step(DT, nobody);
      each?.();
    }
  };
  return { eco, put, run };
}

/** x が負の側の餌を食べ尽くす */
function stripWest(pasture: Pasture): void {
  for (let x = -width / 2 + cell / 2; x < 0; x += cell) {
    for (let z = -depth / 2 + cell / 2; z < depth / 2; z += cell) pasture.graze(x, z, stock);
  }
}

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];

/** 餌のない西側から始めて、東側で過ごした時間の割合 */
function timeInEast(id: SpeciesId, size: number, count: number, seconds: number, pasture: 'plankton' | 'algae'): number {
  let east = 0;
  let total = 0;
  for (const seed of SEEDS) {
    const s = setup(seed);
    const group: Creature[] = [];
    for (let i = 0; i < count; i++) group.push(s.put(id, size, -12 + (i % 3), (i - count / 2) * 0.8, 60, count > 1 ? 0 : -1));
    s.run(seconds, () => {
      stripWest(s.eco[pasture]);
      for (const c of group) {
        total++;
        if (c.position.x > 0) east++;
      }
    });
  }
  return east / total;
}

test('小魚の群れは、餌のある側へ移って過ごす', () => {
  expect(timeInEast('minnow', 8, 6, 40, 'plankton')).toBeGreaterThan(0.65);
});

test('腹の減ったエビは、藻のある方へ歩いていく', () => {
  const travel = (hungry: boolean) => {
    let sum = 0;
    for (const seed of SEEDS) {
      const s = setup(seed);
      const shrimp = s.put('shrimp', 6, -4, 0, hungry ? 60 : 100);
      s.run(20, () => stripWest(s.eco.algae));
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
}, 30_000);
