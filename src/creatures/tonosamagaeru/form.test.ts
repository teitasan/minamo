import { expect, test } from 'vitest';
import { castShell, describeShell, points } from '../checks';
import { PART, TREEFROG, type Limb } from '../amagaeru/form';
import { LEVELS } from '../shoal';
import { PONDFROG } from './form';
import { TONOSAMAGAERU } from './skin';

describeShell('トノサマガエル', TONOSAMAGAERU);

test.each(LEVELS)('胴は鼻先から尻までで 1（%s）', (level) => {
  const body = castShell(TONOSAMAGAERU, level);
  const rig = body.getAttribute('aRig');
  const z = [...points(body)].filter((_, i) => rig.getX(i) <= PART.fore && rig.getY(i) < 0.02).map((p) => p.z);
  expect(Math.max(...z)).toBeCloseTo(0.5, 2);
  expect(Math.min(...z)).toBeCloseTo(-0.5, 2);
});

test('アマガエルより鼻先が細く、後ろ脚が長い。後ろ脚は前脚の2倍を超える', () => {
  const reach = ({ bones, digits }: Limb) => bones.reduce((sum, { long }) => sum + long, Math.max(...digits.long));
  for (const s of [0.05, 0.1]) expect(PONDFROG.half(s)).toBeLessThan(0.8 * TREEFROG.half(s));
  expect(reach(PONDFROG.leg)).toBeGreaterThan(1.1 * reach(TREEFROG.leg));
  expect(reach(PONDFROG.leg)).toBeGreaterThan(2 * reach(PONDFROG.arm));
});
