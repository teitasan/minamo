import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { CONFIG } from '../config';
import { speciesOf, type SpeciesId } from '../creatures/species';
import { DAYTIME, huntingMood } from '../rules/day';
import { seeded } from '../world/layout';
import { createObstacles } from '../world/obstacles';
import { floorHeight } from '../world/terrain';
import { createCreature } from './creature';
import { Ecosystem, type Visitor } from './ecosystem';

const DT = 1 / 60;
const open = createObstacles({ rocks: [], logs: [], weeds: [] });
const nobody: Visitor = { position: new Vector3(0, 18, 0), velocity: new Vector3(), size: 10, alive: false };

function setup() {
  const eco = new Ecosystem(open, () => false, seeded(6));
  const put = (id: SpeciesId, size: number, x = 0, z = 0, max = 100, y = 18) => {
    const c = createCreature(speciesOf(id), size, -1, new Vector3(x, y, z), seeded(5));
    c.yaw = 0;
    c.senseTime = 0;
    c.energy = { health: 100, belly: max, stamina: 100, exhausted: false };
    eco.creatures.push(c);
    return c;
  };
  const run = (seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) eco.step(DT, nobody);
  };
  return { eco, put, run };
}

test('腹が減ると狩りをし、満腹なら獲物がそばにいても襲わない', () => {
  const hunt = (max: number) => {
    const s = setup();
    const hunter = s.put('hunter', 21, 0, 0, max);
    const prey = s.put('minnow', 8, 0, 5);
    prey.yaw = 0;
    s.run(4);
    return { ate: !prey.alive, energy: hunter.energy.belly };
  };
  expect(hunt(100).ate).toBe(false);
  const hungry = hunt(50);
  expect(hungry.ate).toBe(true);
  expect(hungry.energy).toBeGreaterThan(65);
});

test('腹の減り具合に応じて、遠くの獲物まで狙うようになる', () => {
  /** 大型肉食魚が、distance だけ前にいる小魚を追い始めるか */
  const chases = (max: number, distance: number) => {
    const s = setup();
    const apex = s.put('apex', 45, 0, 0, max);
    s.put('minnow', 8, 0, distance);
    s.run(DT);
    return apex.mode === 'chase';
  };
  const from = speciesOf('apex').hunt!.from + huntingMood(DAYTIME);
  const full = speciesOf('apex').hunt!.full + huntingMood(DAYTIME);
  // 満腹なら、鼻先にいても相手にしない
  expect(chases(from + 5, 3)).toBe(false);
  // 少し減ると、目の前に来た獲物だけを食べる
  expect(chases(from - 2, 3)).toBe(true);
  expect(chases(from - 2, 12)).toBe(false);
  // 十分に減ると、遠くまで狙う
  expect(chases(full - 1, 12)).toBe(true);
});

test('プレイヤーは、普段の獲物より早い空腹で狙われる', () => {
  const s = setup();
  const player: Visitor = { ...nobody, position: new Vector3(0, 18, 3), alive: true };
  const from = speciesOf('apex').hunt!.from + huntingMood(DAYTIME);
  const chases = (max: number) => {
    const apex = s.put('apex', 45, 0, 0, max);
    s.eco.step(DT, player);
    apex.alive = false;
    return apex.mode === 'chase';
  };
  expect(chases(from + CONFIG.danger.temptation - 2)).toBe(true);
  expect(chases(from + CONFIG.danger.temptation + 2)).toBe(false);
});

test('満たされていれば育ち、空腹なら育たない', () => {
  const s = setup();
  const fed = s.put('hunter', 10, -20, 0, 100);
  const hungry = s.put('hunter', 10, 20, 0, 50);
  const speed = fed.speed;
  for (let i = 0; i < 20; i++) {
    s.run(1);
    // 落ちてきた虫を食べて育たないよう、片付けておく
    for (const c of s.eco.creatures) if (c !== fed && c !== hungry) c.alive = false;
  }
  expect(fed.size).toBeGreaterThan(11);
  expect(fed.scale).toBeCloseTo(fed.size / 10);
  expect(fed.speed).toBeGreaterThan(speed);
  expect(hungry.size).toBe(10);
});

test('餓死すると死骸が水底へ沈み、エビが食べに来る', () => {
  const s = setup();
  const starving = s.put('bass', 30, 0, 0, 0, 10);
  starving.energy = { ...starving.energy, health: 1 };
  // エビを追って離れていかないようにする
  starving.hungerTime = 99;
  const shrimp = s.put('shrimp', 6, 4, 0, 30, floorHeight(4, 0));
  s.run(1);
  expect(s.eco.count('bass')).toBe(0);
  expect(s.eco.carcasses).toHaveLength(1);
  const [carcass] = s.eco.carcasses;
  const food = carcass!.food;
  s.run(30);
  expect(carcass!.position.y).toBeLessThan(floorHeight(0, 0) + 1);
  expect(carcass!.food).toBeLessThan(food);
  expect(shrimp.energy.belly).toBeGreaterThan(50);
  s.run(CONFIG.life.carcass.time);
  expect(s.eco.carcasses).toHaveLength(0);
});

test('満たされた大人が2匹近くにいると、栄養を使って子を産む', () => {
  const s = setup();
  const pair = [s.put('hunter', 18, 0, 0), s.put('hunter', 18, 3, 0)];
  s.run(1);
  const { brood, cost, birth } = speciesOf('hunter').life!;
  expect(s.eco.count('hunter')).toBe(2 + brood);
  for (const parent of pair) expect(parent.energy.belly).toBeLessThan(100 - cost + 1);
  // 空から落ちてくる虫は数えない
  const babies = s.eco.creatures.filter((c) => c.species.id === 'hunter' && !pair.includes(c));
  for (const baby of babies) expect(baby.size).toBeCloseTo(birth, 0);
  // 続けては産まない
  s.run(5);
  expect(s.eco.count('hunter')).toBe(2 + brood);
});

test.each<[string, (s: ReturnType<typeof setup>) => void]>([
  ['1匹だけ', (s) => void s.put('hunter', 18)],
  ['相手が遠い', (s) => void (s.put('hunter', 18, -20), s.put('hunter', 18, 20))],
  ['まだ小さい', (s) => void (s.put('hunter', 10), s.put('hunter', 10, 3))],
  ['空腹', (s) => void (s.put('hunter', 18, 0, 0, 50), s.put('hunter', 18, 3, 0, 50))],
])('%sなら産まない', (_label, arrange) => {
  const s = setup();
  arrange(s);
  const before = s.eco.creatures.length;
  s.run(1);
  expect(s.eco.count('hunter')).toBe(before);
});

test('混み合っていると産まず、減っても魚はよそから来ない。虫だけが空から落ちてくる', () => {
  const s = setup();
  const { crowd, brood } = speciesOf('apex').life!;
  for (let i = 0; i < 8; i++) s.put('apex', 40, i * 2 - 8, 0);
  s.run(2);
  expect(s.eco.count('apex')).toBe(8);
  for (const c of s.eco.creatures.slice(2)) c.alive = false;
  s.run(1);
  expect(s.eco.count('apex')).toBeLessThanOrEqual(crowd - 1 + brood);
  expect(s.eco.count('minnow')).toBe(0);
  s.run(30);
  expect(s.eco.count('insect')).toBe(speciesOf('insect').population);
});

test('近い大きさの相手に噛みつかれて逃げ延びると、HPが減り、弱りきると逃げられない', () => {
  const s = setup();
  const victim = s.put('hunter', 18);
  const from = new Vector3(0, 18, 2);
  expect(s.eco.wound(victim, from, 35)).toBe(true);
  expect(victim.energy).toMatchObject({ health: 65, belly: 100, stamina: 100 });
  expect(s.eco.wound(victim, from, 35)).toBe(true);
  expect(s.eco.wound(victim, from, 35)).toBe(false);
});

test('同距離の獲物は食性の順、同じ種なら群れに入った順で狙う', () => {
  const { put, run } = setup();
  const hunter = put('hunter', 20, 0, 0, 40);
  put('ricefish', 3, 0, 4);
  const first = put('minnow', 8, 0, 4);
  put('minnow', 8, 0, 4);
  run(DT);
  expect(hunter.target).toBe(first);
});

test('追跡中の天敵は通常の警戒範囲の外でも見つけ、境界ちょうどでは逃げない', () => {
  const flees = (distance: number) => {
    const { put, run } = setup();
    const prey = put('minnow', 8);
    const hunter = put('hunter', 21, 0, distance);
    hunter.mode = 'chase';
    hunter.target = prey;
    run(DT);
    return prey.mode === 'flee';
  };
  const range = speciesOf('minnow').alarm * 1.3;
  expect(flees(range - 0.001)).toBe(true);
  expect(flees(range)).toBe(false);
});

test('空腹の魚はスタミナを回復しながらHPを失い、食べれば傷が治り始める', () => {
  const s = setup();
  const fish = s.put('bass', 30, 0, 0, 0);
  fish.energy = { ...fish.energy, stamina: 0, exhausted: true };
  fish.hungerTime = 15;
  s.run(10);
  expect(fish.energy.stamina).toBe(100);
  expect(fish.energy.exhausted).toBe(false);
  expect(fish.energy.health).toBeCloseTo(100 - 1000 / CONFIG.vitals.starveTime);
  const hp = fish.energy.health;
  fish.energy = { ...fish.energy, belly: 90 };
  s.run(1);
  expect(fish.energy.health).toBeGreaterThan(hp);
  expect(fish.energy.belly).toBeLessThan(90);
});

test('負傷だけでは満腹の魚は狩りを始めない', () => {
  const s = setup();
  const predator = s.put('hunter', 20);
  predator.energy = { ...predator.energy, health: 10 };
  s.put('minnow', 4, 0, 3);
  s.run(DT);
  expect(predator.mode).toBe('wander');
  expect(predator.energy.belly).toBeGreaterThan(99);
});
