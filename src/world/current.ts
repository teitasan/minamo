import { MathUtils, type Vector3 } from 'three';
import { CONFIG } from '../config';
import type { Obstacles } from './obstacles';
import { pondFlow } from './pond/shape';
import { channelCenter, channelEdge, floorHeight, riffle, riverCenter, riverEdge } from './terrain';

const { smoothstep, lerp } = MathUtils;
const { waterLevel } = CONFIG.world;
const R = CONFIG.river;
const C = CONFIG.channel;
const F = CONFIG.current;

/** その場所の水の流れ（毎秒）を out に入れる */
export type Current = (x: number, y: number, z: number, out: Vector3) => Vector3;

/** 水面近くの、岩の影響を受けない流れ。水面の描画にも使う */
export function surfaceFlow(x: number, z: number, out: Vector3): Vector3 {
  out.set(0, 0, 0);
  // 池：小川から出口へ、ゆっくり抜ける。水路の流れに変わるにつれて弱まる
  if (x < C.from + 20) {
    const [px, pz] = pondFlow(x, z);
    const share = floorHeight(x, z) < waterLevel ? 1 - smoothstep(x, C.from + 6, C.from + 20) : 0;
    out.set(px * share, 0, pz * share);
    if (x < C.from) return out;
  }
  // 川：上流（-z）から下流（+z）へ。浅い瀬ほど速く、岸に近いほど緩い
  const across = 1 - (riverEdge(x, z) / 0.95) ** 2;
  if (across > 0) {
    const speed = lerp(R.poolFlow, R.riffleFlow, riffle(z)) * across * smoothstep(R.length / 2 - Math.abs(z), 6, 34);
    const lean = riverCenter(z + 0.5) - riverCenter(z - 0.5);
    const along = 1 / Math.hypot(lean, 1);
    out.x += lean * along * speed;
    out.z += along * speed;
  }
  // 水路：池から川へ、ゆっくり流れ出す
  const middle = 1 - (channelEdge(x, z) / 0.9) ** 2;
  if (middle > 0 && x < C.to) {
    const speed = C.flow * middle * smoothstep(x, C.from + 6, C.from + 20) * (1 - smoothstep(x, C.to - 18, C.to));
    const lean = channelCenter(x + 0.5) - channelCenter(x - 0.5);
    const along = 1 / Math.hypot(lean, 1);
    out.x += along * speed;
    out.z += lean * along * speed;
  }
  return out;
}

/** 水の流れ。水底や岩のすぐそば、水草の中は緩く、そこを伝えば小さな魚でもさかのぼれる */
export function createCurrent(obstacles: Obstacles, hidden: (x: number, y: number, z: number) => boolean): Current {
  return (x, y, z, out) => {
    if (y > waterLevel + 1) return out.set(0, 0, 0);
    surfaceFlow(x, z, out);
    if (out.lengthSq() < 1e-6) return out;
    if (hidden(x, y, z)) return out.multiplyScalar(F.weedShelter);
    const above = lerp(F.floorShelter, 1, smoothstep(y - floorHeight(x, z), 0.3, F.floorReach));
    const beside = lerp(F.rockShelter, 1, smoothstep(obstacles.solidDistance(x, y, z), 0.3, F.rockReach));
    // 池では、沢の水は上の方を抜けていき、深みの水はあまり動かない
    const deep = lerp(lerp(F.pondDeep, 1, smoothstep(y, 10, waterLevel - 2)), 1, smoothstep(x, C.from - 10, C.from + 10));
    return out.multiplyScalar(Math.min(above, beside) * deep);
  };
}
