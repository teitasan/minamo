import { CONFIG } from '../config';
import { SEA_LEVEL, seaFloor, seaInshore } from '../world/estuary/sea';
import { floorHeight, waterAt } from '../world/terrain';

/** 地図の色分け。円い地図と、川全体の地図で同じ色を使う */
export type Color = readonly [r: number, g: number, b: number];
/** 水ぎわから一番深い所までの色。等しい深さの間隔で並べ、間はなめらかにつなぐ */
const DEPTHS: readonly Color[] = [[196, 236, 205], [118, 205, 190], [54, 150, 168], [28, 92, 134], [14, 44, 88]];
export const LAND: Color = [38, 52, 44];

/** 深さの色を、浅い方から並べた CSS のグラデーション */
export const DEPTH_SCALE = `linear-gradient(90deg, ${DEPTHS.map((c) => `rgb(${c.join()})`).join()})`;

/** 深さ（0〜1）の色を out に入れる */
function colorAt(depth: number, out: number[]): void {
  const at = Math.min(0.9999, Math.max(0, depth)) * (DEPTHS.length - 1);
  const i = Math.floor(at);
  for (let k = 0; k < 3; k++) out[k] = DEPTHS[i]![k]! + (DEPTHS[i + 1]![k]! - DEPTHS[i]![k]!) * (at - i);
}

const water = [0, 0, 0];
/** 世界の場所の色を、画素に書く。soft は、岸の線がぎざぎざしないよう水ぎわで混ぜる高さの幅。水が見えていれば true */
export function paint(pixels: Uint8ClampedArray, i: number, x: number, z: number, soft: number): boolean {
  // 沖は、描く区画がなくても海にする
  const above = seaInshore(x, z) > 0 ? seaFloor(x, z) - SEA_LEVEL : floorHeight(x, z) - waterAt(x, z);
  colorAt(-above / CONFIG.world.waterLevel, water);
  const dry = Math.min(1, Math.max(0, above / soft + 0.5));
  for (let v = 0; v < 3; v++) pixels[i + v] = water[v]! + (LAND[v]! - water[v]!) * dry;
  pixels[i + 3] = 255;
  return dry < 1;
}
