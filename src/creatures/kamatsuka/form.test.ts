import { expect, test } from 'vitest';
import { describeFish, points } from '../checks';
import { createBody, createFins, surfaceOf } from '../fish/form';
import { FIN } from '../fish/mold';
import { SHAPE as TSUCHIFUKI } from '../tsuchifuki/form';
import { BARBEL, DORSAL_BASE, PELVIC_START, STANCE } from './form';
import { KAMATSUKA } from './skin';

describeFish('カマツカ', KAMATSUKA);

const { shape, details } = KAMATSUKA;

test('ツチフキより鼻先が長く、目は小さく、尾の付け根は細い', () => {
  const snout = ({ eye }: typeof shape) => eye.s - eye.radius;
  const stem = ({ top, bottom }: typeof shape) => Math.min(...[0.72, 0.76, 0.8, 0.82].map((s) => top(s) - bottom(s)));
  expect(snout(shape)).toBeGreaterThan(snout(TSUCHIFUKI) * 1.3);
  expect(shape.eye.radius).toBeLessThan(TSUCHIFUKI.eye.radius * 0.8);
  expect(stem(shape)).toBeLessThan(stem(TSUCHIFUKI) * 0.9);
});

test('ひげは1対で、後ろへ伸ばしても目の後ろの縁を越えない', () => {
  const barbels = shape.fins(surfaceOf(shape)).filter(({ kind }) => kind === BARBEL.kind);
  expect(barbels).toHaveLength(2);
  for (const { tip } of barbels) expect(0.5 - tip(0).z).toBeLessThan(shape.eye.s + shape.eye.radius);
});

test('腹びれは、背びれの始まりより後ろに付く', () => {
  expect(PELVIC_START).toBeGreaterThan(DORSAL_BASE[0]);
  expect(PELVIC_START).toBeLessThan(DORSAL_BASE[1]);
});

test('伏せたとき、腹は水底に付き、尾びれと尻びれは刺さらない', () => {
  const fins = createFins(shape, details.near);
  const rig = fins.getAttribute('aRig');
  const lowest = (all: { y: number }[]) => Math.min(...all.map(({ y }) => y));
  expect(Math.abs(lowest([...points(createBody(shape, details.near))]) + STANCE)).toBeLessThan(0.003);
  const behind = [...points(fins)].filter((_, i) => rig.getX(i) === FIN.anal || rig.getX(i) === FIN.tail);
  expect(lowest(behind)).toBeGreaterThan(-STANCE - 0.005);
});
