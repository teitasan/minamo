import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createMover } from './part';
import { createPlants, type PlantUniforms } from './plants';

const run = (mover: ReturnType<typeof createMover>, x: number, z: number, times = 80) => {
  for (let i = 0; i < times; i++) mover.brush(new THREE.Vector3(), 2, new THREE.Vector3(x, 0, z));
};

describe('水草の押しのけ', () => {
  it('葉や茎を横切る端から端まで、同じ所を基準に動くので、幅が伸び縮みしない', () => {
    const value = (v: unknown) => ({ value: v });
    const uniforms = { time: value(0), glow: value(1), web: value(null), mottle: value(null), mover: createMover(), eye: value(new THREE.Vector3()) } as unknown as PlantUniforms;
    const weeds = (['ribbon', 'pondweed', 'hornwort', 'reed'] as const).map((kind, i) => ({ kind, x: -20 + i * 8, z: 0, radius: 4 }));
    const beds = createPlants({ rocks: [], logs: [], limbs: [], weeds } as unknown as Parameters<typeof createPlants>[0], uniforms, new THREE.Frustum());
    const seen = new Set<string>();
    for (const { geometry } of beds.flatMap((b) => b.meshes)) {
      const [stand, index] = [geometry.getAttribute('aStand'), geometry.index!];
      const key = `${stand.count}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const at = (i: number) => `${stand.getX(i)} ${stand.getY(i)} ${stand.getZ(i)}`;
      let torn = 0;
      // どの三角形も、同じ高さで横に並ぶ2点を持つ。その2点の基準が違えば、そこで幅が変わる
      for (let i = 0; i < index.count; i += 3) if (new Set([at(index.getX(i)), at(index.getX(i + 1)), at(index.getX(i + 2))]).size === 3) torn++;
      expect(torn, key).toBe(0);
    }
    expect(seen.size).toBeGreaterThan(4);
  });

  it('向きはゆっくり変わり、下がっても左右は入れ替わらず、止まっても失われない', () => {
    const mover = createMover();
    run(mover, 5, 0);
    expect(mover.heading.value.x).toBeCloseTo(1, 3);
    run(mover, -5, 0);
    expect(mover.heading.value.x).toBeCloseTo(1, 3);
    run(mover, 0, 0);
    expect(mover.heading.value.length()).toBeCloseTo(1, 6);
    const before = mover.heading.value.clone();
    run(mover, 0, 5, 1);
    expect(before.dot(mover.heading.value)).toBeGreaterThan(0.98);
  });
});
