import { expect, test } from 'vitest';
import { describeFish } from '../checks';
import { surfaceOf } from '../fish/form';
import { FIN } from '../fish/mold';
import { SHAPE as KAMATSUKA } from '../kamatsuka/form';
import { KAWAHIGAI } from './skin';

describeFish('カワヒガイ', KAWAHIGAI);

const { shape } = KAWAHIGAI;

test('口は鼻先より下に開き、目に届かずに終わる', () => {
  const { lip, eye, top, bottom } = shape;
  expect(lip.line!(0.005)).toBeLessThan((top(0.005) + bottom(0.005)) / 2);
  expect(lip.end).toBeLessThan(eye.s - eye.radius);
});

test('カマツカより頭が短く、胴も尾の付け根も太い', () => {
  const deep = ({ top, bottom }: typeof shape, s: number) => top(s) - bottom(s);
  expect(shape.gill.s).toBeLessThan(KAMATSUKA.gill.s * 0.85);
  for (const s of [0.3, 0.45, 0.77]) expect(deep(shape, s)).toBeGreaterThan(deep(KAMATSUKA, s) * 1.1);
});

test('ひれは、背びれ、尻びれ、尾びれと、胸びれ、腹びれの対だけ。目立つひげはない', () => {
  const kinds = shape.fins(surfaceOf(shape)).map(({ kind }) => kind).sort((a, b) => a - b);
  expect(kinds).toEqual([FIN.soft, FIN.tail, FIN.anal, FIN.pectoral, FIN.pectoral, FIN.pelvic, FIN.pelvic].sort((a, b) => a - b));
});

test('婚姻色になるのは、育った雄だけ', () => {
  const dresses = (cm: number) => Array.from({ length: 50 }, (_, i) => KAWAHIGAI.look(cm, i / 50).dress);
  expect(Math.max(...dresses(9))).toBe(0);
  expect(Math.min(...dresses(14))).toBe(0);
  expect(Math.max(...dresses(14))).toBe(1);
});
