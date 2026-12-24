import { CONFIG } from '../config';

const { width, depth, waterLevel } = CONFIG.world;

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
  return Math.min(1, Math.max(0, (edge - 0.6) / 0.4)) ** 2 * (waterLevel + 4);
}

/** 水底の高さ。中央が深く、縁で水面より上に出る盆地。 */
export function floorHeight(x: number, z: number): number {
  return bedHeight(x, z) + bankHeight(x, z);
}

/** カメラが岸の斜面に入るのを許し始める高さ */
const BANK_FOR_CAMERA = 8;

/**
 * カメラから見た水底の高さ。急な岸の中には入ってよい。
 * 斜面は裏側から描かれないため、岸を背にしても魚との間が遮られず、距離を保てる。
 */
export function cameraFloorHeight(x: number, z: number): number {
  return bedHeight(x, z) + Math.min(BANK_FOR_CAMERA, bankHeight(x, z));
}
