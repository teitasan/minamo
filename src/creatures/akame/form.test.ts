import { expect, test } from 'vitest';
import { describeFish, points } from '../checks';
import { createFins } from '../fish/form';
import { FIN } from '../fish/mold';
import { SHINE } from './form';
import { AKAME } from './skin';

describeFish('アカメ', AKAME);

const { shape, details, look } = AKAME;
const slope = (from: number, to: number) => (shape.top(to) - shape.top(from)) / (to - from);

test('背は高く盛り上がり、目の上の額はくぼむ', () => {
  expect(shape.top(0.42) - shape.bottom(0.42)).toBeGreaterThan(0.26);
  // 口先から目の上までより、うなじのほうが急に立ち上がる
  expect(slope(0.14, 0.2)).toBeGreaterThan(slope(0.075, 0.11) * 1.3);
});

test('尾びれは切れ込まず、真ん中がいちばん後ろへ出る', () => {
  const fins = createFins(shape, details.near);
  const rig = fins.getAttribute('aRig');
  const tail = [...points(fins)].filter((_, i) => rig.getX(i) === FIN.tail);
  const back = tail.reduce((a, b) => (b.z < a.z ? b : a));
  expect(Math.abs(back.y)).toBeLessThan(0.03);
});

test('遠くの細かさにも、赤く光る瞳がある', () => {
  const rig = createFins(shape, details.far).getAttribute('aRig');
  expect(Array.from({ length: rig.count }, (_, i) => rig.getX(i)).some((kind) => Math.abs(kind - SHINE.kind) < 0.01)).toBe(true);
});

test('淡いまだらは、若いうちだけにある', () => {
  expect(look(15, 0.5).dress).toBe(0);
  expect(look(90, 0.5).dress).toBe(1);
});
