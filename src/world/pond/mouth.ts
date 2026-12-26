import { CONFIG } from '../../config';
import { alongPath, clamp01, fbm, mix, noise, smooth, smoothMax } from '../noise';
import type { Ground } from './ground';

/**
 * ワンドの口。池は、上流側から伸びた砂州に抱かれ、下流側で川へ広く開いている。
 * 川と池の境目は岸ではなく、水の中の浅い砂の帯と、ヨシの小島。その脇を、池の水が抜けて掘った筋が一本通る。
 */

const { waterLevel } = CONFIG.world;
/** この箱の外には、口の地形は及ばない */
export const MOUTH_BOX = { minX: 26, maxX: 120, minZ: -80, maxZ: 90 } as const;
/** 池の水が川へ抜ける筋。大きな魚もここを通れる */
export const THREAD = [[38, -1], [52, 5], [68, 17], [84, 31], [99, 41], [114, 50]] as const;
/** 砂州の先から、水の中へ続く砂の帯 */
const BAR = [[92, -14], [96, 2], [98, 16], [97, 27]] as const;
/** 砂の帯の上の、ヨシの生えた小島。真ん中と、半径 */
export const ISLET = { x: 97.5, z: 13, wide: 4.4, long: 8.5 } as const;

/** 上流側の岸。真ん中が下流へ尖って伸び、砂州の先になる */
const northAt = (x: number) => mix(-46, -36, smooth(46, 78, x)) + 28 * Math.exp(-(((x - 94) / (x < 94 ? 15 : 10)) ** 2));
/** 下流側の岸。川へ向かって開いていく */
const southAt = (x: number) => mix(43, 64, smooth(46, 112, x));

/** 口の岸から、水の側への隔たり。陸では負 */
export function mouthInshore(x: number, z: number): number {
  const wobble = noise(x * 0.11, z * 0.11, 90) * 2.6 + noise(x * 0.34, z * 0.34, 91) * 0.9;
  return Math.min(z - northAt(x), southAt(x) - z) + wobble;
}

/** 口の水底と、砂州の高さ */
export function mouthFloor(x: number, z: number): number {
  const d = mouthInshore(x, z);
  // 池の側と川の側の端では持ち上げて、元の地形に譲る
  const yields = 30 * smooth(43, 27, x) + 22 * smooth(116.5, 120, x);
  if (d <= 0) {
    // 砂州は低くなだらかで、奥へ入ると土手になる
    const out = -d;
    return waterLevel + 0.13 * out + 1.5 * Math.max(0, out - 15) + noise(x * 0.25, z * 0.25, 92) * Math.min(0.5, out * 0.1) + yields;
  }
  const thread = alongPath(THREAD, x, z);
  const bar = alongPath(BAR, x, z);
  let depth = 8.6 * smooth(0, 17, d);
  // 川へ向かって、なだらかに深くなる。縁は流れに削られて出入りする
  const brink = x + noise(z * 0.09, 4.2, 96) * 6 + noise(z * 0.27, 8.1, 97) * 2.2;
  depth += mix(8.5, 4.5, smooth(26, 50, z)) * smooth(96, 114, brink) * smooth(0, 14, d);
  depth = mix(depth, Math.min(depth, 3.4), Math.exp(-((bar.gap / 7.5) ** 2)));
  depth += 4.6 * Math.exp(-((thread.gap / 8) ** 2)) * smooth(0, 9, d) * smooth(117, 103, x);
  let floor = waterLevel - depth + fbm(x * 0.15, z * 0.15, 3, 93) * 0.8 * clamp01(d / 5);
  const q = ((x - ISLET.x) / ISLET.wide) ** 2 + ((z - ISLET.z) / ISLET.long) ** 2;
  floor = smoothMax(floor, waterLevel + 1.1 - 2.2 * q + noise(x * 0.4, z * 0.4, 94) * 0.35, 1.2);
  return floor + yields;
}

/** 口の底の質が及ぶ割合 */
export const mouthShare = (x: number, z: number): number =>
  x < MOUTH_BOX.minX || x > MOUTH_BOX.maxX ? 0 : smooth(38, 54, x) * smooth(117, 106, x) * smooth(-24, -12, mouthInshore(x, z));

/** 口の底の質。流れの抜ける筋に細かなれき、砂州と砂の帯に砂、砂州の陰に泥と落ち葉 */
export function mouthGround(x: number, z: number, floor: number): Ground {
  const d = mouthInshore(x, z);
  const patch = fbm(x * 0.14, z * 0.14, 3, 95);
  const thread = smooth(11, 3, alongPath(THREAD, x, z).gap + patch * 4);
  const bar = smooth(12, 4, alongPath(BAR, x, z).gap + patch * 4);
  // 岸ぎわの浅瀬から、奥の土手の手前までが砂
  const beach = smooth(7, 1, d + patch * 3) * smooth(-20, -7, d + patch * 5);
  const gravel = clamp01(thread * 0.55 + smooth(100, 112, x) * 0.35 + patch * 0.45) * 0.85;
  const lee = smooth(92, 72, x) * smooth(16, -6, z);
  const mud = (1 - gravel) * clamp01((d > 0 ? 0.25 + lee * 0.6 : smooth(-7, -18, d + patch * 5)) - patch * 0.4) * (1 - bar) * (1 - beach * 0.8);
  return {
    sand: 1 - gravel - mud, gravel, mud, rock: 0,
    litter: clamp01((0.22 + lee * 0.35 + patch * 0.6) * (1 - bar * 0.8) * (1 - thread * 0.7)),
    algae: clamp01(smooth(22, 5, waterLevel - floor) * 0.6 + patch * 0.4),
  };
}

/** 砂州の、草の少ない所。先と水ぎわほど、増水に洗われる */
export const mouthBare = (x: number, z: number): number => mouthShare(x, z) * smooth(-13, -4, mouthInshore(x, z));
