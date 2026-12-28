import { clamp01, fbm, smooth } from '../noise';
import type { Ground } from '../pond/ground';
import { FARM_LEVEL, fieldInshore, inDitch } from './shape';

/** 田と水路の底の質。田はなめらかな泥、水路は、流れに運ばれた砂と小石がまじる */
export function farmGround(x: number, z: number, floor: number): Ground {
  const patch = fbm(x * 0.13, z * 0.13, 3, 162);
  const deep = FARM_LEVEL - floor;
  const run = inDitch(x, z) && fieldInshore(x, z) < 0 ? smooth(0, 2, deep) : 0;
  const gravel = clamp01(run * (0.18 + patch * 0.7));
  const sand = clamp01(run * (0.4 + patch * 0.4)) * (1 - gravel);
  return {
    sand, gravel, rock: 0, mud: 1 - sand - gravel,
    litter: clamp01(0.08 + patch * 0.5 + smooth(3.4, 4.6, deep) * 0.12), algae: clamp01(0.3 + patch * 0.6),
  };
}
