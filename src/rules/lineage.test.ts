import { expect, test } from 'vitest';
import { CONFIG } from '../config';
import { boost, canCourt, FIRST, inherit, openTraits } from './lineage';

const F = CONFIG.family;

test('子を残せるのは、大人の大きさで、腹が満ちているときだけ', () => {
  expect(canCourt(F.adultSize, 100)).toBe(true);
  expect(canCourt(F.adultSize - 1, 100)).toBe(false);
  expect(canCourt(F.adultSize, CONFIG.life.breedAt - 1)).toBe(false);
});

test('相手の力を一段階受け継ぎ、ほかの力と世代数も引き継ぐ', () => {
  const second = inherit(FIRST, 'jaw', 47, 'midstream3');
  expect(second).toEqual({ generation: 2, traits: { swim: 0, jaw: 1, belly: 0 }, parentSize: 47, home: 'midstream3' });
  const third = inherit(second, 'swim', 42);
  expect(third.home).toBe('midstream3');
  expect(third.traits).toEqual({ swim: 1, jaw: 1, belly: 0 });
  expect(boost(third, 'swim')).toBeCloseTo(1 + F.traits.swim);
  expect(boost(third, 'belly')).toBe(1);
});

test('力には上限があり、伸びきった力は候補から外れる', () => {
  let line = FIRST;
  for (let i = 0; i < F.traitMax + 2; i++) line = inherit(line, 'swim', 45);
  expect(line.traits.swim).toBe(F.traitMax);
  expect(openTraits(line)).toEqual(['jaw', 'belly']);
});
