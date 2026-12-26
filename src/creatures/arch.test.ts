import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { archOf, courseOnFloor, spineOf, STRAIGHT, Trail, type Arch } from './arch';
import { PLANS } from './plans';

const LEVEL = { head: 0, mid: 0, tail: 0 };
const at = (arch: Arch, along: number) => spineOf(arch, along, new Vector3());

test('曲げなければ、背骨はまっすぐ', () => {
  for (const along of [0.5, 0.35, 0, -0.5]) expect(at(STRAIGHT, along).distanceTo(new Vector3(0, 0, along))).toBeLessThan(1e-3);
});

test('頭だけが先に向きを変え、胴、尾の順に付いてくる', () => {
  const trail = new Trail(0);
  const early = trail.follow(-0.6, 0.1, 0.05);
  expect(early.mid).toBeLessThan(early.tail);
  expect(at(archOf(LEVEL, early, [1, 1]), -0.5).y).toBeLessThan(-0.2);
  let late = early;
  for (let i = 0; i < 60; i++) late = trail.follow(-0.6, 0.1, 0.1);
  expect(late.tail).toBeCloseTo(-0.6, 2);
});

test('左へ曲がり始めても、尾は外へ振れず、元の道の近くに残る', () => {
  const trail = new Trail(0);
  const course = trail.follow(0.8, 0.02, 0.02);
  const arch = archOf(course, LEVEL, [1, 1]);
  const off = at(arch, -0.5).sub(at(arch, 0));
  // 頭の向きから、元の向きへ直して比べる
  const aside = off.x * Math.cos(0.8) + off.z * Math.sin(0.8);
  const stiff = -0.5 * Math.sin(0.8);
  expect(Math.abs(aside)).toBeLessThan(Math.abs(stiff) * 0.35);
});

test('大きく曲がっても、体の長さは変わらない', () => {
  const arch = archOf({ head: 0, mid: -0.9, tail: -1.5 }, { head: 0, mid: 0.3, tail: 0.1 }, [1, 1]);
  let long = 0;
  for (let i = 0; i < 100; i++) long += at(arch, 0.5 - i / 100).distanceTo(at(arch, 0.49 - i / 100));
  expect(long).toBeCloseTo(1, 1);
});

test('向きが一周の境目をまたいでも、体はねじれない', () => {
  const trail = new Trail(Math.PI - 0.05);
  const { head, mid } = trail.follow(-Math.PI + 0.05, 0.05, 0.02);
  expect(Math.abs(head - mid)).toBeLessThan(0.11);
});

test('その場で回り続けても、曲がりには限りがある', () => {
  const trail = new Trail(0);
  let course = trail.follow(0, 0, 0);
  for (let i = 1; i < 60; i++) course = trail.follow(i * 0.1, 0, 1 / 60);
  expect(course.head - course.mid).toBeLessThanOrEqual(0.9001);
  expect(course.mid - course.tail).toBeLessThanOrEqual(0.9001);
});

test('しなやかさが 0 なら棒のまま、小さいほど曲がりも小さい', () => {
  const bent = { head: 0, mid: 0.4, tail: 0.6 };
  const tail = (supple: number) => Math.abs(at(archOf(bent, LEVEL, [supple, 0]), -0.5).x);
  expect(tail(0)).toBeCloseTo(0);
  expect(tail(0.3)).toBeLessThan(tail(1) * 0.4);
});

test('水底に沿わせると、一様な坂ではまっすぐ、こぶの上では頭も尾も下がる', () => {
  const heights = (f: (along: number) => number) => [0.5, 0.35, -0.075, -0.5].map(f) as [number, number, number, number];
  const slope = courseOnFloor(heights((a) => a * 0.3), 1);
  expect(slope.head).toBeCloseTo(slope.tail);
  const hump = courseOnFloor(heights((a) => -a * a), 1);
  expect(hump.head).toBeLessThan(0);
  expect(hump.tail).toBeGreaterThan(0);
});

test('どの魚も、上下には左右より曲がりにくい', () => {
  for (const plan of Object.values(PLANS)) {
    if (!('shape' in plan)) continue;
    const [side, rise] = plan.build.supple;
    expect(side, plan.key).toBeLessThanOrEqual(1);
    expect(rise, plan.key).toBeGreaterThan(0);
    expect(rise, plan.key).toBeLessThanOrEqual(side);
  }
});
