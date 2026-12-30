import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { CONFIG } from '../config';
import { speciesOf, type SpeciesId } from '../creatures/species';
import { createCreature } from '../ecosystem/creature';
import type { SwimIntent } from '../player/swimmer';
import { seeded } from '../world/layout';
import { createObstacles } from '../world/obstacles';
import { fullVitals } from '../rules/vitals';
import { Game, type GameEvents } from './game';

const DT = 1 / 60;
const STILL: SwimIntent = { lookYaw: 0, lookPitch: 0, thrust: false, dash: false, brake: false, steer: 0 };
const open = createObstacles({ rocks: [], logs: [], weeds: [] });

type Cover = (x: number, y: number, z: number) => boolean;

function setup({ observing = false, luck = 0, cover = (() => false) as Cover, obstacles = open, events = {} as GameEvents } = {}) {
  const game = new Game(obstacles, cover, () => luck, events, undefined, observing);
  // 捕食や追跡の距離・体長比を、開始体長の調整から独立させる
  game.size = 10;
  game.player.scale = 1;
  game.safeTime = 0;
  /** プレイヤーから見た位置に置く。z が前 */
  const put = (id: SpeciesId, size: number, x: number, z: number) => {
    const at = new Vector3(x, 0, z).add(game.player.pose.position);
    const c = createCreature(speciesOf(id), size, -1, at, seeded(5));
    c.senseTime = 0;
    // 満腹だと狩りをしない
    c.energy = { health: 100, belly: 60, stamina: 100, exhausted: false };
    game.ecosystem.creatures.push(c);
    return c;
  };
  const run = (seconds: number, intent = STILL) => {
    for (let i = 0; i < seconds * 60; i++) game.step(DT, intent);
  };
  return { game, put, run };
}

test('主人公は体長20cmで始まり、初期描画の縮尺も一致する', () => {
  const game = new Game(open, () => false, seeded(5), {});
  expect(game.size).toBe(20);
  expect(game.player.scale).toBe(2);
});

test('正面の小さな獲物に飛びかかって食べると、腹が膨れて、その生き物の力がつく', () => {
  const { game, put, run } = setup();
  run(60);
  const before = game.vitals.belly;
  put('insect', 5, 0.5, 1.7);
  run(DT);
  game.bite();
  run(0.4);
  expect(game.catches).toBe(1);
  expect(game.vitals.belly).toBeGreaterThan(before + 4);
  expect(game.physique.traits.leap).toBeGreaterThan(0);
  expect(game.physique.diet.insect).toBeGreaterThan(0);
});

test('体は時間をかけて育ち、食べずにいると、だんだん育たなくなる', () => {
  const { game, run } = setup();
  const gains = [0, 1, 2, 3].map(() => {
    const before = game.size;
    run(35);
    return game.size - before;
  });
  expect(gains[0]).toBeGreaterThan(0.5);
  for (let i = 1; i < gains.length; i++) expect(gains[i]).toBeLessThan(gains[i - 1]!);
  expect(gains[3]).toBeGreaterThan(0);
  expect(game.death).toBeNull();
});

test('後ろの相手は狙わず、まだ食べられない相手は、ほかに獲物がいないときだけ狙う', () => {
  const { game, put, run } = setup();
  put('insect', 5, 0, -2);
  game.safeTime = 10;
  run(DT);
  expect(game.aimed).toBeNull();
  const big = put('hunter', 16, 0, 1.6);
  run(DT);
  expect(game.aimed).toBe(big);
  const prey = put('minnow', 7, 0.5, 1.6);
  run(DT);
  expect(game.aimed).toBe(prey);
});

test('食べられない大きな魚にも、噛みつけばゲージを削れ、弱らせれば食べられる', () => {
  const { game, put, run } = setup({ luck: 0.5 });
  const apex = put('apex', 45, 0, 2.5);
  const before = apex.energy.health;
  const start = game.player.pose.position.clone();
  let bites = 0;
  for (; apex.alive && bites < 60; bites++) {
    // 突進を繰り返して岸に達すると噛みつけないので、毎回同じ水中で試す
    game.player.pose.position.copy(start)
    apex.position.copy(game.player.pose.position).add(new Vector3(0, 0, 2.5));
    apex.velocity.set(0, 0, 0);
    game.vitals = fullVitals();
    apex.mode = 'wander';
    apex.target = null;
    game.bite();
    run(CONFIG.bite.cooldown + DT);
    if (bites === 0) {
      expect(apex.energy.health).toBeLessThan(before - 2);
      expect(apex.energy.health).toBeGreaterThan(before - 8);
      expect(apex.bitten).toBe(true);
    }
  }
  expect(apex.alive).toBe(false);
  expect(game.catches).toBe(1);
  // 触れた瞬間に決着しても、噛みついた回数は数える。見た目の動きの合図に使う
  expect(game.strikes).toBe(bites);
  expect(bites).toBeGreaterThan(8);
});

test('天敵に襲われるかは、相手との大きさの比で決まる', () => {
  const chased = (size: number, by: number) => {
    const { game, put, run } = setup();
    game.size = size;
    game.player.scale = size / 10;
    const taimen = put('taimen', by, 0, 12);
    taimen.yaw = Math.PI;
    taimen.energy = { health: 100, belly: 30, stamina: 100, exhausted: false };
    run(0.3);
    return game.chaser === taimen;
  };
  expect(chased(39, 50)).toBe(true);
  expect(chased(41, 50)).toBe(false);
  // 育ちきっても、並外れた大物には襲われる
  expect(chased(69, 90)).toBe(true);
});

test('大きな天敵は噛まれると襲い返してくる。小さな魚は逃げる', () => {
  const { game, put, run } = setup({ luck: 0.99 });
  game.safeTime = 10;
  const apex = put('apex', 45, 0, 2.5);
  // 満腹で、食後の休みの最中でも怒る
  apex.energy = { health: 100, belly: 100, stamina: 100, exhausted: false };
  apex.hungerTime = 999;
  run(DT);
  game.bite();
  run(0.4);
  expect(apex.mode).toBe('chase');
  expect(game.chaser).toBe(apex);
  expect(game.bites).toBe(0);
  // 怒った相手に噛まれると、ふつうに襲われたときより深手になる
  const { health } = game.vitals;
  run(3);
  expect(game.bites).toBe(1);
  expect(health - game.vitals.health).toBeGreaterThan(speciesOf('apex').damage * 1.4);
  expect(game.death).toBeNull();
  expect(apex.angry).toBe(false);

  const other = setup({ luck: 0.99 });
  const minnow = other.put('minnow', 11, 0, 1.6);
  other.run(DT);
  other.game.bite();
  other.run(0.4);
  expect(minnow.mode).toBe('flee');
  expect(minnow.angry).toBe(false);
});

test('近い大きさの相手には逃げられることがあり、傷ついて遅くなる', () => {
  const { game, put, run } = setup({ luck: 0.99 });
  const rival = put('minnow', 10, 0, 1.5);
  run(DT);
  game.bite();
  run(0.3);
  expect(game.catches).toBe(0);
  expect(rival.alive).toBe(true);
  expect(rival.woundTime).toBeGreaterThan(0);
  expect(rival.mode).toBe('flee');
});

test('噛みつきは連打しても間隔が空き、回復より多く活力を使う', () => {
  const { game, run } = setup();
  for (let i = 0; i < 180; i++) {
    game.bite();
    run(DT);
  }
  // 3秒で6回分
  expect(game.vitals.stamina).toBeLessThan(100 - CONFIG.bite.cost * 5);
  expect(game.vitals.stamina).toBeGreaterThan(100 - CONFIG.bite.cost * 7);
});

test('天敵に噛まれると体力が減り、しばらく襲われない', () => {
  let bites = 0;
  const { game, put, run } = setup({ events: { bitten: () => bites++ } });
  put('hunter', 20, 0, 5);
  run(1.5);
  expect(bites).toBe(1);
  expect(game.vitals.health).toBeGreaterThan(60);
  expect(game.vitals.health).toBeLessThan(66);
  put('hunter', 20, 2, 2);
  run(1);
  expect(bites).toBe(1);
});

test('水草に隠れていれば、見える距離の天敵にも襲われない', () => {
  const far = 9;
  const seen = setup();
  const attacker = seen.put('hunter', 20, 0, far);
  attacker.yaw = Math.PI;
  seen.run(DT);
  expect(attacker.mode).toBe('chase');
  const covered = setup({ cover: () => true });
  const blind = covered.put('hunter', 20, 0, far);
  blind.yaw = Math.PI;
  covered.run(DT);
  expect(blind.mode).toBe('wander');
});

test('腹が減らないようにすると、時間がたっても飢えないが、噛まれれば減る', () => {
  const { game, put, run } = setup();
  game.sated = true;
  run(180);
  expect(game.death).toBeNull();
  expect(game.vitals).toEqual(fullVitals());
  // 3分の間に育っているので、それを襲う大きさにする
  put('hunter', game.size * 2, 0, 5);
  run(3);
  expect(game.bites).toBeGreaterThan(0);
  expect(game.vitals.health).toBeLessThan(fullVitals().health);
});

test('死因を伝え、死んだ後は操作も襲撃も受けない', () => {
  const deaths: (string | undefined)[] = [];
  const died: GameEvents['died'] = ({ by }) => deaths.push(by?.id);
  const starved = setup({ events: { died } });
  starved.run(100 / CONFIG.energy.hungerPerSecond + CONFIG.vitals.starveTime * 0.5);
  expect(starved.game.death).toBeNull();
  starved.run(CONFIG.vitals.starveTime * 0.6);
  const eaten = setup({ events: { died } });
  eaten.game.vitals = { ...fullVitals(), health: 20 };
  eaten.put('hunter', 20, 0, 5);
  eaten.run(3);
  eaten.game.bite();
  eaten.run(1);
  expect(deaths).toEqual([undefined, 'hunter']);
});

test('右クリックで画面の中央に近い相手を狙い、もう一度で外す', () => {
  const { game, put, run } = setup();
  const near = put('minnow', 7, 5, 8);
  const center = put('minnow', 7, 0.5, 14);
  put('hunter', 20, 4, 10);
  game.safeTime = 10;
  run(DT);
  expect(game.toggleLock(0, 0)).toBe(true);
  expect(game.locked).toBe(center);
  expect(near.alive).toBe(true);
  game.toggleLock(0, 0);
  expect(game.locked).toBeNull();
});

test('手前に外れた魚がいても、画面の中央に見えている魚を狙う。中央から大きく外れた魚は狙わない', () => {
  const { game, put, run } = setup();
  const near = put('minnow', 6, 1.2, 5);
  const far = put('minnow', 6, 0, 18);
  run(DT);
  expect(game.pointed).toBe(far);
  far.alive = near.alive = false;
  put('minnow', 6, 8, 9);
  run(DT);
  expect(game.pointed).toBeNull();
});

test('名前を出す相手は右クリックで狙う相手と同じで、似た所に並ぶ間は替わらない', () => {
  const { game, put, run } = setup();
  const first = put('minnow', 7, 0.3, 14);
  const second = put('minnow', 7, -0.8, 14);
  game.safeTime = 10;
  run(DT);
  expect(game.pointed).toBe(first);
  second.position.x = -0.1;
  first.position.x = 0.4;
  run(DT);
  expect(game.pointed).toBe(first);
  first.position.x = 5;
  second.position.x = 0;
  run(DT);
  expect(game.pointed).toBe(second);
  game.toggleLock(0, 0);
  expect(game.locked).toBe(second);
});

test('狙った相手は、近くに別の獲物がいても優先して噛みつき、食べたら外れる', () => {
  const { game, put, run } = setup();
  const target = put('minnow', 7, 0, 1.8);
  game.toggleLock(0, 0);
  const other = put('insect', 4, 0.4, 1.2);
  run(DT);
  expect(game.aimed).toBe(target);
  game.bite();
  run(0.4);
  expect(target.alive).toBe(false);
  expect(other.alive).toBe(true);
  expect(game.locked).toBeNull();
});

test('遠くへ逃げられると狙いが外れる', () => {
  const { game, put, run } = setup();
  const target = put('minnow', 7, 0, 10);
  game.toggleLock(0, 0);
  target.position.z += 30;
  run(DT);
  expect(game.locked).toBeNull();
  expect(game.toggleLock(0, 0)).toBe(false);
});

/** 後ろの天敵に追わせる。z は天敵までの距離 */
function chasedBy(options: Parameters<typeof setup>[0], distance: number) {
  let evaded = 0;
  const s = setup({ ...options, events: { evaded: () => evaded++ } });
  const hunter = s.put('hunter', 20, 0, -distance);
  hunter.yaw = 0;
  s.run(DT);
  return { ...s, hunter, evaded: () => evaded };
}

test('気づいた天敵は、少し構えてから襲いかかる', () => {
  const { game, hunter, run } = chasedBy({}, 6);
  expect(game.chaser).toBe(hunter);
  run(0.9);
  expect(hunter.velocity.length()).toBeLessThan(3);
  run(0.4);
  expect(hunter.velocity.length()).toBeGreaterThan(6);
});

test('水草へ逃げ込めば、すぐ後ろまで迫られていても振り切れる', () => {
  // 1 だけ前へ泳げば水草に入る。ダッシュはしない
  const { game, run, evaded } = chasedBy({ cover: (_x, _y, z) => z > 1 }, 5);
  run(6, { ...STILL, thrust: true });
  expect(game.bites).toBe(0);
  expect(evaded()).toBe(1);
});

test.each([
  ['止まった状態から', 0, false],
  ['泳ぎながら', 7, false],
  ['ダッシュで', 7, true],
])('岩陰に入って視線を切れば、回り込まれずに振り切れる（%s）', (_label, speed, dash) => {
  const rock = { center: [0, 18, 0] as const, radii: [4, 6, 1.5] as const, yaw: 0 };
  const s = setup({ obstacles: createObstacles({ rocks: [rock], logs: [], weeds: [] }) });
  s.game.player.place(5.5, 18, -2);
  s.game.player.velocity.set(0, 0, speed);
  const hunter = s.put('hunter', 20, 0, -8);
  hunter.yaw = 0;
  s.run(DT);
  expect(s.game.chaser).toBe(hunter);
  // 岩の横を抜けて、裏へ回る
  s.run(0.6, { ...STILL, thrust: true, dash });
  s.run(0.9, { ...STILL, thrust: true, dash, lookYaw: -Math.PI / 2 });
  s.run(4);
  expect(s.game.bites).toBe(0);
  expect(s.game.chaser).toBeNull();
});

test('水草の中では、ダッシュしない限り見つからない', () => {
  const look = (dash: boolean) => {
    const s = setup({ cover: () => true });
    const hunter = s.put('hunter', 20, 0, 4);
    hunter.yaw = Math.PI;
    s.run(0.1, { ...STILL, dash });
    return hunter.mode;
  };
  expect(look(false)).toBe('wander');
  expect(look(true)).toBe('chase');
});

test('一度に追ってくるのは1匹だけで、追われると狙いが外れる', () => {
  const { game, put, run } = setup();
  put('minnow', 7, 0, 9);
  game.toggleLock(0, 0);
  expect(game.locked).not.toBeNull();
  for (const x of [-3, 3]) put('hunter', 20, x, -8).yaw = 0;
  run(0.3);
  expect(game.ecosystem.creatures.filter((c) => c.species.id === 'hunter' && c.mode === 'chase')).toHaveLength(1);
  expect(game.locked).toBeNull();
});

test('食べられない天敵も狙えるが、噛みつきは近くの獲物へ向かい、襲われたら外れる', () => {
  const { game, put, run } = setup();
  const apex = put('apex', 45, 0, 12);
  apex.hungerTime = 999;
  expect(game.toggleLock(0, 0)).toBe(true);
  expect(game.locked).toBe(apex);
  const prey = put('minnow', 7, 0.4, 1.7);
  run(DT);
  expect(game.locked).toBe(apex);
  expect(game.aimed).toBe(prey);

  // 天敵が小魚の方を追わないようにする
  prey.alive = false;
  apex.yaw = Math.PI;
  apex.mode = 'wander';
  apex.hungerTime = 0;
  apex.senseTime = 0;
  run(0.3);
  expect(game.chaser).toBe(apex);
  expect(game.locked).toBeNull();
});

test('毒のあるものを食べると、しばらく泳ぎが鈍り、力はつかない', () => {
  let numbed = 0;
  const { game, put, run } = setup({ events: { numbed: () => numbed++ } });
  const { cruiseSpeed } = game.player;
  put('newt', 8, 0, 1.7);
  run(DT);
  for (let i = 0; i < 20 && !game.catches; i++) {
    game.bite();
    run(CONFIG.bite.cooldown + DT);
  }
  expect(numbed).toBe(1);
  expect(game.physique.traits).toEqual(game.lineage.traits);
  expect(game.player.cruiseSpeed).toBeLessThan(cruiseSpeed * 0.7);
  run(CONFIG.vitals.numbTime);
  expect(game.player.cruiseSpeed).toBeGreaterThan(cruiseSpeed * 0.95);
});

test('観察中は近くの小魚が逃げず、追尾しても噛みつけない', () => {
  const normal = setup();
  const startled = normal.put('minnow', 5, 0, 1);
  normal.run(DT);
  expect(startled.mode).toBe('flee');

  const { game, put, run } = setup({ observing: true });
  const fish = put('minnow', 5, 0, 1);
  run(DT);
  expect(fish.mode).not.toBe('flee');
  expect(game.pointed).toBe(fish);
  expect(game.toggleLock(0, 0)).toBe(true);
  game.bite();
  run(0.4);
  expect(game.locked).toBe(fish);
  expect(game.strikes).toBe(0);
  expect(game.aimed).toBeNull();
  expect(fish.alive).toBe(true);
});

test('観察中の天敵はプレイヤーを無視し、小魚を追う。小魚も天敵からは逃げる', () => {
  const { game, hunter, put, run } = chasedBy({ observing: true }, 3);
  expect(game.chaser).toBeNull();
  const fish = put('minnow', 5, 0, -1);
  hunter.senseTime = 0;
  run(DT);
  expect(hunter.target).toBe(fish);
  expect(fish.mode).toBe('flee');
  run(2);
  expect(game.bites).toBe(0);
});

test('観察中は時間が進んでも空腹や成長がなく、ダッシュしても消耗しない', () => {
  const { game, run } = setup({ observing: true });
  const before = game.time;
  run(4, { ...STILL, thrust: true, dash: true });
  expect(game.time).not.toBe(before);
  expect(game.size).toBe(10);
  expect(game.vitals).toEqual(fullVitals());
  expect(game.anglers.every(({ lure }) => lure === null)).toBe(true);
});

test('待ち伏せるワニガメは、泳いで近づくと体力の半分を奪うが、すぐに離れれば逃げ切れる', () => {
  const meet = (ahead: number) => {
    const s = setup();
    s.game.size = 20;
    s.game.player.scale = 2;
    const turtle = s.put('alligatorsnapper', 70, 0, ahead);
    turtle.yaw = ahead > 0 ? Math.PI : 0;
    for (let i = 0; i < 8 * 60 && !s.game.bites; i++) s.game.step(DT, { ...STILL, thrust: true });
    return s.game;
  };
  const toward = meet(6);
  expect(toward.bites).toBe(1);
  expect(toward.vitals.health).toBeLessThan(50);
  expect(toward.vitals.health).toBeGreaterThan(0);
  expect(meet(-4).bites).toBe(0);
});
