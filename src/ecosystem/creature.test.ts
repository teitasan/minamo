import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { PLANS } from '../creatures/plans';
import { speciesOf } from '../creatures/species';
import { createCreature } from './creature';

test('見た目の違いを決める数は 0〜1 に散らばり、群れに雄と雌が混ざる', () => {
  let n = 0;
  // 乱数の代わりに、0〜1 を均等に巡る数を使う
  const random = () => (n = (n + 0.6180339887) % 1);
  const minnows = Array.from({ length: 300 }, () => createCreature(speciesOf('minnow'), 9, 0, new Vector3(), random));
  for (const { quirk } of minnows) {
    expect(quirk).toBeGreaterThanOrEqual(0);
    expect(quirk).toBeLessThan(1);
  }
  const males = minnows.filter(({ size, quirk }) => PLANS.minnow.look(size, quirk).dress === 1).length;
  expect(males / minnows.length).toBeGreaterThan(0.3);
  expect(males / minnows.length).toBeLessThan(0.55);
});
