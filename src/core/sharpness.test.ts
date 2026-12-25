import { describe, expect, it } from 'vitest';
import { createSharpness } from './sharpness';

const SETTINGS = { fps: 60, start: 3.4e6, least: 0.65 };
const FULL = 1512 * 982;

/** 画素の数に比例して時間のかかる GPU を、画面の書き換えに合わせて動かす */
function play(sharpness: ReturnType<typeof createSharpness>, { seconds, area = FULL, hz = 60, fixed = 6, each = 2 }: { seconds: number; area?: number; hz?: number; fixed?: number; each?: number }) {
  let ratio = sharpness.fit(area, 2);
  const ratios = [ratio];
  const gaps: number[] = [];
  let [done, shown] = [0, 0];
  const tick = 1000 / hz;
  while (shown < seconds * 1000) {
    done = Math.max(done, shown) + fixed + (each * ratio * ratio * area) / 1e6;
    const next = Math.max(shown + tick, Math.ceil(done / tick - 1e-6) * tick);
    gaps.push(next - shown);
    const changed = sharpness.frame(next - shown);
    shown = next;
    if (changed !== null) ratios.push((ratio = changed));
  }
  const late = gaps.slice(Math.floor(gaps.length / 2));
  return { ratio, ratios, fps: 1000 / (late.reduce((a, b) => a + b, 0) / late.length) };
}

describe('描く細かさ', () => {
  it('遅い環境では粗くして、目標の速さに近づける', () => {
    const { ratio, fps } = play(createSharpness(SETTINGS), { seconds: 20, each: 4 });
    expect(fps).toBeGreaterThan(56);
    expect(ratio).toBeLessThan(1.5);
  });

  it('速い環境では、端末の細かさいっぱいまで上げる', () => {
    expect(play(createSharpness(SETTINGS), { seconds: 60, each: 0.8 }).ratio).toBe(2);
    expect(play(createSharpness(SETTINGS), { seconds: 60, each: 0.8, hz: 120 }).ratio).toBe(2);
  });

  it('どれだけ遅くても、下限より粗くしない', () => {
    expect(play(createSharpness(SETTINGS), { seconds: 20, each: 30 }).ratio).toBeCloseTo(1.3);
  });

  it('落ち着いた後は、上げ下げを繰り返さない', () => {
    for (const hz of [60, 120]) {
      const sharpness = createSharpness(SETTINGS);
      play(sharpness, { seconds: 60, each: 2.6, hz });
      const { ratios, fps } = play(sharpness, { seconds: 60, each: 2.6, hz });
      expect(ratios.length, `${hz}Hz`).toBeLessThan(8);
      expect(fps, `${hz}Hz`).toBeGreaterThan(56);
    }
  });

  it('一度に変わる細かさは、長さで 14% まで', () => {
    const { ratios } = play(createSharpness(SETTINGS), { seconds: 40, each: 6 });
    for (let i = 1; i < ratios.length; i++) expect(ratios[i]! / ratios[i - 1]!).toBeGreaterThan(0.86);
  });

  it('画面の広さが変わっても、間に合う画素の数を覚えている', () => {
    const sharpness = createSharpness(SETTINGS);
    const { ratio } = play(sharpness, { seconds: 30, each: 4 });
    expect(sharpness.fit(FULL / 4, 2)).toBeCloseTo(Math.min(2, ratio * 2));
    expect(sharpness.fit(FULL, 2)).toBeCloseTo(ratio);
  });

  it('裏に回っていた間は数えない', () => {
    const sharpness = createSharpness(SETTINGS);
    sharpness.fit(FULL, 2);
    for (let i = 0; i < 100; i++) expect(sharpness.frame(1000)).toBeNull();
  });
});
