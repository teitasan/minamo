import { CONFIG } from '../config';
import { smoothMin } from './noise';
import { MOUTH_BOX, mouthFloor } from './pond/mouth';
import { pondFloor } from './pond/shape';
import { heldBySand } from './estuary/sea';
import { sample, tileAt } from './river/map';

const { width, depth, waterLevel, landHeight } = CONFIG.world;

/** 池と、その周りの陸。川は、ここには入ってこない */
export const nearPond = (x: number, z: number): boolean => x < 84 && Math.abs(z) < 100;

/** 池の四方の岸と、河口の砂州より外へ出さない。川の岸は、登りきれない高さになっている */
export function confine(position: { x: number; z: number }): void {
  heldBySand(position);
  if (!nearPond(position.x, position.z) || position.x > width / 2) return;
  position.x = Math.max(position.x, -width / 2 + 1.5);
  position.z = Math.min(depth / 2 - 1.5, Math.max(1.5 - depth / 2, position.z));
}

// ---- 池 ----

/** 池の地形を始めに計算しておく網目。描く網目と同じ間隔なので、見た目と当たり判定がずれない */
export const POND_CELL = 0.625;
const HALF = 62.5;

/** 網目に置いた高さ。間はなめらかにつなぐ。外側は縁の高さのまま */
class Relief {
  readonly heights: Float32Array;
  readonly columns: number;
  private readonly rows: number;

  constructor(private readonly minX: number, private readonly minZ: number, width: number, depth: number, height: (x: number, z: number) => number) {
    this.columns = Math.round(width / POND_CELL) + 1;
    this.rows = Math.round(depth / POND_CELL) + 1;
    this.heights = new Float32Array(this.columns * this.rows);
    for (let j = 0; j < this.rows; j++) {
      for (let i = 0; i < this.columns; i++) this.heights[j * this.columns + i] = height(minX + i * POND_CELL, minZ + j * POND_CELL);
    }
  }

  at(x: number, z: number): number {
    const { heights: h, columns, rows } = this;
    const u = Math.min(columns - 1.001, Math.max(0, (x - this.minX) / POND_CELL));
    const v = Math.min(rows - 1.001, Math.max(0, (z - this.minZ) / POND_CELL));
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [fu, fv] = [u - i, v - j];
    const at = j * columns + i;
    const near = h[at]! + (h[at + 1]! - h[at]!) * fu;
    return near + (h[at + columns]! + (h[at + columns + 1]! - h[at + columns]!) * fu - near) * fv;
  }
}

/** これより急な所は、崩れ落ちたことにして均す。当たり判定は、これより急な斜面がないものとして速く済ませている */
const STEEPEST = 2.9;

const pond = new Relief(-HALF, -HALF, HALF * 2, HALF * 2, (x, z) => Math.min(landHeight, pondFloor(x, z)));
settle(pond.heights, pond.columns);

/** 急すぎる所を、低い方に合わせて削る */
function settle(h: Float32Array, columns: number): void {
  const [side, corner] = [STEEPEST * POND_CELL, STEEPEST * POND_CELL * Math.SQRT2];
  for (let pass = 0; pass < 2; pass++) {
    for (const way of [1, -1]) {
      for (let n = 0; n < h.length; n++) {
        const at = way > 0 ? n : h.length - 1 - n;
        const i = at % columns;
        const [back, line] = [i > 0 && i < columns - 1, at - way * columns];
        let top = h[at]!;
        if (i - way >= 0 && i - way < columns) top = Math.min(top, h[at - way]! + side);
        if (line >= 0 && line < h.length) {
          top = Math.min(top, h[line]! + side);
          if (back) top = Math.min(top, h[line - 1]! + corner, h[line + 1]! + corner);
        }
        h[at] = top;
      }
    }
  }
}

// ---- 池が川へ開く口 ----

const mouth = new Relief(MOUTH_BOX.minX, MOUTH_BOX.minZ, MOUTH_BOX.maxX - MOUTH_BOX.minX, MOUTH_BOX.maxZ - MOUTH_BOX.minZ, mouthFloor);
/** 池や川の岸との、つなぎ目を丸める幅 */
const BLEND = 2.2;

// ---- 合わせた地形 ----

/** 川から遠く離れた陸の、水面からの高さ。跳んでも届かない */
const BEYOND = 70;

function riverFloor(x: number, z: number): number {
  const tile = tileAt(x, z);
  return tile ? sample(tile, tile.floor, x, z) : waterLevel + BEYOND;
}

/** 水底の高さ。いくつかの水域が重なる所では、一番深い水域の形になる */
export function floorHeight(x: number, z: number): number {
  const pondSide = nearPond(x, z);
  if (pondSide && x < MOUTH_BOX.minX) return pond.at(x, z);
  let floor: number = pondSide && x < 70 ? landHeight : riverFloor(x, z);
  if (pondSide && x < 74) floor = Math.min(floor, pond.at(x, z));
  if (x < MOUTH_BOX.maxX && x >= MOUTH_BOX.minX && z > MOUTH_BOX.minZ && z < MOUTH_BOX.maxZ) floor = smoothMin(floor, mouth.at(x, z), BLEND);
  return floor;
}

/** その場所の、水面の高さ。川は下流ほど低く、滝と早瀬で大きく下がる */
export function waterAt(x: number, z: number): number {
  if (nearPond(x, z)) return waterLevel;
  const tile = tileAt(x, z);
  return tile ? sample(tile, tile.level, x, z) : waterLevel;
}

/**
 * 水底に沿って立つ体の傾き。reach は、足やはさみの届く範囲。
 * 頭を上げる角度、右（+X）を上げる角度、面から同じ隔たりを保つのに要る高さの倍率を返す
 */
export function leanOnFloor(x: number, z: number, yaw: number, reach: number): readonly [pitch: number, roll: number, height: number] {
  const [east, north] = [reach * Math.sin(yaw), reach * Math.cos(yaw)];
  const rise = (dx: number, dz: number) => (floorHeight(x + dx, z + dz) - floorHeight(x - dx, z - dz)) / (2 * reach);
  const [ahead, beside] = [rise(east, north), rise(north, -east)];
  const pitch = Math.atan(ahead);
  // 頭を上げた後に、体の軸の周りで傾ける
  return [pitch, Math.atan(beside * Math.cos(pitch)), Math.hypot(1, ahead, beside)];
}
