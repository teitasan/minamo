import { expect, test } from 'vitest';
import { castShell, describeShell, LONE_SHELL, points } from '../checks';
import { PART } from '../imori/form';
import { OSANSHO_SHAPE } from './form';
import { OSANSHO } from './skin';

describeShell('オオサンショウウオ', OSANSHO, LONE_SHELL);

const body = castShell(OSANSHO, 'near');
const rig = body.getAttribute('aRig');
const skin = [...points(body)].flatMap((p, i) => (rig.getX(i) === PART.skin ? [{ p, leg: rig.getY(i) }] : []));
/** 鼻先から s の所の、幅と高さ */
const girth = (s: number) => {
  const near = skin.filter(({ p, leg }) => !leg && Math.abs(0.5 - p.z - s) < 0.012).map(({ p }) => p);
  return { wide: 2 * Math.max(...near.map((p) => p.x)), tall: Math.max(...near.map((p) => p.y)) - Math.min(...near.map((p) => p.y)) };
};

test('体長は 1 で、鼻先が +Z、尾の先が -Z', () => {
  expect(Math.max(...skin.map(({ p }) => p.z))).toBeCloseTo(0.5, 2);
  expect(Math.min(...skin.map(({ p }) => p.z))).toBeCloseTo(-0.5, 2);
});

test('4本の足の裏が水底に着き、腹はそれより下へ出ない', () => {
  for (const leg of [1, 2]) expect(Math.min(...skin.filter((v) => v.leg === leg).map(({ p }) => p.y))).toBeCloseTo(-0.07, 2);
  expect(Math.min(...skin.map(({ p }) => p.y))).toBeGreaterThan(-0.0725);
});

test('頭は平たく、首より幅が広い。尾は縦に平たい', () => {
  const [head, neck, tail] = [girth(0.13), girth(0.225), girth(0.82)];
  expect(head.wide / head.tall).toBeGreaterThan(1.7);
  expect(head.wide / neck.wide).toBeGreaterThan(1.15);
  expect(tail.tall / tail.wide).toBeGreaterThan(2);
});

test('口は、頭の幅いっぱいに裂ける', () => {
  const { mouth: { corner }, wide } = OSANSHO_SHAPE;
  expect(wide(corner) / Math.max(...[0.1, 0.12, 0.14, 0.16].map(wide))).toBeGreaterThan(0.95);
});

test('まだらのはっきりした個体と、暗く地味な個体がいる', () => {
  expect(OSANSHO.look(60, 0.1).dress).toBe(1);
  expect(OSANSHO.look(60, 0.9).dress).toBeLessThan(0.2);
});
