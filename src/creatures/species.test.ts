import { expect, test } from 'vitest';
import { CONFIG } from '../config';
import { SPECIES, speciesOf } from './species';

const LIVING = SPECIES.flatMap((s) => (s.life ? [{ ...s, life: s.life }] : []));

test('どの個体も、育ちきる前に産めるようになる', () => {
  for (const { name, size, life } of LIVING) {
    expect(life.birth, name).toBeLessThan(life.mature);
    expect(life.mature, name).toBeLessThan(size[1] * CONFIG.growth.adult[0]);
  }
});

test('始めの数には、産んで増える余地がある', () => {
  for (const { name, population, life } of LIVING) expect(life.crowd, name).toBeGreaterThan(population);
});

test('土台の餌を食べられなくなる前に、一口で食べられる獲物がいる', () => {
  for (const { name, diet, life } of LIVING) {
    if (life.graze.until === Infinity) continue;
    const smallest = Math.min(...diet.map((id) => speciesOf(id).life?.birth ?? speciesOf(id).size[0]));
    expect(life.graze.until, name).toBeGreaterThan(smallest * CONFIG.size.swallowRatio);
  }
});
