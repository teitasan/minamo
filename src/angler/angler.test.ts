import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { CONFIG } from '../config';
import { Game, type GameEvents } from '../game/game';
import type { SwimIntent } from '../player/swimmer';
import { relationTo } from '../rules/size';
import { areaAt, RAVINE } from '../world/areas';
import { createLayout, createWorldLayout, seeded } from '../world/layout';
import { createObstacles } from '../world/obstacles';
import { levelAt, pointAt, poolAround } from '../world/river/course';
import { spotOf } from '../world/river/map';
import { floorHeight, waterAt } from '../world/terrain';
import { speciesOf } from '../creatures/species';
import { biteReach } from '../rules/bite';
import { LURES } from './lures';

const DT = 1 / 60;
const STILL: SwimIntent = { lookYaw: 0, lookPitch: 0, thrust: false, dash: false, brake: false, steer: 0 };
const open = createObstacles({ rocks: [], logs: [], weeds: [] });

function setup({ obstacles = open, seed = 5, random = seeded(seed), events = {} as GameEvents } = {}) {
  const game = new Game(obstacles, () => false, random, events);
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

test('川では、長い糸を張れる岸に立って淵へ投げ込む', () => {
  const obstacles = createObstacles(createWorldLayout());
  let casts = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const { game } = setup({ obstacles, seed });
    const { angler } = game;
    // 渓流から下流まで
    const s = 40 + seed * 145;
    const [px, pz] = pointAt(s);
    if (!angler.cast(new Vector3(px, levelAt(s) - 5, pz), 20)) continue;
    casts++;
    const { x, z: at } = angler.lure!.position;
    const area = areaAt(x, at);
    expect(area.zone).not.toBe('pond');
    expect(floorHeight(x, at)).toBeLessThan(waterAt(x, at) - 8 * area.shoaling);
    // 渓流では、滝を挟んで糸を張らない
    if (RAVINE.includes(area)) expect(poolAround(spotOf(angler.tip.x, angler.tip.z)![0])).toEqual(poolAround(spotOf(x, at)![0]));
    expect(Math.hypot(angler.tip.x - x, angler.tip.z - at)).toBeGreaterThanOrEqual(CONFIG.angling.minLine);
    // 足元は岸の上、竿先は水の上にある
    expect(floorHeight(angler.foot.x, angler.foot.z)).toBeGreaterThan(waterAt(angler.foot.x, angler.foot.z));
    expect(floorHeight(angler.tip.x, angler.tip.z)).toBeLessThan(waterAt(angler.tip.x, angler.tip.z));
  }
  expect(casts).toBeGreaterThan(20);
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
  // 15cm先のルアーに口が届く大きさにする
  game.size = 20;
  game.player.scale = 2;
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
  expect(game.vitals.belly).toBeLessThan(100);
  const { stamina } = game.vitals;
  game.bite();
  run(0.2);
  expect(game.vitals.stamina).toBeGreaterThanOrEqual(stamina);
});

test('食いつくまでは本物の生き物として扱い、食いつくと正体が分かり、糸が切れると外れる', () => {
  const { game, run } = setup();
  const { angler, player } = game;
  angler.cast(player.pose.position, game.size);
  const lure = angler.lure!;
  expect(lure.species).toBe(speciesOf(lure.species.id));
  expect(angler.snagged).toBeNull();
  lure.position.copy(player.pose.position).add(new Vector3(0, 0, 1.5));
  run(DT);
  game.bite();
  run(0.4);
  expect(angler.lure).toBeNull();
  expect(angler.snagged).toMatchObject({ lure: { id: lure.species.id }, scale: lure.scale });
  angler.fight!.wear = 1;
  run(DT);
  expect(angler.fight).toBeNull();
  expect(angler.snagged).toBeNull();
});

test('糸は、噛みつきが届く所まで寄って待ったときだけ、運がよければ一瞬光る', () => {
  /** ルアーから、噛みつきの届く距離の share 倍だけ離れて待つ。6秒の間に光ったか */
  const wait = (size: number, share: number, luck: number): boolean => {
    let fixed = false;
    const dice = seeded(5);
    const { game } = setup({ random: () => (fixed ? luck : dice()) });
    const { angler, player } = game;
    game.size = size;
    player.scale = size / 10;
    angler.cast(player.pose.position, size);
    fixed = true;
    const lure = angler.lure!;
    for (let t = 0; t < 6; t += DT) {
      player.pose.position.copy(lure.position).add(new Vector3(0, 0, biteReach(player.scale, lure.scale) * share));
      angler.step(DT, player, size, STILL, true);
      if (angler.glint > 0) return true;
    }
    return false;
  };
  for (const size of [10, 25, 45]) {
    expect(wait(size, 1.2, 0)).toBe(false);
    expect(wait(size, 0.8, 0)).toBe(true);
    expect(wait(size, 0.8, 0.99)).toBe(false);
  }
});

test('狭い渓流でも、ルアーは15秒は水中にあり、そばに魚がいれば、もうしばらく粘る', () => {
  const obstacles = createObstacles(createWorldLayout());
  const [px, pz] = pointAt(110);
  const soak = (seed: number, near: boolean): number | null => {
    const { game } = setup({ obstacles, seed });
    const { angler, player } = game;
    if (!angler.cast(new Vector3(px, levelAt(110) - 5, pz), 45)) return null;
    // 渓流にいない生き物には似せない
    expect(angler.lure!.species.id).not.toBe('hunter');
    let t = 0;
    for (; angler.lure && t < 90; t += DT) {
      player.pose.position.copy(angler.lure.position).add(new Vector3(0, near ? 8 : 200, 0));
      angler.step(DT, player, 45, STILL, true);
    }
    return t;
  };
  let casts = 0;
  for (let seed = 1; seed <= 8; seed++) {
    const alone = soak(seed, false);
    if (alone === null) continue;
    casts++;
    expect(alone).toBeGreaterThan(CONFIG.angling.soak);
    expect(soak(seed, true)).toBeGreaterThan(alone + CONFIG.angling.teaseTime * 0.4);
  }
  expect(casts).toBeGreaterThan(3);
});

test('二人が離れた岸からルアーを出し、片方に掛かると、もう片方は引き上げる', () => {
  const { game, run } = setup();
  game.size = 20;
  game.player.scale = 2;
  const [one, two] = game.anglers as [typeof game.angler, typeof game.angler];
  const at = game.player.pose.position;
  expect(one.cast(at, game.size)).toBe(true);
  expect(two.cast(at, game.size, [one.foot])).toBe(true);
  expect(one.foot.distanceTo(two.foot)).toBeGreaterThanOrEqual(CONFIG.angling.apart);
  two.lure!.position.copy(at).add(new Vector3(0, 0, 1.5));
  run(DT);
  game.bite();
  run(0.4);
  expect(game.angler).toBe(two);
  expect(two.fight).not.toBeNull();
  // 掛かっている間は、新しく投げ込まれもしない
  for (let t = 0; t < 12 && one.lure; t += DT) one.step(DT, game.player, game.size, STILL, false);
  expect(one.lure).toBeNull();
});

test('エビのルアーは、水底から跳ねては沈みながら引かれる', () => {
  for (let seed = 1; seed < 80; seed++) {
    const { game } = setup({ seed });
    const { angler, player } = game;
    if (!angler.cast(player.pose.position, 12) || angler.lure!.species.id !== 'shrimp') continue;
    // 段差から落ちる分を跳ねた高さと取り違えないよう、行く手に落ち込みのない回を選ぶ
    const { x: fromX, z: fromZ } = angler.lure!.position;
    const beds = Array.from({ length: 24 }, (_, i) => floorHeight(fromX + ((angler.tip.x - fromX) * i) / 40, fromZ + ((angler.tip.z - fromZ) * i) / 40));
    if (beds.some((bed, i) => i > 0 && beds[i - 1]! - bed > 0.5)) continue;
    const heights: number[] = [];
    for (let t = 0; t < 30 && angler.lure; t += DT) {
      const { x, y, z } = angler.lure.position;
      // 竿のそばまで来ると、引き上げられる
      if (Math.hypot(angler.tip.x - x, angler.tip.z - z) < CONFIG.angling.retrieveUntil + 0.5) break;
      const height = y - floorHeight(x, z);
      // 沈みきって、水底に着いてから
      if (heights.length > 0 || height < 0.3) heights.push(height);
      angler.step(DT, player, 12, STILL, true);
    }
    // 竿の近くに落ちて、すぐ引き上げられた回は、跳ねる所まで見られない
    if (heights.length < 3.4 / DT) continue;
    expect(Math.min(...heights)).toBeGreaterThan(0);
    expect(Math.min(...heights)).toBeLessThan(0.3);
    // 上り坂を引かれる分、水底からの高さは低めに出る
    expect(Math.max(...heights)).toBeGreaterThan(0.5);
    expect(Math.max(...heights)).toBeLessThan(2);
    return;
  }
  expect.unreachable('エビのルアーが一度も投げ込まれなかった');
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
  for (const { wait } of game.anglers) expect(wait).toBeGreaterThan(8);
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
