import { expect, test } from 'vitest';
import { describeFish, points } from '../checks';
import { createFins } from '../fish/form';
import { FIN } from '../fish/mold';
import { DORSAL_SPINES } from './form';
import { ITOYO } from './skin';

describeFish('イトヨ', ITOYO);

const { shape, details, look } = ITOYO;

test.each(['near', 'mid', 'far'] as const)('背の棘は3本とも離れて立ち、遠くでも消えない（%s）', (level) => {
  const fins = createFins(shape, details[level]);
  const rig = fins.getAttribute('aRig');
  const spines = [...points(fins)].filter((_, i) => rig.getX(i) === FIN.spiny);
  for (const { s, long, high } of DORSAL_SPINES) {
    const own = spines.filter((p) => Math.abs(0.5 - p.z - s - long / 2) < long);
    expect(Math.max(...own.map((p) => p.y))).toBeGreaterThan(shape.top(s) + high * 0.8);
  }
  DORSAL_SPINES.slice(1).forEach(({ s }, i) => expect(DORSAL_SPINES[i]!.s + DORSAL_SPINES[i]!.long).toBeLessThan(s));
});

test('尾の付け根は、胴の高さの5分の1ほどに細い', () => {
  const depth = (s: number) => shape.top(s) - shape.bottom(s);
  expect(depth(0.83)).toBeLessThan(depth(0.4) * 0.22);
});

test('赤くなるのは、5cm を超えた雄だけ', () => {
  const [male, female] = [0.1, 0.9];
  expect(look(7, male).dress).toBe(1);
  expect(look(4.5, male).dress).toBe(0);
  expect(look(7, female).dress).toBe(0);
});
