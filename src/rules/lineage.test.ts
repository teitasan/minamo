import { expect, test } from 'vitest';
import { CONFIG } from '../config';
import { relationTo } from './size';
import { SPECIES } from '../creatures/species';
import { boost, born, canCourt, FIRST, forteOf, inherit, nourish, stapleOf, TRAITS, type Physique } from './lineage';

const F = CONFIG.family;
const H = CONFIG.heritage;
/** 一代で食べるだけ、同じものを食べ続ける */
const raise = (body: Physique, id: 'crayfish' | 'minnow' = 'crayfish', trait: 'guard' | 'swim' = 'guard', meals = 40) => {
  for (let i = 0; i < meals; i++) body = nourish(body, id, trait, 10);
  return body;
};

test('子を残せるのは、大人の大きさで、腹が満ちているときだけ', () => {
  expect(canCourt(F.adultSize, 100)).toBe(true);
  expect(canCourt(F.adultSize - 1, 100)).toBe(false);
  expect(canCourt(F.adultSize, CONFIG.life.breedAt - 1)).toBe(false);
});

test('食べたものの力だけが伸び、食べごたえのあるものほど多く身につく', () => {
  const small = nourish(born(FIRST), 'crayfish', 'guard', 5);
  const large = nourish(born(FIRST), 'crayfish', 'guard', 30);
  expect(small.traits.guard).toBeGreaterThan(0);
  expect(large.traits.guard).toBeGreaterThan(small.traits.guard * 4);
  expect(large.traits.swim).toBe(0);
  expect(boost(large, 'guard')).toBeGreaterThan(1);
  expect(boost(large, 'swim')).toBe(1);
});

test('毒のあるものからは、力がつかない', () => {
  expect(nourish(born(FIRST), 'newt', null, 30).traits).toEqual(FIRST.traits);
});

test('一代で身につく量には限りがあり、食べ続けても全部は伸びきらない', () => {
  let body = raise(born(FIRST), 'crayfish', 'guard', 400);
  expect(body.traits.guard).toBeLessThanOrEqual(H.lifetime);
  body = raise(body, 'minnow', 'swim', 100);
  expect(body.traits.swim).toBeLessThan(1);
});

test('子は決まった割合だけ受け継ぎ、一番食べてきたものが一族の名前になる', () => {
  const body = raise(raise(born(FIRST), 'minnow', 'swim', 10));
  const child = inherit(FIRST, body, 47, 'midstream3');
  expect(child).toMatchObject({ generation: 2, parentSize: 47, home: 'midstream3', crossed: null });
  // 大滝を越えたことは、代が替わっても残る
  expect(inherit({ ...FIRST, crossed: 1 }, body, 47).crossed).toBe(1);
  expect(child.traits.guard).toBeCloseTo(body.traits.guard * H.passed);
  expect(stapleOf(child)).toBe('crayfish');
  expect(forteOf(child)).toBe('guard');
  expect(stapleOf(FIRST)).toBeNull();
  expect(forteOf(FIRST)).toBeNull();
});

test('同じものを食べ続けた一族は代ごとに強くなり、やめれば薄れていく', () => {
  let line = FIRST;
  const levels = [1, 2, 3, 4, 5].map(() => {
    const body = raise(born(line));
    line = inherit(line, body, 45);
    return body.traits.guard;
  });
  for (let i = 1; i < levels.length; i++) expect(levels[i]).toBeGreaterThan(levels[i - 1]!);
  for (let i = 0; i < 4; i++) line = inherit(line, raise(born(line), 'minnow', 'swim'), 45);
  expect(line.traits.guard).toBeLessThan(5);
  expect(stapleOf(line)).toBe('minnow');
});

test('どの力も、いくつかの生き物から身につく。小さいうちから食べられるものもいる', () => {
  for (const trait of TRAITS) {
    const givers = SPECIES.filter((s) => s.gives === trait);
    expect(givers.length).toBeGreaterThanOrEqual(8);
    expect(givers.some((s) => relationTo(CONFIG.size.playerStart, s.size[0]) === 'prey')).toBe(true);
  }
});
