import { expect, test } from 'vitest';
import { swing, swingFrom, type Drive } from './swing';

const DT = 1 / 60;
const CALM: Drive = { scale: 2, effort: 0.2, knee: 0.25, haste: 0 };
const FULL: Drive = { ...CALM, effort: 1, haste: 1 };

/** 尾を振らせて、1コマごとの様子を返す */
function record(seconds: number, drive: (t: number) => Drive) {
  const s = swingFrom(0);
  for (let i = 0; i < 180; i++) swing(s, DT, CALM);
  return Array.from({ length: seconds * 60 }, (_, i) => {
    swing(s, DT, drive(i * DT));
    return { ...s };
  });
}

test('蹴った後の惰性の間も尾は止まらず、振れ幅が縮んで、だんだんゆっくりになる', () => {
  const frames = record(3, (t) => (t < DT ? { ...CALM, kick: true } : CALM));
  const kick = frames.reduce((a, b) => (b.tempo > a.tempo ? b : a));
  const slack = frames.reduce((a, b) => (b.depth < a.depth ? b : a));
  expect(kick.depth).toBeGreaterThan(0.6);
  // まっすぐに近づいても、波は送り続ける
  expect(slack.depth).toBeLessThan(-0.4);
  expect(slack.depth).toBeGreaterThan(-0.9);
  expect(slack.tempo).toBeGreaterThan(frames.at(-1)!.tempo);
  expect(Math.min(...frames.map((f) => f.tempo))).toBeGreaterThan(CALM.scale);
  // ふだんの振りに戻る
  expect(frames.at(-1)!.depth).toBeCloseTo(CALM.effort, 1);
});

test('力の入りと抜けは滑らかで、1コマで振りが切り替わらない', () => {
  const frames = record(4, (t) => (t < 1 ? FULL : t < 1 + DT ? { ...FULL, kick: true } : FULL));
  for (let i = 1; i < frames.length; i++) {
    expect(Math.abs(frames[i]!.depth - frames[i - 1]!.depth)).toBeLessThan(0.3);
    expect(Math.abs(frames[i]!.tempo - frames[i - 1]!.tempo)).toBeLessThan(5);
  }
});

test('急ぐ間は、滑らずに振り続ける。滑るのは、噛みつきや飛び出しで蹴った後だけ', () => {
  const dash = record(8, () => FULL).slice(60);
  const tempos = dash.map((f) => f.tempo);
  expect(Math.min(...dash.map((f) => f.depth))).toBeGreaterThan(0.5);
  expect(Math.min(...tempos)).toBeGreaterThan(Math.max(...tempos) * 0.95);
  // 噛みつくと一度滑り、まだ急いでいれば、また振り続ける
  const strike = record(4, (t) => ({ ...FULL, kick: t < DT }));
  expect(Math.min(...strike.map((f) => f.depth))).toBeLessThan(-0.4);
  expect(strike.at(-1)!.depth).toBeGreaterThan(0.5);
});

test('胸びれや背びれは、尾の速さにつられて速くも遅くもならない', () => {
  const fins = [record(2, () => CALM), record(2, () => FULL)].map((frames) => frames.at(-1)!.fin - frames[0]!.fin);
  expect(fins[1]).toBeCloseTo(fins[0]!, 5);
});
