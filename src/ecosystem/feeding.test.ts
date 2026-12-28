import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { CONFIG } from '../config';
import { biteEnds, habitOf, leadOf } from '../creatures/bite';
import { speciesOf, type SpeciesId } from '../creatures/species';
import { createCreature } from './creature';
import { closeOn, findStone, openFor, stepBite, stepPeck } from './feeding';

const DT = 1 / 60;
const make = (id: SpeciesId, size: number, position = new Vector3(0, 10, 0)) => createCreature(speciesOf(id), size, -1, position, () => 0.3);

test('獲物に届くころに開ききるように、手前から口を開き始める', () => {
  const c = make('hunter', 18);
  const lead = leadOf(habitOf('hunter'));
  openFor(c, 10 * lead * 1.1, 10);
  expect(c.bite).toBeNull();
  openFor(c, 10 * lead * 0.9, 10);
  expect(c.bite).toMatchObject({ time: 0, met: Infinity });
});

test('届かなければ口を閉じ、また追える', () => {
  const c = make('bass', 30);
  openFor(c, 0, 10);
  for (let t = 0; t < 2; t += DT) stepBite(c, DT);
  expect(c.bite).toBeNull();
});

test('届いたら、くわえた獲物を飲み込むまで覚えている', () => {
  const [c, prey] = [make('apex', 45), make('minnow', 8)];
  closeOn(c, prey);
  expect(c.bite!.prey).toBe(prey);
  const end = biteEnds(habitOf('apex'), c.bite!.shut);
  while (c.bite) stepBite(c, DT);
  expect(end).toBeGreaterThan(0.8);
});

test('ブルーギルは止まって食べ、ハスとニゴイは勢いのまま泳ぎ抜け、カムルチーは身を翻す', () => {
  const after = (id: SpeciesId, size: number) => {
    const c = make(id, size);
    c.velocity.set(0, 0, 10);
    closeOn(c, null);
    for (let t = 0; t < 1; t += DT) stepBite(c, DT);
    return { speed: c.velocity.length(), turned: Math.abs(Math.atan2(c.velocity.x, c.velocity.z)) };
  };
  expect(after('hunter', 18).speed).toBeLessThan(1);
  expect(after('bass', 30).speed).toBeCloseTo(10);
  expect(after('barbel', 35).speed).toBeGreaterThan(5);
  expect(after('apex', 45).turned).toBeCloseTo(CONFIG.feeding.habits.apex.veer, 0);
});

test('ついばむと前へ出て、元の所へは戻らない', () => {
  const c = make('minnow', 8);
  c.yaw = 0;
  let farthest = 0;
  for (let t = 0; t < 30; t += DT) {
    stepPeck(c, DT);
    expect(c.position.z).toBeGreaterThanOrEqual(farthest);
    farthest = c.position.z;
  }
  expect(farthest).toBeGreaterThan(CONFIG.feeding.peckReach * c.scale * 5);
});

test('川で獲物をくわえて止まっても、流れに押し戻されない', () => {
  const c = make('hunter', 18);
  c.velocity.set(0, 0, 10);
  c.flow.set(0, 0, -3);
  closeOn(c, null);
  let [z, farthest] = [0, 0];
  for (let t = 0; t < CONFIG.feeding.brakeTime; t += DT) {
    stepBite(c, DT);
    z += (c.velocity.z + c.flow.z) * DT;
    farthest = Math.max(farthest, z);
  }
  expect(z).toBeCloseTo(farthest);
});

test('アユは岩を選び、流れに頭を向けて口を下げる', () => {
  const c = make('sweetfish', 15, new Vector3(2.5, 4, 0));
  c.flow.set(0, 0, 2);
  // 高さ 0 の水底と、原点にある半径 2 の岩
  const rock = (x: number, y: number, z: number) => Math.hypot(x, y, z) - 2;
  const distance = (x: number, y: number, z: number) => Math.min(y, rock(x, y, z));
  const stone = findStone(c, {
    distance, solidDistance: rock,
    normal: ({ x, y, z }, out) => (y < rock(x, y, z) ? out.set(0, 1, 0) : out.set(x, y, z).normalize()),
  })!;
  expect(Math.abs(rock(stone.spot.x, stone.spot.y, stone.spot.z))).toBeLessThan(0.1);
  expect(stone.forward.z).toBeLessThan(-0.5);
  expect(stone.forward.length()).toBeCloseTo(1);
  expect(stone.forward.dot(stone.spot)).toBeLessThan(0);
});
