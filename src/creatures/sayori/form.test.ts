import { expect, test } from 'vitest';
import { describeFish, points } from '../checks';
import { createBody, createFins } from '../fish/form';
import { FIN } from '../fish/mold';
import { LEVELS } from '../shoal';
import { BEAK, UPPER_TIP } from './form';
import { SAYORI } from './skin';

describeFish('サヨリ', SAYORI);

const { shape, details } = SAYORI;
const finPoints = (kind: number, level: (typeof LEVELS)[number] = 'near') => {
  const fins = createFins(shape, details[level]);
  const rig = fins.getAttribute('aRig');
  return [...points(fins)].filter((_, i) => Math.abs(rig.getX(i) - kind) < 1e-4);
};
const front = (kind: number) => Math.min(...finPoints(kind).map((p) => 0.5 - p.z));

test.each(LEVELS)('下あごだけが、上あごより体長の 0.07 以上前へ突き出す（%s）', (level) => {
  expect(Math.min(...finPoints(BEAK, level).map((p) => 0.5 - p.z))).toBeLessThan(0.005);
  // 面の張られた皮は、上あごの先のあたりから始まる
  const body = createBody(shape, details[level]);
  const at = [...points(body)];
  const wide = [...body.index!.array].map((i) => at[i]!).filter((p) => Math.abs(p.x) > 1e-4);
  expect(Math.min(...wide.map((p) => 0.5 - p.z))).toBeGreaterThan(0.07);
});

test('突き出した長さは、頭の長さより短い。下あごがさらに長いクルメサヨリとの違い', () => {
  expect(UPPER_TIP).toBeLessThan(shape.gill.s - UPPER_TIP);
});

test('背びれとしりびれは、体のずっと後ろで上下に向かい合う', () => {
  expect(front(FIN.soft)).toBeGreaterThan(0.68);
  expect(Math.abs(front(FIN.soft) - front(FIN.anal))).toBeLessThan(0.02);
});

test('尾びれは、下の葉のほうが長い', () => {
  const tail = finPoints(FIN.tail);
  const reach = (list: typeof tail) => Math.max(...list.map((p) => 0.5 - p.z));
  expect(reach(tail.filter((p) => p.y < -0.02)) - reach(tail.filter((p) => p.y > 0.02))).toBeGreaterThan(0.015);
});
