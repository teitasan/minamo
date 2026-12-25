import { CONFIG } from '../../config';
import { alongPath, clamp01, fbm, noise, smooth } from '../noise';
import { cliffAt, inletAxis, inshore, OLD_CHANNEL, RIDGE, SPRINGS } from './shape';

const { waterLevel } = CONFIG.world;

/** 底の質。はじめの4つは、合わせて1になる割合。残りは、その上に積もるものの濃さ（0〜1） */
export interface Ground {
  sand: number;
  gravel: number;
  mud: number;
  rock: number;
  /** 沈んだ落ち葉 */
  litter: number;
  /** 日の当たる所に付く藻 */
  algae: number;
}

/**
 * 池の底の質。流れの当たる所には砂れきが残り、流れの緩む所に砂、よどむ深みと入り江に泥と落ち葉がたまる。
 * 水深、傾き、流れからの隔たりで決め、絵の都合では塗らない。
 */
export function pondGround(x: number, z: number, floor: number, slope: number): Ground {
  const d = inshore(x, z);
  const deep = waterLevel - floor;
  const patch = fbm(x * 0.14, z * 0.14, 3, 70);
  const fine = noise(x * 0.55, z * 0.55, 75);

  const rock = clamp01(cliffAt(x, z) * smooth(0.35, 1, slope + 0.25 * patch) + smooth(2.1, 3, slope) * 0.6);

  // 三角州：上は砂れき、斜面は砂
  const [s, t] = inletAxis(x, z);
  const far = Math.hypot(s, t);
  const fan = s > -14 ? smooth(1.15, 0.75, Math.abs(Math.atan2(t, Math.max(0.5, s + 5)))) : 0;
  const cone = fan * smooth(19, 14, far + patch * 4);
  const toe = fan * smooth(44, 26, far + patch * 6);
  // 岬と沈み島は、波と流れに洗われた砂れき
  const ridge = alongPath(RIDGE, x, z);
  const crest = smooth(8.5, 3, ridge.gap + patch * 3);
  // 川への出口の敷居
  const sill = smooth(33, 42, x) * smooth(15, 7, Math.abs(z)) * smooth(0, 3, d + 6);
  const wash = smooth(4.5, 1, d + patch * 2) * 0.55;
  let gravel = clamp01(cone * 1.3 + crest * 1.1 + sill * 0.9 + wash + smooth(1.1, 1.9, slope) * 0.3 + fine * 0.18);

  const old = alongPath(OLD_CHANNEL, x, z);
  let sand = clamp01(toe * 1.25 + smooth(6, 2, old.gap) * 0.75 + smooth(16, 7, deep) * smooth(-0.35, 0.35, patch) * 0.8);
  let spring = 0;
  for (const [sx, sz, r] of SPRINGS) spring = Math.max(spring, smooth(2.6, 1.3, Math.hypot(x - sx, z - sz) / r + patch * 0.4));
  sand = Math.max(sand, spring * 1.4);
  gravel *= 1 - spring;

  const [r, g] = [clamp01(rock), clamp01(gravel) * (1 - clamp01(rock))];
  const sandy = clamp01(sand) * (1 - r - g);
  const calm = 1 - spring;
  const litter = clamp01((smooth(9, 21, deep) * 0.55 + smooth(6, 13, deep) * smooth(14, 40, Math.hypot(x - 32, z + 40) < 30 ? 40 : 14) * 0.4 + patch * 0.75 + 0.05) * calm * (1 - r) * (1 - g * 0.7) * (1 - sandy * 0.55));
  const algae = clamp01((smooth(24, 6, deep) * 0.75 + fine * 0.35 + patch * 0.5) * calm);
  return { sand: sandy, gravel: g, mud: Math.max(0, 1 - r - g - sandy), rock: r, litter, algae };
}
