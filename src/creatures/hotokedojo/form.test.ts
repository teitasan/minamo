import { expect, test } from 'vitest';
import { describeFish } from '../checks';
import { DOJO } from '../dojo/skin';
import { surfaceOf } from '../fish/form';
import { BARBEL, DORSAL_BASE, PELVIC_START } from './form';
import { HOTOKEDOJO } from './skin';

describeFish('ホトケドジョウ', HOTOKEDOJO);

const { shape } = HOTOKEDOJO;
const deepest = ({ top, bottom }: typeof shape) => Math.max(...Array.from({ length: 160 }, (_, i) => top(0.005 * i) - bottom(0.005 * i)));
const barbels = shape.fins(surfaceOf(shape)).filter(({ kind }) => kind === BARBEL);

test('体は、ドジョウよりずっと太く短い', () => expect(deepest(shape)).toBeGreaterThan(deepest(DOJO.shape) * 1.35));

test('口ひげは4対の8本で、1対は鼻の上に立つ', () => {
  expect(barbels).toHaveLength(8);
  expect(barbels.filter(({ base, tip }) => tip(0).y > base(0).y)).toHaveLength(2);
});

test('口ひげは、皮の下から生える', () => {
  const surface = surfaceOf(shape);
  for (const { base } of barbels) {
    const root = base(0).add(base(0.5)).multiplyScalar(0.5);
    const s = 0.5 - root.z;
    expect(Math.abs(root.x)).toBeLessThan(surface.at(s, surface.angleAt(s, root.y)).x);
  }
});

test('腹びれは、背びれより前から始まる', () => expect(PELVIC_START).toBeLessThan(DORSAL_BASE[0] - 0.02));
