import * as THREE from 'three';
import { CONFIG } from '../../config';
import { num } from '../../creatures/fish/glsl';
import { CELL, EXTENT, SIDE, type Tile } from '../river/map';

/**
 * 場所ごとの水面の高さを、シェーダーから読むための絵。
 * 川は下流ほど低く、滝と早瀬で大きく下がるので、「水面からの深さ」はすべてこの絵で測る
 */
const { waterLevel } = CONFIG.world;
const STEP = 2.5;
const { minX, maxX, minZ, maxZ } = EXTENT;
const [WIDTH, HEIGHT] = [(maxX - minX) / STEP + 1, (maxZ - minZ) / STEP + 1];

const picture = (data: Uint16Array, width: number, height: number): THREE.DataTexture => {
  const texture = new THREE.DataTexture(data, width, height, THREE.RedFormat, THREE.HalfFloatType);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
};

/** すべての材質で共通に使う絵。paintLevels を呼ぶまでは、どこも池と同じ高さ */
export const LEVELS: { value: THREE.DataTexture } = { value: picture(new Uint16Array(1), 1, 1) };

/** その場所の、水面の高さを読む式 */
export const WATER_AT = /* glsl */ `
uniform sampler2D uLevels;
float waterAt(vec2 at) {
  vec2 grid = (at - vec2(${num(minX)}, ${num(minZ)})) / ${num(STEP)} + 0.5;
  return ${num(waterLevel)} + textureLod(uLevels, grid / vec2(${num(WIDTH)}, ${num(HEIGHT)}), 0.0).r;
}
`;

/** 川の区画から、水面の高さの絵を作る */
export function paintLevels(tiles: readonly Tile[]): void {
  const data = new Uint16Array(WIDTH * HEIGHT);
  const skip = STEP / CELL;
  for (const { x, z, level } of tiles) {
    for (let j = 0; j < SIDE; j += skip) {
      const row = (z - minZ + j * CELL) / STEP * WIDTH + (x - minX) / STEP;
      for (let i = 0; i < SIDE; i += skip) data[row + i / skip] = THREE.DataUtils.toHalfFloat(level[j * SIDE + i]! - waterLevel);
    }
  }
  LEVELS.value = picture(data, WIDTH, HEIGHT);
}
