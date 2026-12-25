import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { Gulp } from './gulp';
import type { BassMotion } from './motion';

const STILL = new Vector3();
const body = { position: new Vector3(2, 10, -3), yaw: 0, pitch: 0, scale: 2 };
const flow = (intake: number, outflow: number) => ({ intake, outflow }) as BassMotion;

/** 見えている粒の、魚から見た位置（体長を 1 とする） */
function grains(gulp: Gulp): Vector3[] {
  const { position, aLook } = gulp.points.geometry.attributes;
  return Array.from({ length: position!.count }, (_, i) => i)
    .filter((i) => aLook!.getY(i) > 0)
    .map((i) => new Vector3().fromBufferAttribute(position as never, i).sub(body.position).divideScalar(body.scale));
}

function run(gulp: Gulp, frames: number, motion: BassMotion, underwater = true) {
  for (let i = 0; i < frames; i++) gulp.update(1 / 60, body, STILL, motion, underwater);
}

test('口の前の水が、口へ集まっていく', () => {
  const gulp = new Gulp({ value: 1 });
  run(gulp, 2, flow(1, 0));
  const before = grains(gulp);
  expect(before.length).toBeGreaterThan(10);
  for (const p of before) expect(p.z).toBeGreaterThan(0.45);
  const mean = (all: Vector3[]) => all.reduce((sum, p) => sum + p.z, 0) / all.length;
  run(gulp, 3, flow(0, 0));
  expect(mean(grains(gulp))).toBeLessThan(mean(before));
});

test('水は両側のえらから、外と後ろへ出る', () => {
  const gulp = new Gulp({ value: 1 });
  gulp.feed(10);
  run(gulp, 8, flow(0, 1));
  const out = grains(gulp);
  for (const side of [1, -1]) expect(out.filter((p) => p.x * side > 0).length).toBeGreaterThan(10);
  for (const p of out) {
    expect(Math.abs(p.x)).toBeGreaterThan(0.07);
    expect(p.z).toBeLessThan(0.25);
  }
});

test('空中では水が動かず、出た水はやがて消える', () => {
  const gulp = new Gulp({ value: 1 });
  run(gulp, 5, flow(1, 1), false);
  expect(grains(gulp)).toHaveLength(0);
  run(gulp, 5, flow(0, 1));
  expect(grains(gulp).length).toBeGreaterThan(0);
  run(gulp, 180, flow(0, 0));
  expect(grains(gulp)).toHaveLength(0);
});
