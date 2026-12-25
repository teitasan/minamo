import { expect, test } from 'vitest';
import { castShell, describeShell, points } from '../checks';
import { JOINT, LEGS, PIECE } from './form';
import { GENGORO } from './skin';

describeShell('ゲンゴロウ', GENGORO);

const body = castShell(GENGORO, 'near');
const rig = body.getAttribute('aRig');
const of = (piece: number, leg?: number) => [...points(body)].filter((_, i) => rig.getX(i) === piece && (leg === undefined || rig.getY(i) === leg));

test('体長は 1 で、口先が +Z、翅の先が -Z', () => {
  expect(Math.max(...of(PIECE.head).map((p) => p.z))).toBeCloseTo(0.5, 2);
  expect(Math.min(...of(PIECE.back).map((p) => p.z))).toBeCloseTo(-0.5, 2);
});

test('脚の先が水底に着き、ほかの部位は水底より下へ出ない', () => {
  expect(Math.min(...of(PIECE.leg).map((p) => p.y))).toBeCloseTo(-0.12, 1);
  expect(Math.min(...[...points(body)].map((p) => p.y))).toBeGreaterThan(-0.135);
});

test('後ろ脚がいちばん長く、櫂のように平たく、泳ぐ毛が並ぶ', () => {
  const long = LEGS.map(({ hip, knee, ankle, toe }) => hip.distanceTo(knee) + knee.distanceTo(ankle) + ankle.distanceTo(toe));
  expect(long[2]).toBeGreaterThan(1.4 * Math.max(long[0]!, long[1]!));
  const paddle = [...points(body)].filter((_, i) => rig.getX(i) === PIECE.leg && rig.getY(i) === 2 && rig.getZ(i) === JOINT.tarsus && rig.getW(i) > 0);
  const span = (axis: 'y' | 'z') => Math.max(...paddle.map((p) => p[axis])) - Math.min(...paddle.map((p) => p[axis]));
  expect(span('z')).toBeGreaterThan(span('y'));
  expect(of(PIECE.fringe).length).toBeGreaterThan(0);
});

test('吸盤のある雄と、背に筋のある雌が半々', () => {
  const males = Array.from({ length: 100 }, (_, i) => GENGORO.look(4.2, i / 100).dress).filter((dress) => dress === 1);
  expect(males).toHaveLength(50);
  expect(of(PIECE.pad).length).toBeGreaterThan(0);
});
