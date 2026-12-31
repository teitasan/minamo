import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { shortestTurn } from '../core/angles';
import { speciesOf, type SpeciesId } from '../creatures/species';
import { seeded } from '../world/layout';
import { createObstacles } from '../world/obstacles';
import { floorHeight } from '../world/terrain';
import { createCreature } from './creature';
import { Ecosystem, type Visitor } from './ecosystem';

const DT = 1 / 60;
const open = createObstacles({ rocks: [], logs: [], weeds: [] });
const nobody: Visitor = { position: new Vector3(0, 18, 0), velocity: new Vector3(), size: 1, alive: false };

/** 真後ろへ行きたい魚を泳がせ、向きを変え終わるまでを測る */
function turnBack(id: SpeciesId, size: number) {
  const eco = new Ecosystem(open, () => false, seeded(6), {});
  const c = createCreature(speciesOf(id), size, -1, new Vector3(0, floorHeight(0, 0) + 8, 0), seeded(5));
  c.yaw = 0.3;
  c.goal.set(0, c.position.y, -40);
  c.goalTime = 60;
  c.scrapeWait = 60;
  eco.creatures.push(c);
  let [seconds, travelled, fastest] = [0, 0, 0];
  while (Math.cos(c.yaw) > -0.9 && seconds < 20) {
    eco.step(DT, nobody);
    seconds += DT;
    travelled += c.velocity.length() * DT;
    fastest = Math.max(fastest, Math.abs(shortestTurn(c.previousYaw, c.yaw)) / DT);
  }
  return { seconds, lengths: travelled / c.scale, fastest, effort: c.swimEffort };
}

test('大きな魚は、その場で回らず、尾を振って進みながら向きを変える', () => {
  const { seconds, lengths, fastest, effort } = turnBack('taimen', 80);
  expect(seconds).toBeGreaterThan(1.5);
  expect(seconds).toBeLessThan(10);
  expect(lengths).toBeGreaterThan(0.6);
  expect(fastest).toBeLessThan(2);
  expect(effort).toBeGreaterThan(0.15);
});

test('小さな魚は、すばやく向きを変える', () => {
  expect(turnBack('minnow', 8).seconds).toBeLessThan(1.5);
});

test('上下へ向かうときは、頭が先に傾き、体は後から上がる。傾かずに上下へ滑らない', () => {
  for (const [id, size] of [['taimen', 48], ['bass', 25], ['crucian', 14]] as const) {
    for (const way of [1, -1]) {
      const eco = new Ecosystem(open, () => false, seeded(6), {});
      const c = createCreature(speciesOf(id), size, -1, new Vector3(0, floorHeight(0, 0) + 12, 0), seeded(5));
      c.yaw = 0;
      c.goal.set(0, c.position.y + way * 6, 30);
      c.goalTime = c.scrapeWait = c.hungerTime = 60;
      c.velocity.set(0, 0, c.species.cruise * c.speed);
      eco.creatures.push(c);
      let steepest = 0;
      for (let i = 0; i < 120; i++) {
        eco.step(DT, nobody);
        const path = Math.atan2(c.velocity.y, Math.hypot(c.velocity.x, c.velocity.z));
        if (i > 3 && i < 20) expect(c.pitch * way, `${id} ${i}`).toBeGreaterThan(path * way);
        expect(Math.abs(path - c.pitch), id).toBeLessThan(0.25);
        steepest = Math.max(steepest, Math.abs(c.pitch));
      }
      expect(steepest, id).toBeGreaterThan(0.1);
      expect(steepest, id).toBeLessThan(0.6);
    }
  }
});
