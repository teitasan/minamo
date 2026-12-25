import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { CONFIG } from '../config';
import { Swimmer } from '../player/swimmer';
import { AREAS, MIDSTREAM, POND } from './areas';
import { createCover } from './cover';
import { createCurrent } from './current';
import { createWorldLayout } from './layout';
import { createObstacles } from './obstacles';
import { channelCenter, floorHeight, riffle, riverCenter } from './terrain';

const DT = 1 / 60;
const { waterLevel } = CONFIG.world;
const { from, to } = CONFIG.channel;
const layout = createWorldLayout();
const obstacles = createObstacles(layout);
const current = createCurrent(obstacles, createCover(layout));
const flowAt = (x: number, y: number, z: number) => current(x, y, z, new Vector3());
/** 一番浅い瀬の z */
const RIFFLE = CONFIG.river.reach / 2;

test('池から川まで、大きな魚でも通れる水路でつながっている', () => {
  for (let x = from; x <= to; x += 0.5) {
    const z = channelCenter(x);
    expect(floorHeight(x, z), `x=${x}`).toBeLessThan(waterLevel - 8);
    expect(obstacles.distance(x, waterLevel - 6, z), `x=${x}`).toBeGreaterThan(1.3);
  }
});

test('水のある所では、水底に段差がない', () => {
  for (let z = -156; z < 156; z += 3.1) {
    for (let x = -58; x < 190; x += 0.5) {
      const [a, b] = [floorHeight(x, z), floorHeight(x + 0.5, z)];
      if (Math.min(a, b) < waterLevel) expect(Math.abs(a - b), `x=${x} z=${z}`).toBeLessThan(2);
    }
  }
});

test('生まれた子が泳ぎ始める場所は、岩から離れた水中にある', () => {
  for (const { start, name } of AREAS) expect(obstacles.distance(...start), name).toBeGreaterThan(3);
});

test('池の水は、流れ込みから出口へ緩く抜ける。筋から外れた深みと入り江は、よどんで動かない', () => {
  for (const [x, z] of [[0, 0], [-10, 25], [30, -40], [-20, 45]] as const) expect(flowAt(x, 26, z).length()).toBe(0);
  const inflow = flowAt(-46, 29, -22.5);
  expect(inflow.x).toBeGreaterThan(1);
  for (const [x, z] of [[-20, -13], [2, -15], [20, -10], [38, -2]] as const) {
    const { x: along } = flowAt(x, 26, z);
    expect(along, `x=${x}`).toBeGreaterThan(0.2);
    // 泳ぎの邪魔にはならない
    expect(along, `x=${x}`).toBeLessThan(1.2);
  }
});

test('川は下流へ流れる。瀬は淵より速く、岸ぎわ、水底、岩のそばは緩い', () => {
  for (let z = -100; z <= 100; z += 10) expect(flowAt(riverCenter(z), 28, z).z).toBeGreaterThan(0);
  expect(riffle(RIFFLE)).toBeCloseTo(1);
  const middle = flowAt(riverCenter(RIFFLE), 28, RIFFLE).length();
  expect(middle).toBeGreaterThan(flowAt(riverCenter(0), 28, 0).length() * 3);
  expect(flowAt(riverCenter(RIFFLE) + 15, 28, RIFFLE).length()).toBeLessThan(middle * 0.9);
  expect(flowAt(riverCenter(RIFFLE), floorHeight(riverCenter(RIFFLE), RIFFLE) + 0.5, RIFFLE).length()).toBeLessThan(middle * 0.5);
  const rock = createObstacles({ rocks: [{ center: [riverCenter(RIFFLE), 27, RIFFLE], radii: [2, 2, 2], yaw: 0 }], logs: [], weeds: [] });
  expect(createCurrent(rock, () => false)(riverCenter(RIFFLE), 27, RIFFLE + 2.5, new Vector3()).length()).toBeLessThan(middle * 0.5);
});

/** 瀬の真ん中で、上流へ向かって泳いだときに、1秒の助走の後の1秒で進む距離 */
function climb(size: number, { dash = false, thrust = true, lift = 6 } = {}): number {
  const open = createObstacles({ rocks: [], logs: [], weeds: [] });
  const s = new Swimmer(open);
  s.current = createCurrent(open, () => false);
  s.scale = size / 10;
  const x = riverCenter(RIFFLE);
  s.place(x, floorHeight(x, RIFFLE) + lift, RIFFLE, Math.PI);
  const swim = () => {
    for (let i = 0; i < 60; i++) s.step(DT, { lookYaw: Math.PI, lookPitch: 0, thrust, dash, brake: false, steer: 0 });
    return s.pose.position.z;
  };
  return swim() - swim();
}

test('瀬では、何もしないと流される。小さいうちは、ダッシュするか水底を伝わないとさかのぼれない', () => {
  expect(climb(10, { thrust: false })).toBeLessThan(-6);
  expect(climb(10)).toBeLessThan(0);
  expect(climb(10, { dash: true })).toBeGreaterThan(3);
  expect(climb(10, { lift: 0.6 })).toBeGreaterThan(1.5);
  expect(climb(40)).toBeGreaterThan(1.5);
});

test('流れの中で跳んでも、運ばれていた勢いは急に消えない', () => {
  const s = new Swimmer(obstacles);
  s.current = current;
  const x = riverCenter(RIFFLE);
  s.place(x, waterLevel - 2, RIFFLE);
  const wish = { lookYaw: Math.PI / 2, lookPitch: 1.2, thrust: true, dash: true, brake: false, steer: 0 };
  let before = 0;
  for (let i = 0; i < 240 && !s.airborne; i++) {
    before = s.carried.length();
    s.step(DT, wish);
  }
  expect(s.airborne).toBe(true);
  expect(before).toBeGreaterThan(3);
  s.step(DT, wish);
  expect(s.carried.length()).toBeCloseTo(before, 0);
});

test('水路の途中は、池と中流のどちらの生き物にも狙われない', () => {
  expect(POND.holds(30)).toBe(true);
  expect(MIDSTREAM.holds(130)).toBe(true);
  for (const { holds } of AREAS) expect(holds(75)).toBe(false);
});
