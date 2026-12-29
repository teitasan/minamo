import { expect, test } from 'vitest';
import { SPECIES } from '../creatures/species';
import { bedShare, FOODS, grazeRate, menuOf, type Graze } from './diet';

const young: Graze = { rate: 1.6, until: 8, later: 0.1, eats: { benthos: 1 }, fry: { plankton: 1 } };

test('育つにつれて、プランクトンから水底の虫へ、さらに狩りへと移る', () => {
  expect(menuOf(young, 3, 15)).toEqual({ plankton: 1 });
  expect(menuOf(young, 7, 15)).toEqual({ benthos: 1 });
  expect(grazeRate(young, 8)).toBe(1.6);
  expect(grazeRate(young, 8.1)).toBe(0.1);
  expect(grazeRate({ rate: 1, until: 5, eats: {} }, 6)).toBe(0);
});

test('どの種の好みも、合わせて 1 になる', () => {
  for (const { name, life } of SPECIES) {
    if (!life) continue;
    const { eats, fry = eats } = life.graze;
    for (const menu of [eats, fry]) expect(FOODS.reduce((sum, food) => sum + (menu[food] ?? 0), 0), name).toBeCloseTo(1);
  }
});

test('狩りで暮らす大人は、見えない餌だけでは腹が減っていく', () => {
  for (const { name, life } of SPECIES) if (life?.graze.later) expect(life.graze.later, name).toBeLessThan(life.hunger);
});

test('アユは石の上だけで、ワカサギは水の中だけで食べる', () => {
  const menu = (id: string) => SPECIES.find((s) => s.id === id)!.life!.graze.eats;
  expect(bedShare(menu('sweetfish'))).toBe(1);
  expect(bedShare(menu('smelt'))).toBe(0);
});
