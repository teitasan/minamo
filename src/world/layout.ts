import { lakeLimbs, lakeRocks, lakeWeeds } from './lake/place';
import { pondLimbs, pondRocks, pondWeeds } from './pond/place';
import { brookLimbs, brookRocks, brookWeeds, ditchLimbs, outletLimbs, outletRocks, outletWeeds, riverLimbs, riverRocks, riverWeeds } from './river/place';
import { farmLimbs, farmWeeds } from './farm/place';
import { marshLimbs, marshWeeds } from './marsh/place';
import { floorHeight } from './terrain';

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

/** ribbon はセキショウモ、pondweed はササバモ、hornwort はマツモ、reed はヨシ、rice は稲 */
export type WeedKind = 'ribbon' | 'pondweed' | 'hornwort' | 'reed' | 'rice';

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

/** 川の置き場所 */
export function createRiver(seed: number): Layout {
  const random = seeded(seed);
  const between = (min: number, max: number) => min + (max - min) * random();
  const limbs = riverLimbs(between);
  return { rocks: riverRocks(between), limbs, logs: solidParts(limbs), weeds: riverWeeds(between) };
}

/** 湖の置き場所 */
export function createLake(seed: number): Layout {
  const random = seeded(seed);
  const between = (min: number, max: number) => min + (max - min) * random();
  const limbs = lakeLimbs(between);
  return { rocks: lakeRocks(between), limbs, logs: solidParts(limbs), weeds: lakeWeeds(between) };
}

/** 湖から流れ出る川の置き場所 */
export function createOutlet(seed: number): Layout {
  const random = seeded(seed);
  const between = (min: number, max: number) => min + (max - min) * random();
  const limbs = outletLimbs(between);
  return { rocks: outletRocks(between), limbs, logs: solidParts(limbs), weeds: outletWeeds(between) };
}

/** 小川、用水路と田んぼと排水路、沼の置き場所 */
export function createLowland(seed: number): Layout {
  const random = seeded(seed);
  const between = (min: number, max: number) => min + (max - min) * random();
  const limbs = [...brookLimbs(between), ...marshLimbs(between), ...ditchLimbs(), ...farmLimbs()];
  return { rocks: brookRocks(between), limbs, logs: solidParts(limbs), weeds: [...brookWeeds(between), ...marshWeeds(between), ...farmWeeds()] };
}

/** すべての水を合わせた置き場所 */
export function createWorldLayout(): Layout {
  const parts = [createLayout(7), createRiver(21), createLake(33), createOutlet(34), createLowland(35)];
  return { rocks: parts.flatMap((p) => p.rocks), limbs: parts.flatMap((p) => p.limbs), logs: parts.flatMap((p) => p.logs), weeds: parts.flatMap((p) => p.weeds) };
}
