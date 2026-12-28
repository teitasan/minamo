import { alongPath, clamp01, fbm, noise, smooth } from '../noise';
import type { Ground } from '../pond/ground';
import { LEAD, MARSH_LEVEL, marshInshore } from './shape';

/** 沼の底の質。軟らかい泥に、枯れたヨシや落ち葉が積もる。水の動く筋にだけ、砂がのぞく */
export function marshGround(x: number, z: number, floor: number): Ground {
  const deep = MARSH_LEVEL - floor;
  const patch = fbm(x * 0.1, z * 0.1, 3, 160);
  const thread = smooth(9, 2, alongPath(LEAD, x, z).gap + patch * 4);
  const sand = clamp01(thread * 0.35 + smooth(0.25, 0.6, patch) * 0.2);
  return {
    sand, gravel: 0, rock: 0, mud: 1 - sand,
    litter: clamp01(0.42 + patch * 0.7 + smooth(12, 2, marshInshore(x, z)) * 0.3 - thread * 0.3),
    algae: clamp01(smooth(12, 3, deep) * 0.7 + noise(x * 0.4, z * 0.4, 161) * 0.35),
  };
}
