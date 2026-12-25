import { expect, test } from 'vitest';
import { describeFish, points } from '../checks';
import { createFins } from '../fish/form';
import { FIN } from '../fish/mold';
import { OIKAWA } from '../oikawa/skin';
import { HASU } from './skin';

describeFish('ハス', HASU);

test('口は目の下まで裂け、オイカワより深い', () => {
  const { lip, eye } = HASU.shape;
  expect(lip.end).toBeGreaterThan(eye.s - eye.radius);
  expect(lip.end).toBeGreaterThan(OIKAWA.shape.lip.end * 1.4);
});

test('下あごの先が前へ出て、その後ろで上あごが段になって立ち上がる', () => {
  const { top } = HASU.shape;
  const rise = (from: number, to: number) => (top(to) - top(from)) / (to - from);
  expect(rise(0.011, 0.0135)).toBeGreaterThan(3 * rise(0.0085, 0.011));
});

test('雄の尻びれは、尾の付け根の近くまで張り出す', () => {
  const fins = createFins(HASU.shape, HASU.details.near);
  const rig = fins.getAttribute('aRig');
  const anal = [...points(fins)].filter((_, i) => rig.getX(i) === FIN.anal);
  expect(Math.min(...anal.map((p) => p.z))).toBeLessThan(0.5 - 0.8);
  expect(Math.min(...anal.map((p) => p.y))).toBeLessThan(-0.18);
});

test('色づくのは、育った雄だけ', () => {
  const [male, female] = [0.1, 0.9];
  expect(HASU.look(30, male).dress).toBe(1);
  expect(HASU.look(20, male).dress).toBe(0);
  expect(HASU.look(30, female).dress).toBe(0);
});
