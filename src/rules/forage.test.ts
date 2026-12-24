import { expect, test } from 'vitest';
import { roamingPace, worth } from './forage';

test('餌の多い所へ行く。同じくらいなら近い所、わずかな差のために遠くへは行かない', () => {
  expect(worth(0.9, 30)).toBeGreaterThan(worth(0.2, 10));
  expect(worth(0.5, 10)).toBeGreaterThan(worth(0.5, 40));
  expect(worth(0.6, 80)).toBeLessThan(worth(0.5, 10));
});

test('腹が減るほど速く探し回る', () => {
  expect(roamingPace(0)).toBeLessThan(0.6);
  expect(roamingPace(0.5)).toBeGreaterThan(roamingPace(0));
  expect(roamingPace(1)).toBeGreaterThan(1);
});
