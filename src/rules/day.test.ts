import { expect, test } from 'vitest';
import { cohesion, dayPace, DAYTIME, grazingDepth, huntingMood, isHour, predatorSight, prowl, restRatio, skyAt, stillness, wariness } from './day';

const NOON = skyAt(0.5);
const DUSK = skyAt(0.788);
const NIGHT = skyAt(0);

test('太陽は東から昇って西へ沈み、昼は夜より長い', () => {
  expect(NOON).toEqual({ altitude: 1, light: 1, twilight: 0 });
  expect(DAYTIME).toEqual(NOON);
  expect(NIGHT.altitude).toBeLessThan(0);
  expect(NIGHT.light).toBe(0);
  const minutes = Array.from({ length: 1440 }, (_, i) => skyAt(i / 1440));
  const day = minutes.filter((s) => s.light > 0.5).length;
  expect(day).toBeGreaterThan(720);
  // 真夜中をまたいでも途切れない
  expect(skyAt(0.9999).altitude).toBeCloseTo(skyAt(0).altitude, 3);
});

test('薄暗いのは朝夕だけで、明るさは急に変わらない', () => {
  expect(DUSK.twilight).toBeGreaterThan(0.95);
  expect(skyAt(0.212).twilight).toBeGreaterThan(0.95);
  for (let t = 0; t < 1; t += 0.001) expect(Math.abs(skyAt(t + 0.001).light - skyAt(t).light)).toBeLessThan(0.02);
});

test('昼、朝夕、夜の時間帯は重ならず、どれも一日のうちにある', () => {
  expect(isHour(NOON, 'day')).toBe(true);
  expect(isHour(DUSK, 'twilight')).toBe(true);
  expect(isHour(NIGHT, 'night')).toBe(true);
  for (let t = 0; t < 1; t += 0.001) {
    const sky = skyAt(t);
    expect(Number(isHour(sky, 'day')) + Number(isHour(sky, 'night'))).toBeLessThan(2);
  }
  expect(isHour(NOON, 'twilight') || isHour(NIGHT, 'twilight')).toBe(false);
});

test('狩りをする魚は朝夕に一番活発で、夜は休む', () => {
  for (const activity of [huntingMood, predatorSight, prowl]) {
    expect(activity(DUSK)).toBeGreaterThan(activity(NOON));
    expect(activity(NOON)).toBeGreaterThan(activity(NIGHT));
  }
  expect(restRatio(DUSK)).toBeLessThan(0.5);
  expect(restRatio(NOON)).toBe(1);
});

test('暗いほど、獲物は気づくのが遅れ、群れはほどけ、泳ぎは遅くなる', () => {
  for (const alertness of [wariness, cohesion, dayPace]) {
    expect(alertness(NOON)).toBe(1);
    expect(alertness(DUSK)).toBeLessThan(alertness(NOON));
    expect(alertness(NIGHT)).toBeLessThan(alertness(DUSK));
    expect(alertness(NIGHT)).toBeGreaterThan(0);
  }
});

test('プランクトンを追う魚は、夜に浮かび、昼に沈む。いられる高さからは出ない', () => {
  const [dayLow, dayHigh] = grazingDepth(NOON, [9, 27]);
  const [nightLow, nightHigh] = grazingDepth(NIGHT, [9, 27]);
  expect(dayLow).toBe(9);
  expect(nightHigh).toBe(27);
  expect(nightLow).toBeGreaterThan(dayLow + 5);
  expect(dayHigh).toBeLessThan(nightHigh - 5);
});

test('水底の生き物は、昼に立ち止まり、夜に出歩く', () => {
  expect(stillness(NOON, 0.7)).toBeGreaterThan(0.7);
  expect(stillness(NIGHT, 0.7)).toBeLessThan(0.7);
  expect(stillness(NOON, 0.9)).toBeLessThan(1);
});
