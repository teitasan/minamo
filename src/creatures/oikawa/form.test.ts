import { expect, test } from 'vitest';
import { describeFish, points } from '../checks';
import { createFins } from '../fish/form';
import { FIN } from '../fish/mold';
import { OIKAWA } from './skin';

describeFish('オイカワ', OIKAWA);

test('雄の尻びれは、尾の付け根に届くほど長い', () => {
  const fins = createFins(OIKAWA.shape, OIKAWA.details.near);
  const rig = fins.getAttribute('aRig');
  const anal = [...points(fins)].filter((_, i) => rig.getX(i) === FIN.anal);
  expect(Math.min(...anal.map((p) => p.z))).toBeLessThan(0.5 - 0.82);
  expect(Math.min(...anal.map((p) => p.y))).toBeLessThan(-0.17);
});

test('色づくのは、育った雄だけ', () => {
  const [male, female] = [0.1, 0.9];
  expect(OIKAWA.look(9, male).dress).toBe(1);
  expect(OIKAWA.look(5, male).dress).toBe(0);
  expect(OIKAWA.look(9, female).dress).toBe(0);
});
