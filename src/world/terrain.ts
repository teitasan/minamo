import { CONFIG } from '../config';
import { pondFloor } from './pond/shape';
import { sample, tileAt } from './river/map';

const { width, depth, waterLevel, landHeight } = CONFIG.world;
const C = CONFIG.channel;

/** 池と、その周りの陸。川は、ここには入ってこない */
export const nearPond = (x: number, z: number): boolean => x < 84 && Math.abs(z) < 100;

/** 池の四方の岸より外へ出さない。川の岸は、登りきれない高さになっている */
export function confine(position: { x: number; z: number }): void {
  if (!nearPond(position.x, position.z) || position.x > width / 2) return;
  position.x = Math.max(position.x, -width / 2 + 1.5);
  position.z = Math.min(depth / 2 - 1.5, Math.max(1.5 - depth / 2, position.z));
}

/** 縁で height に達する斜面。q は斜面の始まりが 0、縁が 1。縁の外は同じ傾きで登り続け、跳び越えられない */
function slope(q: number, height: number): number {
  if (q <= 0) return 0;
  return q < 1 ? height * q * q : height * (2 * q - 1);
}

// ---- 池 ----

/** 池の地形を始めに計算しておく網目。描く網目と同じ間隔なので、見た目と当たり判定がずれない */
export const POND_CELL = 0.625;
const HALF = 62.5;
const SIDE = Math.round((HALF * 2) / POND_CELL) + 1;

/** 網目に置いた高さ。間はなめらかにつなぐ。外側は縁の高さのまま */
class Relief {
  readonly heights = new Float32Array(SIDE * SIDE);

  constructor(height: (x: number, z: number, i: number, j: number) => number) {
    for (let j = 0; j < SIDE; j++) {
      for (let i = 0; i < SIDE; i++) this.heights[j * SIDE + i] = height(i * POND_CELL - HALF, j * POND_CELL - HALF, i, j);
    }
  }

  at(x: number, z: number): number {
    const u = Math.min(SIDE - 1.001, Math.max(0, (x + HALF) / POND_CELL));
    const v = Math.min(SIDE - 1.001, Math.max(0, (z + HALF) / POND_CELL));
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [fu, fv] = [u - i, v - j];
    const h = this.heights;
    const at = j * SIDE + i;
    const near = h[at]! + (h[at + 1]! - h[at]!) * fu;
    return near + (h[at + SIDE]! + (h[at + SIDE + 1]! - h[at + SIDE]!) * fu - near) * fv;
  }
}

/** これより急な所は、崩れ落ちたことにして均す。当たり判定は、これより急な斜面がないものとして速く済ませている */
const STEEPEST = 2.9;

const pond = new Relief((x, z) => Math.min(landHeight, pondFloor(x, z)));
settle(pond.heights);

/** 急すぎる所を、低い方に合わせて削る */
function settle(h: Float32Array): void {
  const [side, corner] = [STEEPEST * POND_CELL, STEEPEST * POND_CELL * Math.SQRT2];
  for (let pass = 0; pass < 2; pass++) {
    for (const way of [1, -1]) {
      for (let n = 0; n < h.length; n++) {
        const at = way > 0 ? n : h.length - 1 - n;
        const i = at % SIDE;
        const [back, line] = [i > 0 && i < SIDE - 1, at - way * SIDE];
        let top = h[at]!;
        if (i - way >= 0 && i - way < SIDE) top = Math.min(top, h[at - way]! + side);
        if (line >= 0 && line < h.length) {
          top = Math.min(top, h[line]! + side);
          if (back) top = Math.min(top, h[line - 1]! + corner, h[line + 1]! + corner);
        }
        h[at] = top;
      }
    }
  }
}

// ---- 池と川をつなぐ水路 ----

export const channelCenter = (x: number): number => C.z + C.bend * Math.sin((x - C.from) * 0.08);

/** 水路の真ん中から縁までのどこにいるか。0 が真ん中、1 が縁 */
export const channelEdge = (x: number, z: number): number => Math.abs(z - channelCenter(x)) / C.half;

const channelBed = (x: number, z: number) => C.floor + Math.sin(x * 0.4 + z * 0.3) * 0.4;
const channelBank = (x: number, z: number) => slope((channelEdge(x, z) - 0.3) / 0.7, 15);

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
  if (pondSide && x < C.from) return pond.at(x, z);
  let floor: number = pondSide && x < 70 ? landHeight : riverFloor(x, z);
  if (pondSide && x < 74) floor = Math.min(floor, pond.at(x, z));
  if (x > C.from && x < C.to && Math.abs(z - C.z) < C.half * 4) floor = Math.min(floor, channelBed(x, z) + channelBank(x, z));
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
