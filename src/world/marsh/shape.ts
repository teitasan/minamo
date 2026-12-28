import { DITCH } from '../farm/shape';
import { alongPath, clamp01, fbm, mix, noise, smooth, smoothMax } from '../noise';
import { DRAIN } from '../river/branches';
import { MAIN } from '../river/course';
import { MARSH_SPAN } from '../river/plan';
import { rounded, shoreline } from '../shoreline';

/**
 * 沼。下流のすぐ脇の低地に、増水のたびに水と泥がたまった、浅い水。
 * 川とは、ヨシの生えた浅瀬で広くつながる。底は軟らかい泥で、深い所でも1.5mほど
 */
export const MARSH_LEVEL = MAIN.levelAt(4050);
export const MARSH_BOX = { minX: -110, maxX: 230, minZ: 430, maxZ: 810 } as const;
type Point = readonly [x: number, z: number];

/** 川の右岸の、線から n だけ離れた所 */
const bank = (s: number, n: number): Point => MAIN.pointAt(s, n);
const [first, last] = MARSH_SPAN;
/** 水ぎわの線。川の側では、川の水の中まで入れておく */
const SHORE: readonly Point[] = [
  bank(first, -52), bank(first + 70, -40), bank((first + last) / 2 + 10, -38), bank(last - 60, -40), bank(last, -52),
  [146, 758], [96, 772], [48, 752], [6, 764], [-34, 722], [-22, 680], [-62, 636], [-66, 584], [-30, 548], [-34, 512], [18, 494], [52, 506], [84, 482],
];
/** ヨシ原の中を通る、少し深い筋。川から、真ん中の深みを経て、排水路の口へ続く */
export const LEAD: readonly Point[] = [bank(4040, -44), [118, 612], [74, 640], [30, 622], [4, 580], DRAIN.pointAt(192)];
/** 沼の奥へ分かれる筋 */
export const ARM: readonly Point[] = [[74, 640], [66, 690], [92, 728]];
/** 一番深い所 */
export const HOLE = { x: 34, z: 628, wide: 34, long: 46 } as const;
/** ヨシの島。真ん中と、半径 */
export const TUSSOCKS = [[102, 668, 9, 13], [-14, 632, 8, 12], [66, 566, 11, 8], [24, 708, 12, 8], [112, 560, 7, 10], [-26, 690, 6, 9]] as const;

const gapAt = shoreline(rounded(SHORE), MARSH_BOX, 4);
/** 水ぎわから沼の内側への隔たり。陸では負 */
export const marshInshore = (x: number, z: number): number => gapAt(x, z) + noise(x * 0.07, z * 0.07, 140) * 4 + noise(x * 0.22, z * 0.22, 141) * 1.4;

/** 水ぎわの点。川へ開いた所は除く */
export const MARSH_SHORE: readonly Point[] = rounded(SHORE).filter(([x, z]) => {
  const [s, n] = MAIN.near(x, z);
  return Math.abs(n) > MAIN.halfAt(s) + 8;
});

/** 沼の底と、まわりの陸の高さ */
export function marshFloor(x: number, z: number): number {
  const d = marshInshore(x, z);
  if (d <= 0) {
    // 湿った低い岸が続いてから、土手になる
    const out = -d;
    return MARSH_LEVEL + 0.4 * (1 - Math.exp(-out / 2)) + 0.07 * out + 1.05 * Math.max(0, out - 13 - 6 * noise(x * 0.04, z * 0.04, 142)) + noise(x * 0.2, z * 0.2, 143) * Math.min(0.4, out * 0.1);
  }
  const lead = Math.min(alongPath(LEAD, x, z).gap, alongPath(ARM, x, z).gap + 2);
  const q = Math.hypot((x - HOLE.x) / HOLE.wide, (z - HOLE.z) / HOLE.long);
  // 泥のたまった浅い底に、窪みと盛り上がりが不ぞろいに並ぶ
  const mud = 4.2 + 2.3 * fbm(x * 0.028, z * 0.028, 3, 144);
  let depth = mix(mud, 14 + 1.5 * fbm(x * 0.05, z * 0.05, 2, 145), smooth(1.15, 0.35, q));
  depth = Math.max(depth, 7.6 * smooth(11, 3.5, lead + 2 * noise(x * 0.09, z * 0.09, 146)));
  let floor = MARSH_LEVEL - depth * clamp01(d / 11) ** 0.7;
  for (const [ix, iz, wide, long] of TUSSOCKS) {
    const g = ((x - ix) / wide) ** 2 + ((z - iz) / long) ** 2;
    if (g < 5) floor = smoothMax(floor, MARSH_LEVEL + 0.7 - 2.4 * g + noise(x * 0.35, z * 0.35, 147) * 0.4, 1.4);
  }
  return floor;
}

/** 川の岸と、排水路の口に近い所。ほかでは、線からの隔たりを測るまでもない */
const byRiver = (x: number): boolean => x > 100;
const byDrain = (x: number, z: number): boolean => x < 30 && z < 570;
/** その場所が沼か。岸の陸も少し含める。川とは、川の水ぎわで分かれる */
export function inMarsh(x: number, z: number): boolean {
  if (x < MARSH_BOX.minX || x > MARSH_BOX.maxX || z < MARSH_BOX.minZ || z > MARSH_BOX.maxZ || marshInshore(x, z) < -16) return false;
  if (byRiver(x)) {
    const [s, n] = MAIN.near(x, z);
    if (n > -MAIN.halfAt(s) + 3) return false;
  }
  if (!byDrain(x, z)) return true;
  const [ds, dn] = DRAIN.near(x, z);
  return ds >= DITCH.to || Math.abs(dn) > DRAIN.halfAt(ds) + 5;
}
/** 沼の景色が及ぶ割合。川へは、少しずつ移る */
export function marshShare(x: number, z: number): number {
  if (x < MARSH_BOX.minX || x > MARSH_BOX.maxX || z < MARSH_BOX.minZ || z > MARSH_BOX.maxZ) return 0;
  const d = marshInshore(x, z);
  if (d < -26) return 0;
  if (!byRiver(x)) return smooth(-26, -8, d);
  const [s, n] = MAIN.near(x, z);
  return smooth(-26, -8, d) * smooth(-MAIN.halfAt(s) + 20, -MAIN.halfAt(s) - 8, n);
}
