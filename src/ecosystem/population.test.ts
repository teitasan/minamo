import { expect, test } from 'vitest';
import { Vector3 } from 'three';
import { AREAS, LAKE } from '../world/areas';
import { Game } from '../game/game';
import { createWorldLayout, seeded } from '../world/layout';
import { createObstacles } from '../world/obstacles';
import { createCover } from '../world/cover';
import { Population } from './population';

test('全区間で個体数が保存され、区間間の移入と移出が釣り合う', () => {
  const world = new Population(1);
  expect(Object.keys(world.areas)).toEqual(AREAS.map((a) => a.id));
  expect(world.all.length).toBe(509);
  expect(world.step(4.99)).toBe(false);
  expect(world.step(0.01)).toBe(true);
  world.step(175);
  for (const g of world.all) {
    expect(g.count).toBe(g.initial + g.births + g.in - g.out - g.starved - g.otherDeaths - g.eaten);
    expect(g.stages.every((u) => u.count >= 0 && Number.isInteger(u.count))).toBe(true);
  }
  expect(world.all.reduce((n, g) => n + g.in - g.out, 0)).toBe(0);
  expect(world.all.some((g) => g.in > 0)).toBe(true);
  expect(world.all.some((g) => g.eaten > 0)).toBe(true);
  expect(world.all.some((g) => g.births > 0)).toBe(true);
});

test('実体化・捕食・移動・世代交代で1匹が重複して増減しない', () => {
  const layout = createWorldLayout(),
    obs = createObstacles(layout),
    cover = createCover(layout);
  const game = new Game(obs, cover, seeded(1));
  game.populate();
  const world = game.population!;
  const g = world.areas.pond!.groups.shrimp!;
  const sum = () => g.stages.reduce((n, u) => n + u.count, 0);
  expect(g.count).toBe(g.initial);
  expect(g.visible).toBeGreaterThan(0);
  expect(sum() + g.visible).toBe(g.initial);
  const prey = game.ecosystem.creatures.find((c) => c.species.id === 'shrimp')!;
  game.size = 65;
  game['snap'](prey);
  expect(game.catches).toBe(1);
  game.step(1 / 60, { lookYaw: 0, lookPitch: 0, thrust: false, dash: false, brake: false, steer: 0 });
  expect(g.count).toBe(g.initial - 1);
  game.travel(new Vector3(...LAKE.start), 0);
  expect(g.visible).toBe(0);
  expect(sum()).toBe(g.initial - 1);
  const next = game.passPopulation()!;
  expect(next).toBe(world);
  expect(next.all.every((g) => g.visible === 0 && g.count === g.stages.reduce((n, u) => n + u.count, 0))).toBe(true);
});

test('入り江の中央で待っても、遠くの適地にザリガニが戻れる', () => {
  const layout = createWorldLayout();
  const game = new Game(createObstacles(layout), createCover(layout), seeded(1));
  game.populate();
  const eco = game.ecosystem;
  const visitor = {position: game.player.pose.position, size: 20, velocity: new Vector3(), alive: false};
  for (const c of eco.creatures) if (c.species.id === 'crayfish') c.alive = false;
  eco.step(1 / 60, visitor);
  expect(eco.count('crayfish')).toBe(0);
  const group = game.population!.areas.pond!.groups.crayfish!;
  const before = group.count;
  for (let i = 0; i < 12 && !eco.count('crayfish'); i++) eco.replenish(visitor);
  const c = eco.creatures.find(c => c.species.id === 'crayfish')!;
  expect(c.position.distanceTo(visitor.position)).toBeGreaterThanOrEqual(45);
  expect(group.count).toBe(before);
});
