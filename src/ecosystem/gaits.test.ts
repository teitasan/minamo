import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { CONFIG } from '../config';
import { speciesOf, type SpeciesId } from '../creatures/species';
import { DAYTIME, skyAt } from '../rules/day';
import { seeded } from '../world/layout';
import { createObstacles } from '../world/obstacles';
import { floorHeight } from '../world/terrain';
import { createCreature } from './creature';
import { Ecosystem, type Visitor } from './ecosystem';

/** 魚でない生き物の、動き方と暮らし方 */

const DT = 1 / 60;
const { waterLevel } = CONFIG.world;
const open = createObstacles({ rocks: [], logs: [], weeds: [] });
const nobody: Visitor = { position: new Vector3(0, 18, 0), velocity: new Vector3(), size: 1, alive: false };
const NIGHT = skyAt(0);

function setup(seed = 6) {
  const ripples: number[] = [];
  const eco = new Ecosystem(open, () => false, seeded(seed), { ripple: (_x, _z, strength) => ripples.push(strength) });
  const put = (id: SpeciesId, size: number, x = 0, z = 0, y = floorHeight(x, z) + 0.1) => {
    const c = createCreature(speciesOf(id), size, -1, new Vector3(x, y, z), seeded(5));
    c.yaw = 0;
    c.senseTime = 0;
    eco.creatures.push(c);
    return c;
  };
  const run = (seconds: number, visitor = nobody, each?: () => void) => {
    for (let i = 0; i < seconds * 60; i++) {
      eco.step(DT, visitor);
      each?.();
    }
  };
  return { eco, put, run, ripples };
}

test('虫は決まった時間帯にだけ落ちてきて、過ぎると飛び去る', () => {
  const s = setup();
  s.eco.sky = DAYTIME;
  s.run(30);
  expect(s.eco.count('cicada')).toBe(speciesOf('cicada').population);
  expect(s.eco.count('firefly')).toBe(0);
  s.eco.sky = NIGHT;
  s.run(60);
  expect(s.eco.count('cicada')).toBe(0);
  expect(s.eco.count('firefly')).toBe(speciesOf('firefly').population);
  // 時間帯のない種は、いつでもいる
  expect(s.eco.count('strider')).toBe(speciesOf('strider').population);
});

test('ミミズは沈んで水底に着き、そこに留まる', () => {
  const s = setup();
  const worm = s.put('earthworm', 7, 0, 0, waterLevel + 3);
  s.run(3);
  expect(worm.position.y).toBeLessThan(waterLevel);
  s.run(50);
  const { x, y, z } = worm.position;
  expect(y - floorHeight(x, z)).toBeLessThan(0.1);
  expect(Math.hypot(x, z)).toBeLessThan(25);
});

test('アメンボは、近づく相手から水面を滑って離れる', () => {
  const s = setup();
  const strider = s.put('strider', 2, 0, 0, waterLevel);
  const visitor = { position: new Vector3(0, waterLevel - 1, 2.5), velocity: new Vector3(0, 0, -9), size: 12, alive: true };
  strider.yaw = 0;
  s.run(1.2, visitor);
  expect(strider.position.z).toBeLessThan(-1.5);
  expect(strider.position.y).toBe(waterLevel);
});

test('カニは、体を横に向けて走り、跳ねずに逃げて隠れる', () => {
  const s = setup();
  const crab = s.put('mittencrab', 15, 0, 0);
  const visitor = { position: crab.position.clone().add(new Vector3(0, 0.5, 3)), velocity: new Vector3(0, 0, -9), size: 40, alive: false };
  let [highest, hidden] = [0, false];
  const aside: number[] = [];
  s.run(3, visitor, () => {
    const { x, y, z } = crab.position;
    highest = Math.max(highest, y - floorHeight(x, z));
    if (crab.buryTime > 0) hidden = true;
    else if (crab.velocity.length() > 2) aside.push(Math.abs(Math.sin(Math.atan2(crab.velocity.x, crab.velocity.z) - crab.yaw)));
  });
  expect(crab.position.z).toBeLessThan(-3);
  expect(highest).toBeLessThan(0.12 * crab.scale + 0.3);
  // 向き直る間を除けば、真横へ進む
  expect(aside.slice(30).every((sine) => sine > 0.9)).toBe(true);
  s.run(3, visitor, () => { hidden ||= crab.buryTime > 0; });
  expect(hidden).toBe(true);
});

test('カメは水底で休み、時々水面まで上がって息をする', () => {
  // 水底で休む長さは、行き先の巡り合わせで大きく変わるので、乱数を変えた平均で見る
  const seeds = 10;
  const ticks = seeds * 200 * 60;
  let [high, low] = [0, 0];
  for (let seed = 1; seed <= seeds; seed++) {
    const s = setup(seed);
    const turtle = s.put('pondturtle', 20, 0, 0);
    let breaths = 0;
    let up = false;
    s.run(200, nobody, () => {
      const { x, y, z } = turtle.position;
      const top = y > waterLevel - 0.12 * turtle.scale;
      if (top && !up) breaths++;
      up = top;
      if (top) high++;
      if (y - floorHeight(x, z) < 0.2 * turtle.scale) low++;
    });
    expect(breaths).toBeGreaterThanOrEqual(2);
    expect(breaths).toBeLessThan(10);
  }
  expect(high / ticks).toBeLessThan(0.15);
  // 水底で休む時間。残りは中層を泳いでいる
  expect(low / ticks).toBeGreaterThan(0.12);
});

test('カエルは岸ぎわの水面に浮いて休み、天敵が来ると潜って逃げる', () => {
  const s = setup();
  const frog = s.put('pondfrog', 7, 40, 0, waterLevel - 0.1);
  let [afloat, resting] = [0, 0];
  s.run(60, nobody, () => {
    afloat += Number(frog.position.y > waterLevel - 0.3);
    // 休む間は、頭を上げて目を水面から出す
    resting += Number(frog.pitch > 0.2);
  });
  expect(afloat / 3600).toBeGreaterThan(0.9);
  expect(resting / 3600).toBeGreaterThan(0.2);
  const from = frog.position.clone();
  frog.yaw = Math.PI / 2;
  frog.senseTime = 0;
  const visitor = { position: from.clone().add(new Vector3(2, 0.3, 0)), velocity: new Vector3(-9, 0, 0), size: 20, alive: true };
  s.run(0.8, visitor);
  expect(frog.position.distanceTo(visitor.position)).toBeGreaterThan(3.5);
});

test('サンショウウオは、水底の起伏に沿って動く', () => {
  const s = setup();
  const it = s.put('salamander', 9, 30, 10);
  it.breathTime = 1000;
  let highest = 0;
  s.run(60, nobody, () => { highest = Math.max(highest, it.position.y - floorHeight(it.position.x, it.position.z)); });
  expect(highest).toBeLessThan(1);
});

test('カエルの子はオタマジャクシで生まれ、育つと親と同じ種になる。混み合っていれば待つ', () => {
  const s = setup();
  const frogs = [s.put('treefrog', 3.2, 0, 0, waterLevel), s.put('treefrog', 3.2, 3, 0, waterLevel)];
  s.run(1);
  const tadpoles = s.eco.creatures.filter((c) => c.species.id === 'tadpole');
  expect(tadpoles).toHaveLength(speciesOf('treefrog').life!.brood);
  expect(tadpoles.every((c) => c.becomes === frogs[0]!.species)).toBe(true);
  const { mature, birth } = speciesOf('tadpole').life!;
  tadpoles[0]!.size = mature + 0.01;
  s.run(DT);
  expect(s.eco.count('treefrog')).toBe(3);
  expect(s.eco.count('tadpole')).toBe(tadpoles.length - 1);
  expect(birth).toBeLessThan(mature);

  const { crowd } = speciesOf('treefrog').life!;
  for (let i = s.eco.count('treefrog'); i < crowd; i++) s.put('treefrog', 2, i * 4, 10, waterLevel);
  tadpoles[1]!.size = mature + 0.01;
  s.run(DT);
  expect(s.eco.count('treefrog')).toBe(crowd);
  expect(tadpoles[1]!.alive).toBe(true);
});
