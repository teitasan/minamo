import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { Swimmer } from '../player/swimmer';
import { areaAt, BROOKLET, ESTUARY, FARM, MARSH } from './areas';
import { createCover } from './cover';
import { createCurrent } from './current';
import { heldBySand, SEA_LEVEL, seaInshore } from './estuary/sea';
import { SLUICES } from './farm/shape';
import { createWorldLayout } from './layout';
import { HOLE } from './marsh/shape';
import { createObstacles } from './obstacles';
import { BROOK, CANAL, DRAIN } from './river/branches';
import { headingAt, levelAt, MAIN, pointAt } from './river/course';
import { LENGTH } from './river/plan';
import { floorHeight, waterAt } from './terrain';

const DT = 1 / 60;
const layout = createWorldLayout();
const obstacles = createObstacles(layout);
const current = createCurrent(obstacles, createCover(layout));
type Point = readonly [x: number, z: number];

/** 点を順にたどって泳ぐ。底と水面の間を保つ。着いた点の数を返す */
function follow(size: number, route: readonly Point[], dash = false, patience = 12): number {
  const fish = new Swimmer(obstacles);
  fish.current = current;
  fish.scale = size / 10;
  const [[x0, z0], [x1, z1]] = [route[0]!, route[1]!];
  fish.place(x0, (floorHeight(x0, z0) + waterAt(x0, z0)) / 2, z0, Math.atan2(x1 - x0, z1 - z0));
  for (let next = 1; next < route.length; next++) {
    const [tx, tz] = route[next]!;
    let i = 0;
    for (; i < 60 * patience; i++) {
      const { x, y, z } = fish.pose.position;
      const far = Math.hypot(tx - x, tz - z);
      if (far < 3) break;
      const ahead = Math.min(1, 5 / far);
      const [ax, az] = [x + (tx - x) * ahead, z + (tz - z) * ahead];
      const middle = (floorHeight(ax, az) * 0.55 + waterAt(ax, az) * 0.45);
      fish.step(DT, { lookYaw: Math.atan2(tx - x, tz - z), lookPitch: Math.atan2(middle - y, 5), thrust: true, dash, brake: false, steer: 0 });
    }
    if (i === 60 * patience) return next - 1;
  }
  return route.length - 1;
}
const line = (course: typeof MAIN, from: number, to: number, step = 8): Point[] =>
  Array.from({ length: Math.floor(Math.abs(to - from) / step) + 1 }, (_, i) => course.pointAt(from + Math.sign(to - from) * i * step));

test('小川は、小さな魚なら湧き水までさかのぼれるが、大人の魚は、口の石の並びを泳いで抜けられない', () => {
  const up = line(BROOK, 318, 14);
  expect(follow(10, up)).toBe(up.length - 1);
  expect(follow(20, up)).toBe(up.length - 1);
  expect(follow(40, up)).toBeLessThan(10);
}, 30_000);

test('池から用水路、田んぼ、排水路、沼を通って、大人の魚でも下流へ抜けられる', () => {
  const [, , , toField] = SLUICES;
  const canal = [...line(CANAL, 4, 228), [-92, 264], toField![0], toField![1], [-96, 296], [-98, 320], [-101, 345]] as Point[];
  const out: Point[] = [...line(DRAIN, 2, 192), [4, 580], [30, 622], [74, 640], [118, 612], pointAt(4040, -30)];
  const route = [...canal, ...out];
  expect(follow(40, route), `${route.map((p) => p.map(Math.round))}`).toBe(route.length - 1);
}, 30_000);

test('四枚の田は、どれも水口で用水路か隣の田とつながる', () => {
  for (const [a, b] of SLUICES) {
    expect(follow(30, [a, b])).toBe(1);
    expect(follow(30, [b, a])).toBe(1);
  }
});

test('細い流れの水面は、下流へ行くほど低く、注ぐ先と同じ高さになる', () => {
  for (const course of [BROOK, CANAL, DRAIN]) {
    for (let s = 0; s < course.plan.length; s += 2) {
      expect(course.levelAt(s + 2), `s=${s}`).toBeLessThanOrEqual(course.levelAt(s) + 1e-4);
      const [x, z] = course.pointAt(s);
      if (s > 6) expect(waterAt(x, z) - floorHeight(x, z), `s=${s}`).toBeGreaterThan(0.6);
    }
  }
  expect(BROOK.levelAt(BROOK.plan.length)).toBeCloseTo(levelAt(3514), 1);
  expect(DRAIN.levelAt(DRAIN.plan.length)).toBeCloseTo(levelAt(4050), 1);
});

test('河口の先は砂州で閉じ、海へは出られない', () => {
  for (const n of [-60, -30, 0, 30, 55]) {
    let highest = -Infinity;
    for (let s = LENGTH - 60; s < LENGTH; s += 2) highest = Math.max(highest, floorHeight(...pointAt(s, n)) - levelAt(s));
    const past = pointAt(LENGTH, n);
    const way = headingAt(LENGTH);
    const at = { x: past[0] + Math.sin(way) * 40, z: past[1] + Math.cos(way) * 40 };
    expect(floorHeight(at.x, at.z), `n=${n}`).toBeGreaterThan(waterAt(at.x, at.z));
    heldBySand(at);
    expect(seaInshore(at.x, at.z)).toBeLessThan(-40);
  }
  const fish = new Swimmer(obstacles);
  fish.scale = 4;
  const [x, z] = pointAt(LENGTH - 90, 10);
  fish.place(x, (floorHeight(x, z) + waterAt(x, z)) / 2, z, headingAt(LENGTH));
  for (let i = 0; i < 60 * 40; i++) fish.step(DT, { lookYaw: headingAt(LENGTH), lookPitch: 0.5, thrust: true, dash: true, brake: false, steer: 0 });
  const { position } = fish.pose;
  expect(seaInshore(position.x, position.z)).toBeLessThan(-40);
  expect(SEA_LEVEL).toBeLessThan(levelAt(LENGTH));
});

test('小川、田んぼ、沼、河口に、それぞれの水域が見つかる。生き物は、境目を越えて奥へは入らない', () => {
  const spots: readonly (readonly [Point, typeof MARSH])[] = [
    [BROOK.pointAt(120), BROOKLET], [CANAL.pointAt(160), FARM], [[-10, 200], FARM], [DRAIN.pointAt(90), FARM], [[HOLE.x, HOLE.z], MARSH], [[110, 600], MARSH],
    [pointAt(6100), ESTUARY[0]!], [pointAt(6500, 20), ESTUARY[1]!],
  ];
  for (const [[x, z], area] of spots) {
    expect(areaAt(x, z).id, `${x.toFixed(0)}, ${z.toFixed(0)}`).toBe(area.id);
    expect(area.holds(x, z), area.name).toBe(true);
    const inside = new Vector3(x, 0, z);
    area.fence(inside);
    expect(Math.hypot(inside.x - x, inside.z - z), area.name).toBeLessThan(0.01);
    const [px, pz] = area.place(...area.share(x, z));
    expect(Math.hypot(px - x, pz - z), area.name).toBeLessThan(1);
  }
  // 川から沼へ、沼から川へは、岸の線のすぐ先までしか行かない
  const river = areaAt(...pointAt(4050));
  const deepIn = new Vector3(HOLE.x + 40, 0, HOLE.z);
  river.fence(deepIn);
  expect(MARSH.holds(deepIn.x, deepIn.z) ? Math.abs(MAIN.near(deepIn.x, deepIn.z)[1]) - MAIN.halfAt(4050) : 0).toBeLessThan(14);
});
