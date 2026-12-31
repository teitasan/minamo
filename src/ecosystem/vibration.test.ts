import { Vector3 } from 'three';
import { expect, test, vi } from 'vitest';
import { speciesOf, type SpeciesId } from '../creatures/species';
import { POND } from '../world/areas';
import { seeded } from '../world/layout';
import { createObstacles } from '../world/obstacles';
import { createCreature } from './creature';
import { Ecosystem } from './ecosystem';
import { Vibrations } from './vibration';

const nobody = { position: new Vector3(0, 18, -40), velocity: new Vector3(), alive: false, observing: true, size: 20 };
const fish = (id: SpeciesId, size: number, x: number, belly = 60) => {
  const c = createCreature(speciesOf(id), size, -1, new Vector3(x, 27, 0), seeded(5));
  c.energy = { ...c.energy, belly };
  return c;
};

function pond() {
  const eco = new Ecosystem(createObstacles({ rocks: [], logs: [], weeds: [] }), () => false, seeded(1));
  eco['insectWait'] = 1000;
  return eco;
}

test('着水の周囲を複数で調べる。振動は発生地点しか教えず、直接追跡には移らない', () => {
  const water = new Vibrations(POND, () => 1);
  const bug = fish('insect', 4, 0);
  water.emit(bug, 'splash');
  bug.position.x = 35;
  water.step(0.1);
  for (const x of [-12, 12]) {
    const c = fish('minnow', 9, x);
    water.listen(c);
    expect(Math.abs(water.focus(c)!.x)).toBeLessThan(1);
    expect(c.target).toBeNull();
    expect(c.mode).toBe('wander');
  }
  water.step(0.3);
  const late = fish('minnow', 9, 3);
  water.listen(late);
  expect(water.focus(late)).toBeUndefined();
});

test('満腹・食性違い・離れた苦手な環境・分断された場所では寄らない', () => {
  for (const [c, suitable, linked] of [
    [fish('minnow', 9, 12, 100), 1, true],
    [fish('catfish', 40, 5, 30), 1, true],
    [fish('minnow', 9, 12), 0, true],
    [fish('minnow', 9, 12), 1, false],
  ] as const) {
    const water = new Vibrations({ ...POND, linked: () => linked }, () => suitable);
    water.emit(fish('insect', 4, 0), 'splash');
    water.step(0.1);
    water.listen(c);
    expect(water.focus(c)).toBeUndefined();
  }
});

test('もがきは近くで十分に空腹な魚だけが感知し、連続した刺激で留まり続けない', () => {
  const water = new Vibrations(POND, () => 1);
  const bug = fish('insect', 4, 0);
  const hungry = fish('minnow', 9, 5);
  water.emit(bug, 'flutter');
  water.step(0.1);
  for (const c of [fish('minnow', 9, 5, 90), fish('minnow', 9, 8)]) {
    water.listen(c);
    expect(water.focus(c)).toBeUndefined();
  }
  water.listen(hungry);
  expect(water.focus(hungry)).toBeDefined();
  water.step(1);
  water.emit(bug, 'flutter');
  water.step(0.1);
  water.listen(hungry);
  expect(water.focus(hungry)).toBeUndefined();
  water.step(3);
  water.emit(bug, 'flutter');
  water.step(0.1);
  water.listen(hungry);
  expect(water.focus(hungry)).toBeDefined();
});

test('捕食振動で小魚は逃げ、大きな捕食魚は近づく。発生源自身は反応しない', () => {
  const water = new Vibrations(POND, () => 1);
  const source = fish('dace', 15, 0);
  const small = fish('minnow', 7, 6);
  const large = fish('hunter', 24, -6, 45);
  water.emit(source, 'bite');
  water.step(0.1);
  for (const c of [source, small, large]) water.listen(c);
  expect(small.mode).toBe('flee');
  expect(water.focus(large)).toBeDefined();
  expect(water.focus(source)).toBeUndefined();
});

test('実際の落下・水面移動・捕食成功で振動が発生する', () => {
  const eco = pond();
  const emit = vi.spyOn(eco['vibrations'], 'emit');
  const bug = fish('insect', 3, 0);
  bug.position.y = 31;
  eco.creatures.push(bug);
  for (let i = 0; i < 40; i++) eco.step(1/60, nobody);
  expect(emit.mock.calls.map(([, kind]) => kind)).toEqual(['splash', 'flutter']);
  const hunter = fish('hunter', 24, 0);
  eco['snap'](hunter, bug);
  expect(bug.alive).toBe(false);
  expect(emit).toHaveBeenCalledWith(hunter, 'bite');
});

test('溜めている間は振動を出さず、実際の突進で一度だけ周囲に伝わる', () => {
  const eco = pond();
  const predator = fish('catfish', 40, 0, 20);
  const prey = fish('minnow', 7, 0);
  prey.position.z = 6;
  const emit = vi.spyOn(eco['vibrations'], 'emit');
  eco['pursue'](predator, prey, 0.2);
  for (let i = 0; i < 6; i++) eco['swim'](predator, 1/60, nobody);
  expect(emit).not.toHaveBeenCalled();
  for (let i = 0; i < 10; i++) eco['swim'](predator, 1/60, nobody);
  expect(emit.mock.calls.filter(([, kind]) => kind === 'rush')).toHaveLength(1);
  const other = fish('minnow', 8, 4);
  eco['vibrations'].step(0.1);
  eco['vibrations'].listen(other);
  expect(other.mode).toBe('flee');
});

test('落ちた虫を複数のオイカワが同時に追っても、食べられるのは一匹だけ', () => {
  const random = seeded(10);
  const eaten = vi.fn();
  const eco = new Ecosystem(createObstacles({ rocks: [], logs: [], weeds: [] }), () => false, random, { eaten });
  eco['insectWait'] = 1000;
  const angle = random() * Math.PI * 2;
  for (let i = 0; i < 6; i++) {
    const r = 6 + random() * 9;
    const a = angle + i * Math.PI / 3 + (random() - 0.5) * 0.5;
    const p = new Vector3(Math.cos(a) * r, 27 - random() * 3, Math.sin(a) * r);
    const c = createCreature(speciesOf('minnow'), 8.5, -1, p, random);
    c.energy = { ...c.energy, belly: 75 + random() * 20 };
    c.breedTime = 1000;
    eco.creatures.push(c);
  }
  const bug = createCreature(speciesOf('insect'), 3.5, -1, new Vector3(0, 35, 0), random);
  eco.creatures.push(bug);
  let peak = 0;
  for (let i = 0; i < 360; i++) {
    eco.step(1 / 60, nobody);
    if (bug.alive && bug.position.y <= 30) peak = Math.max(peak, eco.creatures.filter(c => c.target === bug).length);
  }
  expect(peak).toBeGreaterThanOrEqual(2);
  expect(eaten).toHaveBeenCalledTimes(1);
  expect(eco.creatures.every(c => c.target !== bug)).toBe(true);
});

test('中型魚の追跡には余分な警戒を出さず、大型魚の突進は一度だけ伝わる', () => {
  const water = new Vibrations(POND, () => 1);
  const emit = vi.spyOn(water, 'emit');
  water.rush(fish('hunter', 21, 0));
  expect(emit).not.toHaveBeenCalled();
  const large = fish('apex', 45, 0);
  water.rush(large);
  water.rush(large);
  expect(emit).toHaveBeenCalledTimes(1);
  water.beginChase(large);
  water.rush(large);
  expect(emit).toHaveBeenCalledTimes(2);
});

test('満腹なら短く着水の方を向くだけ。索餌も浮上もせず、危険音にはすぐ逃げる', () => {
  const water = new Vibrations(POND, () => 1);
  const c = fish('minnow', 9, 8, 95);
  const desired = new Vector3();
  water.emit(fish('insect', 4, 0), 'splash');
  water.step(0.1);
  water.listen(c);
  expect(water.approach(c, desired)).toBe(true);
  expect(desired.x).toBeLessThan(0);
  expect(desired.y).toBe(0);
  expect(water.focus(c)).toBeUndefined();
  expect(c.target).toBeNull();
  water.emit(fish('bass', 30, 6), 'rush');
  water.step(0.1);
  water.listen(c);
  expect(c.mode).toBe('flee');
  expect(water.approach(c, desired)).toBe(false);
});

test('満腹の着水反応は長引かず、目の前でも食性の違う魚には起きない', () => {
  const water = new Vibrations(POND, () => 1);
  const c = fish('minnow', 9, 8, 100);
  const ayu = fish('sweetfish', 15, 8, 100);
  water.emit(fish('insect', 4, 0), 'splash');
  water.step(0.1);
  water.listen(c);
  water.listen(ayu);
  expect(water.approach(ayu, new Vector3())).toBe(false);
  expect(water.approach(c, new Vector3())).toBe(true);
  water.step(0.36);
  expect(water.approach(c, new Vector3())).toBe(false);
});

test('水面の虫を食べる成魚は見えない餌で85まで。余分に消費せず、虫なら超えられる', () => {
  const eco = pond();
  const c = fish('minnow', 6, 0, 84.9);
  const take = vi.spyOn(eco['larder'], 'graze');
  c.grazeTime = 2;
  eco['graze'](c, c.species.life!);
  expect(c.energy.belly).toBeCloseTo(85);
  expect(take.mock.calls.reduce((sum, args) => sum + args[2], 0)).toBeCloseTo(0.1);
  eco['snap'](c, fish('insect', 2, 0));
  const after = c.energy.belly;
  expect(after).toBeGreaterThan(85);
  take.mockClear();
  c.grazeTime = 2;
  eco['graze'](c, c.species.life!);
  expect(c.energy.belly).toBe(after);
  expect(take).not.toHaveBeenCalled();
});

test('成熟前のオイカワとプランクトンを食べるメダカは85を超えて育つ', () => {
  const eco = pond();
  for (const c of [fish('minnow', 5, 0, 85), fish('ricefish', 4, 0, 85)]) {
    c.grazeTime = 2;
    eco['graze'](c, c.species.life!);
    expect(c.energy.belly).toBeGreaterThan(85);
  }
});
