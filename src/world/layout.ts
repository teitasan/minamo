import { CONFIG } from '../config';
import { floorHeight } from './terrain';

const { width, depth } = CONFIG.world;

export interface Rock {
  readonly center: readonly [number, number, number];
  readonly radii: readonly [number, number, number];
  readonly yaw: number;
}

export interface Log {
  readonly from: readonly [number, number, number];
  readonly to: readonly [number, number, number];
  readonly radius: number;
}

export interface WeedPatch {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
}

export interface Layout {
  readonly rocks: readonly Rock[];
  readonly logs: readonly Log[];
  readonly weeds: readonly WeedPatch[];
}

/** 毎回同じ並びになる乱数（0以上1未満） */
export function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/** 岩・流木・水草の置き場所。描画と衝突の両方がこれを使う。 */
export function createLayout(seed: number): Layout {
  const random = seeded(seed);
  const spread = (size: number, ratio: number) => (random() - 0.5) * size * ratio;

  const rocks = Array.from({ length: 44 }, (): Rock => {
    const x = spread(width, 0.8);
    const z = spread(depth, 0.8);
    const r = 0.8 + random() ** 3 * 6;
    const radii = [r * (0.8 + random() * 0.6), r * (0.7 + random() * 0.6), r] as const;
    return { center: [x, floorHeight(x, z) + radii[1] * 0.3, z], radii, yaw: random() * Math.PI * 2 };
  });

  const logs = Array.from({ length: 9 }, (): Log => {
    const x = spread(width, 0.65);
    const z = spread(depth, 0.65);
    const angle = random() * Math.PI * 2;
    const length = 9 + random() * 9;
    const radius = 0.45 + random() * 0.6;
    const x2 = x + Math.cos(angle) * length;
    const z2 = z + Math.sin(angle) * length;
    // 片側が浮いた流木にして、下をくぐれる隙間を作る
    const lift = 1 + random() * 6;
    return {
      from: [x, floorHeight(x, z) + radius * 0.4, z],
      to: [x2, floorHeight(x2, z2) + radius + lift, z2],
      radius,
    };
  });

  const weeds = Array.from({ length: 14 }, (): WeedPatch => ({
    x: spread(width, 0.65),
    z: spread(depth, 0.65),
    radius: 3.5 + random() * 2.5,
  }));

  return { rocks, logs, weeds };
}
