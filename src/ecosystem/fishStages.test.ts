import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { SPECIES, speciesOf, type SpeciesId } from '../creatures/species';
import { fishStage, fitsMouth } from '../rules/fishStages';
import { POND } from '../world/areas';
import { seeded } from '../world/layout';
import { createObstacles } from '../world/obstacles';
import { createCreature, resize } from './creature';
import { Ecosystem } from './ecosystem';
import { affinity } from './habitat';

const open = createObstacles({ rocks: [], logs: [], weeds: [] });
const visitor = { alive: false, position: new Vector3(0, 18, -40), velocity: new Vector3(), size: 10 };

test('成熟境界では成魚になり、幼魚のカワムツは口に入る小魚も追わない', () => {
  const dace = speciesOf('dace');
  expect(fishStage(dace, 3.5)).toBe('fry');
  expect(fishStage(dace, 9.9)).toBe('juvenile');
  expect(fishStage(dace, 10)).toBe('adult');
  expect(fitsMouth(dace, 9.9, speciesOf('minnow'), 2.5)).toBe(false);
  expect(fitsMouth(dace, 9.9, speciesOf('mayflynymph'), 1)).toBe(true);
  expect(fitsMouth(dace, 10, speciesOf('minnow'), 2.5)).toBe(true);
  for (const fish of SPECIES.filter(s => s.kind === 'fish')) {
    expect(fishStage(fish, fish.life!.birth)).not.toBe('adult');
    expect(fishStage(fish, fish.life!.mature)).toBe('adult');
  }
});

test('同じ体長でも口の大きさで上限が異なり、体高のある獲物は飲み込みにくい', () => {
  expect(fitsMouth(speciesOf('barbel'), 35, speciesOf('loach'), 10)).toBe(false);
  expect(fitsMouth(speciesOf('apex'), 35, speciesOf('loach'), 10)).toBe(true);
  expect(fitsMouth(speciesOf('apex'), 35, speciesOf('redfin'), 19)).toBe(true);
  expect(fitsMouth(speciesOf('apex'), 35, speciesOf('crucian'), 19)).toBe(false);
});

test('オイカワは成長につれて物陰より開けた場所を選ぶ', () => {
  const at = new Vector3(0, 18, 0);
  const gain = (cm: number) => {
    const score = (weed: boolean) => affinity('minnow', POND, at, cm / 10, open, () => weed);
    return score(true) - score(false);
  };
  expect(gain(2.5)).toBeGreaterThan(gain(4));
  expect(gain(4)).toBeGreaterThan(gain(8));
  expect(gain(2.5)).toBeGreaterThan(0);
  expect(gain(8)).toBeLessThan(0);
});

test('空腹時もカワムツは大きなオイカワを追わず、追跡中に育った獲物も諦める', () => {
  const eco = new Ecosystem(open, () => false, seeded(1));
  const put = (id: SpeciesId, cm: number, z: number) => {
    const c = createCreature(speciesOf(id), cm, -1, new Vector3(0, 18, z), seeded(5));
    c.yaw = c.pitch = c.senseTime = 0;
    eco.creatures.push(c);
    return c;
  };
  const dace = put('dace', 12, 0);
  dace.energy = { health: 100, belly: 30, stamina: 100, exhausted: false };
  const fish = put('minnow', 8, 2);
  eco.step(1 / 60, visitor);
  expect(dace.target).toBeNull();
  expect(fish.mode).not.toBe('flee');
  resize(fish, 3);
  dace.senseTime = 0;
  eco.step(1 / 60, visitor);
  expect(dace.target).toBe(fish);
  resize(fish, 8);
  eco.step(1 / 60, visitor);
  expect(dace.target).toBeNull();
  expect(fish.alive).toBe(true);
});

test('20cmのブルーギルが飲めるオイカワは8cmまで', () => {
  const bluegill = speciesOf('hunter');
  const prey = speciesOf('minnow');
  expect(fitsMouth(bluegill, 20, prey, 8)).toBe(true);
  expect(fitsMouth(bluegill, 20, prey, 8.001)).toBe(false);
});
