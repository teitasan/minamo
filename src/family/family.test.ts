import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { CONFIG } from '../config';
import { speciesOf } from '../creatures/species';
import { createCreature } from '../ecosystem/creature';
import { Game, type GameEvents } from '../game/game';
import type { SwimIntent } from '../player/swimmer';
import { FIRST, inherit, type Lineage } from '../rules/lineage';
import { areaAt } from '../world/areas';
import { createWorldLayout, seeded } from '../world/layout';
import { createObstacles } from '../world/obstacles';

const DT = 1 / 60;
const F = CONFIG.family;
const STILL: SwimIntent = { lookYaw: 0, lookPitch: 0, thrust: false, dash: false, brake: false, steer: 0 };
const world = createObstacles(createWorldLayout());
const open = createObstacles({ rocks: [], logs: [], weeds: [] });

function setup({ seed = 3, obstacles = open, lineage = FIRST as Lineage, events = {} as GameEvents } = {}) {
  const game = new Game(obstacles, () => false, seeded(seed), events, lineage);
  game.angler.wait = Infinity;
  const run = (seconds: number, each?: () => void) => {
    for (let i = 0; i < seconds * 60; i++) {
      each?.();
      game.step(DT, STILL);
    }
  };
  return { game, run };
}

test('大人になると、違う力を持つ相手がよその水域に現れ、泳ぎ回って、ときどき跳ねる', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const leaps = new Set<unknown>();
    const { game, run } = setup({ seed, obstacles: world, events: { leapt: (kin) => leaps.add(kin) } });
    run(1);
    expect(game.mates).toHaveLength(0);
    game.size = F.adultSize;
    run(DT);
    expect(game.mates).toHaveLength(F.mates);
    expect(new Set(game.mates.map((m) => m.gift)).size).toBe(F.mates);
    for (const m of game.mates) {
      const { x, z } = m.position;
      expect(Math.hypot(x - game.player.pose.position.x, z - game.player.pose.position.z)).toBeGreaterThan(F.mateDistance - 1);
      expect(areaAt(x, z).zone).toBe('midstream');
    }
    let deepest = Infinity;
    const travelled = game.mates.map((m) => ({ m, from: m.position.clone(), far: 0 }));
    run(40, () => {
      // 腹が満ちていると、近くへ来た相手と寄り添ってしまう
      game.energy = { max: 60, current: 60, exhausted: false };
      for (const t of travelled) {
        t.far = Math.max(t.far, t.m.position.distanceTo(t.from));
        deepest = Math.min(deepest, world.solidDistance(t.m.position.x, t.m.position.y, t.m.position.z));
      }
    });
    expect(leaps.size).toBe(F.mates);
    expect(deepest).toBeGreaterThan(0);
    for (const t of travelled) expect(t.far).toBeGreaterThan(8);
  }
});

test('腹が満ちた大人が寄り添い続けると、相手の力を受け継いだ次の世代に替わる', () => {
  const { game, run } = setup();
  game.size = F.adultSize + 1;
  run(DT);
  const mate = game.mates[0]!;
  mate.body.place(3, game.player.pose.position.y, 3);
  run(F.courtTime * 0.5);
  expect(game.partner).toBe(mate);
  expect(game.next).toBeNull();
  run(F.courtTime);
  expect(game.next).toMatchObject({ generation: 2 });
  expect(game.next!.traits[mate.gift!]).toBe(1);
  expect(game.next!.parentSize).toBeCloseTo(game.size);
});

test('子は、親たちが出会った水域で生まれ、その水域の生き物に囲まれて育つ', () => {
  const { game, run } = setup({ obstacles: world });
  game.size = F.adultSize + 1;
  run(DT);
  const mate = game.mates[0]!;
  const { x, y, z } = mate.position;
  game.player.place(x, y, z);
  run(F.courtTime * 1.5);
  expect(game.next!.home).toBe(areaAt(x, z).id);
  expect(areaAt(x, z).zone).toBe('midstream');
  const child = setup({ obstacles: world, lineage: game.next! }).game;
  expect(child.area.id).toBe(game.next!.home);
  expect(child.guarded).toBe(true);
  child.populate();
  expect(child.ecosystem.creatures.some((c) => c.species.id === 'sweetfish')).toBe(true);
});

test('腹が減っていると寄り添えず、そのことが知らされる', () => {
  const refusals: boolean[] = [];
  const { game, run } = setup({ events: { refused: (hungry) => refusals.push(hungry) } });
  game.size = F.adultSize + 1;
  run(DT);
  game.energy = { max: 50, current: 50, exhausted: false };
  game.mates[0]!.body.place(3, game.player.pose.position.y, 3);
  run(2);
  expect(refusals).toEqual([true]);
  expect(game.courtship).toBe(0);
});

test('力尽きると、その代で終わる。寄り添っていた相手とも子を残せない', () => {
  const { game, run } = setup();
  game.size = F.adultSize + 1;
  run(DT);
  game.mates[0]!.body.place(3, game.player.pose.position.y, 3);
  run(F.courtTime * 0.5);
  expect(game.partner).not.toBeNull();
  game.energy = { max: 0.001, current: 0, exhausted: true };
  run(F.courtTime * 2);
  expect(game.death).not.toBeNull();
  expect(game.next).toBeNull();
});

test('稚魚は、親のそばにいる間は襲われず、親が離れると襲われる', () => {
  let parted = 0;
  const { game, run } = setup({ lineage: inherit(FIRST, 'swim', 45), events: { parted: () => parted++ } });
  game.safeTime = 0;
  const at = new Vector3(0, 0, 9).add(game.player.pose.position);
  const hunter = createCreature(speciesOf('hunter'), 18, -1, at, seeded(5));
  hunter.senseTime = 0;
  const hungry = () => {
    hunter.energy = { max: 40, current: 40, exhausted: false };
    game.energy = { max: 100, current: 100, exhausted: false };
    // 落ちてきた虫に気を取られないよう、片付けておく
    for (const c of game.ecosystem.creatures) if (c !== hunter) c.alive = false;
  };
  hungry();
  game.ecosystem.creatures.push(hunter);
  run(F.guardTime - 1, hungry);
  expect(game.guarded).toBe(true);
  expect(game.bites).toBe(0);
  run(2, hungry);
  expect(parted).toBe(1);
  expect(game.guarded).toBe(false);
  // うろつくうちに背を向けていることがあるので、稚魚の方を向かせてから始める
  hunter.position.copy(at);
  hunter.yaw = Math.PI;
  hunter.hungerTime = 0;
  run(25, hungry);
  expect(game.bites).toBeGreaterThan(0);
});

test('受け継いだ力は、泳ぐ速さ、食べられる相手、腹の減り方に効く', () => {
  const plain = setup();
  let line = FIRST;
  for (const gift of ['swim', 'jaw', 'belly'] as const) line = inherit(line, gift, 45);
  const gifted = setup({ lineage: { ...line, parentSize: null } });
  expect(gifted.game.player.cruiseSpeed).toBeGreaterThan(plain.game.player.cruiseSpeed * 1.05);
  expect(gifted.game.jaw).toBeGreaterThan(plain.game.jaw * 1.05);
  plain.run(30);
  gifted.run(30);
  expect(gifted.game.energy.max).toBeGreaterThan(plain.game.energy.max + 1);
});
