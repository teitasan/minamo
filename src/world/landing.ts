import { Vector3 } from 'three';
import { settled } from './areas';
import type { Obstacles } from './obstacles';
import { floorHeight, waterAt } from './terrain';

/** 指した所が陸や岩でも、これだけの範囲から水の中を探す */
const REACH = 50;
const STRIDE = 3;

/** その場所か、一番近い水の中で、半径 clear の体が収まる所。なければ null */
export function landingNear(x: number, z: number, clear: number, obstacles: Obstacles): Vector3 | null {
  for (let r = 0; r <= REACH; r += STRIDE) {
    const around = Math.max(1, Math.ceil((Math.PI * 2 * r) / STRIDE));
    for (let i = 0; i < around; i++) {
      const [px, pz] = [x + Math.cos((i / around) * Math.PI * 2) * r, z + Math.sin((i / around) * Math.PI * 2) * r];
      const [floor, surface] = [floorHeight(px, pz), waterAt(px, pz)];
      if (surface - floor < clear * 2.2) continue;
      const y = (floor + surface) / 2;
      if (settled(px, pz) && obstacles.distance(px, y, pz) >= clear * 0.8) return new Vector3(px, y, pz);
    }
  }
  return null;
}
