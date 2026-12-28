import type { Limb, WeedPatch } from '../layout';
import { FARM_BOX, FARM_LEVEL, FIELDS, planted, SLUICES } from './shape';

/** 稲を植える升目の一辺 */
export const RICE_STEP = 7.4;
/** 稲の植わる所。すき間なく覆う円で表し、描くときは、並んだ列にする（look/plants.ts） */
export function farmWeeds(): WeedPatch[] {
  const weeds: WeedPatch[] = [];
  for (let z = FARM_BOX.minZ; z < FARM_BOX.maxZ; z += RICE_STEP) {
    for (let x = FARM_BOX.minX; x < FARM_BOX.maxX; x += RICE_STEP) if (planted(x, z)) weeds.push({ x, z, radius: 5.2, kind: 'rice' });
  }
  return weeds;
}
/** 稲の列の向き。田ごとに、長い辺に沿わせる */
export function rowsAt(x: number, z: number): number {
  let [best, near] = [0, Infinity];
  FIELDS.forEach((field, i) => {
    const [cx, cz] = [0, 1].map((k) => field.reduce((sum, p) => sum + p[k]!, 0) / field.length) as [number, number];
    const d = Math.hypot(cx - x, cz - z);
    if (d < near) [near, best] = [d, i];
  });
  return [0.06, -0.09, 0.03, -0.05][best]!;
}
/** 水口の両脇に立つ杭と、渡した板 */
export function farmLimbs(): Limb[] {
  return SLUICES.flatMap(([[ax, az], [bx, bz], half]): Limb[] => {
    const long = Math.hypot(bx - ax, bz - az);
    const [ux, uz] = [(bx - ax) / long, (bz - az) / long];
    const [x, z] = [(ax + bx) / 2, (az + bz) / 2];
    const at = (n: number, up: number) => [x - uz * n, FARM_LEVEL + up, z + ux * n] as const;
    return [
      ...[-1, 1].map((side): Limb => ({ points: [at(side * (half + 0.5), -4.2), at(side * (half + 0.5), -1), at(side * (half + 0.5), 3.4)], radii: [0.42, 0.42, 0.38], kind: 'branch' })),
      { points: [at(-half - 1, 2.9), at(0, 2.9), at(half + 1, 2.9)], radii: [0.36, 0.36, 0.36], kind: 'branch' },
      { points: [at(-half - 0.3, 0.7), at(0, 0.7), at(half + 0.3, 0.7)], radii: [0.42, 0.42, 0.42], kind: 'branch' },
    ];
  });
}
