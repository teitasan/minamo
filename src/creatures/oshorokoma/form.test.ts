import { expect, test } from 'vitest';
import { describeFish, points } from '../checks';
import { createFins } from '../fish/form';
import { lipLine } from '../fish/jaw';
import { FIN } from '../fish/mold';
import { IWANA } from '../iwana/skin';
import { OSHOROKOMA } from './skin';

describeFish('オショロコマ', OSHOROKOMA);

const { shape } = OSHOROKOMA;
const placesOf = ({ shape, details }: typeof OSHOROKOMA) => {
  const fins = createFins(shape, details.near);
  const rig = fins.getAttribute('aRig');
  const all = [...points(fins)];
  return (kind: number) => all.filter((_, i) => rig.getX(i) === kind).map((p) => 0.5 - p.z);
};
const places = placesOf(OSHOROKOMA);

test('口は、目の後ろの縁より奥まで裂ける', () => {
  const { eye, lip } = shape;
  expect(lip.end).toBeGreaterThan(eye.s + eye.radius);
  const line = lipLine(shape);
  for (let s = 0; s <= lip.end; s += 0.001) {
    expect(line(s)).toBeGreaterThan(shape.bottom(s));
    expect(line(s)).toBeLessThan(shape.top(s));
  }
});

test('あぶらびれが、背びれと尾びれの間、尻びれの上に離れて立つ', () => {
  const fat = places(FIN.adipose);
  expect(Math.min(...fat)).toBeGreaterThan(Math.max(...places(FIN.soft)));
  expect(Math.max(...fat)).toBeLessThan(Math.min(...places(FIN.tail)));
  expect(Math.min(...fat)).toBeGreaterThan(Math.min(...places(FIN.anal)));
});

test('イワナより頭が大きく、背びれが後ろに寄る', () => {
  expect(shape.gill.s).toBeGreaterThan(IWANA.shape.gill.s);
  expect(Math.min(...places(FIN.soft))).toBeGreaterThan(Math.min(...placesOf(IWANA)(FIN.soft)) + 0.02);
});

test('秋に色づくのは、育った一部の個体だけ', () => {
  expect(OSHOROKOMA.look(23, 0.1).dress).toBe(1);
  expect(OSHOROKOMA.look(12, 0.1).dress).toBe(0);
  expect(OSHOROKOMA.look(23, 0.9).dress).toBe(0);
});
