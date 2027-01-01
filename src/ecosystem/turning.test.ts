import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { shortestTurn } from '../core/angles';
import { speciesOf, type SpeciesId } from '../creatures/species';
import { seeded } from '../world/layout';
import { createObstacles, type Obstacles } from '../world/obstacles';
import { floorHeight } from '../world/terrain';
import { createCreature, footing } from './creature';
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
  c.scrapeWait = c.breathTime = 60;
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

test('水底で暮らす魚は、頭から突っ込まず、底の手前で体を起こし、前へ滑りながら腹から着く', () => {
  for (const [id, size] of [['goby', 7], ['loach', 11], ['sleeper', 17]] as const) {
    for (const rests of [false, true]) {
      const eco = new Ecosystem(open, () => false, seeded(6), {});
      const c = createCreature(speciesOf(id), size, -1, new Vector3(0, floorHeight(0, 0) + size * 0.16, 0), seeded(5));
      c.yaw = 0;
      c.goal.set(0, c.position.y, 40);
      c.goalTime = c.scrapeWait = c.hungerTime = c.breathTime = 60;
      if (rests) c.restTime = 5;
      c.velocity.set(0, 0, c.species.cruise * c.speed);
      eco.creatures.push(c);
      let [steepest, landed] = [0, false];
      for (let i = 0; i < 15 * 60 && !landed; i++) {
        eco.step(DT, nobody);
        const above = (c.position.y - floorHeight(c.position.x, c.position.z) - footing(c)) / c.scale;
        steepest = Math.min(steepest, c.pitch);
        const ahead = c.scale / 2;
        const slope = Math.atan2(floorHeight(c.position.x + Math.sin(c.yaw) * ahead, c.position.z + Math.cos(c.yaw) * ahead) - floorHeight(c.position.x, c.position.z), ahead);
        // 坂から見た、体の傾き
        if (above < 0.3 && above > 0.08) expect(slope - c.pitch, `${id} ${rests} ${above.toFixed(2)}`).toBeLessThan(0.55);
        // 水平になってから、真下へ沈まない
        const down = Math.atan2(-c.velocity.y, Math.hypot(c.velocity.x, c.velocity.z));
        if (above < 0.3 && above > 0.08) expect(down + slope, `${id} ${rests} ${above.toFixed(2)}`).toBeLessThan(0.55);
        landed = above < 0.08; // 急な坂では、この高さでもう腹が触れている
      }
      expect(steepest, id).toBeLessThan(-0.3);
      expect(landed, `${id} ${rests}`).toBe(true);
    }
  }
});

test('留まる所へ着く魚は、手前から緩めて滑り込み、急に止まらない', () => {
  for (const [id, size] of [['amago', 15], ['char', 25], ['akame', 60]] as const) {
    const eco = new Ecosystem(open, () => false, seeded(6), {});
    const c = createCreature(speciesOf(id), size, -1, new Vector3(0, floorHeight(0, 0) + 8, 0), seeded(5));
    c.yaw = 0;
    const cruise = c.species.cruise * c.speed;
    c.goal.set(0, c.position.y, 6 * c.scale + cruise * 2);
    c.goalTime = c.scrapeWait = c.hungerTime = 60;
    c.velocity.set(0, 0, cruise);
    eco.creatures.push(c);
    const speeds: number[] = [];
    let slowest = Infinity;
    for (let i = 0; i < 40 * 60; i++) {
      eco.step(DT, nobody);
      speeds.push(c.velocity.length());
      slowest = Math.min(slowest, c.velocity.length());
      // 0.4秒のうちに、巡航の半分より多くは落とさない
      if (i >= 24) expect(speeds[i - 24]! - speeds[i]!, `${id} ${i}`).toBeLessThan(0.5 * cruise);
    }
    expect(slowest, id).toBeLessThan(0.2 * cruise);
    expect(c.position.distanceTo(c.goal), id).toBeLessThan(2 + 2 * c.scale);
  }
});

test('カメとイモリの仲間も、その場で回らず、進みながら向きを変える', () => {
  for (const [id, size] of [['newt', 10], ['slider', 22], ['giantsalamander', 60]] as const) {
    const { seconds, lengths, fastest } = turnBack(id, size);
    expect(seconds, id).toBeGreaterThan(0.8);
    expect(seconds, id).toBeLessThan(20);
    expect(lengths, id).toBeGreaterThan(0.3);
    expect(fastest, id).toBeLessThan(4);
  }
});

test('壁ぎわや隅でも、着いたと取り違えて真下へ沈まず、空いた方へ曲がりながら滑り下りる', () => {
  const [x, z, half] = [0, 0, 15];
  const room = (px: number, pz: number) => half - Math.max(Math.abs(px - x), Math.abs(pz - z));
  const walls: Obstacles = {
    ...open,
    distance: (px, py, pz) => Math.min(open.distance(px, py, pz), room(px, pz)),
    solidDistance: (px, py, pz) => Math.min(open.solidDistance(px, py, pz), room(px, pz)),
    normal(p, out) {
      if (open.distance(p.x, p.y, p.z) < room(p.x, p.z)) return open.normal(p, out);
      const [dx, dz] = [x - p.x, z - p.z];
      return Math.abs(dx) > Math.abs(dz) ? out.set(Math.sign(dx), 0, 0) : out.set(0, 0, Math.sign(dz));
    },
  };
  for (const [id, size] of [['catfish', 48], ['giantsalamander', 60], ['alligatorsnapper', 68], ['pondturtle', 20], ['newt', 11]] as const) {
    for (const corner of [false, true]) {
      const eco = new Ecosystem(walls, () => false, seeded(6), {});
      const c = createCreature(speciesOf(id), size, -1, new Vector3(x + half - 0.3, 0, corner ? z + half - 0.3 : z), seeded(5));
      c.position.y = floorHeight(c.position.x, c.position.z) + 1.5 * c.scale;
      c.yaw = corner ? Math.PI / 4 : Math.PI / 2;
      c.restTime = 5;
      c.scrapeWait = c.hungerTime = c.breathTime = 90;
      eco.creatures.push(c);
      const start = c.position.clone();
      let [dropped, seconds, leaves] = [0, 0, Infinity];
      const above = () => c.position.y - floorHeight(c.position.x, c.position.z) - footing(c);
      for (; above() > 0.05 * c.scale && seconds < 70; seconds += DT) {
        const before = c.position.clone();
        eco.step(DT, nobody);
        const down = before.y - c.position.y;
        if (c.position.distanceTo(start) > c.scale / 2) leaves = Math.min(leaves, seconds);
        // 体が水平に近いのに、進むより速く下りた高さ
        if (c.pitch > -0.3 && down > Math.hypot(c.position.x - before.x, c.position.z - before.z)) dropped += down;
      }
      expect(seconds, `${id} ${corner}`).toBeLessThan(70);
      // 隅で宙に浮いたままにならない
      expect(leaves, `${id} ${corner}`).toBeLessThan(15);
      expect(dropped / c.scale, `${id} ${corner}`).toBeLessThan(0.1);
    }
  }
});
