import { expect, test } from 'vitest';
import { describeFish, points } from '../checks';
import { createFins } from '../fish/form';
import { FIN } from '../fish/mold';
import { SUZUKI } from './skin';

describeFish('スズキ', SUZUKI);

const { shape, details, look } = SUZUKI;
const along = Array.from({ length: 81 }, (_, i) => (i / 80) * shape.end);

test('体は細長く、体高は体長の5分の1ほど。ヒラスズキのように高くならない', () => {
  const tall = Math.max(...along.map((s) => shape.top(s) - shape.bottom(s)));
  expect(tall).toBeGreaterThan(0.19);
  expect(tall).toBeLessThan(0.22);
});

test('下あごの先が、上あごより前へ出る', () => {
  // 口の線より上にあるのは、鼻先から少し後ろに下がった所から
  const line = shape.lip.line!;
  expect(shape.top(0.004)).toBeLessThan(line(0.004) + 0.003);
  expect(shape.top(0.018)).toBeGreaterThan(line(0.018) + 0.01);
});

test('棘だけの前の背びれと、後ろの背びれが離れて並ぶ', () => {
  const fins = createFins(shape, details.near);
  const [rig, base] = [fins.getAttribute('aRig'), [...points(fins, 'aBase')]];
  const span = (kind: number) => {
    const s = base.filter((_, i) => rig.getX(i) === kind).map((p) => 0.5 - p.z);
    return [Math.min(...s), Math.max(...s)] as const;
  };
  expect(span(FIN.soft)[0] - span(FIN.spiny)[1]).toBeGreaterThan(0.015);
});

test('背の黒い点は、若いうちだけにある', () => {
  expect(look(12, 0.5).dress).toBe(0);
  expect(look(50, 0.5).dress).toBe(1);
});
