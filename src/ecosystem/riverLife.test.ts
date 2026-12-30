import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { speciesOf } from '../creatures/species';
import { skyAt } from '../rules/day';
import { MIDSTREAM } from '../world/areas';
import { seeded } from '../world/layout';
import { createObstacles } from '../world/obstacles';
import { floorHeight, waterAt } from '../world/terrain';
import { createCreature } from './creature';
import { Ecosystem } from './ecosystem';

const open = createObstacles({ rocks: [], logs: [], weeds: [] });
const nobody = { position: new Vector3(0, 18, -40), velocity: new Vector3(), alive: false, size: 10 };
const dt = 1 / 60;

function hunt(time: number, energy: number, distance: number) {
  const eco = new Ecosystem(open, () => false, seeded(3));
  eco.sky = skyAt(time);
  const fish = createCreature(speciesOf('catfish'), 40, -1, new Vector3(0, 18, 0), seeded(2));
  const prey = createCreature(speciesOf('minnow'), 7, -1, new Vector3(0, 18, distance), seeded(4));
  fish.energy = { health: 100, belly: energy, stamina: 100, exhausted: false };
  fish.yaw = fish.senseTime = 0;
  eco.creatures.push(fish, prey);
  eco.step(dt, nobody);
  return fish;
}

test('ナマズは昼に見送る腹具合でも夜には目の前の小魚を狙う', () => {
  expect(hunt(0.5, 69, 3.5).mode).not.toBe('chase');
  expect(hunt(0, 69, 3.5).mode).toBe('chase');
});

test('空腹のナマズは遠い獲物に忍び寄り、近くでスタミナを使う。満腹度は回復しない', () => {
  const close = hunt(0.5, 20, 6);
  const far = hunt(0.5, 20, 12);
  expect(close.mode).toBe('chase');
  expect(far.mode).toBe('chase');
  expect(far.energy.stamina).toBeGreaterThan(close.energy.stamina);
  expect(close.energy.stamina).toBeCloseTo(100 - 28 * dt, 6);
  expect(hunt(0.5, 30, 6).energy.stamina).toBeCloseTo(close.energy.stamina, 6);
  expect(close.energy.belly).toBeCloseTo(20 - 0.13 * dt, 6);
});

test('中流第2区間のテナガエビは深い淵の外にも分散する', () => {
  const area = MIDSTREAM[1]!;
  const eco = new Ecosystem(open, () => false, seeded(4), {}, area);
  eco.populate({ ...nobody, position: new Vector3(...area.start) });
  const points = eco.creatures.filter(c => c.species.id === 'shrimp').map(c => c.position);
  expect(points.length).toBeGreaterThan(1);
  expect(points.some(({ x, z }) => waterAt(x, z) - floorHeight(x, z) < 19.7)).toBe(true);
  expect(points.some(p => points.some(q => Math.hypot(p.x - q.x, p.z - q.z) > 100))).toBe(true);
});
