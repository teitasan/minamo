import { expect, test } from 'vitest';
import { SPECIES, speciesOf } from '../creatures/species';
import { appetite, huntingRange } from './appetite';

const HUNT = { from: 60, full: 40 };

test('満腹なら狩りをせず、腹が減るほど徐々に積極的になる', () => {
  expect(appetite(HUNT, 100)).toBe(0);
  expect(appetite(HUNT, 60)).toBe(0);
  expect(appetite(HUNT, 50)).toBeCloseTo(0.5);
  expect(appetite(HUNT, 40)).toBe(1);
  expect(appetite(HUNT, 5)).toBe(1);
});

test('食欲がわずかなら目の前の獲物だけ、最大なら見える限りの獲物を狙う', () => {
  expect(huntingRange(0, 4, 22)).toBe(0);
  expect(huntingRange(0.01, 4, 22)).toBeLessThan(4.5);
  expect(huntingRange(0.5, 4, 22)).toBe(13);
  expect(huntingRange(1, 4, 22)).toBe(22);
});

test('獲物を食べる種だけが狩りをし、大きな種ほど腹が減るまで待つ', () => {
  for (const { name, diet, hunt } of SPECIES) expect(hunt !== null, name).toBe(diet.length > 0);
  const hunts = (['minnow', 'dace', 'hunter', 'bass', 'apex'] as const).map((id) => speciesOf(id).hunt!);
  for (const [i, hunt] of hunts.entries()) {
    expect(hunt.full).toBeLessThan(hunt.from);
    if (i === 0) continue;
    expect(hunt.from).toBeLessThan(hunts[i - 1]!.from);
    expect(hunt.full).toBeLessThan(hunts[i - 1]!.full);
  }
});
