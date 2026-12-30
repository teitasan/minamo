import { expect, test } from 'vitest';
import { describeFish, points } from '../checks';
import { createFins } from '../fish/form';
import { FIN } from '../fish/mold';
import { HIMEMASU } from './skin';

describeFish('ヒメマス', HIMEMASU);

const { shape, details, look } = HIMEMASU;
const fins = createFins(shape, details.near);
const rig = fins.getAttribute('aRig');
const tail = [...points(fins)].filter((_, i) => rig.getX(i) === FIN.tail);

test('尾びれは、深い二股になる', () => {
  const back = (list: { z: number }[]) => Math.max(...list.map((p) => 0.5 - p.z));
  expect(back(tail) - back(tail.filter((p) => Math.abs(p.y) < 0.006))).toBeGreaterThan(0.065);
});

test('尾の付け根は、体高の半分より細い', () => {
  const deep = (s: number) => shape.top(s) - shape.bottom(s);
  expect(deep(0.83)).toBeLessThan(deep(0.38) * 0.5);
});

test('紅くなるのは、28cm を超えて育った一部だけ', () => {
  expect(look(26, 0.1).dress).toBe(0);
  expect(look(33, 0.1).dress).toBe(1);
  expect(look(33, 0.9).dress).toBe(0);
});

test('湖の群れの中で、紅い魚は3割ほどになる', () => {
  let red = 0;
  for (let i = 0; i < 50; i++) for (let j = 0; j < 50; j++) if (look(22 + (13 * i) / 49, j / 49).dress > 0.5) red++;
  expect(red / 2500).toBeGreaterThan(0.22);
  expect(red / 2500).toBeLessThan(0.38);
});
