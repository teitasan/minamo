import { clamp01, fbm, noise, smooth } from '../noise';
import type { Ground } from '../pond/ground';
import { seaShare } from './sea';

/** 河口と浜の底の質。流れの筋と砂州は砂、岸に近い干潟は、細かな泥がまじる。deep は水の深さ、shore は岸からの隔たり */
export function tideGround(x: number, z: number, deep: number, shore: number): Ground {
  const patch = fbm(x * 0.07, z * 0.07, 3, 163);
  const beach = seaShare(x, z);
  const mud = clamp01(smooth(8, 2, deep) * (0.45 + patch * 0.9) + smooth(26, 6, shore) * 0.25) * (1 - beach) * (deep > -0.4 ? 1 : 0.6);
  const gravel = clamp01(smooth(0.2, 0.7, patch) * 0.22 + noise(x * 0.5, z * 0.5, 164) * 0.1);
  return {
    gravel: gravel * (1 - mud), mud, rock: 0, sand: (1 - gravel) * (1 - mud),
    litter: clamp01((0.06 + patch * 0.4) * (1 - beach * 0.8)), algae: clamp01(smooth(7, 2, deep) * 0.4 + patch * 0.3) * (1 - beach),
  };
}
