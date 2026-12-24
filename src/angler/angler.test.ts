import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { CONFIG } from '../config';
import { Game, type GameEvents } from '../game/game';
import type { SwimIntent } from '../player/swimmer';
import { relationTo } from '../rules/size';
import { createLayout, seeded } from '../world/layout';
import { createObstacles } from '../world/obstacles';
import { LURES } from './lures';

const DT = 1 / 60;
const STILL: SwimIntent = { lookYaw: 0, lookPitch: 0, thrust: false, dash: false, brake: false, steer: 0 };
const open = createObstacles({ rocks: [], logs: [], weeds: [] });

function setup({ obstacles = open, seed = 5, events = {} as GameEvents } = {}) {
  const game = new Game(obstacles, () => false, seeded(seed), events);
  game.safeTime = 0;
  const run = (seconds: number, intent = STILL) => {
    for (let i = 0; i < seconds * 60; i++) game.step(DT, intent);
  };
  /** 針に掛かったところから始める */
  const hook = () => {
    expect(game.angler.cast(game.player.pose.position, game.size)).toBe(true);
    game.angler.hook();
  };
  /** 糸と逆の向き */
  const away = () => {
    const { x, z } = game.player.pose.position;
    return Math.atan2(x - game.angler.tip.x, z - game.angler.tip.z);
  };
  return { game, run, hook, away };
}

test('どの体長のときも、一口で食べられる大きさのルアーを、竿から離れた水中へ投げ込む', () => {
  const layout = createObstacles(createLayout(7));
  for (const size of [10, 17, 25, 31, 60]) {
    for (let seed = 1; seed <= 12; seed++) {
      const { game } = setup({ obstacles: layout, seed });
      const at = new Vector3(seed * 5 - 32, 15, 20 - seed * 3);
      if (!game.angler.cast(at, size)) continue;
      const { lure, tip } = game.angler;
      expect(relationTo(size, lure!.size)).toBe('prey');
      expect(Math.hypot(tip.x - lure!.position.x, tip.z - lure!.position.z)).toBeGreaterThanOrEqual(CONFIG.angling.minLine);
    }
  }
});

test('食われなかったルアーは、岩に埋まらずに引き上げられ、また投げ込まれる', () => {
  const obstacles = createObstacles(createLayout(7));
  for (let seed = 1; seed <= 20; seed++) {
    const { game } = setup({ obstacles, seed });
    const { angler, player } = game;
    if (!angler.cast(player.pose.position, 10 + seed * 2)) continue;
    let deepest = Infinity;
    let seconds = 0;
    for (; angler.lure && seconds < 60; seconds += DT) {
      const { x, y, z } = angler.lure.position;
      deepest = Math.min(deepest, obstacles.solidDistance(x, y, z));
      angler.step(DT, player, game.size, STILL, true);
    }
    expect(seconds).toBeLessThan(45);
    expect(deepest).toBeGreaterThan(-0.3);
    expect(angler.wait).toBeGreaterThan(0);
  }
});

test('ルアーに食いつくと、腹は膨れずに針に掛かる。引き合いの間は噛みつけず、襲われない', () => {
  let hooked = '';
  const { game, run } = setup({ events: { hooked: (lure) => (hooked = lure.id) } });
  game.angler.cast(game.player.pose.position, game.size);
  const lure = game.angler.lure!;
  lure.position.copy(game.player.pose.position).add(new Vector3(0, 0, 1.5));
  run(DT);
  expect(game.aimed).toBe(lure);
  game.bite();
  run(0.4);
  expect(LURES.map((l) => l.id)).toContain(hooked);
  expect(game.angler.fight).not.toBeNull();
  expect(game.catches).toBe(0);
  expect(game.energy.max).toBeLessThan(100);
  const { current } = game.energy;
  game.bite();
  run(0.2);
  expect(game.energy.current).toBeGreaterThanOrEqual(current);
});

test('何もしなければ岸へ寄せられ、釣り上げられて終わる', () => {
  const { game, run, hook } = setup();
  hook();
  run(3);
  expect(game.death).toBeNull();
  run(40);
  expect(game.death).toEqual({ by: null, landed: true });
  expect(game.angler.fight).toBeNull();
  // 水に落ちて戻らず、糸で引き上げられたままになる
  expect(game.player.pose.position.y).toBeGreaterThan(CONFIG.world.waterLevel + 3);
});

test('引かれている間に逆へダッシュすれば、糸が切れてルアーを奪える', () => {
  let freed = 0;
  const { game, run, hook, away } = setup({ events: { freed: () => freed++ } });
  hook();
  for (let t = 0; t < 40 && game.angler.fight; t += DT) {
    const { reeling } = game.angler.fight;
    run(DT, { ...STILL, lookYaw: away(), thrust: reeling, dash: reeling });
  }
  expect(freed).toBe(1);
  expect(game.death).toBeNull();
  // 直後にまた投げ込まれたり、襲われたりしない
  expect(game.safeTime).toBeGreaterThan(1);
  expect(game.angler.wait).toBeGreaterThan(20);
});

test('糸が岩にこすれると、逆らわなくても傷んでいく', () => {
  const { game, run, hook } = setup();
  hook();
  run(1);
  expect(game.angler.fight!.rubbing).toBe(false);
  expect(game.angler.fight!.wear).toBe(0);

  // 魚と竿先の間に、大きな岩を置く
  const { tip } = game.angler;
  const { position } = game.player.pose;
  const center = position.clone().lerp(tip, 0.25).toArray();
  const rock = { center, radii: [3, 3, 3] as const, yaw: 0 };
  const rubbed = setup({ obstacles: createObstacles({ rocks: [rock], logs: [], weeds: [] }) });
  rubbed.hook();
  rubbed.game.angler.tip.copy(tip);
  rubbed.run(1);
  expect(rubbed.game.angler.fight!.rubbing).toBe(true);
  expect(rubbed.game.angler.fight!.wear).toBeGreaterThan(0.2);
});
