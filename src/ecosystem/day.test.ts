import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { speciesOf, type SpeciesId } from '../creatures/species';
import { skyAt } from '../rules/day';
import { POND } from '../world/areas';
import { seeded } from '../world/layout';
import { createObstacles } from '../world/obstacles';
import { floorHeight } from '../world/terrain';
import { createCreature } from './creature';
import { Ecosystem, type Visitor } from './ecosystem';

const DT = 1 / 60;
const NOON = 0.5;
const DUSK = 0.788;
const NIGHT = 0;
const open = createObstacles({ rocks: [], logs: [], weeds: [] });
const nobody: Visitor = { position: new Vector3(0, 18, 0), velocity: new Vector3(), size: 10, alive: false };

/** 入り江と同じ形の水に、オイカワの群れを2つだけ置く。今の入り江にオイカワはいない */
const SCHOOLS = { ...POND, stock: { minnow: { population: 28, crowd: 44, schools: 2 } } };

function setup(time: number, seed = 6, area = POND) {
  const eco = new Ecosystem(open, () => false, seeded(seed), {}, area);
  eco.sky = skyAt(time);
  const put = (id: SpeciesId, size: number, x: number, z: number, max = 100, school = -1) => {
    const y = id === 'shrimp' ? floorHeight(x, z) + 0.1 : 18;
    const c = createCreature(speciesOf(id), size, school, new Vector3(x, y, z), seeded(seed + eco.creatures.length));
    c.yaw = 0;
    c.senseTime = 0;
    c.energy = { health: 100, belly: max, stamina: 100, exhausted: false };
    eco.creatures.push(c);
    return c;
  };
  return { eco, put };
}

test('大きな魚は、昼なら見送る腹具合でも、夕暮れには狩りをする', () => {
  const hunts = (time: number) => {
    const { eco, put } = setup(time);
    const apex = put('apex', 45, 0, 0, speciesOf('apex').hunt!.from + 4);
    put('minnow', 8, 0, 4);
    eco.step(DT, nobody);
    return apex.mode === 'chase';
  };
  expect(hunts(NOON)).toBe(false);
  expect(hunts(DUSK)).toBe(true);
  expect(hunts(NIGHT)).toBe(false);
});

test('暗いほど、獲物は近づかれるまで気づかない', () => {
  /** 小魚の正面 distance から速く近づいて、逃げるか */
  const flees = (time: number, distance: number) => {
    const { eco, put } = setup(time);
    const minnow = put('minnow', 8, 0, 0);
    eco.step(DT, { position: new Vector3(0, 18, distance), velocity: new Vector3(0, 0, -9), size: 20, alive: false });
    return minnow.mode === 'flee';
  };
  expect(flees(NOON, 7)).toBe(true);
  expect(flees(NIGHT, 7)).toBe(false);
  expect(flees(NIGHT, 4)).toBe(true);
});

test('小魚の群れは、夜になるとほどけて水面側へ上がる', () => {
  const observe = (time: number) => {
    let height = 0;
    let near = 0;
    const seeds = [1, 2, 3, 4];
    for (const seed of seeds) {
      const { eco } = setup(time, seed, SCHOOLS);
      eco.populate(nobody);
      for (let i = 0; i < 40 * 60; i++) eco.step(DT, nobody);
      const minnows = eco.creatures.filter((c) => c.species.id === 'minnow');
      expect(minnows.length).toBeGreaterThan(20);
      for (const c of minnows) {
        height += c.position.y / minnows.length / seeds.length;
        const count = minnows.filter((o) => o !== c && o.position.distanceTo(c.position) < 5).length;
        near += count / minnows.length / seeds.length;
      }
    }
    return { height, near };
  };
  const day = observe(NOON);
  const night = observe(NIGHT);
  expect(night.height).toBeGreaterThan(day.height + 2);
  expect(night.near).toBeLessThan(day.near * 0.75);
  // 速さは見ていない。ほかの作業と重なっても時間切れにならないよう、長めに待つ
}, 120_000);

test('エビは、昼より夜によく歩く', () => {
  const walking = (time: number) => {
    let moving = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const { eco, put } = setup(time, seed);
      const shrimp = put('shrimp', 6, 0, 0);
      for (let i = 0; i < 40 * 60; i++) {
        shrimp.energy = { health: 100, belly: 100, stamina: 100, exhausted: false };
        eco.step(DT, nobody);
        if (Math.hypot(shrimp.velocity.x, shrimp.velocity.z) > 0.2) moving++;
      }
    }
    return moving / (6 * 40 * 60);
  };
  expect(walking(NIGHT)).toBeGreaterThan(walking(NOON) + 0.2);
});
