import { CONFIG } from '../config';
import { pondLimbs, pondRocks, pondWeeds } from './pond/place';
import { floorHeight, riffle, riverCenter } from './terrain';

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

/** 曲がりながら細くなる幹や枝。当たり判定には、節ごとの Log に分けて使う */
export interface Limb {
  readonly points: readonly (readonly [number, number, number])[];
  readonly radii: readonly number[];
  readonly kind: 'trunk' | 'branch' | 'root' | 'stump';
}

/** ribbon はセキショウモ、pondweed はササバモ、hornwort はマツモ、reed はヨシ */
export type WeedKind = 'ribbon' | 'pondweed' | 'hornwort' | 'reed';

export interface WeedPatch {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly kind: WeedKind;
}

export interface Layout {
  readonly rocks: readonly Rock[];
  readonly logs: readonly Log[];
  /** logs の元になった、描くための形 */
  readonly limbs: readonly Limb[];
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

/** これより細い枝は、当たらずにすり抜ける */
const THINNEST = 0.2;

/** 幹や枝を、当たり判定に使う短い棒に分ける */
const solidParts = (limbs: readonly Limb[]): Log[] =>
  limbs.flatMap(({ points, radii }) =>
    points.slice(1).flatMap((to, i) => {
      const radius = (radii[i]! + radii[i + 1]!) / 2;
      return radius < THINNEST ? [] : [{ from: points[i]!, to, radius }];
    }),
  );

/** 池の、岩・流木・水草の置き場所。描画と衝突の両方がこれを使う。 */
export function createLayout(seed: number): Layout {
  const random = seeded(seed);
  const between = (min: number, max: number) => min + (max - min) * random();
  const limbs = pondLimbs(floorHeight, between);
  return { rocks: pondRocks(floorHeight, between), limbs, logs: solidParts(limbs), weeds: pondWeeds() };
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
  const limbs = Array.from({ length: 6 }, (): Limb => {
    const [x, z] = spot(0.45, (at) => riffle(at) < 0.25);
    const angle = random() * Math.PI * 2;
    const reach = between(9, 16);
    const radius = between(0.5, 1);
    const [x2, z2] = [x + Math.cos(angle) * reach, z + Math.sin(angle) * reach];
    return {
      points: [[x, floorHeight(x, z) + radius * 0.4, z], [x2, floorHeight(x2, z2) + radius + between(1, 6), z2]],
      radii: [radius, radius],
      kind: 'trunk',
    };
  });
  const weeds = Array.from({ length: 12 }, (): WeedPatch => {
    const [x, z] = spot(0.6, (at) => riffle(at) < 0.35);
    return { x, z, radius: between(3.5, 6), kind: 'ribbon' };
  });
  return { rocks, limbs, logs: solidParts(limbs), weeds };
}

/** 池と川を合わせた、すべての置き場所 */
export function createWorldLayout(): Layout {
  const pond = createLayout(7);
  const river = createRiver(21);
  return {
    rocks: [...pond.rocks, ...river.rocks],
    limbs: [...pond.limbs, ...river.limbs],
    logs: [...pond.logs, ...river.logs],
    weeds: [...pond.weeds, ...river.weeds],
  };
}
