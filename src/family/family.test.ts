import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { CONFIG } from '../config';
import { speciesOf } from '../creatures/species';
import { createCreature } from '../ecosystem/creature';
import { Game, type GameEvents } from '../game/game';
import type { SwimIntent } from '../player/swimmer';
import { born, FIRST, inherit, type Lineage } from '../rules/lineage';
import { fullVitals } from '../rules/vitals';
import { describe, featOf } from './words';
import { areaAt } from '../world/areas';
import { createWorldLayout, seeded } from '../world/layout';
import { createObstacles } from '../world/obstacles';
import { floorOf, levelAt, pointAt } from '../world/river/course';
import { GREAT_FALL } from '../world/river/map';

const DT = 1 / 60;
const F = CONFIG.family;
const STILL: SwimIntent = { lookYaw: 0, lookPitch: 0, thrust: false, dash: false, brake: false, steer: 0 };
const world = createObstacles(createWorldLayout());
const open = createObstacles({ rocks: [], logs: [], weeds: [] });

function setup({ seed = 3, obstacles = open, lineage = FIRST as Lineage, events = {} as GameEvents } = {}) {
  const game = new Game(obstacles, () => false, seeded(seed), events, lineage);
  for (const angler of game.anglers) angler.wait = Infinity;
  const run = (seconds: number, each?: () => void) => {
    for (let i = 0; i < seconds * 60; i++) {
      each?.();
      game.step(DT, STILL);
    }
  };
  return { game, run };
}

test('大人になると、相手がよその水域に現れ、泳ぎ回って、ときどき跳ねる', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const leaps = new Set<unknown>();
    const { game, run } = setup({ seed, obstacles: world, events: { leapt: (kin) => leaps.add(kin) } });
    run(1);
    expect(game.mates).toHaveLength(0);
    game.size = F.adultSize;
    run(DT);
    expect(game.mates).toHaveLength(F.mates);
    for (const m of game.mates) {
      const { x, z } = m.position;
      expect(Math.hypot(x - game.player.pose.position.x, z - game.player.pose.position.z)).toBeGreaterThan(F.mateDistance - 1);
      expect(areaAt(x, z).zone).toBe('basin');
    }
    let deepest = Infinity;
    const travelled = game.mates.map((m) => ({ m, from: m.position.clone(), far: 0 }));
    run(40, () => {
      // 腹が満ちていると、近くへ来た相手と寄り添ってしまう
      game.vitals = { ...fullVitals(), belly: 60 };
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

test('腹が満ちた大人が寄り添い続けると、食べて身についた力を受け継いだ次の世代に替わる', () => {
  const { game, run } = setup();
  game.size = F.adultSize + 1;
  game.physique = { traits: { ...FIRST.traits, guard: 40 }, diet: { crayfish: 40 }, eaten: 0 };
  run(DT);
  const mate = game.mates[0]!;
  mate.body.place(3, game.player.pose.position.y, 3);
  run(F.courtTime * 0.5);
  expect(game.partner).toBe(mate);
  expect(game.next).toBeNull();
  run(F.courtTime);
  expect(game.next).toMatchObject({ generation: 2 });
  expect(game.next!.traits.guard).toBeCloseTo(40 * CONFIG.heritage.passed);
  expect(describe(game.next!)).toBe('2代目　アメリカザリガニ食いの一族');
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
  expect(areaAt(x, z).zone).toBe('basin');
  const child = setup({ obstacles: world, lineage: game.next! }).game;
  expect(child.area.id).toBe(game.next!.home);
  expect(child.guarded).toBe(true);
  child.populate();
  expect(child.ecosystem.creatures.some((c) => c.species.id === 'redfin')).toBe(true);
});

test('腹が減っていると寄り添えず、そのことが知らされる', () => {
  const refusals: boolean[] = [];
  const { game, run } = setup({ events: { refused: (hungry) => refusals.push(hungry) } });
  game.size = F.adultSize + 1;
  run(DT);
  game.vitals = { ...fullVitals(), belly: 50 };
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
  game.vitals = { health: 0.001, belly: 0, stamina: 0, exhausted: true };
  run(F.courtTime * 2);
  expect(game.death).not.toBeNull();
  expect(game.next).toBeNull();
});

test('稚魚は、親のそばにいる間は襲われず、親が離れると襲われる', () => {
  let parted = 0;
  const { game, run } = setup({ lineage: inherit(FIRST, born(FIRST), 45), events: { parted: () => parted++ } });
  game.safeTime = 0;
  const at = new Vector3(0, 0, 9).add(game.player.pose.position);
  const hunter = createCreature(speciesOf('apex'), 40, -1, at, seeded(5));
  hunter.senseTime = 0;
  const hungry = () => {
    hunter.energy = { health: 100, belly: 40, stamina: 100, exhausted: false };
    game.vitals = fullVitals();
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

test('受け継いだ力は、泳ぐ速さ、跳ぶ高さ、食べられる相手、傷の深さ、腹の減り方に効く', () => {
  const wounded = (lineage: Lineage) => {
    const { game, run } = setup({ lineage });
    run(30);
    const { belly } = game.vitals;
    game.safeTime = 0;
    const hunter = createCreature(speciesOf('hunter'), game.size * 2, -1, new Vector3(0, 0, 5).add(game.player.pose.position), seeded(5));
    hunter.senseTime = 0;
    hunter.energy = { health: 100, belly: 60, stamina: 100, exhausted: false };
    game.ecosystem.creatures.push(hunter);
    for (let i = 0; i < 20 && !game.bites; i++) run(0.2);
    expect(game.bites).toBe(1);
    return { game, belly, wound: 100 - game.vitals.health };
  };
  const plain = wounded(FIRST);
  const gifted = wounded({ ...FIRST, traits: { bite: 100, guard: 100, swim: 100, store: 100, leap: 100 } });
  expect(gifted.game.player.cruiseSpeed).toBeGreaterThan(plain.game.player.cruiseSpeed * 1.15);
  expect(gifted.game.player.spring).toBeCloseTo(1 + CONFIG.heritage.effects.leap);
  expect(gifted.game.jaw).toBeGreaterThan(plain.game.jaw * 1.2);
  expect(gifted.belly).toBeGreaterThan(plain.belly + 3);
  expect(gifted.wound).toBeLessThan(plain.wound * 0.75);
});

test('大滝を初めて越えた代が、一族に残る。二度目は知らせない', () => {
  const crossed: number[] = [];
  const { game, run } = setup({ obstacles: world, lineage: { ...FIRST, generation: 4 }, events: { crossed: (generation) => crossed.push(generation) } });
  const go = (s: number) => {
    const [x, z] = pointAt(s);
    game.player.place(x, (levelAt(s) + floorOf(s, 0)) / 2, z);
    run(DT);
  };
  go(GREAT_FALL.to + 25);
  expect(game.crossed).toBeNull();
  go(GREAT_FALL.from - 30);
  go(GREAT_FALL.to + 25);
  go(GREAT_FALL.from - 30);
  expect(crossed).toEqual([4]);
  expect(featOf(game.crossed)).toBe('4代目が大滝を越えた');
});
