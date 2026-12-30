import { expect, test } from 'vitest';
import { describeFish, points } from '../checks';
import { createFins } from '../fish/form';
import { lipLine } from '../fish/jaw';
import { FIN } from '../fish/mold';
import { UGUI } from '../ugui/skin';
import { BORA } from './skin';

describeFish('ボラ', BORA);

const { shape } = BORA;
const fins = createFins(shape, BORA.details.near);
const span = (kind: number) => {
  const rig = fins.getAttribute('aRig');
  const s = [...points(fins)].filter((_, i) => rig.getX(i) === kind).map((p) => 0.5 - p.z);
  return [Math.min(...s), Math.max(...s)] as const;
};

test('頭は上から見て幅が広く、鼻先が丸い', () => {
  const { s } = shape.eye;
  // 目の所で、高さより幅のほうが大きい
  expect(shape.width(s) * 2).toBeGreaterThan(shape.top(s) - shape.bottom(s));
  expect(shape.width(0.025)).toBeGreaterThan(UGUI.shape.width(0.025) * 1.4);
});

test('背びれは小さく、2つに離れる', () => {
  const [spiny, soft] = [span(FIN.spiny), span(FIN.soft)];
  expect(soft[0] - spiny[1]).toBeGreaterThan(0.08);
  // 後ろの背びれは、尻びれの真上にある
  expect(Math.abs(soft[0] - span(FIN.anal)[0])).toBeLessThan(0.05);
});

test('口の線は、鼻先から口角へ下がり続けて「へ」の字になり、目の手前で終わる', () => {
  const line = lipLine(shape);
  for (let s = 0.002; s < shape.lip.end; s += 0.001) {
    expect(line(s)).toBeLessThan(line(s - 0.001));
    expect(line(s)).toBeGreaterThan(shape.bottom(s));
  }
  expect(shape.lip.end).toBeLessThan(shape.eye.s - shape.eye.radius);
});
