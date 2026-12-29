import { expect, test } from 'vitest';
import { describeFish, points } from '../checks';
import { createFins } from '../fish/form';
import { FIN } from '../fish/mold';
import { WAKASAGI } from './skin';

describeFish('ワカサギ', WAKASAGI);

const fins = createFins(WAKASAGI.shape, WAKASAGI.details.near);
const rig = fins.getAttribute('aRig');
const front = (kind: number) => Math.max(...[...points(fins)].filter((_, i) => rig.getX(i) === kind).map((p) => p.z));

test('背びれと尾びれの間に、小さなあぶらびれがある', () => {
  const s = 0.5 - front(FIN.adipose);
  expect(s).toBeGreaterThan(0.7);
  expect(s).toBeLessThan(0.8);
});

test('腹びれは、背びれより後ろからは生えない。よく似たチカとの違い', () => {
  expect(front(FIN.pelvic)).toBeGreaterThanOrEqual(front(FIN.soft));
});

test('体は細く、体高は体長の 0.14〜0.16', () => {
  const { top, bottom } = WAKASAGI.shape;
  const tall = Math.max(...Array.from({ length: 80 }, (_, i) => top(i / 100) - bottom(i / 100)));
  expect(tall).toBeGreaterThan(0.14);
  expect(tall).toBeLessThan(0.16);
});
