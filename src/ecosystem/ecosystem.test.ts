import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { speciesOf } from '../creatures/species';
import { createCover } from '../world/cover';
import { createLayout, seeded } from '../world/layout';
import { createObstacles } from '../world/obstacles';
import { floorHeight } from '../world/terrain';
import { createCreature } from './creature';
import { Ecosystem, type Visitor } from './ecosystem';

const DT = 1 / 60;
const layout = createLayout(7);
const obstacles = createObstacles(layout);

/** 小魚を1匹だけ置き、近づくプレイヤーに気づくかを見る。小魚は +Z を向く */
function approach(size: number, speed: number, distance: number, covered = false): boolean {
  const eco = new Ecosystem(createObstacles({ rocks: [], logs: [], weeds: [] }), () => covered, seeded(3));
  const minnow = createCreature(speciesOf('minnow'), 8, -1, new Vector3(0, 18, 0), seeded(3));
  minnow.yaw = 0;
  minnow.senseTime = 0;
  eco.creatures.push(minnow);
  const visitor = { position: new Vector3(0, 18, distance), velocity: new Vector3(0, 0, -speed), size, alive: false };
  eco.step(DT, visitor);
  return minnow.mode === 'flee';
}

test('大きな相手が速く近づくと逃げ、ゆっくりなら近くまで許す', () => {
  expect(approach(20, 9, 6)).toBe(true);
  expect(approach(20, 1, 6)).toBe(false);
  expect(approach(20, 1, 2)).toBe(true);
});

test('食べられない大きさの相手からは逃げない', () => {
  expect(approach(8, 9, 3)).toBe(false);
});

test('真後ろの相手と、水草に隠れた相手には気づきにくい', () => {
  expect(approach(20, 9, -6)).toBe(false);
  expect(approach(20, 9, 6, true)).toBe(false);
});

/** エビのそばにいるエビの数の、一番多い所 */
const thickest = (at: readonly { x: number; z: number }[]) => Math.max(...at.map((a) => at.filter((b) => Math.hypot(a.x - b.x, a.z - b.z) < 12).length));

test('水底を追い回されても、エビは一か所に集まらない', () => {
  /** 90秒追い回し、10秒ごとに見た中で、一番集まっていた数 */
  const chase = (seed: number) => {
    const visitor = { position: new Vector3(0, 6, 0), velocity: new Vector3(9, 0, 0), size: 14, alive: false };
    const eco = new Ecosystem(obstacles, createCover(layout), seeded(seed));
    eco.populate(visitor);
    let crowd = 0;
    for (let i = 1; i <= 90 * 60; i++) {
      const t = i * DT;
      const r = 12 + 22 * Math.abs(Math.sin(t * 0.05));
      const x = Math.cos(t * 0.12) * r;
      const z = Math.sin(t * 0.12) * r;
      visitor.position.set(x, floorHeight(x, z) + 1.5, z);
      eco.step(DT, visitor);
      if (i % 600 === 0) crowd = Math.max(crowd, thickest(eco.creatures.filter((c) => c.species.id === 'shrimp').map((c) => c.position)));
    }
    return { crowd, count: eco.count('shrimp') };
  };
  const mean = (values: number[]) => values.reduce((a, b) => a + b) / values.length;
  const chased = [1, 2, 3].map(chase);
  // 同じ数をでたらめに散らばらせ、同じように9回見たときの、一番集まっている数。偶然の偏りだけでも、平均の2倍を超える
  const room: { x: number; z: number }[] = [];
  for (let x = -60; x < 60; x++) for (let z = -60; z < 60; z++) if (floorHeight(x, z) < speciesOf('shrimp').height[1]) room.push({ x, z });
  const random = seeded(1);
  const count = Math.round(mean(chased.map((c) => c.count)));
  const scatter = () => thickest(Array.from({ length: count }, () => room[Math.floor(random() * room.length)]!));
  const scattered = mean(Array.from({ length: 100 }, () => Math.max(...Array.from({ length: 9 }, scatter))));
  // 一回ごとの揺れが大きいので、乱数を変えた3回の平均で比べる
  expect(mean(chased.map((c) => c.crowd))).toBeLessThan(scattered * 1.25);
}, 120_000);

test('誰も来なければ、エビは斜面を滑り落ちず、暮らす場所に留まる', () => {
  const visitor: Visitor = { position: new Vector3(0, 18, 0), velocity: new Vector3(), size: 1, alive: false };
  const eco = new Ecosystem(obstacles, createCover(layout), seeded(2));
  const shrimp = createCreature(speciesOf('shrimp'), 6, -1, new Vector3(), seeded(2));
  // 斜面に置き、歩かせない
  let steep = 0;
  for (let x = -40; x <= 40; x += 2) {
    const slope = Math.abs(floorHeight(x + 1, 6) - floorHeight(x - 1, 6)) / 2;
    if (slope > steep && floorHeight(x, 6) < 7 && obstacles.solidDistance(x, floorHeight(x, 6), 6) > 2) {
      steep = slope;
      shrimp.position.set(x, floorHeight(x, 6), 6);
    }
  }
  shrimp.goalTime = Infinity;
  shrimp.goal.set(0, 0, 0);
  const start = shrimp.position.clone();
  eco.creatures.push(shrimp);
  for (let i = 0; i < 1200; i++) eco.step(DT, visitor);
  expect(steep).toBeGreaterThan(0.1);
  expect(shrimp.position.distanceTo(start)).toBeLessThan(0.3);
});

test('驚いたエビは砂に潜り、しばらくすると出てくる', () => {
  const eco = new Ecosystem(createObstacles({ rocks: [], logs: [], weeds: [] }), () => false, seeded(4));
  const shrimp = createCreature(speciesOf('shrimp'), 6, -1, new Vector3(0, floorHeight(0, 0), 0), seeded(4));
  shrimp.senseTime = 0;
  shrimp.yaw = 0;
  eco.creatures.push(shrimp);
  const visitor = { position: shrimp.position.clone().add(new Vector3(0, 0.5, 3)), velocity: new Vector3(0, 0, -9), size: 20, alive: false };
  eco.step(DT, visitor);
  expect(shrimp.mode).toBe('flee');
  visitor.position.set(0, 25, 0);
  let buriedAt = 0;
  for (let i = 0; i < 20 * 60; i++) {
    eco.step(DT, visitor);
    if (shrimp.buryTime > 0) buriedAt ||= i;
  }
  expect(buriedAt).toBeGreaterThan(0);
  expect(buriedAt).toBeLessThan(4 * 60);
  expect(shrimp.buryTime).toBeLessThanOrEqual(0);
});
