import { expect, test } from 'vitest';
import { castShell, describeShell, points } from '../checks';
import { PIECE } from './form';
import { KAWAGERA } from './skin';

describeShell('カワゲラの幼虫', KAWAGERA);

const body = castShell(KAWAGERA, 'near');
const rig = body.getAttribute('aRig');
const of = (piece: number) => [...points(body)].filter((_, i) => rig.getX(i) === piece);

test('体長は 1 で、頭が +Z、腹の先が -Z。触角と2本の尾がはみ出す', () => {
  expect(Math.max(...of(PIECE.head).map((p) => p.z))).toBeCloseTo(0.5, 2);
  expect(Math.min(...of(PIECE.belly).map((p) => p.z))).toBeCloseTo(-0.5, 2);
  expect(Math.max(...of(PIECE.horn).map((p) => p.z))).toBeGreaterThan(0.7);
  expect(Math.min(...of(PIECE.tail).map((p) => p.z))).toBeLessThan(-0.9);
  // 尾は左右の2本だけで、真ん中にはない
  expect(Math.min(...of(PIECE.tail).map((p) => Math.abs(p.x)))).toBeGreaterThan(0.01);
});

test('足先が、体のいちばん低い所になる', () => {
  const low = Math.min(...[...points(body)].map((p) => p.y));
  expect(low).toBeGreaterThan(-0.115);
  expect(low).toBeLessThan(-0.09);
  expect(Math.min(...of(PIECE.belly).map((p) => p.y))).toBeGreaterThan(-0.06);
});
