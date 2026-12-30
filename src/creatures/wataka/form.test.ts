import { expect, test } from 'vitest';
import { describeFish, points } from '../checks';
import { createFins } from '../fish/form';
import { FIN } from '../fish/mold';
import { WATAKA } from './skin';

describeFish('ワタカ', WATAKA);

const { shape, details, look } = WATAKA;
const fins = createFins(shape, details.near);
const rig = fins.getAttribute('aRig');

test('口は短く、口先から斜め下へ急に切れ込む', () => {
  expect(shape.lip.fall).toBeGreaterThan(0.7);
  expect(shape.lip.end).toBeLessThan(shape.eye.s - shape.eye.radius);
});

test('頭は小さく、うなじで背の傾きが急になる', () => {
  const slope = (s: number) => (shape.top(s + 0.01) - shape.top(s - 0.01)) / 0.02;
  expect(slope(0.14)).toBeGreaterThan(slope(0.07) * 1.2);
  expect(shape.gill.s).toBeLessThan(0.2);
});

test('側線は、体の真ん中より下を通って尾へ戻る', () => {
  const middle = (s: number) => (shape.top(s) + shape.bottom(s)) / 2;
  expect(shape.lateral(0.4)).toBeLessThan(middle(0.4) - 0.03);
  expect(Math.abs(shape.lateral(0.84) - middle(0.84))).toBeLessThan(0.004);
});

test('尻びれの付け根は、背びれの付け根より長い', () => {
  const span = (kind: number) => {
    // 付け根は、体の中に沈む点の並び
    const root = [...points(fins)].filter((_, i) => rig.getX(i) === kind).map((p) => ({ s: 0.5 - p.z, y: p.y }))
      .filter(({ s, y }) => y < shape.top(s) && y > shape.bottom(s)).map(({ s }) => s);
    return Math.max(...root) - Math.min(...root);
  };
  expect(span(FIN.anal)).toBeGreaterThan(span(FIN.soft) * 1.3);
});

test('婚姻色は出ない', () => {
  for (const quirk of [0, 0.5, 1]) expect(look(28, quirk).dress).toBe(0);
});
