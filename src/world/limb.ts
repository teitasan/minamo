import type { Limb } from './layout';

type Point = readonly [x: number, y: number, z: number];

/** 幹や枝。先へ向かって細くなり、少し曲がる */
export function bow(from: Point, to: Point, [thick, thin]: readonly [number, number], lift: Point, count: number, kind: Limb['kind']): Limb {
  const points = Array.from({ length: count + 1 }, (_, i): Point => {
    const t = i / count;
    const high = 4 * t * (1 - t);
    return [0, 1, 2].map((k) => from[k]! + (to[k]! - from[k]!) * t + lift[k]! * high) as unknown as Point;
  });
  return { points, radii: points.map((_, i) => thick + (thin - thick) * (i / count) ** 0.8), kind };
}
