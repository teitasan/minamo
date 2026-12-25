import { describe, expect, test } from 'vitest';
import { CONFIG } from '../../config';
import { shutAt, strikeAt, type StrikePose } from './strike';

const LAST = 1.2;
const times = Array.from({ length: LAST * 1000 }, (_, i) => i / 1000);

/** その部分が初めて開ききる時刻 */
const peak = (part: keyof StrikePose, shut: number) => {
  const all = times.map((t) => strikeAt(t, shut)[part]);
  return times[all.indexOf(Math.max(...all))]!;
};

describe('吸い込み型の捕食の時間割', () => {
  test('尾の蹴り、口、のど、えらの順に進む', () => {
    const shut = shutAt(0.1);
    const order = (['kick', 'mouth', 'throat', 'gill'] as const).map((part) => peak(part, shut));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(new Set(order).size).toBe(4);
  });

  test('口が閉じ始めるまで、えらは開かない', () => {
    for (const met of [0, 0.1, 0.3]) {
      const shut = shutAt(met);
      for (const t of times.filter((t) => t <= shut)) expect(strikeAt(t, shut).gill).toBe(0);
      expect(strikeAt(peak('gill', shut), shut)).toMatchObject({ gill: 1, mouth: 0 });
    }
  });

  test('すぐ届いても口は開ききり、遠い相手には届くまで開けている', () => {
    const near = shutAt(0);
    expect(Math.max(...times.map((t) => strikeAt(t, near).mouth))).toBe(1);
    const far = shutAt(CONFIG.bite.lungeTime);
    expect(strikeAt(CONFIG.bite.lungeTime, far)).toMatchObject({ mouth: 1, kick: 1, gill: 0 });
  });

  test('終わると、どこも元に戻る', () => {
    for (const value of Object.values(strikeAt(LAST, shutAt(CONFIG.bite.lungeTime)))) expect(value).toBe(0);
  });
});
