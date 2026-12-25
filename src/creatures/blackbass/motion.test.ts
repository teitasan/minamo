import { expect, test } from 'vitest';
import { BassMotion, type Behaviour } from './motion';

const CALM: Behaviour = { yaw: 0, effort: 0.2, striking: false, braking: false, dead: false };

function run(motion: BassMotion, seconds: number, behaviour: (time: number) => Partial<Behaviour> = () => ({})) {
  for (let t = 0; t < seconds; t += 1 / 60) motion.update(1 / 60, { ...CALM, ...behaviour(t) });
  return motion;
}

test('噛みつく間だけ口を大きく開け、すぐに閉じる', () => {
  const motion = run(new BassMotion(), 1);
  expect(motion.mouth).toBeLessThan(0.2);
  run(motion, 0.12, () => ({ striking: true }));
  expect(motion.mouth).toBeGreaterThan(0.9);
  run(motion, 0.3);
  expect(motion.mouth).toBeLessThan(0.2);
});

test('曲がる側へ体がしなり、まっすぐ泳ぐと戻る', () => {
  const left = run(new BassMotion(), 1, (t) => ({ yaw: t * 2 }));
  const right = run(new BassMotion(), 1, (t) => ({ yaw: -t * 2 }));
  expect(left.bend).toBeGreaterThan(0.3);
  expect(right.bend).toBeCloseTo(-left.bend);
  expect(Math.abs(run(left, 1.5, () => ({ yaw: 2 })).bend)).toBeLessThan(0.02);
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
  motion.update(0, { ...CALM, yaw: 3, striking: true });
  expect({ ...motion }).toEqual(before);
});
