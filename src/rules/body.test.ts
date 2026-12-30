import { expect, test } from 'vitest';
import { bodyOf, overlap, type Body } from './body';

/** 30cmのヘラブナほどの体。何も指定しなければ +Z を向く */
const fish = (x: number, y: number, z: number, yaw = 0, scale = 3): Body => bodyOf([x, y, z], yaw, 0, scale, [0.08, 0.18]);

test('横に並んだ魚は、幅の分だけ離れれば触れない', () => {
  expect(overlap(fish(0.5, 0, 0), fish(0, 0, 0))).toBeNull();
  const hit = overlap(fish(0.4, 0, 0), fish(0, 0, 0))!;
  expect(hit.push[0]).toBeCloseTo(1);
  expect(hit.depth).toBeCloseTo(0.08);
});

test('上下に並んだ魚は、体高の分まで離れないと触れる', () => {
  expect(overlap(fish(0, 1.1, 0), fish(0, 0, 0))).toBeNull();
  const hit = overlap(fish(0, 1, 0), fish(0, 0, 0))!;
  expect(hit.push[1]).toBeCloseTo(1);
  expect(hit.depth).toBeCloseTo(0.08);
});

test('前後に並んだ魚は、胴の長さで判定する', () => {
  expect(overlap(fish(0, 0, 2.8), fish(0, 0, 0))).toBeNull();
  expect(overlap(fish(0, 0, 2.5), fish(0, 0, 0))!.push[2]).toBeCloseTo(1);
});

test('交差した魚も、押し出した分だけ動かすと離れる', () => {
  for (const [y, yaw] of [[0.3, 1.2], [-0.5, 0.4], [0.05, 2.8]] as const) {
    const [a, b] = [fish(0.2, y, 0.3, yaw), fish(0, 0, 0)];
    const { push, depth } = overlap(a, b)!;
    const [x, up, z] = push.map((v, i) => a.at[i]! + v * depth * 1.02);
    expect(overlap(fish(x!, up!, z!, yaw), b)?.depth ?? 0).toBeLessThan(depth * 0.1);
  }
});

test('ぴったり重なっていても、向きの決まった押し出しを返す', () => {
  const hit = overlap(fish(0, 0, 0), fish(0, 0, 0))!;
  expect(Math.hypot(...hit.push)).toBeCloseTo(1);
  expect(hit.depth).toBeCloseTo(0.48);
});
