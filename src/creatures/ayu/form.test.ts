import { expect, test } from 'vitest';
import { describeFish, points } from '../checks';
import { createFins } from '../fish/form';
import { FIN } from '../fish/mold';
import { AYU } from './skin';

describeFish('アユ', AYU);

const fins = createFins(AYU.shape, AYU.details.near);
const rig = fins.getAttribute('aRig');
const finPoints = (kind: number) => [...points(fins)].filter((_, i) => rig.getX(i) === kind);

test('背びれは大きく、体高の半分より高く立つ', () => {
  const { top, bottom } = AYU.shape;
  const height = Math.max(...finPoints(FIN.soft).map((p) => p.y)) - top(0.43);
  expect(height).toBeGreaterThan((top(0.35) - bottom(0.35)) / 2);
});

test('あぶらびれが、背びれと尾びれの間に離れて立つ', () => {
  const places = finPoints(FIN.adipose).map((p) => 0.5 - p.z);
  expect(Math.min(...places)).toBeGreaterThan(Math.max(...finPoints(FIN.soft).map((p) => 0.5 - p.z)));
  expect(Math.max(...places)).toBeLessThan(Math.min(...finPoints(FIN.tail).map((p) => 0.5 - p.z)));
});

test('黄色く装うのは、育った一部の個体だけ', () => {
  const [holder, other] = [0.1, 0.9];
  expect(AYU.look(16, holder).dress).toBe(1);
  expect(AYU.look(13, holder).dress).toBe(0);
  expect(AYU.look(19, other).dress).toBe(0);
});
