import { expect, test } from 'vitest';
import { describeFish, points } from '../checks';
import { createBody, createFins } from '../fish/form';
import { FIN } from '../fish/mold';
import { DORSAL_BASE as KAMATSUKA_DORSAL } from '../kamatsuka/form';
import { KAMATSUKA } from '../kamatsuka/skin';
import { DORSAL_BASE, STANCE } from './form';
import { TSUCHIFUKI } from './skin';

describeFish('ツチフキ', TSUCHIFUKI);

const { shape, details } = TSUCHIFUKI;
const finPoints = ({ shape: of, details: { near } }: typeof TSUCHIFUKI, kinds: number[]) => {
  const fins = createFins(of, near);
  const rig = fins.getAttribute('aRig');
  return [...points(fins)].filter((_, i) => kinds.includes(rig.getX(i)));
};

test('鼻先は丸くふくらみ、目の前でくぼむ', () => {
  expect(shape.top(0.036)).toBeLessThan(shape.top(0.028));
  expect(shape.top(0.036)).toBeLessThan(shape.top(0.044));
});

test('背びれは、カマツカより付け根が長く、背から高く立つ', () => {
  const [start, end] = DORSAL_BASE;
  expect(end - start).toBeGreaterThan((KAMATSUKA_DORSAL[1] - KAMATSUKA_DORSAL[0]) * 1.1);
  const rise = (of: typeof TSUCHIFUKI, s: number) => Math.max(...finPoints(of, [FIN.soft]).map(({ y }) => y)) - of.shape.top(s);
  expect(rise(TSUCHIFUKI, start)).toBeGreaterThan(rise(KAMATSUKA, KAMATSUKA_DORSAL[0]) * 1.2);
});

test('伏せたとき、腹は水底に付き、尾びれと尻びれは刺さらない', () => {
  const lowest = (all: { y: number }[]) => Math.min(...all.map(({ y }) => y));
  expect(Math.abs(lowest([...points(createBody(shape, details.near))]) + STANCE)).toBeLessThan(0.003);
  expect(lowest(finPoints(TSUCHIFUKI, [FIN.anal, FIN.tail]))).toBeGreaterThan(-STANCE - 0.005);
});

test('背びれが伸びるのは、育った雄だけ', () => {
  const dresses = (cm: number) => Array.from({ length: 50 }, (_, i) => TSUCHIFUKI.look(cm, i / 50).dress);
  expect(Math.max(...dresses(6))).toBe(0);
  expect(Math.min(...dresses(9))).toBe(0);
  expect(Math.max(...dresses(9))).toBe(1);
});
