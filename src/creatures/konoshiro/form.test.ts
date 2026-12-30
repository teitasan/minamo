import { expect, test } from 'vitest';
import { describeFish, points } from '../checks';
import { createFins } from '../fish/form';
import { FIN } from '../fish/mold';
import { LEVELS } from '../shoal';
import { THREAD } from './form';
import { KONOSHIRO } from './skin';

describeFish('コノシロ', KONOSHIRO);

const { shape, details } = KONOSHIRO;

test.each(LEVELS)('背びれの後ろの条は、背びれのずっと後ろまで糸のように伸びる（%s）', (level) => {
  const fins = createFins(shape, details[level]);
  const rig = fins.getAttribute('aRig');
  const back = (kind: number) => Math.max(...[...points(fins)].filter((_, i) => Math.abs(rig.getX(i) - kind) < 1e-4).map((p) => 0.5 - p.z));
  expect(back(THREAD) - back(FIN.soft)).toBeGreaterThan(0.2);
});

test('糸は、背に埋まらない', () => {
  const fins = createFins(shape, details.near);
  const rig = fins.getAttribute('aRig');
  const thread = [...points(fins)].filter((p, i) => Math.abs(rig.getX(i) - THREAD) < 1e-4 && 0.5 - p.z > 0.54);
  expect(thread.length).toBeGreaterThan(10);
  for (const p of thread) expect(p.y).toBeGreaterThan(shape.top(0.5 - p.z) + 0.01);
});

test('体は平たく、体高は体長の 0.23〜0.25', () => {
  const tall = Math.max(...Array.from({ length: 80 }, (_, i) => shape.top(i / 100) - shape.bottom(i / 100)));
  expect(tall).toBeGreaterThan(0.23);
  expect(tall).toBeLessThan(0.25);
  expect(2 * shape.width(0.3)).toBeLessThan(tall * 0.45);
});
