import { expect, test } from 'vitest';
import { batches, climbOf, progressOf } from './progress';

const STAGES = { code: { weight: 1 }, shapes: { weight: 3, steps: 6 } };

test('進み具合は、段階の重みと済んだ仕事の数で決まる', () => {
  expect(progressOf(STAGES, new Map())).toBe(0);
  expect(progressOf(STAGES, new Map([['code', 1]]))).toBeCloseTo(0.25);
  expect(progressOf(STAGES, new Map([['code', 1], ['shapes', 3]]))).toBeCloseTo(0.625);
  expect(progressOf(STAGES, new Map([['code', 1], ['shapes', 6]]))).toBe(1);
});

test('仕事を数えすぎても、ほかの段階の分までは進まない', () => {
  expect(progressOf(STAGES, new Map([['shapes', 60]]))).toBeCloseTo(0.75);
});

test('段階がなければ、済んでいるとみなす', () => {
  expect(progressOf({}, new Map())).toBe(1);
});

test('昇る高さは、始めと終わりが揃い、終わりに近いほど速い', () => {
  expect(climbOf(0, 1.7)).toBe(0);
  expect(climbOf(1, 1.7)).toBe(1);
  expect(climbOf(1, 1.7) - climbOf(0.9, 1.7)).toBeGreaterThan(climbOf(0.1, 1.7));
});

test('組に分けても、順番と数は変わらない', () => {
  const made = batches([1, 2, 3, 4, 5, 6, 7], 3);
  expect(made).toEqual([[1, 2, 3], [4, 5, 6], [7]]);
  expect(batches([], 3)).toEqual([]);
});
