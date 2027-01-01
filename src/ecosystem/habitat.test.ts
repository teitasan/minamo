import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { SPECIES, speciesOf } from '../creatures/species';
import { AREAS, LAKE, POND, stockOf } from '../world/areas';
import { createCover } from '../world/cover';
import { createWorldLayout, seeded } from '../world/layout';
import { createObstacles } from '../world/obstacles';
import { floorHeight, waterAt } from '../world/terrain';
import { createCreature } from './creature';
import { Ecosystem } from './ecosystem';
import { affinity, offshore } from './habitat';

const layout = createWorldLayout();
const hidden = createCover(layout);
const obstacles = createObstacles(layout);
const fish = SPECIES.filter(s => s.kind === 'fish');

test('全区間で予定した魚が出現し、動物食に依存する魚には同じ区間に餌がいる', () => {
  const found = new Set<string>();
  for (const area of AREAS) {
    const eco = new Ecosystem(obstacles, hidden, seeded(1), {}, area);
    eco.populate({ position: new Vector3(...area.start), velocity: new Vector3(), size: 10, alive: false });
    for (const s of fish) {
      const { population } = stockOf(area, s);
      expect(eco.count(s.id), area.id + s.name).toBe(population);
      if (!population) continue;
      found.add(s.id);
      if (s.life && s.life.graze.until < s.life.mature) {
        expect(s.diet.some(id => eco.count(id) > 0), area.id + s.name).toBe(true);
      }
    }
  }
  expect(found.size).toBe(fish.length);
});

test('渓流上部と下部、入り江、河口の顔ぶれが違う', () => {
  const places = (id: Parameters<typeof speciesOf>[0]) =>
    AREAS.filter(area => stockOf(area, speciesOf(id)).population).map(area => area.id);
  expect(places('dollyvarden')).toEqual(['ravine1']);
  expect(places('amago')).toEqual(['ravine2']);
  expect(places('cherrysalmon')).toContain('upstream1');
  expect(places('minnow')).not.toContain('pond');
  expect(places('minnow')).not.toContain('estuary1');
  expect(places('bass')).not.toContain('pond');
  expect(places('taimen')).not.toContain('basin');
  expect(places('barbel')).toContain('lake');
  expect(places('catfish')).toContain('midstream3');
  expect(places('redclawcrab').every(id => /^(downstream|estuary)/.test(id))).toBe(true);
});

test('産地や役の重なる魚を、同じ水域に置かない', () => {
  const pairs = [['taimen', 'akame'], ['dollyvarden', 'amago'], ['amago', 'cherrysalmon'], ['ricefish', 'mosquitofish'], ['bitterling', 'rosybitterling']] as const;
  for (const area of AREAS)
    for (const [a, b] of pairs)
      expect(stockOf(area, speciesOf(a)).population > 0 && stockOf(area, speciesOf(b)).population > 0, `${area.id} ${a} ${b}`).toBe(false);
});

test('同じ水柱でもメダカは表層、ギンブナは底寄りを選ぶ', () => {
  const top = new Vector3(0, waterAt(0, 0) - 1, 0);
  const bed = new Vector3(0, floorHeight(0, 0) + 1, 0);
  const score = (id: 'ricefish' | 'crucian', p: Vector3) => affinity(id, POND, p, 1, obstacles, hidden);
  expect(score('ricefish', top)).toBeGreaterThan(score('ricefish', bed));
  expect(score('crucian', bed)).toBeGreaterThan(score('crucian', top));
});

test('湖のカムルチーは沖の深場から離れて出現する', () => {
  for (const seed of [1, 2, 3, 4]) {
    const eco = new Ecosystem(obstacles, hidden, seeded(seed), {}, LAKE);
    eco.populate({ position: new Vector3(...LAKE.start), velocity: new Vector3(), size: 10, alive: false });
    const predators = eco.creatures.filter(c => c.species.id === 'apex');
    expect(predators).toHaveLength(stockOf(LAKE, speciesOf('apex')).population);
    for (const c of predators) expect(offshore(c.position, hidden)).toBeLessThanOrEqual(0.6);
  }
});

test('カムルチーは見えている獲物でも深く潜れば追うのをやめ、狩りを始めた所へ戻る', () => {
  const open = createObstacles({ rocks: [], logs: [], weeds: [] });
  const eco = new Ecosystem(open, () => false, seeded(1));
  const start = new Vector3(0, 23, 0);
  const c = createCreature(speciesOf('apex'), 40, -1, start, seeded(2));
  c.yaw = 0;
  c.pitch = -0.8;
  c.senseTime = 0;
  eco.creatures.push(c);
  const visitor = { position: new Vector3(0, 8, 8), velocity: new Vector3(), size: 8, alive: true };
  eco.provoke(c, visitor, 1);
  expect(c.target).toBe(visitor);
  for (let i = 0; i < 60 && c.target; i++) eco.step(1 / 60, visitor);
  expect(c.excursion).toBeGreaterThanOrEqual(1);
  expect(c.target).toBeNull();
  expect(c.goal.distanceTo(start)).toBeLessThan(0.01);
  expect(c.hungerTime).toBeGreaterThan(0);
});
