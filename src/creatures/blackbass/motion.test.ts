import { expect, test } from 'vitest';
import { Vector3 } from 'three';
import { CONFIG } from '../../config';
import { spineOf } from '../arch';
import { BassMotion, type Behaviour } from './motion';

const CALM: Behaviour = { yaw: 0, pitch: 0, roll: 0, speed: 1, effort: 0.2, scale: 1, strikes: 0, striking: false, lunging: false, braking: false, dead: false };

function run(motion: BassMotion, seconds: number, behaviour: (time: number) => Partial<Behaviour> = () => ({})) {
  for (let t = 0; t < seconds; t += 1 / 60) motion.update(1 / 60, { ...CALM, ...behaviour(t) });
  return motion;
}

/** met 秒で獲物に届く噛みつき。毎回の様子を並べて返す */
function strike(motion: BassMotion, met: number, more: Partial<Behaviour> = {}) {
  const frames: Pick<BassMotion, 'mouth' | 'throat' | 'gill' | 'kick' | 'spread' | 'intake' | 'outflow'>[] = [];
  run(motion, 0.9, (t) => {
    frames.push({ ...motion });
    return { strikes: 1, striking: t < met, lunging: t < met, ...more };
  });
  return frames;
}
const most = (frames: ReturnType<typeof strike>, part: keyof ReturnType<typeof strike>[number]) => Math.max(...frames.map((f) => f[part]));

test('噛みつくと、えらを閉じたまま口で吸い込み、口を閉じてからえらで水を出す', () => {
  const motion = run(new BassMotion(), 1);
  const frames = strike(motion, 0.1);
  expect(most(frames, 'mouth')).toBeGreaterThan(0.9);
  expect(most(frames, 'throat')).toBeGreaterThan(0.9);
  expect(most(frames, 'gill')).toBeGreaterThan(0.9);
  for (const f of frames) {
    if (f.intake > 0.3) expect(f.gill).toBeLessThan(0.15);
    if (f.gill > 0.6) expect(f.mouth).toBeLessThan(0.5);
    expect(Math.min(f.intake, f.outflow)).toBeLessThan(0.05);
  }
  expect(motion.mouth).toBeLessThan(0.2);
  expect(motion.gill).toBeLessThan(0.3);
});

test('噛みついたその瞬間に獲物へ届いても、口は開く', () => {
  const frames = strike(run(new BassMotion(), 1), 0);
  expect(most(frames, 'mouth')).toBeGreaterThan(0.85);
  expect(most(frames, 'gill')).toBeGreaterThan(0.9);
});

test('飛び出すときは尾を大きく振り、畳んだひれを張って止まる', () => {
  const motion = run(new BassMotion(), 1);
  const before = motion.stroke;
  const frames = strike(motion, 0.15);
  expect(most(frames, 'kick')).toBeGreaterThan(0.9);
  // 片側から反対側まで、大きくひと振りする。何度も往復すると、早回しに見える
  expect(motion.stroke - before).toBeGreaterThan(Math.PI);
  expect(motion.stroke - before).toBeLessThan(Math.PI * 2);
  expect(motion.kick).toBeLessThan(0.02);
  expect(Math.min(...frames.slice(0, 15).map((f) => f.spread))).toBeLessThan(0.2);
  expect(most(frames.slice(15), 'spread')).toBeGreaterThan(0.85);
});

test('大きな魚ほど尾をゆっくり振り、息切れ中は弱くしか蹴らない', () => {
  const turned = (more: Partial<Behaviour>) => {
    const motion = run(new BassMotion(), 1);
    strike(motion, 0.15, more);
    return motion.stroke;
  };
  expect(turned({ scale: 5 })).toBeLessThan(turned({}) * 0.6);
  expect(turned({ lunging: false })).toBeLessThan(turned({}) * (CONFIG.strike.weakKick + 0.1));
});

test('力尽きたら、噛みつく動きも途中でやめる', () => {
  const motion = run(new BassMotion(), 1);
  run(motion, 0.05, () => ({ strikes: 1, striking: true, lunging: true }));
  run(motion, 0.5, () => ({ strikes: 1, dead: true }));
  expect(motion.kick).toBeLessThan(0.01);
  expect(motion.throat).toBeLessThan(0.01);
  expect(motion.outflow).toBe(0);
});

test('曲がる側へ体がしなり、まっすぐ泳ぐと戻る', () => {
  const left = run(new BassMotion(), 1, (t) => ({ yaw: t * 2 }));
  const right = run(new BassMotion(), 1, (t) => ({ yaw: -t * 2 }));
  expect(left.bend).toBeGreaterThan(0.1);
  expect(right.bend).toBeCloseTo(-left.bend);
  expect(Math.abs(run(left, 1.5, () => ({ yaw: 2 })).bend)).toBeLessThan(0.02);
});

test('曲がるときは頭が先に向き、胴と尾は通ってきた道に残る', () => {
  const at = (motion: BassMotion) => spineOf(motion.arch, -0.5, new Vector3());
  const turning = (more: Partial<Behaviour> = {}) => run(new BassMotion(), 0.4, (t) => ({ yaw: t * 3, ...more }));
  // 左（+x）へ曲がると、尾は棒のままの位置より曲がる側へ寄り、外へ振れない
  expect(at(turning()).x).toBeGreaterThan(0.1);
  // 体を傾けると、曲げた尾も傾いて上下にずれる。体から見て逆へ曲げ、そのずれを抑える
  const { x, y } = at(turning({ roll: 0.5 }));
  expect(x * Math.sin(0.5) + y * Math.cos(0.5)).toBeLessThan(at(turning()).x * Math.sin(0.5) * 0.7);
  // まっすぐ泳げば戻る
  expect(at(run(turning(), 2, () => ({ yaw: 1.2 }))).x).toBeCloseTo(0, 1);
});

test('体高があるので、上下には左右ほど曲がらない', () => {
  const tail = (more: (t: number) => Partial<Behaviour>) => spineOf(run(new BassMotion(), 0.4, more).arch, -0.5, new Vector3());
  const [side, rise] = [tail((t) => ({ yaw: t * 3 })).x, tail((t) => ({ pitch: t * 3 })).y];
  expect(rise).toBeGreaterThan(0.02);
  expect(rise).toBeLessThan(side * 0.5);
});

test('岸に上がったときと力尽きたときは、道をなぞる曲がりを解く', () => {
  for (const end of [{ dead: true }, { shore: { groundedTime: 0.1, vertical: 0 } }]) {
    const motion = run(run(new BassMotion(), 0.4, (t) => ({ yaw: t * 3 })), 1, () => ({ yaw: 1.2, ...end }));
    expect(Math.max(...motion.arch.map(Math.abs))).toBeLessThan(0.01);
  }
});

test('岸で身を縮め、跳ねた反動で逆向きにしなり、水に戻ったら解く', () => {
  const motion = run(new BassMotion(), CONFIG.swim.flop.rest, (t) => ({
    shore: { groundedTime: t, vertical: 0 },
  }));
  expect(motion.curl).toBeGreaterThan(2);
  expect(motion.settle).toBeGreaterThan(0.08);
  const up = Math.sqrt(2 * CONFIG.swim.flop.gravity * CONFIG.swim.flop.height);
  run(motion, up * 0.8 / CONFIG.swim.flop.gravity, (t) => ({
    shore: { groundedTime: 0, vertical: up - CONFIG.swim.flop.gravity * t },
  }));
  expect(motion.curl).toBeLessThan(-1);
  expect(motion.settle).toBeLessThan(0.01);
  run(motion, 0.4);
  expect(motion.curl).toBeCloseTo(0, 4);
});

test('向きが一周の境目をまたいでも、急に曲がらない', () => {
  const motion = run(new BassMotion(), 0.5, () => ({ yaw: Math.PI - 0.01 }));
  run(motion, 0.1, () => ({ yaw: -Math.PI + 0.01 }));
  expect(Math.abs(motion.bend)).toBeLessThan(0.2);
});

test('全力で泳ぐとひれを畳み、止まるときは立てる', () => {
  const fast = run(new BassMotion(), 1, () => ({ effort: 1 }));
  const braking = run(new BassMotion(), 1, () => ({ braking: true }));
  expect(fast.spread).toBeLessThan(0.1);
  expect(braking.spread).toBeGreaterThan(0.9);
});

test('止めている間（dt が 0）は何も変わらない', () => {
  const motion = run(new BassMotion(), 1);
  const before = { ...motion };
  motion.update(0, { ...CALM, yaw: 3, strikes: 1, striking: true });
  expect({ ...motion }).toEqual(before);
});
