import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { shortestTurn } from '../core/angles';
import { speciesOf } from '../creatures/species';
import { DAYTIME } from '../rules/day';
import { AREAS } from '../world/areas';
import { seeded } from '../world/layout';
import { createObstacles } from '../world/obstacles';
import { createCreature } from './creature';
import { Ecosystem, type Visitor } from './ecosystem';

const DT = 1 / 60;
const lake = AREAS.find((a) => a.id === 'lake')!;

test('群れの行き先が変わると、先頭から後ろへ順に曲がり、群れはばらけない', () => {
  const [x, , z] = lake.start;
  const random = seeded(4);
  const eco = new Ecosystem(createObstacles({ rocks: [], logs: [], weeds: [] }), () => false, seeded(1), {}, lake);
  const nobody: Visitor = { position: new Vector3(x, 20, z + 900), velocity: new Vector3(), size: 10, alive: false };
  eco.sky = DAYTIME;
  eco.populate(nobody);
  // 行き先を決め打ちし、まっすぐ泳がせてから、横へ曲がらせる
  const fish = Array.from({ length: 12 }, () => createCreature(speciesOf('minnow'), 10, 0, new Vector3(x + random() * 5, 20 + random() * 2, z - 25 - random() * 8), random));
  for (const c of fish) c.yaw = 0;
  const { schoolOf, passTurn } = eco as unknown as { schoolOf(c: unknown): { goal: Vector3; time: number }; passTurn(members: unknown): void };
  const school = schoolOf.call(eco, fish[0]);
  const swim = (goal: Vector3, seconds: number, seen = () => {}) => {
    for (let i = 0; i < seconds * 60; i++) {
      eco.creatures.splice(0, Infinity, ...fish);
      school.goal.copy(goal);
      school.time = 99;
      eco.step(DT, nobody);
      seen();
    }
  };
  swim(new Vector3(x, 20, z + 60), 6);

  const from = fish.map((c) => ({ c, z: c.position.z, yaw: c.yaw, at: Infinity }));
  passTurn.call(eco, fish);
  let time = 0;
  swim(new Vector3(x + 60, 20, z), 4, () => {
    time += DT;
    for (const f of from) if (f.at === Infinity && Math.abs(shortestTurn(f.yaw, f.c.yaw)) > 0.35) f.at = time;
  });
  from.sort((a, b) => b.z - a.z);
  const mean = (list: typeof from) => list.reduce((sum, f) => sum + f.at, 0) / list.length;
  const lag = mean(from.slice(-3)) - mean(from.slice(0, 3));
  expect(lag).toBeGreaterThan(0.2);
  expect(lag).toBeLessThan(1);
  const middle = fish.reduce((sum, c) => sum.addScaledVector(c.position, 1 / fish.length), new Vector3());
  for (const c of fish) expect(c.position.distanceTo(middle)).toBeLessThan(8);
});
