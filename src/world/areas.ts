import type { Vector3 } from 'three';
import { CONFIG } from '../config';
import type { Species, SpeciesId } from '../creatures/species';
import type { Trait } from '../rules/lineage';
import { fallAt, MAIN, slanted, type Course } from './river/course';
import { outletSpotOf, riverAt, spotOf } from './river/map';
import { DOOR, JOINED, OUTLET } from './river/outlet';
import { LAKE_LEVEL, inLake, lakeFloor, lakeInshore } from './lake/shape';
import { LENGTH, RAVINE_END } from './river/plan';
import { floorHeight, nearPond } from './terrain';

const { width, depth, waterLevel } = CONFIG.world;

/** 水域の性格。名前と、住む種が決まる */
export type Zone = 'pond' | 'lake' | 'ravine' | 'midstream' | 'downstream';
/** 流れに沿って分ける水域 */
type Reach = Exclude<Zone, 'pond' | 'lake'>;
/** 川は長いので、性格の同じ所も、いくつかの水域に分ける。番号は上流から */
export type AreaId = 'pond' | 'lake' | 'outlet' | `${Reach}${number}`;

/** その水域での、始めの数、これ以上は増えない数、群れの数 */
export interface Stock {
  readonly population: number;
  readonly crowd: number;
  readonly schools: number;
}

/** 一つの生態系が回る水域 */
export interface Area {
  readonly id: AreaId;
  readonly zone: Zone;
  readonly name: string;
  /** 幅と長さ。川では、長さを流れに沿って測る */
  readonly width: number;
  readonly depth: number;
  /** 種の暮らす深さの目盛りを、この水域の深さに合わせて縮める倍率 */
  readonly shoaling: number;
  /** ここで生まれた子が泳ぎ始める場所 */
  readonly start: readonly [x: number, y: number, z: number];
  /** 住む種。なければ、種のデータにある数（池の値）を使う */
  readonly stock: Partial<Record<SpeciesId, Stock>> | null;
  /** ここで出会う相手が持っていることの多い力 */
  readonly gift: Trait | null;
  /** 幅と長さの中の割合（-0.5〜0.5）が指す、世界の場所 */
  place(u: number, v: number): readonly [x: number, z: number];
  /** そこから、まっすぐ泳いで行ける範囲。長さの中の割合で返す。川は曲がり、滝で途切れるので、遠くは含めない */
  within(x: number, z: number, span?: number): readonly [from: number, to: number];
  /** 陸を挟まずに行き来できるか */
  linked(ax: number, az: number, bx: number, bz: number): boolean;
  /** 世界の場所が、幅と長さのどのあたりか。place の逆 */
  share(x: number, z: number): readonly [u: number, v: number];
  /** 水域の外や、滝の縁へ出ていれば、中へ戻す */
  fence(position: Vector3): void;
  /** 流れに運ばれて、水域の端まで来たか */
  washed(x: number, z: number): boolean;
  /** 岸から離れるときに目指す所。池は真ん中、川は深い方 */
  middle(x: number, z: number): readonly [x: number, z: number];
  /** プレイヤーが、この水域の生き物に狙われる範囲にいるか */
  holds(x: number, z: number): boolean;
  /** 水域の端までの、おおよその隔たり。中にいれば 0 */
  gap(x: number, z: number): number;
}

/** 端の岸には、生き物を置かない */
const EVERYWHERE = [-0.475, 0.475] as const;
/** 川の生き物が、一度に目指す道のり */
const SPAN = 90;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
/** 岸ぎわで水が止まるので、池の四方では、流れ着いた虫をこの手前で片付ける */
const WASHED = 24;

/** 池の生き物の範囲の、東の端。口の浅い所で、川の生き物と分かれる */
const EAST = 84;

export const POND: Area = {
  id: 'pond', zone: 'pond', name: '池',
  width, depth, shoaling: 1,
  start: [0, waterLevel * 0.6, 0],
  stock: null,
  gift: null,
  place: (u, v) => [u * width, v * depth],
  within: () => EVERYWHERE,
  linked: () => true,
  share: (x, z) => [x / width, z / depth],
  fence(position) {
    // 東の口では、川との境の砂の帯まで出ていける
    position.x = clamp(position.x, -width / 2 + 1.5, EAST - 2);
    position.z = clamp(position.z, -depth / 2 + 1.5, depth / 2 - 1.5);
  },
  washed: (x, z) => Math.abs(z) > depth / 2 - WASHED || Math.abs(x) > width / 2 - 2,
  middle: () => [0, 0],
  holds: nearPond,
  gap: (x, z) => Math.hypot(Math.max(0, Math.abs(x) - width / 2), Math.max(0, Math.abs(z) - depth / 2)),
};

const some = (population: number, crowd = 0, schools = 0): Stock => ({ population, crowd, schools });

/** 渓流。冷たく澄んだ、餌の少ない水。泳ぐ魚より、岩の間に潜むものが多い */
const RAVINE_STOCK: Area['stock'] = {
  insect: some(9), cicada: some(1), eveningcicada: some(3), acrida: some(1), goldenring: some(2), mayfly: some(10), firefly: some(5), strider: some(6), earthworm: some(3),
  marshshrimp: some(12, 20), nativecrayfish: some(6, 9), streamcrab: some(9, 13), treefrog: some(3, 5), tadpole: some(9, 14, 1),
  newt: some(3, 5), giantsalamander: some(2, 2),
  minnow: some(30, 46, 2), dace: some(14, 21), sweetfish: some(12, 19), fatminnow: some(12, 18), goby: some(5, 8), char: some(3, 5),
};
/** ヤマメとアマゴは、同じ所には住まない。アマゴは上流側だけにいる */
const RAVINE_STOCKS = [{ ...RAVINE_STOCK, amago: some(6, 9) }, { ...RAVINE_STOCK, cherrysalmon: some(6, 9) }] as const;

/** 中流。瀬と淵が交互に続く。流れを好む魚が多い */
const MID_STOCK: Area['stock'] = {
  insect: some(22), cicada: some(2), eveningcicada: some(3), acrida: some(3), darter: some(2), goldenring: some(2), mayfly: some(14), firefly: some(8), strider: some(6), earthworm: some(4),
  shrimp: some(22, 34), marshshrimp: some(10, 16), prawn: some(8, 13), nativecrayfish: some(6, 9), streamcrab: some(7, 11), mittencrab: some(4, 6), redclawcrab: some(3, 5),
  treefrog: some(4, 7), pondfrog: some(3, 5), tadpole: some(14, 22, 1), pondturtle: some(2, 3), softshell: some(2, 3), giantsalamander: some(2, 3),
  minnow: some(72, 110, 5), dace: some(18, 28), sweetfish: some(24, 38), hunter: some(10, 14), bass: some(4, 6),
  fatminnow: some(6, 10), redfin: some(14, 21, 1), goby: some(8, 12), loach: some(4, 7), crucian: some(5, 8, 1), cherrysalmon: some(3, 5), rainbowtrout: some(3, 5), barbel: some(3, 5), eel: some(2, 3),
};

/** 下流。深く濁った、緩い流れ。大きな魚とカメ、カニが住む */
const LOW_STOCK: Area['stock'] = {
  insect: some(20), cicada: some(2), acrida: some(3), darter: some(3), mayfly: some(10), firefly: some(4), strider: some(6), earthworm: some(4),
  shrimp: some(26, 40), prawn: some(12, 18), crayfish: some(6, 9), mittencrab: some(6, 9), redclawcrab: some(5, 7),
  pondfrog: some(4, 6), bullfrog: some(2, 3), tadpole: some(14, 22, 1), pondturtle: some(2, 3), slider: some(3, 5), softshell: some(3, 4),
  minnow: some(76, 116, 5), dace: some(8, 13), hunter: some(12, 17), bass: some(6, 9), apex: some(2, 3),
  ricefish: some(16, 26, 1), moroko: some(16, 26, 2), bitterling: some(12, 19, 1), redfin: some(5, 8), goby: some(5, 8), loach: some(6, 10), crucian: some(10, 15, 1), whitecrucian: some(8, 12, 1),
  barbel: some(4, 6), carp: some(3, 5), eel: some(2, 3), catfish: some(2, 3), taimen: some(2, 3),
};

/** 湖。冷たく澄んだ、深く広い水。岸の浅い所に小魚が群れ、沖には大物が数多くいる */
const LAKE_STOCK: Area['stock'] = {
  insect: some(24), cicada: some(3), eveningcicada: some(3), acrida: some(3), darter: some(4), mayfly: some(12), firefly: some(5), strider: some(10), earthworm: some(4),
  divingbeetle: some(5, 8), waterbug: some(3, 5), shrimp: some(32, 44), marshshrimp: some(18, 28), prawn: some(14, 21), nativecrayfish: some(6, 9),
  treefrog: some(4, 6), pondfrog: some(4, 6), bullfrog: some(2, 3), tadpole: some(16, 24, 2), pondturtle: some(2, 3), softshell: some(2, 3), newt: some(3, 5),
  minnow: some(84, 126, 5), ricefish: some(16, 24, 2), moroko: some(18, 28, 2), bitterling: some(14, 21, 2), redfin: some(14, 21, 1), goby: some(6, 9),
  crucian: some(12, 18, 1), whitecrucian: some(14, 21, 2), hunter: some(13, 18), bass: some(7, 10), rainbowtrout: some(4, 6),
  apex: some(3, 5), carp: some(6, 9), eel: some(2, 3), catfish: some(3, 4), taimen: some(3, 5),
};
const LAKE_AT = { x: 34, z: -726 } as const;
/** 隣り合う水の生き物が、口の境目を越えて出入りできる長さ */
const BORDER = 10;
/** 岸沿いに曲がって泳ぐ所までは目指さず、見通せる範囲を一度に泳ぐ */
const LAKE_SPAN_ONCE = 130;

export const LAKE: Area = {
  id: 'lake', zone: 'lake', name: '湖',
  width: 330, depth: 400, shoaling: 1.2,
  start: [68, LAKE_LEVEL - 16, -738],
  stock: LAKE_STOCK,
  gift: 'belly',
  place: (u, v) => [LAKE_AT.x + u * 330, LAKE_AT.z + v * 400],
  within(_x, z, span = SPAN) {
    const at = clamp((z - LAKE_AT.z) / 400, ...EVERYWHERE);
    return [Math.max(EVERYWHERE[0], at - span / 400), Math.min(EVERYWHERE[1], at + span / 400)];
  },
  linked(ax, az, bx, bz) {
    if (Math.hypot(bx - ax, bz - az) > LAKE_SPAN_ONCE) return false;
    // 岬の向こうへは、まっすぐ泳いで行けない
    for (let t = 0.15; t < 1; t += 0.14) if (lakeFloor(ax + (bx - ax) * t, az + (bz - az) * t) > LAKE_LEVEL - 1.5) return false;
    return true;
  },
  share: (x, z) => [clamp((x - LAKE_AT.x) / 330, -0.5, 0.5), clamp((z - LAKE_AT.z) / 400, -0.5, 0.5)],
  fence(position) {
    const [s, n] = outletSpotOf(position.x, position.z) ?? [0, 0];
    if (s < DOOR + BORDER || Math.abs(n) > OUTLET.halfAt(s) + BORDER) return;
    [position.x, position.z] = OUTLET.pointAt(DOOR + BORDER, n);
  },
  washed: (x, z) => lakeInshore(x, z) < 1,
  middle(x, z) {
    const [dx, dz] = [lakeInshore(x + 6, z) - lakeInshore(x - 6, z), lakeInshore(x, z + 6) - lakeInshore(x, z - 6)];
    const steep = Math.hypot(dx, dz);
    return steep > 0.5 ? [x + (dx / steep) * 12, z + (dz / steep) * 12] : [LAKE_AT.x, LAKE_AT.z];
  },
  holds: inLake,
  gap: (x, z) => Math.max(0, -lakeInshore(x, z)),
};

/** 群れや狩りの場が、隣の水域と少し重なる長さ */
const OVERLAP = 12;

/** 川の、from から to までの水域。course は、本流か、湖から流れ出る川 */
function reach(id: AreaId, zone: Reach, name: string, from: number, to: number, shoaling: number, stock: Area['stock'], gift: Trait | null, course: Course = MAIN): Area {
  const { halfAt, levelAt, floorOf, pointAt, poolAround } = course;
  const main = course === MAIN;
  const [center, long] = [(from + to) / 2, to - from];
  let half = 0;
  for (let s = from; s <= to; s += 5) half = Math.max(half, halfAt(s));
  // 真ん中あたりの、一番深い所から泳ぎ始める
  let [start, deepest] = [center, 0];
  for (let s = center - long * 0.3; s <= center + long * 0.3; s += 4) {
    const water = levelAt(s) - floorOf(s, 0);
    if (water > deepest) [start, deepest] = [s, water];
  }
  const ends = Array.from({ length: Math.ceil(long / 30) + 1 }, (_, i) => pointAt(Math.min(to, from + i * 30)));
  const find = main ? spotOf : outletSpotOf;
  const spot = (x: number, z: number) => find(x, z) ?? ([Infinity, Infinity] as const);
  return {
    id, zone, name, width: half * 2, depth: long, shoaling, stock, gift,
    start: [pointAt(start)[0], levelAt(start) - deepest * 0.4, pointAt(start)[1]],
    place(u, v) {
      const s = center + v * long;
      return pointAt(s, u * 2 * halfAt(s));
    },
    within(x, z, span = SPAN) {
      const s = clamp(spot(x, z)[0], from, to);
      const [top, bottom] = main && s < RAVINE_END[1] ? poolAround(s) : [from, to];
      const [low, high] = [clamp(s - span, Math.max(from, top + 2), to), clamp(s + span, from, Math.min(to, bottom - 4))];
      return [(low - center) / long, (Math.max(low, high) - center) / long];
    },
    linked: () => true,
    share(x, z) {
      const [s, n] = spot(x, z);
      return [clamp(n / (2 * half), -0.5, 0.5), clamp((s - center) / long, -0.5, 0.5)];
    },
    fence(position) {
      const at = find(position.x, position.z);
      if (!at) return;
      const s = at[0];
      // 本流の魚は、流れ込む川の奥へは入らない
      const n = main && riverAt(position.x, position.z)?.course === OUTLET ? Math.max(at[1], -halfAt(s) - BORDER) : at[1];
      let to2 = clamp(s, Math.max(2, from - OVERLAP), Math.min(course.plan.length - 2, to + OVERLAP));
      if (main && s < RAVINE_END[1] && Math.abs(n) < halfAt(s)) {
        // 滝は越えない。縁の手前と、滝つぼの端で止まる
        const t = slanted(s, n);
        const [top, bottom] = poolAround(t);
        to2 += clamp(t, top + 1, Math.max(top + 1, bottom - 2.5)) - t;
      }
      if (to2 === s && n === at[1]) return;
      const [x, z] = pointAt(to2, n);
      position.x = x;
      position.z = z;
    },
    washed: (x, z) => Math.abs(spot(x, z)[0] - center) > long / 2,
    middle(x, z) {
      // 中州もあるので、川の真ん中ではなく、底の低い方へ
      const [dx, dz] = [floorHeight(x + 1.5, z) - floorHeight(x - 1.5, z), floorHeight(x, z + 1.5) - floorHeight(x, z - 1.5)];
      const steep = Math.hypot(dx, dz);
      return steep > 0.05 ? [x - (dx / steep) * 10, z - (dz / steep) * 10] : pointAt(find(x, z)?.[0] ?? center);
    },
    holds: (x, z) => !nearPond(x, z) && !inLake(x, z) && riverAt(x, z)?.course === course && Math.abs(spot(x, z)[0] - center) < long / 2 + OVERLAP - 2,
    gap(x, z) {
      let nearest = Infinity;
      for (const [ex, ez] of ends) nearest = Math.min(nearest, (ex - x) ** 2 + (ez - z) ** 2);
      return Math.max(0, Math.sqrt(nearest) - half);
    },
  };
}

/** 渓流は滝で、中流と下流は淵と淵の間で分ける */
const [R, M, D] = [[4, 331.5, RAVINE_END[1] - 40], [RAVINE_END[1] - 40, 1110, 1490, 1950, 2420], [2420, 2860, 3290, 3730, 4165, LENGTH - 20]];
const cut = (at: number[], zone: Reach, name: string, shoaling: number, stocks: readonly Area['stock'][], gift: Trait): Area[] =>
  at.slice(1).map((to, i) => reach(`${zone}${i + 1}`, zone, name, at[i]!, to, shoaling, stocks[i % stocks.length]!, gift));

export const RAVINE = cut(R!, 'ravine', '渓流', 0.42, RAVINE_STOCKS, 'swim');
export const MIDSTREAM = cut(M!, 'midstream', '中流', 0.85, [MID_STOCK], 'swim');
export const DOWNSTREAM = cut(D!, 'downstream', '下流', 1, [LOW_STOCK], 'jaw');

/** 湖から流れ出る川。中流の小さな流れで、大物は少なく、小魚とエビが多い */
const OUTLET_STOCK: Area['stock'] = {
  insect: some(12), cicada: some(1), eveningcicada: some(2), acrida: some(2), darter: some(2), mayfly: some(9), firefly: some(6), strider: some(5), earthworm: some(3),
  shrimp: some(16, 24), marshshrimp: some(10, 16), prawn: some(5, 8), nativecrayfish: some(4, 6), streamcrab: some(4, 6),
  treefrog: some(4, 6), pondfrog: some(2, 3), tadpole: some(12, 18, 1), pondturtle: some(1, 2),
  minnow: some(40, 60, 3), dace: some(10, 15), sweetfish: some(12, 18), hunter: some(5, 8), bass: some(2, 3),
  fatminnow: some(5, 8), redfin: some(8, 12, 1), goby: some(6, 9), loach: some(4, 6), bitterling: some(8, 12, 1), crucian: some(4, 6, 1), cherrysalmon: some(3, 5),
};
export const OUTFLOW: Area = reach('outlet', 'midstream', '湖から出る川', DOOR, JOINED, 0.6, OUTLET_STOCK, 'swim', OUTLET);

export const AREAS: readonly Area[] = [POND, LAKE, OUTFLOW, ...RAVINE, ...MIDSTREAM, ...DOWNSTREAM];

const RIVER = [...RAVINE, ...MIDSTREAM, ...DOWNSTREAM];

export const areaOf = (id: AreaId): Area => AREAS.find((a) => a.id === id)!;

/** その場所がどの水域か */
export function areaAt(x: number, z: number): Area {
  if (nearPond(x, z)) return POND;
  if (inLake(x, z)) return LAKE;
  if (riverAt(x, z)?.course === OUTLET) return OUTFLOW;
  const s = spotOf(x, z)?.[0] ?? 0;
  const at = [...R!.slice(0, -1), ...M!.slice(0, -1), ...D!.slice(0, -1)];
  let i = at.length - 1;
  while (i > 0 && s < at[i]!) i--;
  return RIVER[i]!;
}

/** 滝の上に置かないよう、生き物を置いてよい所か */
export const settled = (x: number, z: number): boolean => {
  if (nearPond(x, z) || inLake(x, z)) return true;
  const at = spotOf(x, z);
  return !at || fallAt(...at) < 0.05;
};

const NONE: Stock = { population: 0, crowd: 0, schools: 0 };

/** その水域での、その種の数 */
export function stockOf({ stock }: Area, { id, population, schools, life }: Species): Stock {
  return stock ? (stock[id] ?? NONE) : { population, schools, crowd: life?.crowd ?? 0 };
}
