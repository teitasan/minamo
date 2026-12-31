import { describe, expect, test } from 'vitest';
import { CONFIG } from '../config';
import { biteAt, biteEnds, CALM, habitOf, leadOf, nibbleAt, peckAt, scrapeAt, shutAt, swallowAt } from './bite';
import { SPECIES } from './species';

const eaters = SPECIES.filter(({ diet }) => diet.length > 0);
const times = (end: number) => Array.from({ length: 200 }, (_, i) => (end * i) / 199);

describe.each(eaters.map(({ name, id }) => ({ name, habit: habitOf(id) })))('$nameの噛みつき', ({ habit }) => {
  const shut = shutAt(habit, leadOf(habit));
  const end = biteEnds(habit, shut);

  test('獲物に届くころに、口が開ききっている', () => {
    expect(biteAt(habit, leadOf(habit), shut, 1).mouth).toBeCloseTo(1);
  });

  test('えらは、口が閉じ始めるまで開かない', () => {
    for (const t of times(shut)) expect(biteAt(habit, t, shut, 1).gill).toBeCloseTo(0);
    expect(Math.max(...times(end).map((t) => biteAt(habit, t, shut, 1).gill))).toBeGreaterThan(0.8);
  });

  test('開く量は 0〜1 に収まり、終わればふだんの姿勢に戻る', () => {
    for (const t of times(end)) {
      const { mouth, throat, gill, brake } = biteAt(habit, t, shut, 1);
      for (const x of [mouth, throat, gill, brake]) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(1);
      }
    }
    for (const x of Object.values(biteAt(habit, end + 0.01, shut, 1))) expect(x).toBeCloseTo(0, 1);
  });

  test('届かないうちは、口を開けたまま待つ', () => {
    expect(biteAt(habit, leadOf(habit) + 0.2, Infinity, 1)).toMatchObject({ mouth: 1, gill: 0 });
  });
});

test('カムルチーは溜めてから飛び出し、ブルーギルはひれを張って止まる', () => {
  const most = (id: 'apex' | 'hunter' | 'minnow', part: 'coil' | 'brake' | 'yaw') => {
    const habit = habitOf(id);
    const shut = shutAt(habit, leadOf(habit));
    return Math.max(...times(biteEnds(habit, shut)).map((t) => Math.abs(biteAt(habit, t, shut, 1)[part])));
  };
  expect(most('apex', 'coil')).toBeGreaterThan(0.8);
  expect(most('apex', 'yaw')).toBeGreaterThan(0.15);
  expect(most('hunter', 'brake')).toBeGreaterThan(0.9);
  expect(most('minnow', 'brake')).toBe(0);
});

test('獲物はすぐ口元へ吸い込まれ、大きいほど飲み込むのに時間がかかる', () => {
  const habit = habitOf('apex');
  expect(swallowAt(habit, 0, 0.3)).toEqual({ drawn: 0, sunk: 0 });
  expect(swallowAt(habit, CONFIG.feeding.suckTime, 0.3).drawn).toBe(1);
  expect(swallowAt(habit, 0.3, 0.1).sunk).toBe(1);
  expect(swallowAt(habit, 0.3, 0.5).sunk).toBeLessThan(0.5);
  expect(swallowAt(habit, 1.2, 0.5).sunk).toBe(1);
});

test('ついばみは時々で、個体ごとに間合いが違う', () => {
  const pecks = (quirk: number) => times(60).map((t) => Number(peckAt(t, quirk).mouth > 0.3));
  const share = pecks(0.4).reduce((n, x) => n + x, 0) / 200;
  expect(share).toBeGreaterThan(0.01);
  expect(share).toBeLessThan(0.3);
  expect(pecks(0.4)).not.toEqual(pecks(0.7));
});

test('ついばむときは、頭を振らない', () => {
  for (const t of times(60)) expect(peckAt(t, 0.4)).toMatchObject({ yaw: 0, pitch: 0, roll: 0, bend: 0 });
});

test('アユは、決まった側へ身を倒して石を削り、元の姿勢へ戻る', () => {
  const [left, right] = [scrapeAt(0.55, 1), scrapeAt(0.55, -1)];
  expect(left.mouth).toBeGreaterThan(0.9);
  expect(left.roll).toBeGreaterThan(0.8);
  expect(right.roll).toBeCloseTo(-left.roll);
  for (const part of [0, 1]) for (const [key, x] of Object.entries(scrapeAt(part, 1))) expect(x, key).toBeCloseTo(CALM[key as keyof typeof CALM], 5);
});

test('エビが引きちぎるのは、死骸を食べるときだけ', () => {
  expect(times(4).every((t) => nibbleAt(t, 0.3, 0).gill === 0)).toBe(true);
  expect(times(4).some((t) => nibbleAt(t, 0.3, 1).gill > 0.5)).toBe(true);
});
