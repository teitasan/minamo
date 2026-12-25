import { expect, test } from 'vitest';
import { castShell, describeShell, points } from '../checks';
import { JOINT } from '../gengoro/form';
import { LEGS, PIECE } from './form';
import { TAGAME } from './skin';

describeShell('タガメ', TAGAME);

const body = castShell(TAGAME, 'near');
const rig = body.getAttribute('aRig');
const of = (piece: number) => [...points(body)].filter((_, i) => rig.getX(i) === piece);

test('体長は 1 で、頭が +Z、翅の先が -Z。短い呼吸管だけが後ろへ出る', () => {
  expect(Math.max(...of(PIECE.head).map((p) => p.z))).toBeCloseTo(0.5, 2);
  expect(Math.min(...of(PIECE.wing).map((p) => p.z))).toBeCloseTo(-0.5, 2);
  expect(Math.min(...of(PIECE.siphon).map((p) => p.z))).toBeCloseTo(-0.56, 2);
});

test('木の葉のように平たく、脚の先と腹の底の高さがそろう', () => {
  const trunk = [...of(PIECE.wing), ...of(PIECE.shield), ...of(PIECE.belly)];
  const span = (axis: 'x' | 'y') => Math.max(...trunk.map((p) => p[axis])) - Math.min(...trunk.map((p) => p[axis]));
  expect(span('y')).toBeLessThan(0.5 * span('x'));
  expect(Math.min(...[...points(body)].map((p) => p.y))).toBeGreaterThan(-0.14);
});

test('鎌の前脚の腿は、後ろ脚の腿の2倍より太く、前へ 0.36 より長くははみ出さない', () => {
  const thick = (leg: number) => {
    const { hip, knee } = LEGS[leg]!;
    const out = knee.clone().sub(hip).normalize();
    const femur = [...points(body)].filter((_, i) => rig.getX(i) === PIECE.leg && rig.getY(i) === leg && rig.getZ(i) === JOINT.femur && rig.getW(i) > 0);
    return Math.max(...femur.map((p) => p.clone().sub(hip).cross(out).length()));
  };
  expect(thick(0)).toBeGreaterThan(2 * thick(2));
  expect(Math.max(...[...points(body)].map((p) => p.z))).toBeLessThan(0.86);
});

test('濃い縞の若い成虫は、およそ3割', () => {
  const young = Array.from({ length: 100 }, (_, i) => TAGAME.look(6, i / 100).dress).filter((dress) => dress === 1);
  expect(young).toHaveLength(30);
});
