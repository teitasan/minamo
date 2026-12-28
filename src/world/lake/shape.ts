import { smooth } from '../noise';
import { DOOR, nearOutlet, OUTLET } from '../river/outlet';
import * as form from './form';

/** 湖を世界に置く。形（form.ts）の東西を入れ替え、流れ出しの口を、川の線の始まりに合わせる */
type Point = readonly [x: number, z: number];
const DOORSTEP = [148.7, -593] as const;
const [doorX, doorZ] = OUTLET.pointAt(0);
/** 世界の場所と、湖だけの座標を行き来する。入れ替えて動かすだけなので、どちら向きも同じ形の式になる */
export const toLake = (x: number, z: number): Point => [DOORSTEP[0] + doorX - x, z - doorZ + DOORSTEP[1]];
export const fromLake = (x: number, z: number): Point => [DOORSTEP[0] + doorX - x, z + doorZ - DOORSTEP[1]];
/** 湖の座標で書いた式を、世界の座標で使えるようにする */
const placed = <T>(at: (x: number, z: number) => T) => (x: number, z: number): T => at(...toLake(x, z));

export const { LAKE_LEVEL } = form;
export const lakeInshore = placed(form.lakeInshore);
export const lakeFloor = placed(form.lakeFloor);
export const marshAt = placed(form.marshAt);
export const cliffAt = placed(form.cliffAt);
export const drownedAt = placed(form.drownedAt);
export const mouthAt = placed(form.mouthAt);

const [minX, minZ] = fromLake(form.LAKE_BOX.maxX, form.LAKE_BOX.minZ);
const [maxX, maxZ] = fromLake(form.LAKE_BOX.minX, form.LAKE_BOX.maxZ);
/** この箱の外には、湖は及ばない */
export const LAKE_BOX = { minX, maxX, minZ, maxZ } as const;

const line = (points: readonly Point[]): readonly Point[] => points.map((p) => fromLake(...p));
export const VALLEY = line(form.VALLEY);
export const REEF = line(form.REEF);
export const INFLOWS = form.INFLOWS.map(({ x, z, dx, dz }) => ({ x: fromLake(x, z)[0], z: fromLake(x, z)[1], dx: -dx, dz }));
export const LAKE_SPRINGS = form.LAKE_SPRINGS.map(([x, z, r]) => [...fromLake(x, z), r] as const);
export const SHOAL = { ...form.SHOAL, x: fromLake(form.SHOAL.x, 0)[0], z: fromLake(0, form.SHOAL.z)[1] } as const;
export const DROWNED = { x: fromLake(form.DROWNED.x, 0)[0], z: fromLake(0, form.DROWNED.z)[1] } as const;
export const ISLETS = form.ISLETS.map(([x, z, wide, long]) => [...fromLake(x, z), wide, long] as const);
/** 水ぎわの上の点。川が流れ出る所は除く */
export const LAKE_SHORE: readonly Point[] = line(form.outline).filter(([x, z]) => {
  const [s, n] = nearOutlet(x, z) ?? [0, Infinity];
  return Math.abs(n) > OUTLET.halfAt(s) + 6;
});

/** その場所が湖か。岸の陸も少し含める。流れ出る川とは、水ぎわで分かれる */
export function inLake(x: number, z: number): boolean {
  const d = lakeInshore(x, z);
  if (d < -30) return false;
  const [s, n] = nearOutlet(x, z) ?? [0, Infinity];
  return Math.abs(n) > OUTLET.halfAt(s) + 14 || s < DOOR;
}

/** 湖の景色が及ぶ割合。流れ出る川へは、少しずつ移る */
export const lakeShare = (x: number, z: number): number => smooth(-34, -14, lakeInshore(x, z));
