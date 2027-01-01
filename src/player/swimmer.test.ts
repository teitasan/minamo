import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { CONFIG } from '../config';
import { createLayout } from '../world/layout';
import { createObstacles } from '../world/obstacles';
import { floorHeight } from '../world/terrain';
import { Swimmer, type SwimIntent } from './swimmer';

const DT = 1 / 60;
const { waterLevel } = CONFIG.world;
const open = createObstacles({ rocks: [], logs: [], weeds: [] });
const idle: SwimIntent = { lookYaw: 0, lookPitch: 0, thrust: false, dash: false, brake: false, steer: 0 };

function swimmer(scale = 1, onSplash?: (x: number, z: number, s: number) => void) {
  const s = new Swimmer(open, onSplash);
  s.scale = scale;
  s.place(0, 18, 0);
  return s;
}

function run(s: Swimmer, seconds: number, intent: Partial<SwimIntent>, each?: () => void) {
  for (let i = 0; i < seconds * 60; i++) {
    s.step(DT, { ...idle, ...intent });
    each?.();
  }
}

test('見ている方へ泳ぎ、最高速に落ち着く', () => {
  const s = swimmer();
  run(s, 3, { thrust: true, lookYaw: 0.8, lookPitch: 0.2 });
  expect(s.pose.yaw).toBeCloseTo(0.8, 2);
  expect(s.pose.pitch).toBeCloseTo(0.2, 2);
  expect(s.velocity.length()).toBeGreaterThan(s.cruiseSpeed * 0.95);
  expect(s.velocity.length()).toBeLessThan(s.cruiseSpeed * 1.02);
});

test('離すと、カメラを回しても向きを保ったまま滑る', () => {
  const s = swimmer();
  run(s, 2, { thrust: true });
  const before = s.velocity.length();
  run(s, 1, { lookYaw: Math.PI, lookPitch: 1 });
  expect(Math.abs(s.pose.yaw)).toBeLessThan(0.01);
  expect(s.velocity.length()).toBeGreaterThan(before * 0.55);
  expect(s.velocity.length()).toBeLessThan(before * 0.75);
});

test('S で惰性よりずっと早く止まる', () => {
  const s = swimmer();
  run(s, 2, { thrust: true });
  run(s, 0.7, { brake: true });
  expect(s.velocity.length()).toBeLessThan(0.4);
  expect(s.velocity.z).toBeGreaterThan(0);
});

test('S を押し続けると、向きを変えずにゆっくり下がる', () => {
  const s = swimmer();
  run(s, 2, { thrust: true, lookPitch: 0.4 });
  const { yaw, pitch } = s.pose;
  run(s, 3, { brake: true });
  const speed = s.velocity.length();
  expect(s.velocity.z).toBeLessThan(0);
  expect(speed).toBeGreaterThan(s.cruiseSpeed * 0.15);
  expect(speed).toBeLessThan(s.cruiseSpeed * 0.22);
  expect(s.pose.yaw).toBeCloseTo(yaw, 1);
  expect(s.pose.pitch).toBeCloseTo(pitch, 1);
});

test('岩に頭から突っ込んでも、S で抜け出せる', () => {
  const rock = { center: [0, 18, 6], radii: [3, 3, 3], yaw: 0 } as const;
  const s = new Swimmer(createObstacles({ rocks: [rock], logs: [], weeds: [] }));
  s.place(0, 18, 0);
  run(s, 2, { thrust: true });
  const stuck = s.pose.position.z;
  run(s, 2, { brake: true });
  expect(s.pose.position.z).toBeLessThan(stuck - 1.5);
});

test('真後ろを向いても裏返らず、1.5秒以内に向き直る', () => {
  const s = swimmer();
  run(s, 1, { thrust: true, lookPitch: 0.3 });
  run(s, 1.5, { thrust: true, lookYaw: Math.PI, lookPitch: 0.3 }, () => {
    expect(Math.abs(s.pose.pitch)).toBeLessThan(0.45);
    expect(Math.abs(s.pose.roll)).toBeLessThan(CONFIG.swim.bankAngle + 0.02);
  });
  expect(Math.cos(s.pose.yaw)).toBeLessThan(-0.99);
});

test('右へ曲がると右に傾く', () => {
  const turn = swimmer();
  // yaw が減る向きが右
  run(turn, 0.3, { thrust: true, lookYaw: -1.5 });
  expect(turn.pose.roll).toBeGreaterThan(0.1);
});

test('D で右へ曲がる。止まっていても、惰性でも効く', () => {
  const still = swimmer();
  run(still, 2, { steer: 1 });
  expect(still.pose.yaw / (-2 * still.steerRate)).toBeCloseTo(1, 1);
  expect(still.pose.roll).toBeGreaterThan(0.05);

  const gliding = swimmer();
  run(gliding, 1.5, { thrust: true });
  run(gliding, 1.5, { steer: 1 });
  // +Z を向いているとき、右は -X。進む向きも体について曲がる
  expect(gliding.velocity.x).toBeLessThan(-1);
});

test('大きいほど速く、曲がるのは遅い', () => {
  const small = swimmer(1);
  const big = swimmer(4);
  expect(big.cruiseSpeed).toBeGreaterThan(small.cruiseSpeed);
  for (const s of [small, big]) run(s, 0.5, { thrust: true, lookYaw: 2.5 });
  expect(big.pose.yaw).toBeLessThan(small.pose.yaw);
});

/** 深さ depth から上へ向かい、最初に水へ戻るまでの最高点と、出入りの回数を返す */
function leap(scale: number, depth: number, pitch: number, dash: boolean) {
  let splashes = 0;
  const s = swimmer(scale, () => splashes++);
  s.place(0, waterLevel - depth, 0);
  s.pose.pitch = pitch;
  let peak = -Infinity;
  for (let i = 0; i < 60 * 5 && splashes < 2; i++) {
    s.step(DT, { ...idle, thrust: true, dash, lookPitch: pitch });
    peak = Math.max(peak, s.pose.position.y - waterLevel);
  }
  return { peak, splashes };
}

test('水を出たら加速せず、放物線を描く', () => {
  const s = swimmer();
  let before = new Vector3();
  let checked = 0;
  run(s, 4, { thrust: true, dash: true, lookPitch: 0.9 }, () => {
    if (s.airborne && s.pose.position.y > waterLevel + 0.7 && before.y > 0) {
      expect(s.velocity.z).toBeCloseTo(before.z, 6);
      expect(s.velocity.y - before.y).toBeCloseTo(-CONFIG.swim.gravity * DT, 6);
      checked++;
    }
    before = s.velocity.clone();
  });
  expect(checked).toBeGreaterThan(10);
});

/** 45度で跳び、空中にいる間だけ intent を加える。着水したときの位置を返す */
function land(intent: Partial<SwimIntent>) {
  const s = swimmer();
  s.place(0, waterLevel - 6, 0);
  s.pose.pitch = 0.8;
  let peak = 0;
  let flown = false;
  for (let i = 0; i < 300; i++) {
    s.step(DT, { ...idle, lookPitch: 0.8, ...(s.airborne ? intent : { thrust: true, dash: true }) });
    peak = Math.max(peak, s.pose.position.y);
    if (s.airborne) flown = true;
    else if (flown) break;
  }
  return { x: s.pose.position.x, z: s.pose.position.z, peak };
}

test('空中で左右と前後に少し動ける。高さは変わらない', () => {
  const still = land({});
  const right = land({ steer: 1 });
  const left = land({ steer: -1 });
  const back = land({ brake: true });
  // +Z を向いているとき、右は -X
  expect(right.x).toBeLessThan(-1);
  expect(left.x).toBeCloseTo(-right.x, 3);
  expect(Math.abs(right.x)).toBeLessThan(5);
  expect(back.z).toBeLessThan(still.z - 1);
  expect(right.peak).toBeCloseTo(still.peak, 1);
});

test('真上へ跳ぶとき、尾びれが抜けるまで空中にならない', () => {
  const s = swimmer();
  s.place(0, waterLevel - 6, 0);
  s.pose.pitch = 1.2;
  for (let i = 0; i < 120 && !s.airborne; i++) s.step(DT, { ...idle, thrust: true, dash: true, lookPitch: 1.2 });
  expect(s.airborne).toBe(true);
  expect(s.pose.position.y - Math.sin(s.pose.pitch) * 0.42).toBeGreaterThan(waterLevel);
});

test('水面から下を向いて潜り始めても、空中とみなさない', () => {
  const s = swimmer();
  s.place(0, waterLevel - 0.17, 0);
  run(s, 1.5, { thrust: true, lookPitch: -1.2 }, () => expect(s.airborne).toBe(false));
  expect(s.depth).toBeGreaterThan(3);
});

test('勢いがあるほど高く跳ぶ。普通に泳いでも小さく跳ねる', () => {
  for (const scale of [1, 3, 6]) {
    const cruise = leap(scale, 8 * scale ** 0.5, 1.1, false);
    const shortDash = leap(scale, 1 * scale, 1.1, true);
    const longDash = leap(scale, 8 * scale ** 0.5, 1.1, true);
    expect(cruise.splashes).toBe(2);
    expect(cruise.peak).toBeGreaterThan(0.3 * scale);
    expect(longDash.peak).toBeGreaterThan(cruise.peak * 2);
    expect(longDash.peak).toBeGreaterThan(shortDash.peak);
  }
});

/** 全力で跳んで手を離し、着水した瞬間と、その0.5秒後を返す。初めの角度は真上近く */
function dive(scale: number, lookPitch = 1.2) {
  const s = swimmer(scale);
  s.place(0, waterLevel - 6 * scale ** 0.5, 0);
  let [fell, air] = [0, 0];
  for (let i = 0; i < 600 && !(air && !s.airborne); i++) {
    fell = -s.velocity.y;
    s.step(DT, { ...idle, thrust: true, dash: true, lookPitch });
    if (s.airborne) air += DT;
  }
  const ahead = s.velocity.z;
  run(s, 0.5, {});
  return { air, fell: fell / scale, sunk: s.depth / scale, kept: s.velocity.z / ahead };
}

test('小さいうちも、跳んでいる時間は短くならない', () => {
  const grown = dive(1).air;
  for (const scale of [0.5, 0.7]) expect(dive(scale).air, `${scale}`).toBeGreaterThan(grown);
});

test('着水したら、前への勢いを残して浅く止まる', () => {
  for (const scale of [0.5, 1, 4]) {
    const { fell, sunk } = dive(scale);
    expect(fell, `${scale}`).toBeLessThan(15);
    expect(sunk, `${scale}`).toBeLessThan(2.6);
    expect(dive(scale, 0.7).kept, `${scale}`).toBeGreaterThan(0.6);
  }
});

test('水面に沿って泳いでも、細かく跳ね続けない', () => {
  let splashes = 0;
  const s = swimmer(1, () => splashes++);
  s.place(0, waterLevel - 0.5, -40);
  run(s, 8, { thrust: true, lookPitch: 0.2 });
  expect(splashes).toBe(0);
  expect(Math.abs(s.velocity.y)).toBeLessThan(0.1);
});

test('大きな魚の鼻先が池の岸の小さな平場に掛かっても、胴が水の上なら落ちる', () => {
  const s = swimmer(6);
  // 池の北西。鼻先の下は平らだが、胴の下は深くなっている
  s.place(-30.48, waterLevel + 5.4, -49.329, -5 * Math.PI / 6);
  run(s, 5, {});
  expect(s.airborne).toBe(false);
  expect(s.depth).toBeGreaterThan(0);
});

test('池の口で跳び出しても、着水すれば泳ぎに戻る', () => {
  const s = swimmer();
  s.place(55, 29, 0, Math.PI / 2);
  s.airborne = true;
  s.velocity.set(12, 10, 0);
  run(s, 5, {});
  expect(s.airborne).toBe(false);
  expect(s.pose.position.y).toBeLessThan(waterLevel);
});

test('描画用の位置は、前後の更新の間に入る', () => {
  const s = swimmer();
  run(s, 1, { thrust: true });
  const at = (alpha: number) =>
    s.interpolate(alpha, { position: new Vector3(), yaw: 0, pitch: 0, roll: 0 }).position.z;
  expect(at(0)).toBeLessThan(at(0.5));
  expect(at(1)).toBe(s.pose.position.z);
});

test('開始地点は障害物から離れている', () => {
  const y = waterLevel * 0.6;
  expect(createObstacles(createLayout(7)).distance(0, y, 0)).toBeGreaterThan(3);
  expect(y).toBeGreaterThan(floorHeight(0, 0));
});

test('飛びかかりは短く進み、急に止まらず、水の抵抗で緩やかに落ちる', () => {
  for (const scale of [1, 4]) {
    const s = swimmer(scale);
    const growth = scale ** CONFIG.swim.speedGrowth;
    s.lunge(CONFIG.bite.lungeTime, null);
    let speed = s.velocity.length();
    let first = 0;
    let sharpest = 0;
    let frame = 0;
    run(s, 1, {}, () => {
      const now = s.velocity.length();
      expect(now).toBeLessThan(speed);
      sharpest = Math.max(sharpest, speed - now);
      speed = now;
      if (++frame === 30) first = s.pose.position.z;
    });
    // 体長10cmなら、半秒で体長3〜4つ分ほど
    expect(first / growth).toBeGreaterThan(3);
    expect(first / growth).toBeLessThan(4);
    // 出だしが鋭い分だけ早く落ちるが、1回の更新で落ちる速さは、始めの速さの12%まで
    expect(sharpest).toBeLessThan(CONFIG.bite.lungeSpeed * growth * 0.12);
    expect(speed).toBeGreaterThan(1);
  }
});

test('噛みつきを連打しても、ダッシュより速くは進めない', () => {
  const travel = (intent: Partial<SwimIntent>, bites: boolean) => {
    const s = swimmer();
    s.place(0, 18, -30);
    for (let i = 0; i < 180; i++) {
      if (bites && i % (CONFIG.bite.cooldown * 60) === 0) s.lunge(CONFIG.bite.lungeTime, null);
      s.step(DT, { ...idle, ...intent });
    }
    return s.pose.position.z + 30;
  };
  expect(travel({ thrust: true }, true)).toBeLessThan(travel({ dash: true }, false) * 0.8);
});

test('ダッシュ中に飛びかかっても、勢いは落ちない', () => {
  const s = swimmer();
  run(s, 2, { dash: true });
  const before = s.velocity.length();
  s.lunge(CONFIG.bite.lungeTime, null);
  expect(s.velocity.length()).toBeGreaterThanOrEqual(before - 1e-9);
});
