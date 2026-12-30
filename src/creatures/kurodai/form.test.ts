import { expect, test } from 'vitest';
import { describeFish } from '../checks';
import { SHAPE } from './form';
import { KURODAI } from './skin';

describeFish('クロダイ', KURODAI);

const along = Array.from({ length: 81 }, (_, i) => (i / 80) * SHAPE.end);

test('背だけが高く、口先は体の真ん中より低い', () => {
  const [back, belly] = [Math.max(...along.map(SHAPE.top)), -Math.min(...along.map(SHAPE.bottom))];
  expect(back + belly).toBeGreaterThan(0.34);
  expect(back + belly).toBeLessThan(0.38);
  expect(back / belly).toBeGreaterThan(1.25);
  expect(SHAPE.lip.start).toBeLessThan(0);
});
