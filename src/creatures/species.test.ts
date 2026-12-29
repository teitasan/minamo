import { expect, test } from 'vitest';
import { CONFIG } from '../config';
import { AREAS, stockOf } from '../world/areas';
import { SPECIES, speciesOf, type Kind } from './species';

const LIVING = SPECIES.flatMap((s) => (s.life ? [{ ...s, life: s.life }] : []));

test('どの個体も、育ちきる前に産めるようになる', () => {
  for (const { name, size, life } of LIVING) {
    expect(life.birth, name).toBeLessThan(life.mature);
    expect(life.mature, name).toBeLessThan(size[1] * CONFIG.growth.adult);
  }
});

test('大物は、ふつうの大人より大きく育つ', () => {
  for (const { name, size, giant } of SPECIES) if (giant) expect(giant, name).toBeGreaterThan(size[1]);
});

test('始めの数には、産んで増える余地がある', () => {
  for (const { name, population, life } of LIVING) expect(life.crowd, name).toBeGreaterThan(population);
});

test('カエルの子は、育つとカエルになれる種で、どの水域でも親と一緒にいる', () => {
  const larvae = LIVING.filter(({ life }) => life.brood === 0);
  expect(larvae.map(({ id }) => id)).toEqual(['tadpole']);
  for (const area of AREAS) {
    const parents = SPECIES.filter((s) => s.life?.larva === 'tadpole' && stockOf(area, s).population > 0);
    expect(parents.length > 0, area.name).toBe(stockOf(area, speciesOf('tadpole')).population > 0);
  }
});

test('図鑑の仲間分けに、一覧のとおりの数がいる', () => {
  const count = (kind: Kind) => SPECIES.filter((s) => s.kind === kind).length;
  expect([count('bug'), count('crustacean'), count('herp')]).toEqual([14, 8, 11]);
  expect(new Set(SPECIES.map((s) => s.id)).size).toBe(SPECIES.length);
});

test('見えない餌を食べられなくなる前に、一口で食べられる獲物がいる', () => {
  for (const { name, diet, life } of LIVING) {
    if (life.graze.until === Infinity) continue;
    const smallest = Math.min(...diet.map((id) => speciesOf(id).life?.birth ?? speciesOf(id).size[0]));
    expect(life.graze.until, name).toBeGreaterThan(smallest * CONFIG.size.swallowRatio);
  }
});
