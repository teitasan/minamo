import { CONFIG } from '../config';

const { width, depth, waterLevel, landHeight } = CONFIG.world;
const R = CONFIG.river;
const C = CONFIG.channel;

/** 泳げる範囲を囲む箱。池、水路、川をすべて含む */
export const BOUNDS = {
  minX: -width / 2,
  maxX: R.x + R.bend + R.half + 6,
  minZ: -R.length / 2,
  maxZ: R.length / 2,
} as const;

/** 縁で height に達する斜面。q は斜面の始まりが 0、縁が 1。縁の外は同じ傾きで登り続け、跳び越えられない */
function slope(q: number, height: number): number {
  if (q <= 0) return 0;
  return q < 1 ? height * q * q : height * (2 * q - 1);
}

// ---- 池 ----

/** 岸を除いた水底の起伏 */
function bedHeight(x: number, z: number): number {
  return Math.sin(x * 0.11) * Math.cos(z * 0.09) * 1.6 + Math.sin(x * 0.31 + z * 0.23) * 0.5 + 2;
}

/** 縁に向かって立ち上がる岸の高さ。四隅は丸くつながる。 */
function bankHeight(x: number, z: number): number {
  const ex = Math.abs(x) / (width / 2);
  const ez = Math.abs(z) / (depth / 2);
  // 中央の広い範囲には岸がない。呼ばれる回数が多いので先に抜ける
  if (ex < 0.52 && ez < 0.52) return 0;
  const edge = (ex ** 5 + ez ** 5) ** 0.2;
  return slope((edge - 0.6) / 0.4, waterLevel + 4);
}

// ---- 川 ----

/** 川の真ん中の x。蛇行している */
export const riverCenter = (z: number): number => R.x + R.bend * Math.sin(z * R.wave);

/** 瀬の浅さ（0〜1）。0 が淵、1 が瀬の一番浅い所 */
export const riffle = (z: number): number => (0.5 - 0.5 * Math.cos((z * Math.PI * 2) / R.reach)) ** 1.5;

/** 川の真ん中から岸までのどこにいるか。0 が真ん中、1 が岸の縁 */
export const riverEdge = (x: number, z: number): number => Math.abs(x - riverCenter(z)) / R.half;

function riverBed(x: number, z: number): number {
  const shallow = riffle(z);
  const gravel = Math.sin(x * 0.7 + z * 0.4) * Math.cos(z * 0.6 - x * 0.2) * 0.5 * shallow;
  return R.pool + (R.riffle - R.pool) * shallow + Math.sin(x * 0.13 + z * 0.08) * 0.9 + gravel;
}

function riverBank(x: number, z: number): number {
  const side = slope((riverEdge(x, z) - 0.3) / 0.7, waterLevel);
  const end = slope((Math.abs(z) - (R.length / 2 - 30)) / 30, waterLevel);
  return Math.max(side, end);
}

// ---- 池と川をつなぐ水路 ----

export const channelCenter = (x: number): number => C.z + C.bend * Math.sin((x - C.from) * 0.08);

/** 水路の真ん中から縁までのどこにいるか。0 が真ん中、1 が縁 */
export const channelEdge = (x: number, z: number): number => Math.abs(z - channelCenter(x)) / C.half;

const channelBed = (x: number, z: number) => C.floor + Math.sin(x * 0.4 + z * 0.3) * 0.4;
const channelBank = (x: number, z: number) => slope((channelEdge(x, z) - 0.3) / 0.7, 15);

// ---- 合わせた地形 ----

/** 水底の高さ。いくつかの水域が重なる所では、一番深い水域の形になる */
export function floorHeight(x: number, z: number): number {
  if (x < C.from) return Math.min(landHeight, bedHeight(x, z) + bankHeight(x, z));
  let floor: number = landHeight;
  if (x < 74) floor = Math.min(floor, bedHeight(x, z) + bankHeight(x, z));
  if (x < C.to) floor = Math.min(floor, channelBed(x, z) + channelBank(x, z));
  if (x > 84) floor = Math.min(floor, riverBed(x, z) + riverBank(x, z));
  return floor;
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

/** カメラが岸の斜面に入るのを許し始める高さ */
const BANK_FOR_CAMERA = 8;

/**
 * カメラから見た水底の高さ。急な岸の中には入ってよい。
 * 斜面は裏側から描かれないため、岸を背にしても魚との間が遮られず、距離を保てる。
 */
export function cameraFloorHeight(x: number, z: number): number {
  const sunk = (bed: number, bank: number) => bed + Math.min(BANK_FOR_CAMERA, bank);
  if (x < C.from) return sunk(bedHeight(x, z), bankHeight(x, z));
  const floor = floorHeight(x, z);
  let lowest = floor;
  if (x < 74) lowest = Math.min(lowest, Math.max(sunk(bedHeight(x, z), bankHeight(x, z)), floor - 26));
  if (x > 84) lowest = Math.min(lowest, Math.max(sunk(riverBed(x, z), riverBank(x, z)), floor - 26));
  // 水路の中では、池や川の深さまで潜り込ませない
  const inside = x < C.to ? Math.min(1, Math.max(0, (1.25 - channelEdge(x, z)) / 0.4)) : 0;
  const along = Math.min(1, Math.max(0, (x - 44) / 10), Math.max(0, (C.to - x) / 10));
  return lowest + (floor - lowest) * inside * along;
}
