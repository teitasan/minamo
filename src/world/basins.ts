import { bySea, SEA_BOX, SEA_LEVEL, seaFloor, seaInshore } from './estuary/sea';
import { FARM_BOX, FARM_LEVEL, farmFloor, farmInshore } from './farm/shape';
import { LAKE_BOX, LAKE_LEVEL, lakeFloor, lakeInshore } from './lake/shape';
import { MARSH_BOX, MARSH_LEVEL, marshFloor, marshInshore } from './marsh/shape';
import type { Box } from './shoreline';

/** 川の線では表せない、たまった水。湖、沼、田んぼ、海 */
export interface Basin {
  readonly level: number;
  readonly box: Box;
  /** 周りに作る陸の幅 */
  readonly land: number;
  /** 水ぎわから内側への隔たり。陸では負 */
  inshore(x: number, z: number): number;
  floor(x: number, z: number): number;
  /** 形を作る範囲か。なければ、箱と陸の幅で決める */
  covers?(x: number, z: number, margin: number): boolean;
}
export const BASINS: readonly Basin[] = [
  { level: LAKE_LEVEL, box: LAKE_BOX, land: 45, inshore: lakeInshore, floor: lakeFloor },
  { level: MARSH_LEVEL, box: MARSH_BOX, land: 42, inshore: marshInshore, floor: marshFloor },
  { level: FARM_LEVEL, box: FARM_BOX, land: 42, inshore: farmInshore, floor: farmFloor },
  { level: SEA_LEVEL, box: SEA_BOX, land: 1e4, inshore: seaInshore, floor: seaFloor, covers: bySea },
];

/** 形を及ぼす範囲か。margin は、区画の大きさの分のゆとり */
export function reaches({ box, land, inshore, covers }: Basin, x: number, z: number, margin = 0): boolean {
  if (covers) return covers(x, z, margin);
  const wide = land + margin;
  return x > box.minX - wide && x < box.maxX + wide && z > box.minZ - wide && z < box.maxZ + wide && inshore(x, z) > -wide;
}
