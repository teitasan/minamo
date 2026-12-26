import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { CONFIG } from '../config';
import { Swimmer } from '../player/swimmer';
import { areaAt, AREAS, DOWNSTREAM, MIDSTREAM, POND, RAVINE } from './areas';
import { createCover } from './cover';
import { createCurrent } from './current';
import { createWorldLayout } from './layout';
import { createObstacles } from './obstacles';
import { fallAt, FALLS, halfAt, headingAt, levelAt, pointAt } from './river/course';
import { spotOf, wayOf } from './river/map';
import { oxbowSpot } from './river/oxbow';
import { LENGTH, MOUTH, OXBOW, STEPS } from './river/plan';
import { channelCenter, floorHeight, nearPond, waterAt } from './terrain';

const DT = 1 / 60;
const { waterLevel } = CONFIG.world;
const { from, to } = CONFIG.channel;
const layout = createWorldLayout();
const obstacles = createObstacles(layout);
const current = createCurrent(obstacles, createCover(layout));
const flowAt = (x: number, y: number, z: number) => current(x, y, z, new Vector3());
/** 中流の、浅くて速い瀬の道のり */
const RIFFLE = 1930;

/** 中流の緩い砂州へ、水面近くから水平に泳ぐ */
function towardSandbar() {
  const edge = -halfAt(1150);
  const [x, z] = pointAt(1150, edge + 9);
  const [bankX, bankZ] = pointAt(1150, edge);
  const lookYaw = Math.atan2(bankX - x, bankZ - z);
  const fish = new Swimmer(obstacles);
  fish.current = current;
  fish.scale = 1.38;
  fish.place(x, (waterAt(x, z) + floorHeight(x, z)) / 2, z, lookYaw);
  const forward = { lookYaw, lookPitch: 0, thrust: true, dash: false, brake: false, steer: 0 };
  for (let i = 0; i < 180 && !fish.ashore; i++) fish.step(DT, forward);
  expect(fish.ashore).toBe(true);
  return { fish, forward };
}

test('水際では頭、尾、胴の横が岸からはみ出すと、宙で止まらず水に落ちる', () => {
  const edge = -halfAt(1150);
  // 岸へ向かって鼻先だけが陸に掛かる場合と、陸側から両端や横がはみ出す場合
  for (const [offset, lookYaw] of [[1, -Math.PI / 2], [0.4, -Math.PI / 2], [0.4, Math.PI / 2], [0.65, 0]] as const) {
    const [x, z] = pointAt(1150, edge + offset);
    const fish = new Swimmer(obstacles);
    fish.current = current;
    fish.scale = 1.38;
    fish.place(x, waterAt(x, z) + 1.3, z, lookYaw);
    expect(floorHeight(x, z) >= waterAt(x, z)).toBe(offset < 1);
    const idle = { lookYaw, lookPitch: 0, thrust: false, dash: false, brake: false, steer: 0 };
    for (let i = 0; i < 180; i++) fish.step(DT, idle);
    expect(fish.ashore).toBe(false);
    expect(fish.depth).toBeGreaterThan(0);
  }
});

test('砂州では前進を押しても滑らかに泳げず、着地の間を挟んで跳ね進む', () => {
  const { fish, forward } = towardSandbar();
  const start = fish.pose.position.clone();
  let hops = 0;
  let still = 0;
  for (let i = 0; i < 180; i++) {
    const before = fish.velocity.y;
    fish.step(DT, forward);
    if (before < 1 && fish.velocity.y > 2) hops++;
    if (fish.velocity.length() < 0.5) still++;
  }
  expect(hops).toBeGreaterThanOrEqual(3);
  expect(still).toBeGreaterThan(10);
  expect(fish.pose.position.distanceTo(start)).toBeGreaterThan(2 * fish.scale);
  expect(fish.ashore).toBe(true);
  expect(fish.carried.length()).toBe(0);
  // 入力を離して着地した後は、傾斜と流れがあってもその場に留まる
  const idle = { ...forward, thrust: false };
  for (let i = 0; i < 90; i++) fish.step(DT, idle);
  const landed = fish.pose.position.clone();
  for (let i = 0; i < 480; i++) fish.step(DT, idle);
  expect(fish.ashore).toBe(true);
  expect(fish.velocity.length()).toBe(0);
  expect(fish.pose.position.x).toBeCloseTo(landed.x, 6);
  expect(fish.pose.position.z).toBeCloseTo(landed.z, 6);
  // 自分で後ろへ跳ねれば水に戻れる
  for (let i = 0; i < 360 && fish.ashore; i++) fish.step(DT, { ...idle, brake: true });
  expect(fish.ashore).toBe(false);
  expect(fish.depth).toBeGreaterThan(0);
});

test('陸で跳ねている間は空中操作や噛みつきで加速できず、次の着地後に後ろへ跳ねられる', () => {
  const { fish, forward } = towardSandbar();
  for (let i = 0; i < 90 && fish.velocity.y < 3; i++) fish.step(DT, forward);
  expect(fish.velocity.y).toBeGreaterThan(3);
  const before = fish.velocity.clone();
  fish.lunge(CONFIG.bite.lungeTime, null);
  const back = { ...forward, thrust: false, brake: true };
  for (let i = 0; i < 6; i++) fish.step(DT, back);
  expect(fish.velocity.x).toBeCloseTo(before.x, 5);
  expect(fish.velocity.z).toBeCloseTo(before.z, 5);
  expect(fish.velocity.y).toBeCloseTo(before.y - CONFIG.swim.gravity * 6 * DT, 5);
  for (let i = 0; i < 90 && fish.velocity.y < 3; i++) fish.step(DT, back);
  expect(fish.velocity.y).toBeGreaterThan(3);
  expect(fish.velocity.x * before.x + fish.velocity.z * before.z).toBeLessThan(0);
});

test('池から川まで、大きな魚でも通れる水路でつながっている', () => {
  for (let x = from; x <= to; x += 0.5) {
    const z = channelCenter(x);
    expect(floorHeight(x, z), `x=${x}`).toBeLessThan(waterLevel - 8);
    expect(obstacles.distance(x, waterLevel - 6, z), `x=${x}`).toBeGreaterThan(1.3);
  }
});

test('水面は、下流へ行くほど低い。池から来た水路の注ぐ所では、池と同じ高さになる', () => {
  for (let s = 0; s < LENGTH; s += 1) expect(levelAt(s + 1), `s=${s}`).toBeLessThanOrEqual(levelAt(s) + 1e-4);
  for (const n of [-40, 0, 30]) expect(waterAt(...pointAt(MOUTH, n))).toBeCloseTo(waterLevel, 3);
});

test('水のある所では水底に段差がなく、両岸で地面が水面付近まで上がる', () => {
  // 曲がりの外側のえぐれた岸は、切り立っている
  for (let s = 20; s < LENGTH - 45; s += 3.7) {
    // 水路や三日月湖の口では、岸が途切れる
    if (Math.abs(s - MOUTH) < 40 || Math.abs(s - OXBOW.mouth) < 40) continue;
    for (let n = -halfAt(s) - 8; n < halfAt(s) + 8; n += 0.5) {
      const [a, b] = [pointAt(s, n), pointAt(s, n + 0.5)];
      const [low, high] = [floorHeight(...a), floorHeight(...b)];
      if (fallAt(s, n) < 0.01 && Math.max(low - waterAt(...a), high - waterAt(...b)) < 0) expect(Math.abs(low - high), `s=${s} n=${n}`).toBeLessThan(4);
    }
    for (const side of [-1, 1]) expect(floorHeight(...pointAt(s, side * (halfAt(s) + 1.5))), `s=${s}`).toBeGreaterThan(waterAt(...pointAt(s, side * (halfAt(s) + 1.5))) - 0.5);
  }
  // 川の全体を調べるので、少し時間がかかる
}, 60_000);

test('生まれた子が泳ぎ始める場所は、岩から離れた水中にある', () => {
  for (const { start, name } of AREAS) expect(obstacles.distance(...start), name).toBeGreaterThan(3);
});

test('池の水は、流れ込みから出口へ緩く抜ける。筋から外れた深みと入り江は、よどんで動かない', () => {
  for (const [x, z] of [[0, 0], [-10, 25], [30, -40], [-20, 45]] as const) expect(flowAt(x, 26, z).length()).toBe(0);
  const inflow = flowAt(-46, 29, -22.5);
  expect(inflow.x).toBeGreaterThan(1);
  for (const [x, z] of [[-20, -13], [2, -15], [20, -10], [38, -2]] as const) {
    const { x: along } = flowAt(x, 26, z);
    expect(along, `x=${x}`).toBeGreaterThan(0.2);
    // 泳ぎの邪魔にはならない
    expect(along, `x=${x}`).toBeLessThan(1.2);
  }
});

test('川は下流へ流れる。瀬は淵より速く、岸ぎわ、水底、岩のそばは緩い', () => {
  const along = (s: number, n = 0, deep = 2) => {
    const [x, z] = pointAt(s, n);
    const [wx, wz] = wayOf(s);
    const flow = flowAt(x, waterAt(x, z) - deep, z);
    return flow.x * wx + flow.z * wz;
  };
  for (let s = 760; s < LENGTH - 60; s += 40) if (Math.abs(s - 1405) > 80) expect(along(s), `s=${s}`).toBeGreaterThan(0.1);
  const middle = along(RIFFLE);
  expect(middle).toBeGreaterThan(along(1600) * 2.5);
  expect(along(RIFFLE, halfAt(RIFFLE) * 0.93)).toBeLessThan(middle * 0.9);
  expect(along(RIFFLE, 0, waterAt(...pointAt(RIFFLE)) - floorHeight(...pointAt(RIFFLE)) - 0.5)).toBeLessThan(middle * 0.5);
  const [x, z] = pointAt(RIFFLE);
  const [wx, wz] = wayOf(RIFFLE);
  const y = waterAt(x, z) - 3;
  const rock = createObstacles({ rocks: [{ center: [x, y, z], radii: [2, 2, 2], yaw: 0 }], logs: [], weeds: [] });
  expect(createCurrent(rock, () => false)(x + wx * 2.5, y, z + wz * 2.5, new Vector3()).length()).toBeLessThan(middle * 0.5);
});

/** 道のり from から to まで、水底の少し上を伝って上流へ泳ぐ。25秒で着かなければ false */
function climbs(size: number, from: number, to: number, dash: boolean): boolean {
  const s = new Swimmer(obstacles);
  s.current = current;
  s.scale = size / 10;
  const [x, z] = pointAt(from);
  s.place(x, floorHeight(x, z) + 0.8 * s.scale + 0.3, z, headingAt(from) + Math.PI);
  for (let i = 0; i < 60 * 25; i++) {
    const { x, y, z } = s.pose.position;
    const [at, n] = spotOf(x, z)!;
    if (at < to) return true;
    const [ax, az] = pointAt(at - 6, n * 0.7);
    const low = floorHeight(ax, az) + 0.6 + 0.5 * s.scale;
    s.step(DT, { lookYaw: Math.atan2(ax - x, az - z), lookPitch: Math.atan2(low - y, 6), thrust: true, dash, brake: false, steer: 0 });
  }
  return false;
}

test('早瀬は、小さいうちはダッシュしないとさかのぼれず、大きくなれば泳いで上れる', () => {
  for (const { at, run } of STEPS) {
    if (!run) continue;
    expect(climbs(10, at + run + 6, at - 6, false), `s=${at}`).toBe(false);
    expect(climbs(10, at + run + 6, at - 6, true), `s=${at}`).toBe(true);
    expect(climbs(40, at + run + 6, at - 6, false), `s=${at}`).toBe(true);
  }
});

/** 滝の下から助走して跳び、上の水面に入れるか。助走の長さと角度を変えて試す */
function leaps(size: number, { from, to }: (typeof FALLS)[number]): boolean {
  for (const back of [6, 10, 15, 20]) {
    for (const pitch of [0.7, 0.9, 1.1, 1.25]) {
      for (const n of [-0.4, 0, 0.4]) {
        const s = new Swimmer(obstacles);
        s.current = current;
        s.scale = size / 10;
        const start = to + back * (0.6 + 0.4 * s.scale);
        const across = n * halfAt(start);
        const [x, z] = pointAt(start, across);
        s.place(x, Math.max(floorHeight(x, z) + 0.3 * s.scale + 0.3, waterAt(x, z) - 9), z, headingAt(start) + Math.PI);
        for (let i = 0; i < 60 * 5; i++) {
          const { x, z } = s.pose.position;
          const at = spotOf(x, z)![0];
          if (at < from - 1.5 && !s.airborne) return true;
          const [ax, az] = pointAt(at - 6, across);
          s.step(DT, { lookYaw: Math.atan2(ax - x, az - z), lookPitch: s.airborne ? 0.2 : pitch, thrust: true, dash: true, brake: false, steer: 0 });
        }
      }
    }
  }
  return false;
}

test('滝は二つだけ。中ほどの滝は始めの大きさで跳び越えられ、一番上の大滝は、大人にならないと越えられない', () => {
  expect(FALLS).toHaveLength(2);
  const [key, middle] = FALLS;
  expect(leaps(CONFIG.size.playerStart, middle!)).toBe(true);
  expect(leaps(CONFIG.size.playerStart, key!)).toBe(false);
  expect(leaps(CONFIG.family.adultSize, key!)).toBe(true);
});

test('流れの中で跳んでも、運ばれていた勢いは急に消えない', () => {
  const s = new Swimmer(obstacles);
  s.current = current;
  const [x, z] = pointAt(RIFFLE);
  s.place(x, waterAt(x, z) - 2, z);
  const wish = { lookYaw: headingAt(RIFFLE) + Math.PI / 2, lookPitch: 1.2, thrust: true, dash: true, brake: false, steer: 0 };
  let before = 0;
  for (let i = 0; i < 240 && !s.airborne; i++) {
    before = s.carried.length();
    s.step(DT, wish);
  }
  expect(s.airborne).toBe(true);
  expect(before).toBeGreaterThan(3);
  s.step(DT, wish);
  expect(s.carried.length()).toBeCloseTo(before, 0);
});

test('水路の途中は、池と中流のどちらの生き物にも狙われない', () => {
  expect(POND.holds(30, 0)).toBe(true);
  expect(areaAt(130, 0).zone).toBe('midstream');
  expect(areaAt(130, 0).holds(130, 0)).toBe(true);
  for (const { holds } of AREAS) expect(holds(75, channelCenter(75))).toBe(false);
});

test('川のどこにいても、ちょうどその水域が見つかる。place と share は、互いに逆になる', () => {
  for (const area of [...RAVINE, ...MIDSTREAM, ...DOWNSTREAM]) {
    for (const v of [-0.45, -0.2, 0.05, 0.3, 0.45]) {
      const [x, z] = area.place(-0.2, v);
      if (nearPond(x, z)) continue;
      expect(areaAt(x, z), `${area.id} ${v}`).toBe(area);
      expect(area.gap(x, z)).toBe(0);
      expect(area.share(x, z)[1]).toBeCloseTo(v, 1);
    }
  }
});

test('三日月湖は、下流側の口だけで川とつながる、流れのない水', () => {
  const [x, z] = oxbowSpot(0.5, 0.5);
  expect(waterAt(x, z) - floorHeight(x, z)).toBeGreaterThan(8);
  expect(flowAt(x, waterAt(x, z) - 2, z).length()).toBe(0);
  // 川の線から離れた奥でも、水域の生き物は動いている
  expect(areaAt(x, z).zone).toBe('downstream');
  expect(areaAt(x, z).gap(x, z)).toBe(0);
  // 口から奥へ、岸に乗り上げずに泳いで行ける
  for (let p = 0.12; p < 0.9; p += 0.02) {
    const at = oxbowSpot(p, 0.5);
    expect(waterAt(...at) - floorHeight(...at), `p=${p}`).toBeGreaterThan(4);
  }
});
