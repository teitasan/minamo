import { floorOf, halfAt, headingAt, levelAt, LINE, MAIN, speedAt, type Course } from './course';
import { LAKE_LEVEL, lakeFloor, lakeInshore } from '../lake/shape';
import { smoothMin } from '../noise';
import { nearOutlet, OUTLET } from './outlet';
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
const FAR = 150;
/** 湖の周りに作る陸の幅 */
const SHORE = 45;
/** 湖から流れ出る川の、岸から作る陸の幅と、線からこの距離までの区画に形を及ぼす */
const LAND_OUTLET = 50;
const FAR_OUTLET = 150;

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
  /** 湖から流れ出る川に沿った位置と、その流れの速さ。遠い区画では null */
  readonly outlet: { readonly s: Float32Array; readonly n: Float32Array; readonly speed: Float32Array } | null;
}

const bounds = (values: Float64Array): readonly [number, number] => values.reduce(([a, b], v) => [Math.min(a, v), Math.max(b, v)] as [number, number], [Infinity, -Infinity] as [number, number]);
const [left, right] = bounds(LINE.x);
const [top, bottom] = bounds(LINE.z);
const X0 = Math.floor((left - FAR) / TILE), X1 = Math.ceil((right + FAR) / TILE);
const Z0 = Math.floor((top - FAR) / TILE), Z1 = Math.ceil((bottom + FAR) / TILE);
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

/** 湖から流れ出る川の形が及ぶ区画か。区画の真ん中で調べる */
const byOutlet = (x: number, z: number): boolean => {
  const at = nearOutlet(x, z);
  return at !== null && Math.hypot(at[1], at[2]) < FAR_OUTLET;
};

/** 湖から流れ出る川の岸から離れた長さ。水の中では負 */
const besideOutlet = ([s, n, past]: ReturnType<typeof OUTLET.near>): number => {
  const beside = Math.abs(n) - OUTLET.halfAt(s);
  return past > 0 ? Math.hypot(Math.max(0, beside), past) : beside;
};
/** 湖から流れ出る川の床と、岸の陸の高さ */
function outletFloor(x: number, z: number, at: ReturnType<typeof OUTLET.near>): number {
  const out = besideOutlet(at);
  const own = OUTLET.floorOf(...at);
  const reach = Math.min(9, (out - 2) * 0.6);
  if (reach <= 0 || out > 60) return own;
  // 折れた曲がりの内側の陸では、一番近い川の点が急に入れ替わる。段にならないよう、その近くだけ、岸から離れるほど広く均す
  const near = (k: number, r: number) => OUTLET.near(x + Math.cos(k) * r, z + Math.sin(k) * r);
  if ([0, 1, 2, 3, 4, 5].every((k) => Math.abs(near(k * 1.047, reach)[0] - at[0]) < reach * 2.5)) return own;
  let sum = 0;
  for (let k = 0; k < 32; k++) sum += OUTLET.floorOf(...near(k * 2.4, reach * Math.sqrt((k + 0.5) / 32)));
  return sum / 32;
}

function bake(tx: number, tz: number): Tile | null {
  const [x0, z0] = [tx * TILE, tz * TILE];
  const last = LINE.count - 1;
  const [middle, away] = nearest(x0 + TILE / 2, z0 + TILE / 2, 0, last, 16);
  const pooled = lakeInshore(x0 + TILE / 2, z0 + TILE / 2) > -SHORE - TILE;
  const joined = byOutlet(x0 + TILE / 2, z0 + TILE / 2);
  if (away > FAR && !pooled && !joined) return null;
  const size = SIDE * SIDE;
  const tile: Tile = {
    x: x0, z: z0,
    floor: new Float32Array(size), level: new Float32Array(size), s: new Float32Array(size), n: new Float32Array(size), speed: new Float32Array(size),
    outlet: joined ? { s: new Float32Array(size), n: new Float32Array(size), speed: new Float32Array(size) } : null,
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
      const inside = Math.abs(n) < halfAt(s);
      // 陸では、一番近い水の水面を使う
      let away = inside ? -Infinity : Math.abs(n) - halfAt(s);
      if (pooled) {
        const shore = lakeInshore(x, z);
        if (shore > -SHORE && -shore < away) [level, away] = [LAKE_LEVEL, -shore];
        floor = smoothMin(floor, lakeFloor(x, z), 2.2);
      }
      const branch = tile.outlet && nearOutlet(x, z);
      if (tile.outlet && branch) {
        const [os, on] = branch;
        const out = besideOutlet(branch);
        // 遠くまで及ぶと、隣の区画との境に段ができる
        floor = smoothMin(floor, outletFloor(x, z, branch) + 1.2 * Math.max(0, out - 60), 2.2);
        // 合流する所では、低い方の水面に合わせる
        if (out < away) level = OUTLET.levelAt(os, on);
        else if (out < 0) level = Math.min(level, OUTLET.levelAt(os, on));
        tile.outlet.s[k] = os;
        tile.outlet.n[k] = on;
        tile.outlet.speed[k] = out < 0 && !inside ? OUTLET.speedAt(os, on, level - floor) : 0;
      }
      tile.floor[k] = floor;
      tile.level[k] = level;
      tile.s[k] = s;
      tile.n[k] = n;
      tile.speed[k] = beyond > 0 || !inside ? 0 : speedAt(s, n, level - floor);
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
export const shown = ({ s, n, x, z, outlet }: Tile, k: number): boolean =>
  Math.abs(n[k]!) < halfAt(s[k]!) + (s[k]! < RAVINE_END[0] ? LAND_RAVINE : LAND) || lakeInshore(x + (k % SIDE) * CELL, z + Math.floor(k / SIDE) * CELL) > -SHORE
  || (outlet !== null && outlet.s[k]! < OUTLET.plan.length && Math.abs(outlet.n[k]!) < OUTLET.halfAt(outlet.s[k]!) + LAND_OUTLET);

/** 川に沿って並ぶ、描く所のある区画 */
export function riverTiles(): Tile[] {
  const found: Tile[] = [];
  for (let tz = Z0; tz < Z1; tz++) {
    for (let tx = X0; tx < X1; tx++) {
      const [x, z] = [(tx + 0.5) * TILE, (tz + 0.5) * TILE];
      if (nearest(x, z, 0, LINE.count - 1, 16)[1] > FAR && lakeInshore(x, z) < -SHORE - TILE && !byOutlet(x, z)) continue;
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

/** 湖から流れ出る川に沿った道のりと、線からの隔たり。遠ければ null */
export function outletSpotOf(x: number, z: number): readonly [s: number, n: number] | null {
  const tile = tileAt(x, z);
  return tile?.outlet ? [sample(tile, tile.outlet.s, x, z), sample(tile, tile.outlet.n, x, z)] : null;
}
/** 本流と、湖から流れ出る川の、近い方。流れの速さも返す。合流した先は本流とみなす */
export function riverAt(x: number, z: number): { readonly course: Course; readonly s: number; readonly n: number; readonly speed: number } | null {
  const tile = tileAt(x, z);
  if (!tile) return null;
  const [s, n] = [sample(tile, tile.s, x, z), sample(tile, tile.n, x, z)];
  if (tile.outlet) {
    const [os, on] = [sample(tile, tile.outlet.s, x, z), sample(tile, tile.outlet.n, x, z)];
    const away = Math.abs(n) - halfAt(s);
    // 線は本流の中で終わる。その先は、もう本流だけになる
    if (away > 0 && os < OUTLET.plan.length - 1 && Math.abs(on) - OUTLET.halfAt(os) < away) return { course: OUTLET, s: os, n: on, speed: sample(tile, tile.outlet.speed, x, z) };
  }
  return { course: MAIN, s, n, speed: sample(tile, tile.speed, x, z) };
}

/** 本流の流れの向き */
export const wayOf = (s: number): readonly [x: number, z: number] => {
  const way = headingAt(s);
  return [Math.sin(way), Math.cos(way)];
};
