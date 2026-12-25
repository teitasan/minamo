import { expect, test } from 'vitest';
import { describeFish, points } from '../checks';
import { createFins } from '../fish/form';
import { FIN } from '../fish/mold';
import { NOSTRIL } from './form';
import { KAMURUCHI } from './skin';

describeFish('カムルチー', KAMURUCHI);

const { shape, details } = KAMURUCHI;
const fins = createFins(shape, details.near);
const rig = fins.getAttribute('aRig');
/** 決まった種類のひれの頂点が、鼻先からどこまでの範囲にあるか */
const span = (kind: number) => {
  const s = [...points(fins)].filter((_, i) => Math.abs(rig.getX(i) - kind) < 0.01).map((p) => 0.5 - p.z);
  return [Math.min(...s), Math.max(...s)] as const;
};

test('目のあたりの頭は、上下に平たい', () => {
  const { s } = shape.eye;
  expect(2 * shape.width(s)).toBeGreaterThan(1.1 * (shape.top(s) - shape.bottom(s)));
});

test('背びれは背中の半分以上を占め、尻びれとともに尾びれの近くまで続く', () => {
  const [[from, to], [under, end]] = [span(FIN.soft), span(FIN.anal)];
  expect(to - from).toBeGreaterThan(0.5);
  expect(under).toBeGreaterThan(from);
  expect(end - under).toBeGreaterThan(0.33);
  expect(Math.min(to, end)).toBeGreaterThan(0.84);
});

test('前の鼻の穴は、口先のすぐ上から管になって突き出る', () => {
  const [from, to] = span(NOSTRIL);
  expect(from).toBeGreaterThan(0);
  expect(to).toBeLessThan(shape.eye.s - shape.eye.radius);
});
