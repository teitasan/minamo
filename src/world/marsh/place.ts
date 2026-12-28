import type { Limb, WeedPatch } from '../layout';
import { bow } from '../limb';
import { alongPath } from '../noise';
import { ARM, HOLE, LEAD, MARSH_BOX, MARSH_LEVEL, marshFloor, marshInshore, TUSSOCKS } from './shape';

type Between = (min: number, max: number) => number;

/** 沼の草。浅い所はヨシ原で、その間を、草のない水の筋が抜ける。深みのまわりには、水の中の草が茂る */
export function marshWeeds(between: Between): WeedPatch[] {
  const weeds: WeedPatch[] = [];
  const clear = (x: number, z: number, radius: number) => weeds.every((w) => Math.hypot(w.x - x, w.z - z) > (w.radius + radius) * 0.78);
  for (const [x, z, wide, long] of TUSSOCKS) {
    for (const [dx, dz] of [[0, -0.7], [0.5, 0.4], [-0.6, 0.3]] as const) weeds.push({ x: x + dx * wide, z: z + dz * long, radius: between(3.8, 5.2), kind: 'reed' });
  }
  for (let i = 0; i < 2600 && weeds.length < 190; i++) {
    const [x, z] = [between(MARSH_BOX.minX, MARSH_BOX.maxX), between(MARSH_BOX.minZ, MARSH_BOX.maxZ)];
    const d = marshInshore(x, z);
    if (d < 1) continue;
    const deep = MARSH_LEVEL - marshFloor(x, z);
    const lead = Math.min(alongPath(LEAD, x, z).gap, alongPath(ARM, x, z).gap);
    const radius = between(3.4, 5.6);
    if (lead < radius + 5 || !clear(x, z, radius)) continue;
    // 川の側はヨシがまばらで、小さな魚も大きな魚も出入りできる
    const river = x > 122;
    if (river && between(0, 1) < 0.35) continue;
    if (deep < 5.2) weeds.push({ x, z, radius, kind: between(0, 1) < 0.78 ? 'reed' : 'pondweed' });
    else weeds.push({ x, z, radius, kind: between(0, 1) < 0.55 ? 'hornwort' : 'pondweed' });
  }
  return weeds;
}

/** 泥に沈んだ木と、立ち枯れた木 */
export function marshLimbs(between: Between): Limb[] {
  const limbs: Limb[] = [];
  for (const [x, z, way, long] of [[56, 654, 0.7, 22], [8, 604, 2.3, 18], [88, 622, 1.5, 15], [50, 696, -0.6, 16], [HOLE.x - 6, HOLE.z + 30, 2.9, 17], [-36, 604, 0.4, 13]] as const) {
    const [ex, ez] = [x + Math.sin(way) * long, z + Math.cos(way) * long];
    limbs.push(bow([x, marshFloor(x, z) + 0.2, z], [ex, marshFloor(ex, ez) + between(0.5, 2.4), ez], [between(0.8, 1.3), 0.5], [0, between(-0.2, 0.3), 0], 6, 'trunk'));
  }
  for (const [x, z, tall] of [[18, 660, 9], [84, 596, 7], [-8, 662, 12], [58, 720, 8], [100, 640, 6]] as const) {
    const floor = marshFloor(x, z);
    const thick = between(0.8, 1.3);
    const trunk = bow([x, floor - 0.6, z], [x + between(-1.2, 1.2), floor + tall, z + between(-1.2, 1.2)], [thick, thick * 0.55], [between(-0.4, 0.4), 0, between(-0.4, 0.4)], 6, 'trunk');
    limbs.push(trunk);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + between(-0.3, 0.3);
      const [rx, rz] = [x + Math.cos(a) * between(2.6, 4.4), z + Math.sin(a) * between(2.6, 4.4)];
      limbs.push(bow([x + Math.cos(a) * thick * 0.6, floor + 1, z + Math.sin(a) * thick * 0.6], [rx, marshFloor(rx, rz) - 0.1, rz], [thick * 0.32, 0.12], [0, 0.5, 0], 5, 'root'));
    }
  }
  return limbs;
}
