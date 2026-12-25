import { expect, test } from 'vitest';
import { castShell, describeShell, LONE_SHELL, points } from '../checks';
import { PART, TREEFROG } from '../amagaeru/form';
import { LEVELS } from '../shoal';
import { PONDFROG } from '../tonosamagaeru/form';
import { BULLFROG } from './form';
import { USHIGAERU } from './skin';

describeShell('ウシガエル', USHIGAERU, LONE_SHELL);

test.each(LEVELS)('胴は鼻先から尻までで 1（%s）', (level) => {
  const body = castShell(USHIGAERU, level);
  const rig = body.getAttribute('aRig');
  const z = [...points(body)].filter((_, i) => rig.getX(i) <= PART.fore && rig.getY(i) < 0.02).map((p) => p.z);
  expect(Math.max(...z)).toBeCloseTo(0.5, 2);
  expect(Math.min(...z)).toBeCloseTo(-0.5, 2);
});

test('3種のうち、口角での頭がいちばん幅広く、水かきがいちばん指の先まで張る', () => {
  for (const other of [TREEFROG, PONDFROG]) {
    expect(BULLFROG.half(BULLFROG.corner)).toBeGreaterThan(1.15 * other.half(other.corner));
    expect(BULLFROG.leg.digits.web).toBeGreaterThan(other.leg.digits.web);
  }
});

test('雄の黄色いのどと大きな鼓膜は、育ってから出る', () => {
  expect(USHIGAERU.look(5, 0.2).dress).toBe(0);
  expect(USHIGAERU.look(17, 0.2).dress).toBe(1);
  expect(USHIGAERU.look(17, 0.8).dress).toBe(0);
});
