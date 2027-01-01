import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { CONFIG } from '../config';
import { SPECIES, speciesOf, type SpeciesId } from '../creatures/species';
import { shortestTurn } from '../core/angles';
import { DAYTIME } from '../rules/day';
import { AREAS } from '../world/areas';
import { seeded } from '../world/layout';
import { createObstacles } from '../world/obstacles';
import { floorHeight } from '../world/terrain';
import { createCreature } from './creature';
import { Ecosystem, type Visitor } from './ecosystem';
import { closeOn } from './feeding';

/** 魚の泳ぎの型。待ち伏せる魚と追いかける魚の違いと、近づき方による気づかれやすさ */

const DT = 1 / 60;
const open = createObstacles({ rocks: [], logs: [], weeds: [] });
const lake = AREAS.find((a) => a.id === 'lake')!;

function setup(id: SpeciesId, size: number, seed = 3) {
  const [x, , z] = lake.start;
  const eco = new Ecosystem(open, () => false, seeded(seed), {}, lake);
  eco.sky = DAYTIME;
  const c = createCreature(speciesOf(id), size, -1, new Vector3(x, 20, z), seeded(3));
  c.yaw = c.senseTime = 0;
  eco.creatures.push(c);
  return { eco, c };
}

test('泳ぐ魚は、どれも泳ぎの型を持つ', () => {
  for (const s of SPECIES) expect(s.style !== undefined, s.name).toBe(s.kind === 'fish');
});

test('待ち伏せる魚はすぐ諦め、追いかける魚は長く追ってくる', () => {
  const chased = (id: SpeciesId, size: number) => {
    const { eco, c } = setup(id, size);
    c.energy = { ...c.energy, belly: 10 };
    const visitor: Visitor = { position: c.position.clone().add(new Vector3(0, 0, 14)), velocity: new Vector3(), size: 20, alive: true };
    let seconds = 0;
    for (let i = 0; i < 60 * 12; i++) {
      eco.step(DT, visitor);
      if (c.mode !== 'chase') {
        if (seconds > 0) break;
        continue;
      }
      seconds += DT;
      // 構えを見てから、ダッシュで逃げる
      if (seconds > 0.35) visitor.velocity.set(0, 0, seconds < 3.8 ? 19 : 9);
      visitor.position.addScaledVector(visitor.velocity, DT);
    }
    return seconds;
  };
  const ambush = chased('lakecatfish', 90);
  expect(ambush).toBeGreaterThan(0);
  expect(ambush).toBeLessThan(2.5);
  expect(chased('bass', 32)).toBeGreaterThan(ambush * 2);
});

test('真後ろからでも、速く近づくと気づかれ、そっと寄れば気づかれない', () => {
  const noticed = (speed: number) => {
    const { eco, c } = setup('sweetfish', 16);
    const visitor: Visitor = { position: c.position.clone().add(new Vector3(0, 0, -5)), velocity: new Vector3(0, 0, speed), size: 40, alive: true };
    eco.step(DT, visitor);
    return c.mode === 'flee';
  };
  expect(noticed(12)).toBe(true);
  expect(noticed(3)).toBe(false);
});

test('型ごとに、全力の続く時間が違う', () => {
  const { ambush, swift, chaser, steady } = CONFIG.ecosystem.styles;
  expect(ambush.lasting).toBeLessThan(swift.lasting);
  expect(swift.lasting).toBeLessThan(chaser.lasting);
  expect(chaser.lasting).toBeLessThan(steady.lasting);
});

/** 目の前の主人公へ飛び出すまでと、飛び出した後の動き */
function strike(id: SpeciesId, size: number) {
  const { eco, c } = setup(id, size);
  c.energy = { ...c.energy, belly: 10 };
  const visitor: Visitor = { position: c.position.clone().add(new Vector3(0, 0, 14)), velocity: new Vector3(), size: 20, alive: true };
  const frames: { waiting: boolean; speed: number; beat: number }[] = [];
  for (let i = 0; i < 60 * 4; i++) {
    const before = c.swing.phase;
    eco.step(DT, visitor);
    if (c.mode === 'chase') frames.push({ waiting: c.windTime > 0, speed: c.velocity.length(), beat: (c.swing.phase - before) / (2 * Math.PI * DT) });
    else if (frames.length > 0) break;
  }
  return { c, waiting: frames.filter((f) => f.waiting), dash: frames.filter((f) => !f.waiting) };
}

test('待ち伏せる魚は、止まって構えてから、0.2秒のうちに全力近くへ達する', () => {
  const { c, waiting, dash } = strike('lakecatfish', 90);
  for (const { speed } of waiting.slice(5)) expect(speed).toBeLessThan(c.species.cruise * c.speed);
  const top = Math.max(...dash.map((f) => f.speed));
  expect(top).toBeGreaterThan(20);
  expect(dash.findIndex((f) => f.speed > top * 0.8) * DT).toBeLessThan(0.2);
});

test('逃げる魚は、力を込めて尾を振っては惰性で進み、速さが伸び縮みする', () => {
  for (const [id, size] of [['minnow', 9], ['redfin', 25], ['taimen', 60]] as const) {
    const { eco, c } = setup(id, size);
    const nobody: Visitor = { position: c.position.clone().add(new Vector3(0, 0, 300)), velocity: new Vector3(), size: 20, alive: false };
    c.mode = 'flee';
    c.fleeTime = 9;
    c.threat.copy(c.position).z -= 40;
    const frames = Array.from({ length: 150 }, () => {
      eco.step(DT, nobody);
      return { speed: c.velocity.length(), depth: c.swing.depth, tempo: c.swing.tempo };
    }).slice(24);
    const speeds = frames.map((f) => f.speed);
    expect(Math.max(...speeds), id).toBeGreaterThan(Math.min(...speeds) * 1.1);
    expect(Math.max(...frames.map((f) => f.depth)), id).toBeGreaterThan(0.4);
    expect(Math.min(...frames.map((f) => f.depth)), id).toBeLessThan(-0.3);
    // 惰性の間も止まらない
    expect(Math.min(...frames.map((f) => f.tempo)), id).toBeGreaterThan(2);
  }
});

/** 池の草むらで、カムルチーの前に主人公を置く。move は、向きが決まってからの動き */
function ambushed(move: (visitor: Visitor) => void, distance = 9) {
  const pond = AREAS.find((a) => a.id === 'pond')!;
  const [x, , z] = pond.start;
  let bitten = false;
  // 草の生えた岸を離れて追わないので、中央のほかは草とする
  const eco = new Ecosystem(open, (px) => Math.abs(px - x) > 9, seeded(3), { attacked: () => (bitten = true) }, pond);
  eco.sky = DAYTIME;
  const c = createCreature(speciesOf('apex'), 45, -1, new Vector3(x, 20, z), seeded(3));
  c.yaw = c.senseTime = 0;
  c.energy = { ...c.energy, belly: 8 };
  eco.creatures.push(c);
  const visitor: Visitor = { position: new Vector3(x, 20, z + distance), velocity: new Vector3(), size: 20, alive: true };
  let began = false;
  let flown = 0;
  const headings: number[] = [];
  const speeds: number[] = [];
  let beats = 0;
  let slowest = Infinity;
  for (let i = 0; i < 60 * 8 && !bitten; i++) {
    const before = c.swing.phase;
    eco.step(DT, visitor);
    if (c.mode === 'chase') began = true;
    else if (began) break;
    if (i > 10 && c.mode === 'chase') slowest = Math.min(slowest, c.swing.phase - before);
    if (!c.lunge) continue;
    move(visitor);
    visitor.position.addScaledVector(visitor.velocity, DT);
    if (c.lunge.wait <= 0) {
      flown++;
      speeds.push(c.velocity.length());
      beats += (c.swing.phase - before) / (2 * Math.PI);
      headings.push(Math.atan2(c.lunge.velocity.x, c.lunge.velocity.z));
    }
  }
  return { bitten, flown, headings, speeds, beats, slowest };
}

test('カムルチーは、動かない相手には噛みつき、向きを決めた後で横へ逃げれば外れる', () => {
  const still = ambushed(() => {});
  expect(still.bitten).toBe(true);
  const dodged = ambushed((v) => v.velocity.set(15, 0, 0));
  expect(dodged.bitten).toBe(false);
  expect(dodged.flown).toBeGreaterThan(3);
  // 飛んでいる間は狙い直さず、相手がどう動いても、同じ弧を通る
  expect(dodged.headings.slice(0, still.headings.length)).toEqual(still.headings);
});

test('カムルチーは、ひと蹴りで飛び出し、弧を描いて滑りながら遅くなる', () => {
  const { headings, speeds, beats, slowest } = ambushed((v) => v.velocity.set(15, 0, 0));
  expect(Math.abs(headings.at(-1)! - headings[0]!)).toBeGreaterThan(0.5);
  const top = Math.max(...speeds);
  expect(speeds.indexOf(top) * DT).toBeLessThan(0.2);
  // 1コマで全速になると、途中が抜けて見える
  speeds.slice(1).forEach((v, i) => expect(Math.abs(v - speeds[i]!)).toBeLessThan(top * 0.2));
  expect(speeds.at(-1)!).toBeLessThan(top * 0.6);
  // 飛び出してから止まるまで、尾は2往復もしない
  expect(beats).toBeLessThan(2);
  // 溜めている間も、体のうねりは止まらない
  expect(slowest).toBeGreaterThan(0.01);
});

test('底の近くにいる相手にも、逸れずに飛びかかる', () => {
  // 下流の、底が平らな所
  const [x, z] = [912, 1453];
  const river = AREAS.find((a) => a.id === 'downstream5')!;
  let caught = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const random = seeded(seed);
    const eco = new Ecosystem(open, () => false, random, {}, river);
    eco.sky = DAYTIME;
    const hunter = createCreature(speciesOf('apex'), 48, -1, new Vector3(x, floorHeight(x, z) + 5, z), random);
    hunter.yaw = 0;
    hunter.energy = { ...hunter.energy, belly: 12 };
    const prey = createCreature(speciesOf('fieldgudgeon'), 8, -1, new Vector3(x, floorHeight(x, z + 11) + 1.5, z + 11), random);
    eco.creatures.push(hunter, prey);
    const nobody: Visitor = { position: new Vector3(x, 20, z + 300), velocity: new Vector3(), size: 20, alive: false };
    for (let i = 0; i < 60 * 8 && prey.alive; i++) eco.step(DT, nobody);
    if (!prey.alive) caught++;
  }
  expect(caught).toBeGreaterThan(7);
});

test('底へ向かって食いついた勢いは、底に沿って抜け、1コマで止まらない', () => {
  const { eco, c } = setup('bass', 30);
  const nobody: Visitor = { position: c.position.clone().add(new Vector3(0, 0, 300)), velocity: new Vector3(), size: 20, alive: false };
  // 食いついた直後の、斜め下へ突っ込む勢い
  c.position.y = floorHeight(c.position.x, c.position.z) + 3;
  c.previousPosition.copy(c.position);
  c.velocity.set(0, -20, 15);
  let last = c.velocity.length();
  for (let i = 0; i < 60; i++) {
    eco.step(DT, nobody);
    const speed = c.velocity.length();
    expect(speed).toBeGreaterThan(last * 0.8);
    last = speed;
  }
});

/** 食いついた直後から、6秒泳がせる。回った角度の合計と、体の向きが進む向きより先に出た角度の最大を返す */
function afterMeal(id: SpeciesId, size: number, seed: number) {
  const { eco, c } = setup(id, size, seed);
  const nobody: Visitor = { position: c.position.clone().add(new Vector3(0, 0, 300)), velocity: new Vector3(), size: 20, alive: false };
  c.velocity.set(Math.sin(c.yaw), 0, Math.cos(c.yaw)).multiplyScalar(c.scale * 3);
  c.hungerTime = 99;
  closeOn(c, null);
  let [turned, lead, last] = [0, 0, 0];
  for (let i = 0; i < 360; i++) {
    eco.step(DT, nobody);
    const turn = shortestTurn(c.previousYaw, c.yaw);
    turned += turn;
    const ahead = shortestTurn(Math.atan2(c.velocity.x, c.velocity.z), c.yaw) * Math.sign(turn);
    lead = Math.max(lead, ahead);
    if (Math.abs(turn) / DT > 0.8) expect(ahead, id).toBeGreaterThan(-0.12);
    // いきなり回り始めない
    expect(Math.abs(turn - last) / DT, id).toBeLessThan(0.6);
    expect(Math.abs(turn) / DT, id).toBeLessThan(3.8);
    last = turn;
  }
  return { turned, lead };
}

test('食べた後は、決まった角度ではなく、次の行き先へ向かって曲がる。頭が先に回り、体は滑りながら付いてくる', () => {
  for (const [id, size] of [['apex', 45], ['taimen', 48], ['bass', 30]] as const) {
    const all = Array.from({ length: 12 }, (_, i) => afterMeal(id, size, i + 1));
    const angles = all.map((a) => a.turned);
    // 同じ個体でも、右へも左へも曲がり、大きさもそろわない
    expect(Math.max(...angles), id).toBeGreaterThan(0.5);
    expect(Math.min(...angles), id).toBeLessThan(-0.5);
    expect(Math.max(...all.map((a) => a.lead)), id).toBeGreaterThan(0.12);
  }
});

test('食いつきを外したハスは、その場で回らず、弧を描いて向き直る', () => {
  let missed = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const { eco, c } = setup('bass', 30);
    const nobody: Visitor = { position: c.position.clone().add(new Vector3(0, 0, 300)), velocity: new Vector3(), size: 20, alive: false };
    c.energy = { ...c.energy, belly: 8 };
    const prey = createCreature(speciesOf('minnow'), 8, -1, c.position.clone().add(new Vector3(Math.sin(c.yaw), 0, Math.cos(c.yaw)).multiplyScalar(10)), seeded(seed));
    eco.creatures.push(prey);
    for (let i = 0; i < 420 && prey.alive; i++) {
      eco.step(DT, nobody);
      if (c.recoverTime <= 0) continue;
      missed++;
      expect(Math.abs(shortestTurn(c.previousYaw, c.yaw)) / DT).toBeLessThan(CONFIG.ecosystem.turn.quick);
    }
  }
  expect(missed).toBeGreaterThan(0);
});
