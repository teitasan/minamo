import { expect, test } from 'vitest';
import { describeFish, points } from '../checks';
import { createFins } from '../fish/form';
import { lipLine } from '../fish/jaw';
import { FIN } from '../fish/mold';
import { UGUI } from '../ugui/skin';
import { MARUTA } from './skin';

describeFish('マルタ', MARUTA);

const { shape } = MARUTA;
const dorsalFrom = (plan: typeof MARUTA) => {
  const fins = createFins(plan.shape, plan.details.near);
  const rig = fins.getAttribute('aRig');
  return Math.min(...[...points(fins)].filter((_, i) => rig.getX(i) === FIN.soft).map((p) => 0.5 - p.z));
};

test('ウグイより胴が太く、目が小さく、背びれが後ろに付く', () => {
  const deepest = ({ top, bottom }: typeof shape) => Math.max(...Array.from({ length: 60 }, (_, i) => top(i / 70) - bottom(i / 70)));
  expect(deepest(shape)).toBeGreaterThan(deepest(UGUI.shape) * 1.1);
  expect(shape.width(0.36)).toBeGreaterThan(UGUI.shape.width(0.36) * 1.08);
  expect(shape.eye.radius).toBeLessThan(UGUI.shape.eye.radius * 0.9);
  expect(dorsalFrom(MARUTA)).toBeGreaterThan(dorsalFrom(UGUI) + 0.03);
});

test('鼻先が下あごにかぶさり、口の線は輪郭の内側を通って目の手前で終わる', () => {
  const line = lipLine(shape);
  for (let s = 0.001; s < shape.lip.end; s += 0.001) {
    expect(line(s)).toBeGreaterThan(shape.bottom(s));
    expect(line(s)).toBeLessThan(shape.top(s));
  }
  expect(shape.lip.end).toBeLessThan(shape.eye.s - shape.eye.radius);
});

test('春の装いは産める体長から。濃さは個体で違い、装わない個体もいる', () => {
  expect(MARUTA.look(34, 0.9).dress).toBe(0);
  expect(MARUTA.look(45, 0.9).dress).toBe(1);
  expect(MARUTA.look(45, 0.35).dress).toBeGreaterThan(0.4);
  expect(MARUTA.look(45, 0.35).dress).toBeLessThan(0.8);
  expect(MARUTA.look(45, 0.1).dress).toBe(0);
});
