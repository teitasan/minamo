import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { CONFIG } from '../config';
import { Swimmer } from '../player/swimmer';
import { fullVitals, tick } from '../rules/vitals';
import { areaAt, AREAS, BASIN, DOWNSTREAM, MIDSTREAM, OUTFLOW, POND, RAVINE, UPSTREAM } from './areas';
import { createCover } from './cover';
import { createCurrent } from './current';
import { createWorldLayout } from './layout';
import { createObstacles } from './obstacles';
import { fallAt, FALLS, halfAt, headingAt, levelAt, pointAt } from './river/course';
import { frothAt, GREAT_FALL, spotOf, wayOf } from './river/map';
import { INFLOWS, lakeInshore, LAKE_LEVEL, LAKE_SHORE, VALLEY } from './lake/shape';
import { DOOR, JOIN_SPAN, JOINED, OUTLET } from './river/outlet';
import { BROOK_SPAN, INTAKE_SPAN, LENGTH, MARSH_SPAN, MOUTH, MOUTH_SPAN, STEPS } from './river/plan';
import { alongPath } from './noise';
import { mouthInshore, THREAD } from './pond/mouth';
import { floorHeight, nearPond, waterAt } from './terrain';

const DT = 1 / 60;
const { waterLevel } = CONFIG.world;
const layout = createWorldLayout();
const obstacles = createObstacles(layout);
const current = createCurrent(obstacles, createCover(layout));
const flowAt = (x: number, y: number, z: number) => current(x, y, z, new Vector3());
/** 中流の、浅くて速い瀬の道のり */
const RIFFLE = 3034;
/** 中流の、曲がりの内側の砂州の道のり */
const BAR = 2820;

/** 中流の緩い砂州へ、水面近くから水平に泳ぐ */
function towardSandbar() {
  const edge = halfAt(BAR);
  const [x, z] = pointAt(BAR, edge - 9);
  const [bankX, bankZ] = pointAt(BAR, edge);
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
  // 沖から岸へ向かって、底が初めて水の上に出る所
  let edge = halfAt(BAR) - 12;
  while (floorHeight(...pointAt(BAR, edge)) < waterAt(...pointAt(BAR, edge))) edge += 0.05;
  const [[x0, z0], [x1, z1]] = [pointAt(BAR, edge), pointAt(BAR, edge + 1)];
  const ashore = Math.atan2(x1 - x0, z1 - z0);
  // 岸へ向かって鼻先だけが陸に掛かる場合と、陸側から両端や横がはみ出す場合
  for (const [offset, lookYaw] of [[0.6, ashore], [-0.02, ashore], [-0.02, ashore + Math.PI], [0.2, ashore + Math.PI / 2]] as const) {
    const [x, z] = pointAt(BAR, edge - offset);
    const fish = new Swimmer(obstacles);
    fish.current = current;
    fish.scale = 1.38;
    fish.place(x, waterAt(x, z) + 1.3, z, lookYaw);
    expect(floorHeight(x, z) >= waterAt(x, z)).toBe(offset < 0);
    const idle = { lookYaw, lookPitch: 0, thrust: false, dash: false, brake: false, steer: 0 };
    for (let i = 0; i < 180; i++) fish.step(DT, idle);
    expect(fish.ashore, `offset=${offset}`).toBe(false);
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
  expect(fish.velocity.y).toBeCloseTo(before.y - CONFIG.swim.flop.gravity * 6 * DT, 5);
  for (let i = 0; i < 90 && fish.velocity.y < 3; i++) fish.step(DT, back);
  expect(fish.velocity.y).toBeGreaterThan(3);
  expect(fish.velocity.x * before.x + fish.velocity.z * before.z).toBeLessThan(0);
});

/** 池の水が川へ抜ける筋の上の、その x の所 */
const threadAt = (x: number) => {
  let [z, gap] = [0, Infinity];
  for (let at = -10; at < 60; at += 0.25) {
    const near = alongPath(THREAD, x, at).gap;
    if (near < gap) [z, gap] = [at, near];
  }
  return z;
};

test('池から川まで、大きな魚でも通れる筋でつながっている', () => {
  for (let x = 40; x <= 118; x += 0.5) {
    const z = threadAt(x);
    expect(floorHeight(x, z), `x=${x}`).toBeLessThan(waterLevel - 8);
    expect(obstacles.distance(x, waterLevel - 6, z), `x=${x}`).toBeGreaterThan(1.3);
  }
});

test('池の口は、水路ではなく広い浅瀬として川へ開く', () => {
  for (const x of [55, 70, 85, 100]) {
    let wide = 0;
    for (let z = -60; z < 80; z += 0.5) if (floorHeight(x, z) < waterLevel) wide += 0.5;
    expect(wide, `x=${x}`).toBeGreaterThan(50);
    // 岸へ向かって、なだらかに浅くなる
    for (let z = -60; z < 80; z += 0.5) {
      if (Math.abs(mouthInshore(x, z)) < 6) expect(Math.abs(floorHeight(x, z + 0.5) - floorHeight(x, z)), `x=${x} z=${z}`).toBeLessThan(0.9);
    }
  }
});

test('口の棚の先は、土手を挟まずに川の深みへ落ちる', () => {
  for (let z = -5; z <= 55; z += 2.5) {
    for (let x = 104; x < 124; x += 0.5) expect(floorHeight(x + 0.5, z) - floorHeight(x, z), `x=${x} z=${z}`).toBeLessThan(0.4);
  }
});

test('水面は、下流へ行くほど低い。池の口の前では、池と同じ高さになる', () => {
  for (let s = 0; s < LENGTH; s += 1) expect(levelAt(s + 1), `s=${s}`).toBeLessThanOrEqual(levelAt(s) + 1e-4);
  for (const n of [-40, 0, 30]) expect(waterAt(...pointAt(MOUTH, n))).toBeCloseTo(waterLevel, 3);
});

test('水のある所では水底に段差がなく、両岸で地面が水面付近まで上がる', () => {
  // 曲がりの外側のえぐれた岸は、切り立っている
  for (let s = 20; s < LENGTH - 230; s += 3.7) {
    // 池の口と、ほかの流れや沼とつながる所では、岸が途切れる
    if ([MOUTH_SPAN, JOIN_SPAN, BROOK_SPAN, INTAKE_SPAN, MARSH_SPAN].some(([from, to]) => s > from - 15 && s < to + 15)) continue;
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
  // 小川と用水路は、どこも狭い
  for (const { start, name, zone } of AREAS) expect(obstacles.distance(...start), name).toBeGreaterThan(zone === 'brook' ? 1.5 : zone === 'farm' ? 2.4 : 3);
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
  for (let s = 760; s < LENGTH - 440; s += 40) if (Math.abs(s - 2268) > 80) expect(along(s), `s=${s}`).toBeGreaterThan(0.1);
  const middle = along(RIFFLE);
  expect(middle).toBeGreaterThan(along(2780) * 2.5);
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

/** 滝の下から助走して挑み、12秒粘って、上の水面に入れるか。助走の長さと角度を変えて試す。スタミナは本物と同じに減る */
function leaps(size: number, { from, to }: (typeof FALLS)[number], spring = 1): boolean {
  for (const back of [6, 10, 15, 20]) {
    for (const pitch of [0.5, 0.7, 0.9, 1.1, 1.25]) {
      for (const n of [-0.7, -0.4, 0, 0.4, 0.7]) {
        const s = new Swimmer(obstacles);
        s.current = current;
        s.froth = frothAt;
        s.scale = size / 10;
        s.spring = spring;
        const start = to + back * (0.6 + 0.4 * s.scale);
        const across = n * halfAt(start);
        const [x, z] = pointAt(start, across);
        s.place(x, Math.max(floorHeight(x, z) + 0.3 * s.scale + 0.3, waterAt(x, z) - 9), z, headingAt(start) + Math.PI);
        let body = fullVitals();
        for (let i = 0; i < 60 * 12; i++) {
          const { x, z } = s.pose.position;
          const at = spotOf(x, z)![0];
          if (at < from - 1.5 && !s.airborne) return true;
          const [ax, az] = pointAt(at - 6, across);
          const dash = !body.exhausted;
          body = tick(body, DT, { spend: dash && !s.airborne ? CONFIG.swim.dashCostPerSecond : 0, hunger: 0 });
          s.step(DT, { lookYaw: Math.atan2(ax - x, az - z), lookPitch: s.airborne ? 0.2 : pitch, thrust: true, dash, brake: false, steer: 0 });
        }
      }
    }
  }
  return false;
}

test('滝は二つだけ。中ほどの滝は始めの大きさで越えられる', () => {
  expect(FALLS).toHaveLength(2);
  expect(leaps(CONFIG.size.playerStart, FALLS[1]!)).toBe(true);
});

test('大滝は、どれだけ育っても、粘っても、跳ぶ力がなければ越えられない', () => {
  for (const size of [CONFIG.family.adultSize, 60, CONFIG.growth.playerLimit]) expect(leaps(size, GREAT_FALL), `${size}cm`).toBe(false);
}, 30_000);

test('大滝は、跳ぶ力を半分まで伸ばした大きな魚なら越えられる', () => {
  expect(leaps(60, GREAT_FALL, 1 + CONFIG.heritage.effects.leap * 0.5)).toBe(true);
  expect(leaps(CONFIG.size.playerStart, GREAT_FALL, 1 + CONFIG.heritage.effects.leap)).toBe(false);
}, 30_000);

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

test('入り江の口では、入り江と池の生き物の範囲が切れ目なく接する', () => {
  expect(POND.holds(30, 0)).toBe(true);
  expect(areaAt(130, 0)).toBe(BASIN);
  expect(areaAt(130, 0).holds(130, 0)).toBe(true);
  for (const x of [70, 83, 85, 100]) expect(AREAS.filter((a) => a.holds(x, threadAt(x))), `x=${x}`).toHaveLength(1);
});

test('川のどこにいても、ちょうどその水域が見つかる。place と share は、互いに逆になる', () => {
  for (const area of [OUTFLOW, ...RAVINE, ...UPSTREAM, ...MIDSTREAM, BASIN, ...DOWNSTREAM]) {
    for (const v of [-0.45, -0.2, 0.05, 0.3, 0.45]) {
      const [x, z] = area.place(-0.2, v);
      if (nearPond(x, z)) continue;
      expect(areaAt(x, z), `${area.id} ${v}`).toBe(area);
      expect(area.gap(x, z)).toBe(0);
      expect(area.share(x, z)[1]).toBeCloseTo(v, 1);
    }
  }
});

test('湖は、流れ出る川一本だけで中流とつながる', () => {
  // 沖は深く、流れがない
  const [x, z] = VALLEY.at(-1)!;
  expect(waterAt(x, z) - floorHeight(x, z)).toBeGreaterThan(50);
  expect(flowAt(x, LAKE_LEVEL - 5, z).length()).toBeLessThan(0.01);
  expect(areaAt(x, z).id).toBe('lake');
  // 水の上を塗り広げる。流れ出る川をせき止めると、湖から川へは出られない
  const spread = (dam: boolean) => {
    const seen = new Set<string>();
    const next: [number, number][] = [[Math.round(x / 3), Math.round(z / 3)]];
    while (next.length > 0) {
      const [i, j] = next.pop()!;
      const at = [i * 3, j * 3] as const;
      if (seen.has(`${i} ${j}`) || floorHeight(...at) > waterAt(...at) - 0.3) continue;
      const [s, n] = OUTLET.near(...at);
      if (dam && s > 200 && s < 215 && Math.abs(n) < 60) continue;
      if (areaAt(...at).id.startsWith('midstream')) return true;
      seen.add(`${i} ${j}`);
      next.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
    }
    return false;
  };
  expect(spread(true)).toBe(false);
  expect(spread(false)).toBe(true);
});

test('湖の岸は、流れ出す所のほかは陸に囲まれ、まわりの水面は傾かない', () => {
  for (const [x, z] of LAKE_SHORE) {
    const [dx, dz] = [lakeInshore(x + 6, z) - lakeInshore(x - 6, z), lakeInshore(x, z + 6) - lakeInshore(x, z - 6)];
    const steep = Math.hypot(dx, dz);
    const at = [x - (dx / steep) * 26, z - (dz / steep) * 26] as const;
    const [s, n] = OUTLET.near(...at);
    if (Math.abs(n) < OUTLET.halfAt(s) + 20) continue;
    expect(waterAt(...at), `${at}`).toBeCloseTo(LAKE_LEVEL, 3);
    // 沢の刻んだ谷も、奥では水の上に出る
    if (INFLOWS.every((f) => Math.hypot(f.x - at[0], f.z - at[1]) > 45)) expect(floorHeight(...at), `${at}`).toBeGreaterThan(LAKE_LEVEL + 1);
  }
});

test('湖から出る川は、段差なく下って本流と同じ高さで合流し、大きな体でも通れる', () => {
  let before = LAKE_LEVEL;
  for (let s = 0; s < OUTLET.plan.length; s += 1) {
    const [x, z] = OUTLET.pointAt(s);
    const water = waterAt(x, z);
    expect(water, `s=${s}`).toBeLessThanOrEqual(before + 0.01);
    expect(before - water, `s=${s}`).toBeLessThan(0.06);
    before = water;
    // 流れの真ん中あたりに、深い所が必ずある
    let deepest = 0;
    for (let n = -0.7; n <= 0.7; n += 0.1) {
      const at = OUTLET.pointAt(s, n * OUTLET.halfAt(s));
      deepest = Math.max(deepest, waterAt(...at) - floorHeight(...at));
    }
    expect(deepest, `s=${s}`).toBeGreaterThan(3.8);
  }
  for (let s = DOOR + 10; s < JOINED - 20; s += 10) {
    const [x, z] = OUTLET.pointAt(s);
    const flow = flowAt(x, waterAt(x, z) - 1.5, z);
    const way = OUTLET.headingAt(s);
    expect(flow.x * Math.sin(way) + flow.z * Math.cos(way), `s=${s}`).toBeGreaterThan(0.1);
  }
  // 湖、流れ出る川、中流と、順に移る
  const passed: string[] = [];
  for (let s = 0; s <= OUTLET.plan.length; s += 2) {
    const id = areaAt(...OUTLET.pointAt(s)).id;
    if (passed.at(-1) !== id) passed.push(id);
  }
  // 合流する所は、中流の水域の区切りに当たる
  expect(passed.slice(0, 2)).toEqual(['lake', 'outlet']);
  expect(passed.slice(2).every((id) => id.startsWith('midstream')), `${passed}`).toBe(true);
});

test('湖から出る川は、10cmの魚でも、水底を伝ってさかのぼれる', () => {
  const s = new Swimmer(obstacles);
  s.current = current;
  s.scale = 1;
  const from = OUTLET.pointAt(JOINED - 10);
  s.place(from[0], floorHeight(...from) + 1.2, from[1], OUTLET.headingAt(JOINED - 10) + Math.PI);
  for (let i = 0; i < 60 * 240; i++) {
    const { x, y, z } = s.pose.position;
    const [at, n] = OUTLET.near(x, z);
    if (at < DOOR) return;
    const [ax, az] = OUTLET.pointAt(at - 7, n * 0.7);
    s.step(DT, { lookYaw: Math.atan2(ax - x, az - z), lookPitch: Math.atan2(floorHeight(ax, az) + 1.3 - y, 7), thrust: true, dash: false, brake: false, steer: 0 });
  }
  expect.fail(`${OUTLET.near(s.pose.position.x, s.pose.position.z)}`);
});
