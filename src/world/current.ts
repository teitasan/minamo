import { MathUtils, type Vector3 } from 'three';
import { CONFIG } from '../config';
import type { Obstacles } from './obstacles';
import { MOUTH_BOX } from './pond/mouth';
import { pondFlow } from './pond/shape';
import { sample, tileAt, wayOf } from './river/map';
import { floorHeight, nearPond, waterAt } from './terrain';

const { smoothstep, lerp } = MathUtils;
const { waterLevel } = CONFIG.world;
const F = CONFIG.current;

/** その場所の水の流れ（毎秒）を out に入れる */
export type Current = (x: number, y: number, z: number, out: Vector3) => Vector3;

/** 水面近くの、岩の影響を受けない流れ。水面の描画にも使う */
export function surfaceFlow(x: number, z: number, out: Vector3): Vector3 {
  out.set(0, 0, 0);
  // 池：流れ込みから口を抜けて、川へゆっくり出ていく
  if (x < MOUTH_BOX.maxX && Math.abs(z) < 90 && floorHeight(x, z) < waterLevel) {
    const [px, pz] = pondFlow(x, z);
    out.set(px, 0, pz);
  }
  // 川：線に沿って下流へ。浅い所ほど速く、岸に近いほど緩い
  const tile = nearPond(x, z) ? null : tileAt(x, z);
  const speed = tile ? sample(tile, tile.speed, x, z) : 0;
  if (tile && speed > 0) {
    const [wx, wz] = wayOf(sample(tile, tile.s, x, z));
    out.x += wx * speed;
    out.z += wz * speed;
  }
  // 本流のほかの流れ
  if (tile) {
    for (const { branch: { course, near }, speed } of tile.branches) {
      const drift = sample(tile, speed, x, z);
      const at = drift > 0 ? near(x, z) : null;
      if (!at) continue;
      const way = course.headingAt(at[0]);
      out.x += Math.sin(way) * drift;
      out.z += Math.cos(way) * drift;
    }
  }
  return out;
}

/** 水の流れ。水底や岩のすぐそば、水草の中は緩く、そこを伝えば小さな魚でもさかのぼれる */
export function createCurrent(obstacles: Obstacles, hidden: (x: number, y: number, z: number) => boolean): Current {
  return (x, y, z, out) => {
    if (y > waterAt(x, z) + 1) return out.set(0, 0, 0);
    surfaceFlow(x, z, out);
    if (out.lengthSq() < 1e-6) return out;
    if (hidden(x, y, z)) return out.multiplyScalar(F.weedShelter);
    const above = lerp(F.floorShelter, 1, smoothstep(y - floorHeight(x, z), 0.3, F.floorReach));
    const beside = lerp(F.rockShelter, 1, smoothstep(obstacles.solidDistance(x, y, z), 0.3, F.rockReach));
    // 池では、沢の水は上の方を抜けていき、深みの水はあまり動かない
    const deep = nearPond(x, z) ? lerp(lerp(F.pondDeep, 1, smoothstep(y, 10, waterLevel - 2)), 1, smoothstep(x, 30, 50)) : 1;
    return out.multiplyScalar(Math.min(above, beside) * deep);
  };
}
