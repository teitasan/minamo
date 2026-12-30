import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { speciesOf, type SpeciesId } from '../creatures/species';
import { bodyOf, overlap } from '../rules/body';
import { seeded } from '../world/layout';
import { createObstacles } from '../world/obstacles';
import { createCreature, type Creature } from './creature';
import { Ecosystem } from './ecosystem';

const open = createObstacles({ rocks: [], logs: [], weeds: [] });
const visitor = { alive: false, position: new Vector3(0, 18, -40), velocity: new Vector3(), size: 10 };

const bodyFor = ({ position: { x, y, z }, yaw, pitch, scale, species }: Creature) => bodyOf([x, y, z], yaw, pitch, scale, species.girth!);

/** 池の真ん中に8匹の群れを詰めて置き、30秒泳がせた後の30秒を見る */
function school(id: SpeciesId, cm: number) {
  const random = seeded(3);
  const eco = new Ecosystem(open, () => false, random);
  eco.populate(visitor);
  eco.creatures.length = 0;
  const fish = Array.from({ length: 8 }, () => createCreature(speciesOf(id), cm, 0, new Vector3(random() * 2, 16 + random() * 2, random() * 2), random));
  eco.creatures.push(...fish);
  let touching = 0;
  const gaps: number[] = [];
  for (let i = 0; i < 3600; i++) {
    eco.step(1 / 60, visitor);
    if (i < 1800 || i % 20) continue;
    for (const c of fish) {
      const others = fish.filter((o) => o !== c);
      gaps.push(Math.min(...others.map((o) => o.position.distanceTo(c.position))));
      if (others.some((o) => (overlap(bodyFor(c), bodyFor(o))?.depth ?? 0) > 0.1 * bodyFor(c).wide)) touching++;
    }
  }
  // はぐれた1匹に引っぱられないよう、真ん中の値を見る
  return { touching: touching / gaps.length, gap: gaps.sort((a, b) => a - b)[gaps.length >> 1]! };
}

test('大きな魚の群れは間隔を広く取り、めり込まない', () => {
  const [small, large] = [school('minnow', 8), school('whitecrucian', 30)];
  expect(large.gap).toBeGreaterThan(small.gap * 1.5);
  for (const { touching } of [small, large]) expect(touching).toBeLessThan(0.03);
});

test('重なって現れた大きさの違う魚は、小さいほうがよけて離れる', () => {
  const eco = new Ecosystem(open, () => false, seeded(1));
  const at = new Vector3(0, 16, 0);
  const [large, small] = [createCreature(speciesOf('carp'), 60, -1, at, seeded(2)), createCreature(speciesOf('crucian'), 18, -1, at, seeded(4))];
  eco.creatures.push(large, small);
  for (let i = 0; i < 60; i++) eco.step(1 / 60, visitor);
  expect(overlap(bodyFor(large), bodyFor(small))?.depth ?? 0).toBeLessThan(0.05);
});
