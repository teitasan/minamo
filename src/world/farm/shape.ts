import { clamp01, fbm, mix, noise, smooth } from '../noise';
import { BRANCHES, CANAL, DRAIN } from '../river/branches';
import { gapTo, type Box } from '../shoreline';

/**
 * 池の水を引く田んぼ。山あいの、形の揃わない四枚。まわりを、人が盛った畦が囲む。
 * 畦の内側に沿って、魚の通れる深い溝（江）を掘ってあり、その内側に稲が並ぶ。
 * 用水路と田、田と田は、畦を切った細い水口でつながる
 */
export const FARM_LEVEL = CANAL.levelAt(CANAL.plan.length);
type Point = readonly [x: number, z: number];
/** 田の四隅。間に用水路を挟む */
export const FIELDS: readonly (readonly Point[])[] = [
  [[16, 176], [23, 208], [14, 241], [-46, 243], [-52, 160], [-34, 150], [-8, 156]],
  [[10, 274], [24, 304], [26, 338], [10, 366], [-20, 373], [-40, 362], [-36, 274]],
  [[-68, 152], [-62, 243], [-118, 242], [-138, 214], [-136, 178], [-112, 150]],
  [[-52, 274], [-56, 360], [-78, 378], [-104, 372], [-128, 346], [-124, 300], [-110, 273]],
];
/** 水口。両端と、幅の半分と、深さ。用水路から四枚へ、田から隣の田へ */
export const SLUICES: readonly (readonly [from: Point, to: Point, half: number, depth: number])[] = [
  [[-8, 258], [-9, 234], 3.4, 3.6], [[-24, 256], [-23, 283], 3.6, 3.6], [[-84, 256], [-86, 234], 3.4, 3.6], [[-94, 256], [-96, 283], 3.4, 3.6],
  [[-44, 186], [-74, 190], 3.4, 3.2], [[-32, 330], [-62, 326], 3.4, 3.2],
];
export const FARM_BOX: Box = { minX: -178, maxX: 66, minZ: 98, maxZ: 420 };

/** 水ぎわから、一番近い田の内側への隔たり。陸では負 */
export function fieldInshore(x: number, z: number): number {
  let near = -Infinity;
  for (const field of FIELDS) near = Math.max(near, gapTo(field, x, z));
  return near + 1.8 * noise(x * 0.035, z * 0.035, 149) + 0.7 * noise(x * 0.13, z * 0.13, 150);
}
export const sluiceGap = (x: number, z: number, [[ax, az], [bx, bz]]: (typeof SLUICES)[number]): number => {
  const [dx, dz] = [bx - ax, bz - az];
  const f = clamp01(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
  return Math.hypot(x - ax - dx * f, z - az - dz * f);
};

/** 田の底と、畦と、まわりの土手の高さ */
export function farmFloor(x: number, z: number): number {
  const d = fieldInshore(x, z);
  let floor: number;
  if (d > 0) {
    // 畦の足元の溝と、稲の植わる平らな田面。溝の土を上げた所が、境で少し高い
    const ditch = 4.7 * clamp01(d / 2.2);
    const bed = 2.5 + 0.35 * fbm(x * 0.09, z * 0.09, 2, 151);
    floor = FARM_LEVEL - mix(ditch, bed, smooth(8, 11.5, d + noise(x * 0.1, z * 0.1, 152)));
  } else {
    const out = -d;
    floor = FARM_LEVEL + Math.min(2.9, out * 1.5) + 0.25 * noise(x * 0.25, z * 0.25, 153) * clamp01(out / 3) + 1.05 * Math.max(0, out - 12 + 3 * noise(x * 0.05, z * 0.05, 154));
  }
  for (const sluice of SLUICES) {
    const gap = sluiceGap(x, z, sluice);
    if (gap < 9) floor = Math.min(floor, FARM_LEVEL - sluice[3] + 2.3 * Math.max(0, gap - sluice[2] + 1.5));
  }
  return floor;
}
/** 田の水の中か、水口の中か。陸では、そこまでの隔たりを負で返す */
export function farmInshore(x: number, z: number): number {
  let near = fieldInshore(x, z);
  if (near < 0) for (const sluice of SLUICES) near = Math.max(near, sluice[2] - sluiceGap(x, z, sluice));
  return near;
}

/** 田の側に数える、用水路の始まりと、排水路の終わり */
export const DITCH = { from: 34, to: 178 } as const;
const FARM_WATERS = BRANCHES.filter(({ course }) => course === CANAL || course === DRAIN);
/** 用水路や排水路の中にいるか。両岸も少し含める */
export function inDitch(x: number, z: number): boolean {
  return FARM_WATERS.some(({ course, near }) => {
    const at = near(x, z);
    return at !== null && at[2] === 0 && Math.abs(at[1]) < course.halfAt(at[0]) + 9 && (course === CANAL ? at[0] > DITCH.from : at[0] < DITCH.to);
  });
}
/** 用水路、田んぼ、排水路の一帯か */
export const inFarm = (x: number, z: number): boolean => inDitch(x, z) || (x > FARM_BOX.minX && x < FARM_BOX.maxX && z > FARM_BOX.minZ && z < FARM_BOX.maxZ && farmInshore(x, z) > -14);
/** 稲の植わる所か。溝と水口の前は空ける */
export const planted = (x: number, z: number): boolean => fieldInshore(x, z) > 11.5 && SLUICES.every((sluice) => sluiceGap(x, z, sluice) > 10);
/** 田の景色が及ぶ割合 */
export function farmShare(x: number, z: number): number {
  if (x < FARM_BOX.minX - 10 || x > 130 || z < FARM_BOX.minZ || z > 600) return 0;
  let near = x < FARM_BOX.maxX && z < FARM_BOX.maxZ ? farmInshore(x, z) : -99;
  for (const { course, near: find } of FARM_WATERS) {
    const at = find(x, z);
    if (!at || at[2] > 0) continue;
    const ends = course === CANAL ? smooth(14, 44, at[0]) : smooth(196, 168, at[0]);
    near = Math.max(near, course.halfAt(at[0]) - Math.abs(at[1]) - 40 * (1 - ends));
  }
  return smooth(-22, -6, near);
}
