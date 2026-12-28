import { CONFIG } from '../../config';
import { fallAt, FALLS, floorOf, halfAt, headingAt, levelAt, LINE, MAIN, speedAt, type Course } from './course';
import { BASINS, reaches } from '../basins';
import { smoothMin } from '../noise';
import { beside, BRANCHES, type Branch } from './branches';
import { LENGTH, RAVINE_END } from './plan';

/**
 * 川の形を、世界の座標の網目に焼いて持つ。描く網目と同じ間隔なので、見た目と当たり判定がずれない。
 * 川は長いので正方形の区画に分け、使う所だけを、初めて使うときに作る
 */
export const CELL = 1.25;
/** 区画の一辺と、その中の網目の点の数 */
export const TILE = 40;
export const SIDE = TILE / CELL + 1;

/** 岸から、この距離までの陸を作る */
const LAND = 58;
const LAND_RAVINE = 40;
/** 川の線から、この距離までの区画を持つ。曲がりの内側の砂州と、その奥の土手まで入る */
const FAR = 180;
export interface Tile {
  /** 隅の、世界での位置 */
  readonly x: number;
  readonly z: number;
  /** 床と水面の高さ。どちらも世界の高さ */
  readonly floor: Float32Array;
  readonly level: Float32Array;
  /** 川に沿った道のりと、線からの隔たり */
  readonly s: Float32Array;
  readonly n: Float32Array;
  /** 水面の流れの速さ */
  readonly speed: Float32Array;
  /** 形の及ぶ、本流のほかの流れに沿った位置と、その流れの速さ */
  readonly branches: readonly { readonly branch: Branch; readonly s: Float32Array; readonly n: Float32Array; readonly speed: Float32Array }[];
}

const least = (values: Float64Array): number => values.reduce((a, b) => Math.min(a, b), Infinity);
const most = (values: Float64Array): number => values.reduce((a, b) => Math.max(a, b), -Infinity);
/** 本流と、ほかの流れと、たまった水を囲む範囲 */
const spans = [
  { minX: least(LINE.x) - FAR, maxX: most(LINE.x) + FAR, minZ: least(LINE.z) - FAR, maxZ: most(LINE.z) + FAR },
  ...BRANCHES.map(({ course: { LINE: { x, z } }, far }) => ({ minX: least(x) - far, maxX: most(x) + far, minZ: least(z) - far, maxZ: most(z) + far })),
  ...BASINS.map(({ box }) => box),
];
const X0 = Math.floor(Math.min(...spans.map((b) => b.minX)) / TILE), X1 = Math.ceil(Math.max(...spans.map((b) => b.maxX)) / TILE);
const Z0 = Math.floor(Math.min(...spans.map((b) => b.minZ)) / TILE), Z1 = Math.ceil(Math.max(...spans.map((b) => b.maxZ)) / TILE);
const COLUMNS = X1 - X0;
/** 川のある範囲を囲む箱 */
export const EXTENT = { minX: X0 * TILE, maxX: X1 * TILE, minZ: Z0 * TILE, maxZ: Z1 * TILE } as const;

const tiles: (Tile | null | undefined)[] = new Array(COLUMNS * (Z1 - Z0));

/** 一番近い線の点を、刻み stride で探す */
function nearest(x: number, z: number, from: number, to: number, stride: number): readonly [i: number, gap: number] {
  let [best, gap] = [from, Infinity];
  for (let i = from; i <= to; i += stride) {
    const d = (LINE.x[i]! - x) ** 2 + (LINE.z[i]! - z) ** 2;
    if (d < gap) [best, gap] = [i, d];
  }
  return [best, Math.sqrt(gap)];
}

/** 流れの形が及ぶ区画か。区画の真ん中で調べる */
const joins = ({ near, far }: Branch, x: number, z: number): boolean => {
  const at = near(x, z);
  return at !== null && Math.hypot(at[1], at[2]) < far;
};

/** 流れの床と、岸の陸の高さ */
function branchFloor({ course, land }: Branch, x: number, z: number, at: ReturnType<Course['near']>): number {
  const out = beside(course, at);
  const own = course.floorOf(...at);
  const reach = Math.min(9, (out - 2) * 0.6);
  if (reach <= 0 || out > land + 10) return own;
  // 折れた曲がりの内側の陸では、一番近い川の点が急に入れ替わる。段にならないよう、その近くだけ、岸から離れるほど広く均す
  const near = (k: number, r: number) => course.near(x + Math.cos(k) * r, z + Math.sin(k) * r);
  if ([0, 1, 2, 3, 4, 5].every((k) => Math.abs(near(k * 1.047, reach)[0] - at[0]) < reach * 2.5)) return own;
  let sum = 0;
  for (let k = 0; k < 32; k++) sum += course.floorOf(...near(k * 2.4, reach * Math.sqrt((k + 0.5) / 32)));
  return sum / 32;
}

function bake(tx: number, tz: number): Tile | null {
  const [x0, z0] = [tx * TILE, tz * TILE];
  const last = LINE.count - 1;
  const [middle, away] = nearest(x0 + TILE / 2, z0 + TILE / 2, 0, last, 16);
  const basins = BASINS.filter((basin) => reaches(basin, x0 + TILE / 2, z0 + TILE / 2, TILE));
  const joined = BRANCHES.filter((branch) => joins(branch, x0 + TILE / 2, z0 + TILE / 2));
  if (away > FAR && basins.length === 0 && joined.length === 0) return null;
  const size = SIDE * SIDE;
  const tile: Tile = {
    x: x0, z: z0,
    floor: new Float32Array(size), level: new Float32Array(size), s: new Float32Array(size), n: new Float32Array(size), speed: new Float32Array(size),
    branches: joined.map((branch) => ({ branch, s: new Float32Array(size), n: new Float32Array(size), speed: new Float32Array(size) })),
  };
  const [from, to] = [Math.max(0, middle - 200), Math.min(last, middle + 200)];
  let k = 0;
  for (let j = 0; j < SIDE; j++) {
    for (let i = 0; i < SIDE; i++, k++) {
      const [x, z] = [x0 + i * CELL, z0 + j * CELL];
      const at = nearest(x, z, from, to, 8)[0];
      let s = nearest(x, z, Math.max(0, at - 8), Math.min(last, at + 8), 1)[0] * LINE.step;
      const spot = Math.round(s / LINE.step);
      const way = LINE.way[spot]!;
      const [dx, dz] = [x - LINE.x[spot]!, z - LINE.z[spot]!];
      const ahead = dx * Math.sin(way) + dz * Math.cos(way);
      const n = dx * Math.cos(way) - dz * Math.sin(way);
      s += ahead;
      const beyond = Math.max(0, -s, s - LENGTH);
      s = Math.min(LENGTH, Math.max(0, s));
      let level = levelAt(s, n);
      let floor = floorOf(s, n, beyond);
      const inside = Math.abs(n) < halfAt(s) && beyond === 0;
      // 陸では、一番近い水の水面を使う
      let away = inside ? -Infinity : Math.hypot(Math.max(0, Math.abs(n) - halfAt(s)), beyond);
      for (const basin of basins) {
        const shore = basin.inshore(x, z);
        if (shore > -basin.land && -shore < away) [level, away] = [basin.level, -shore];
        floor = smoothMin(floor, basin.floor(x, z), 2.2);
      }
      for (const { branch, s: ss, n: ns, speed } of tile.branches) {
        const at = branch.near(x, z);
        ss[k] = 0;
        ns[k] = 1e4;
        if (!at) continue;
        const { course, land } = branch;
        const [bs, bn] = at;
        const out = beside(course, at);
        // 遠くまで及ぶと、隣の区画との境に段ができる
        floor = smoothMin(floor, branchFloor(branch, x, z, at) + 1.2 * Math.max(0, out - land - 10), course.plan.small ? 0.8 : 2.2);
        // 合流する所では、低い方の水面に合わせる
        if (out < away) [level, away] = [course.levelAt(bs, bn), out];
        else if (out < 0) level = Math.min(level, course.levelAt(bs, bn));
        ss[k] = bs;
        ns[k] = bn;
        speed[k] = out < 0 && !inside ? course.speedAt(bs, bn, level - floor) : 0;
      }
      tile.floor[k] = floor;
      tile.level[k] = level;
      tile.s[k] = s;
      tile.n[k] = n;
      tile.speed[k] = !inside ? 0 : speedAt(s, n, level - floor);
    }
  }
  return tile;
}

/** その場所を含む区画。川から遠ければ null */
export function tileAt(x: number, z: number): Tile | null {
  const [tx, tz] = [Math.floor(x / TILE), Math.floor(z / TILE)];
  if (tx < X0 || tx >= X1 || tz < Z0 || tz >= Z1) return null;
  const at = (tz - Z0) * COLUMNS + tx - X0;
  return (tiles[at] ??= tiles[at] === null ? null : bake(tx, tz));
}

/** 網目の値を、間もなめらかに読む */
export function sample({ x: x0, z: z0 }: Tile, values: Float32Array, x: number, z: number): number {
  const [u, v] = [(x - x0) / CELL, (z - z0) / CELL];
  const i = Math.min(SIDE - 2, Math.floor(u));
  const j = Math.min(SIDE - 2, Math.floor(v));
  const at = j * SIDE + i;
  const [fu, fv] = [u - i, v - j];
  const near = values[at]! + (values[at + 1]! - values[at]!) * fu;
  return near + (values[at + SIDE]! + (values[at + SIDE + 1]! - values[at + SIDE]!) * fu - near) * fv;
}

/** 描く所か。岸から離れすぎた陸と、川の端より先は描かない */
export const shown = ({ s, n, x, z, branches }: Tile, k: number): boolean => {
  if (Math.abs(n[k]!) < halfAt(s[k]!) + (s[k]! < RAVINE_END[0] ? LAND_RAVINE : LAND)) return true;
  if (branches.some(({ branch: { course, land }, s, n }) => s[k]! < course.plan.length && Math.abs(n[k]!) < course.halfAt(s[k]!) + land)) return true;
  const [px, pz] = [x + (k % SIDE) * CELL, z + Math.floor(k / SIDE) * CELL];
  // 海は、作った区画をすべて描き、その先の粗い水面（water.ts）と隙間なくつなぐ
  return BASINS.some((basin) => reaches(basin, px, pz, basin.covers ? TILE * 2 : 0));
};

/** 川に沿って並ぶ、描く所のある区画 */
export function riverTiles(): Tile[] {
  const found: Tile[] = [];
  for (let tz = Z0; tz < Z1; tz++) {
    for (let tx = X0; tx < X1; tx++) {
      const [x, z] = [(tx + 0.5) * TILE, (tz + 0.5) * TILE];
      if (nearest(x, z, 0, LINE.count - 1, 16)[1] > FAR && !BASINS.some((basin) => reaches(basin, x, z, TILE)) && !BRANCHES.some((branch) => joins(branch, x, z))) continue;
      const tile = tileAt(x, z);
      if (tile?.s.some((_, k) => shown(tile, k))) found.push(tile);
    }
  }
  return found;
}

/** 世界の場所の、本流に沿った道のりと、線からの隔たり。川から遠ければ null */
export function spotOf(x: number, z: number): readonly [s: number, n: number] | null {
  const tile = tileAt(x, z);
  return tile && [sample(tile, tile.s, x, z), sample(tile, tile.n, x, z)];
}

/** 川の果ての大滝 */
export const GREAT_FALL = FALLS[0]!;
/** 大滝の泡立つ水の、つかみにくさ（0〜1）。中ほどの滝は低く、落ちる水の中を泳いで登れる */
export function frothAt(x: number, z: number): number {
  const spot = spotOf(x, z);
  return spot && spot[0] < GREAT_FALL.to + 20 ? CONFIG.river.froth * fallAt(...spot) : 0;
}
/** 大滝の上の、源流の淵にいるか */
export function aboveGreatFall(x: number, z: number): boolean {
  const spot = spotOf(x, z);
  return spot !== null && spot[0] < GREAT_FALL.from - 2 && Math.abs(spot[1]) < halfAt(spot[0]);
}

/** 本流のほかの流れに沿った道のりと、線からの隔たり。遠ければ null */
export function branchSpotOf(course: Course, x: number, z: number): readonly [s: number, n: number] | null {
  const at = BRANCHES.find((branch) => branch.course === course)!.near(x, z);
  return at && [at[0], at[1]];
}
/** 本流と、ほかの流れの、一番近いもの。流れの速さも返す。合流した先は本流とみなす */
export function riverAt(x: number, z: number): { readonly course: Course; readonly s: number; readonly n: number; readonly speed: number } | null {
  const tile = tileAt(x, z);
  if (!tile) return null;
  const [s, n] = [sample(tile, tile.s, x, z), sample(tile, tile.n, x, z)];
  let away = Math.abs(n) - halfAt(s);
  let found = { course: MAIN, s, n, speed: sample(tile, tile.speed, x, z) };
  if (away <= 0) return found;
  for (const { branch: { course, near }, speed } of tile.branches) {
    const at = near(x, z);
    // 線は、ほかの水の中で始まり、終わる。その先は、もうこの流れではない
    if (!at || at[2] > 0 || Math.abs(at[1]) - course.halfAt(at[0]) >= away) continue;
    away = Math.abs(at[1]) - course.halfAt(at[0]);
    found = { course, s: at[0], n: at[1], speed: sample(tile, speed, x, z) };
  }
  return found;
}

/** 本流の流れの向き */
export const wayOf = (s: number): readonly [x: number, z: number] => {
  const way = headingAt(s);
  return [Math.sin(way), Math.cos(way)];
};
