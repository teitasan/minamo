import { expect, test } from 'vitest';
import { castShell, describeShell, points } from '../checks';
import { PIECE } from '../kawagera/form';
import { GILLS } from './form';
import { TANIGAWA } from './skin';

describeShell('カゲロウの幼虫', TANIGAWA);

const body = castShell(TANIGAWA, 'near');
const rig = body.getAttribute('aRig');
const of = (piece: number) => [...points(body)].filter((_, i) => rig.getX(i) === piece);

test('尾は3本。真ん中の1本は、体の軸の上にある', () => {
  const tail = [...points(body)].flatMap((p, i) => (rig.getX(i) === PIECE.tail ? [{ p, side: rig.getW(i) }] : []));
  const ends = [-1, 0, 1].map((side) => Math.min(...tail.filter((t) => t.side === side).map(({ p }) => p.z)));
  for (const end of ends) expect(end).toBeLessThan(-1.3);
  expect(Math.max(...tail.filter((t) => t.side === 0).map(({ p }) => Math.abs(p.x)))).toBeLessThan(0.02);
});

test('えらは、腹の両脇に7対', () => {
  const orders = new Set([...points(body)].flatMap((_, i) => (rig.getX(i) === PIECE.gill ? [rig.getY(i)] : [])));
  expect(orders.size).toBe(GILLS);
  expect(GILLS).toBe(7);
});

test('体は平たく、足先がいちばん低い', () => {
  const trunk = [PIECE.head, PIECE.chest, PIECE.belly].flatMap(of);
  const span = (axis: 'x' | 'y') => Math.max(...trunk.map((p) => p[axis])) - Math.min(...trunk.map((p) => p[axis]));
  expect(span('y')).toBeLessThan(0.5 * span('x'));
  const low = Math.min(...[...points(body)].map((p) => p.y));
  expect(low).toBeGreaterThan(-0.11);
  expect(low).toBeLessThan(-0.085);
});
