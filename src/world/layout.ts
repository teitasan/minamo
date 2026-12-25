import { CONFIG } from '../config';
import { channelEdge, floorHeight, riffle, riverCenter } from './terrain';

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

/** 池の、岩・流木・水草の置き場所。描画と衝突の両方がこれを使う。 */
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

/** 川の置き場所。瀬には丸い岩を多く、淵には大岩と流木、岸ぎわには水草を置く */
function createRiver(seed: number): Layout {
  const random = seeded(seed);
  const { length, half } = CONFIG.river;
  const between = (min: number, max: number) => min + (max - min) * random();
  /** 条件に合う場所を選ぶ。side は真ん中から岸までの割合 */
  const spot = (side: number, fits: (z: number) => boolean): readonly [number, number] => {
    for (;;) {
      const z = between(-0.42, 0.42) * length;
      if (!fits(z)) continue;
      const x = riverCenter(z) + (random() < 0.5 ? -1 : 1) * between(0, side) * half;
      // 水路の出口は空けておく
      if (x < 126 && Math.abs(z) < 20) continue;
      return [x, z];
    }
  };
  const boulder = (r: number, [x, z]: readonly [number, number]): Rock => {
    const radii = [r * between(0.9, 1.4), r * between(0.7, 1.1), r] as const;
    return { center: [x, floorHeight(x, z) + radii[1] * 0.25, z], radii, yaw: random() * Math.PI * 2 };
  };
  const rocks = [
    ...Array.from({ length: 34 }, () => boulder(between(0.9, 2.8), spot(0.6, (z) => riffle(z) > 0.35))),
    ...Array.from({ length: 16 }, () => boulder(between(2, 6), spot(0.65, (z) => riffle(z) < 0.3))),
  ];
  const logs = Array.from({ length: 6 }, (): Log => {
    const [x, z] = spot(0.45, (at) => riffle(at) < 0.25);
    const angle = random() * Math.PI * 2;
    const reach = between(9, 16);
    const radius = between(0.5, 1);
    const [x2, z2] = [x + Math.cos(angle) * reach, z + Math.sin(angle) * reach];
    return {
      from: [x, floorHeight(x, z) + radius * 0.4, z],
      to: [x2, floorHeight(x2, z2) + radius + between(1, 6), z2],
      radius,
    };
  });
  const weeds = Array.from({ length: 12 }, (): WeedPatch => {
    const [x, z] = spot(0.6, (at) => riffle(at) < 0.35);
    return { x, z, radius: between(3.5, 6) };
  });
  return { rocks, logs, weeds };
}

/** 池と川を合わせた、すべての置き場所 */
export function createWorldLayout(): Layout {
  const pond = createLayout(7);
  const river = createRiver(21);
  // 水路の口をふさぐものは除く
  const clear = (x: number, z: number, reach: number) => x + reach < 42 || channelEdge(x, z) > 1 + reach / 14;
  return {
    rocks: [...pond.rocks.filter((r) => clear(r.center[0], r.center[2], r.radii[0])), ...river.rocks],
    logs: [...pond.logs.filter((l) => clear(Math.max(l.from[0], l.to[0]), l.to[2], l.radius)), ...river.logs],
    weeds: [...pond.weeds, ...river.weeds],
  };
}
