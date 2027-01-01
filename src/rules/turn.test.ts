import { expect, test } from 'vitest';
import { CONFIG } from '../config';
import { arrivalOf, courseOf, ebbOf, glideOf, slipLeft, spinOf, tiltOf, tipOf, turnRate } from './turn';

const { lead, pace, still, drift, quick } = CONFIG.ecosystem.turn;
const DT = 1 / 60;

test('行きたい向きがほぼ正面なら、そのままの速さで泳ぐ', () => {
  expect(courseOf(lead / 2, 2, 3)).toEqual({ speed: 2, hold: false });
});

test('後ろへ行きたいときは、止まらず、進みながら曲がる', () => {
  for (const turn of [3, -3]) expect(courseOf(turn, 1, 3)).toEqual({ speed: pace * 3, hold: false });
});

test('わずかに下がりたいだけなら、振り向かない', () => {
  const { speed, hold } = courseOf(3, still * 3 * 0.9, 3);
  expect(hold).toBe(true);
  expect(speed).toBeLessThanOrEqual(drift);
});

test('大きい魚ほど、ゆっくり向きを変える。速く泳いでいても、体を曲げる速さより速くは回らない', () => {
  expect(turnRate(2, 3, 8)).toBeCloseTo(turnRate(2, 3, 4) / 2);
  expect(turnRate(0, 3, 5)).toBeGreaterThan(0);
  expect(turnRate(99, 3, 1)).toBeCloseTo(quick);
  expect(turnRate(99, 3, 5)).toBeLessThan(quick);
});

test('頭は、少しずつ勢いをつけて回り始め、向き終わる前に緩んで、行き過ぎない', () => {
  for (const scale of [0.5, 2, 6]) {
    const most = turnRate(3 * scale, 3 * scale, scale);
    let [spin, yaw, peak] = [0, 0, 0];
    const spins = Array.from({ length: 360 }, () => {
      spin = spinOf(spin, 2 - yaw, most, scale, DT);
      yaw += spin * DT;
      peak = Math.max(peak, yaw);
      return spin;
    });
    expect(spins[0]!).toBeLessThan(Math.max(...spins) * 0.3);
    expect(yaw).toBeCloseTo(2, 1);
    expect(peak).toBeLessThan(2.12);
  }
});

test('横滑りは少しの間残り、速く泳ぐほど早く止まる', () => {
  expect(slipLeft(2, 4, 0.1)).toBeGreaterThan(0.5);
  expect(slipLeft(20, 4, 0.1)).toBeLessThan(slipLeft(2, 4, 0.1));
});

test('真上や真下へ行きたくても、傾きの限りまでしか傾かない', () => {
  expect(tiltOf(1, 4, 0.45)).toBeCloseTo(Math.atan2(1, 4));
  expect(tiltOf(3, 0, 0.45)).toBeCloseTo(0.45);
  expect(tiltOf(-3, 0, 0.45)).toBeCloseTo(-0.45);
});

test('頭はすばやく上下へ向け、水平へはゆっくり戻す', () => {
  const seconds = (from: number, to: number) => {
    let [tip, tilt, time] = [0, from, 0];
    while (Math.abs(tilt - to) > 0.1 && time < 9) {
      tip = tipOf(tip, tilt, to, 9, 2, DT);
      tilt += tip * DT;
      time += DT;
    }
    return time;
  };
  expect(seconds(0.45, 0)).toBeGreaterThan(seconds(0, 0.45) * 1.3);
});

test('水底へ下りる角度は、低くなるほど浅くなり、着くころにはほぼ水平になる', () => {
  const angles = [2, 1, 0.5, 0.2, 0].map((above) => glideOf(above * 3, 3));
  for (let i = 1; i < angles.length; i++) expect(angles[i]).toBeLessThan(angles[i - 1]!);
  expect(angles.at(-1)).toBeLessThan(0.15);
  // 鼻先（体の真ん中から体長の半分前）は、腹より先に着かない
  for (const above of [0.2, 0.5, 1]) expect(Math.sin(glideOf(above * 3, 3)) / 2).toBeLessThan(above);
});

test('止まるときは、初めに大きく落ちてだんだん緩み、大きい魚ほど長く滑る', () => {
  /** 速さが4割へ落ちるまでの秒数 */
  const seconds = (scale: number) => {
    let [speed, time] = [3, 0];
    for (; speed > 1.2; time += DT) speed -= ebbOf(speed, scale) * DT;
    return time;
  };
  expect(ebbOf(1, 1)).toBeLessThan(ebbOf(3, 1));
  expect(seconds(1)).toBeGreaterThan(0.6);
  expect(seconds(4.5)).toBeGreaterThan(seconds(1) * 1.3);
});

test('行き先へは、緩めきれる速さで寄り、行き過ぎない', () => {
  for (const scale of [0.3, 1, 5]) {
    for (const firm of [false, true]) {
      let [gap, speed] = [9, 3];
      for (let t = 0; t < 40; t += DT) {
        const wanted = Math.min(3, arrivalOf(gap, scale, firm));
        speed = Math.max(wanted, speed - ebbOf(speed - wanted, scale) * (firm ? CONFIG.ecosystem.turn.firm : 1) * DT);
        gap -= speed * DT;
      }
      expect(Math.abs(gap)).toBeLessThan(0.1);
    }
  }
});
