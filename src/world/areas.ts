import type { Vector3 } from 'three';
import { CONFIG } from '../config';
import type { Species, SpeciesId } from '../creatures/species';
import { fallAt, MAIN, slanted, type Course } from './river/course';
import { BROOK, CANAL, DRAIN } from './river/branches';
import { branchSpotOf, riverAt, spotOf } from './river/map';
import { DOOR, JOINED, OUTLET } from './river/outlet';
import { fromLake, LAKE_LEVEL, inLake, lakeFloor, lakeInshore } from './lake/shape';
import { DITCH, FARM_LEVEL, farmInshore, inFarm } from './farm/shape';
import { HOLE, inMarsh, MARSH_BOX, MARSH_LEVEL, marshFloor, marshInshore } from './marsh/shape';
import { BROAD, LENGTH, RAVINE_END, TIDE, UPPER_END } from './river/plan';
import { floorHeight, nearPond, waterAt } from './terrain';

const { width, depth, waterLevel } = CONFIG.world;

/** 水域の性格。名前と、住む種が決まる */
export type Zone = 'pond' | 'lake' | 'ravine' | 'upstream' | 'midstream' | 'basin' | 'downstream' | 'estuary' | 'brook' | 'farm' | 'marsh';
/** 流れに沿って分ける水域 */
type Reach = Exclude<Zone, 'pond' | 'lake' | 'farm' | 'marsh'>;
/** 川は長いので、性格の同じ所も、いくつかの水域に分ける。番号は上流から */
export type AreaId = 'pond' | 'lake' | 'outlet' | 'basin' | 'brook' | 'farm' | 'marsh' | `${Exclude<Reach, 'basin' | 'brook'>}${number}`;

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
  /** 大人の魚が、ゆったり泳げる広さか。狭い小川と田では、相手と出会わない */
  readonly roomy: boolean;
  /** 住む種。なければ、種のデータにある数（池の値）を使う */
  readonly stock: Partial<Record<SpeciesId, Stock>> | null;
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

/** 入り江の生き物の範囲の、東の端。口の浅い所で、池の本体の生き物と分かれる */
const EAST = 84;

export const POND: Area = {
  id: 'pond', zone: 'pond', name: '池の入り江', roomy: true,
  width, depth, shoaling: 1,
  start: [0, waterLevel * 0.6, 0],
  stock: null,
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
  mayflynymph: some(14, 24), stoneflynymph: some(8, 14),
  insect: some(9), cicada: some(1), eveningcicada: some(3), acrida: some(1), goldenring: some(2), mayfly: some(10), firefly: some(5), strider: some(6), earthworm: some(3),
  marshshrimp: some(12, 20), nativecrayfish: some(6, 9), streamcrab: some(9, 13), treefrog: some(3, 5), tadpole: some(9, 14, 1),
  newt: some(3, 5), giantsalamander: some(2, 2),
  fatminnow: some(24, 36), char: some(3, 5),
  cobaltgoby: some(8, 12), sculpin: some(7, 10), torrentcatfish: some(4, 6),
};
/** ヤマメとアマゴは、同じ所には住まない。アマゴとオショロコマは、大滝のある上流側だけにいる */
const RAVINE_STOCKS = [{ ...RAVINE_STOCK, amago: some(6, 9), dollyvarden: some(5, 8) }, { ...RAVINE_STOCK, dace: some(6, 9), cherrysalmon: some(6, 9) }] as const;

/** 上流。岩に当たって折れる淵と、早瀬が続く。渓流の魚と、中流の魚が出会う */
const UPPER_STOCK: Area['stock'] = {
  mayflynymph: some(18, 30), stoneflynymph: some(8, 14),
  insect: some(16), cicada: some(1), eveningcicada: some(3), acrida: some(2), goldenring: some(2), mayfly: some(14), firefly: some(7), strider: some(6), earthworm: some(4),
  shrimp: some(10, 16), marshshrimp: some(16, 25), nativecrayfish: some(7, 11), streamcrab: some(10, 15), mittencrab: some(2, 3),
  treefrog: some(4, 6), tadpole: some(12, 18, 1), newt: some(3, 5), softshell: some(1, 2), giantsalamander: some(3, 4),
  minnow: some(20, 31, 2), dace: some(22, 33), sweetfish: some(26, 40), fatminnow: some(16, 24), redfin: some(8, 12, 1),
  cherrysalmon: some(7, 10), char: some(2, 3), rainbowtrout: some(3, 5), eel: some(1, 2),
  cobaltgoby: some(8, 12), sculpin: some(6, 9), torrentcatfish: some(4, 6), eyespotperch: some(2, 3),
};

/** 中流。瀬と淵が交互に続く。流れを好む魚が多い */
const MID_STOCK: Area['stock'] = {
  mayflynymph: some(18, 30), stoneflynymph: some(4, 7),
  insect: some(22), cicada: some(2), eveningcicada: some(3), acrida: some(3), darter: some(2), goldenring: some(2), mayfly: some(14), firefly: some(8), strider: some(6), earthworm: some(4),
  shrimp: some(22, 34), marshshrimp: some(10, 16), prawn: some(8, 13), nativecrayfish: some(6, 9), streamcrab: some(7, 11), mittencrab: some(4, 6), redclawcrab: some(3, 5),
  treefrog: some(4, 7), pondfrog: some(3, 5), tadpole: some(14, 22, 1), pondturtle: some(2, 3), softshell: some(2, 3), giantsalamander: some(2, 3),
  minnow: some(72, 110, 5), dace: some(18, 28), sweetfish: some(24, 38), hunter: some(4, 6), bass: some(2, 3),
  fatminnow: some(6, 10), redfin: some(14, 21, 1), goby: some(8, 12), loach: some(4, 7), crucian: some(5, 8, 1), cherrysalmon: some(3, 5), rainbowtrout: some(2, 3), barbel: some(3, 5), eel: some(2, 3), catfish: some(2, 3),
  higai: some(8, 12, 1), pikegudgeon: some(6, 9), eyespotperch: some(2, 3), sleeper: some(2, 3), gigi: some(2, 3),
};

/** 下流。深く濁った、緩い流れ。大きな魚とカメ、カニが住む */
const LOW_STOCK: Area['stock'] = {
  insect: some(20), cicada: some(2), acrida: some(3), darter: some(3), mayfly: some(10), firefly: some(4), strider: some(6), earthworm: some(4),
  shrimp: some(26, 40), prawn: some(12, 18), crayfish: some(6, 9), mittencrab: some(6, 9), redclawcrab: some(5, 7),
  pondfrog: some(4, 6), bullfrog: some(2, 3), tadpole: some(14, 22, 1), pondturtle: some(2, 3), slider: some(3, 5), softshell: some(3, 4), alligatorsnapper: some(1, 1),
  minnow: some(76, 116, 5), hunter: some(5, 8), bass: some(6, 9), apex: some(2, 3),
  ricefish: some(8, 13, 1), moroko: some(8, 13, 1), bitterling: some(6, 10, 1), redfin: some(18, 27, 2), goby: some(10, 15), loach: some(6, 10), crucian: some(10, 15, 1), whitecrucian: some(4, 6, 1),
  barbel: some(4, 6), carp: some(3, 5), eel: some(2, 3), catfish: some(2, 3), taimen: some(2, 3),
  rosybitterling: some(10, 15, 1), higai: some(6, 9, 1), mudgudgeon: some(8, 12), pikegudgeon: some(6, 9), wataka: some(6, 9, 1), gigi: some(3, 4),
};

/** 下流のうち、河口寄りの2区間。海と行き来する魚が上ってくる */
const SEAWARD_STOCK: Area['stock'] = {
  ...LOW_STOCK,
  gizzardshad: some(12, 18, 1), mullet: some(8, 12, 1), maruta: some(4, 6, 1),
  mahaze: some(6, 9), puffer: some(3, 5), seabass: some(2, 3), akame: some(1, 2),
  ponyfish: some(16, 24, 1),
};

/** 川がふくらんだ池。流れのそばに川の魚、岸の茂みと静かな側に池の魚が集まる */
const BASIN_STOCK: Area['stock'] = {
  insect: some(20), cicada: some(3), eveningcicada: some(3), acrida: some(3), darter: some(4), goldenring: some(1), mayfly: some(12), firefly: some(6), strider: some(12), earthworm: some(5),
  divingbeetle: some(5, 8), waterbug: some(3, 5), shrimp: some(27, 40), marshshrimp: some(12, 18), prawn: some(10, 15), crayfish: some(6, 9), mittencrab: some(3, 5), redclawcrab: some(4, 6),
  treefrog: some(5, 7), pondfrog: some(5, 7), bullfrog: some(3, 4), tadpole: some(16, 23, 1), pondturtle: some(3, 4), slider: some(3, 5), softshell: some(3, 4), alligatorsnapper: some(1, 1), newt: some(2, 3),
  minnow: some(28, 43, 2), dace: some(6, 10), ricefish: some(8, 12, 1), moroko: some(22, 34, 2), bitterling: some(11, 16, 1), redfin: some(6, 10, 1), goby: some(6, 9), loach: some(5, 8),
  crucian: some(10, 15, 1), whitecrucian: some(9, 13, 1), hunter: some(12, 17), bass: some(2, 3), barbel: some(3, 5),
  apex: some(2, 3), carp: some(4, 6), eel: some(2, 3), catfish: some(3, 4),
  rosybitterling: some(10, 15, 1),
};

/** 湖。冷たく澄んだ、深く広い水。岸の浅い所に小魚が群れ、沖には大物が数多くいる */
const LAKE_STOCK: Area['stock'] = {
  smelt: some(44, 66, 4),
  insect: some(24), cicada: some(3), eveningcicada: some(3), acrida: some(3), darter: some(4), mayfly: some(12), firefly: some(5), strider: some(10), earthworm: some(4),
  divingbeetle: some(5, 8), waterbug: some(3, 5), shrimp: some(32, 44), marshshrimp: some(18, 28), prawn: some(14, 21), nativecrayfish: some(6, 9),
  treefrog: some(4, 6), pondfrog: some(4, 6), bullfrog: some(2, 3), tadpole: some(16, 24, 2), pondturtle: some(2, 3), softshell: some(2, 3), newt: some(3, 5),
  minnow: some(36, 54, 3), ricefish: some(8, 12, 1), moroko: some(10, 16, 1), bitterling: some(8, 12, 1), redfin: some(8, 12, 1), goby: some(12, 18),
  crucian: some(6, 9, 1), whitecrucian: some(14, 21, 2), hunter: some(13, 18), bass: some(7, 10), rainbowtrout: some(4, 6),
  apex: some(2, 3), carp: some(3, 5), eel: some(2, 3), catfish: some(2, 3), taimen: some(3, 5), barbel: some(2, 3),
  willowgudgeon: some(24, 34, 3), stickleback: some(6, 8, 1), higai: some(5, 7, 1), pikegudgeon: some(4, 5), wataka: some(8, 11, 1), gigi: some(2, 3), kokanee: some(5, 8), lakecatfish: some(1, 2),
};
const LAKE_AT = { x: fromLake(34, -726)[0], z: fromLake(34, -726)[1] } as const;
/** 隣り合う水の生き物が、口の境目を越えて出入りできる長さ */
const BORDER = 10;
/** 岸沿いに曲がって泳ぐ所までは目指さず、見通せる範囲を一度に泳ぐ */
const LAKE_SPAN_ONCE = 130;

export const LAKE: Area = {
  id: 'lake', zone: 'lake', name: '湖', roomy: true,
  width: 330, depth: 400, shoaling: 1.2,
  start: [fromLake(68, -738)[0], LAKE_LEVEL - 16, fromLake(68, -738)[1]],
  stock: LAKE_STOCK,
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
    const [s, n] = branchSpotOf(OUTLET, position.x, position.z) ?? [0, 0];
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

/** 川の、from から to までの水域。course は、本流か、そこへつながるほかの流れ */
function reach(id: AreaId, zone: Reach, name: string, from: number, to: number, shoaling: number, stock: Area['stock'], course: Course = MAIN): Area {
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
  const find = main ? spotOf : (x: number, z: number) => branchSpotOf(course, x, z);
  const spot = (x: number, z: number) => find(x, z) ?? ([Infinity, Infinity] as const);
  return {
    id, zone, name, roomy: zone !== 'brook', width: half * 2, depth: long, shoaling, stock,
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
      // 本流の魚は、ほかの流れや沼の奥へは入らない
      const { x: px, z: pz } = position;
      const aside = main && Math.abs(at[1]) > halfAt(s) + BORDER && (riverAt(px, pz)?.course !== course || inMarsh(px, pz) || inFarm(px, pz));
      const n = aside ? clamp(at[1], -halfAt(s) - BORDER, halfAt(s) + BORDER) : at[1];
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
    holds: (x, z) => !nearPond(x, z) && !inLake(x, z) && !inMarsh(x, z) && !inFarm(x, z) && riverAt(x, z)?.course === course && Math.abs(spot(x, z)[0] - center) < long / 2 + OVERLAP - 2,
    gap(x, z) {
      let nearest = Infinity;
      for (const [ex, ez] of ends) nearest = Math.min(nearest, (ex - x) ** 2 + (ez - z) ** 2);
      return Math.max(0, Math.sqrt(nearest) - half);
    },
  };
}

/** 渓流は滝で、その先は淵と淵の間で分ける。池になった所は、全体で一つにする */
const [R, U, M, D] = [
  [4, 331.5, RAVINE_END[1] - 40], [RAVINE_END[1] - 40, 1200, UPPER_END[1] - 100],
  [UPPER_END[1] - 100, 2060, 2440, 2830, BROAD.from + 20], [BROAD.to, 4200, 4620, 5060, 5470, TIDE.from],
];
const E = [TIDE.from, 6270, LENGTH - 24];
const cut = (at: number[], zone: Exclude<Reach, 'basin' | 'brook'>, name: string, shoaling: number, stocks: readonly Area['stock'][]): Area[] =>
  at.slice(1).map((to, i) => reach(`${zone}${i + 1}`, zone, name, at[i]!, to, shoaling, stocks[i % stocks.length]!));

export const RAVINE = cut(R!, 'ravine', '渓流', 0.42, RAVINE_STOCKS);
export const UPSTREAM = cut(U!, 'upstream', '上流', 0.62, [UPPER_STOCK]);
export const MIDSTREAM = cut(M!, 'midstream', '中流', 0.85, [MID_STOCK, MID_STOCK, MID_STOCK, { ...MID_STOCK, maruta: some(4, 6, 1) }]);
export const BASIN: Area = reach('basin', 'basin', '池', M!.at(-1)!, D![0]!, 1.05, BASIN_STOCK);
export const DOWNSTREAM = cut(D!, 'downstream', '下流', 1, [LOW_STOCK, LOW_STOCK, LOW_STOCK, SEAWARD_STOCK, SEAWARD_STOCK]);

/** 河口。広く浅い干潟と、一筋の深み。エビとカニが多く、海から来る魚と、川を下ってきた大物が集まる */
const TIDE_STOCK: Area['stock'] = {
  insect: some(18), acrida: some(3), darter: some(3), mayfly: some(8), strider: some(5), earthworm: some(3),
  shrimp: some(34, 50), prawn: some(18, 27), mittencrab: some(8, 12), redclawcrab: some(9, 13), pondturtle: some(1, 2), slider: some(2, 3), softshell: some(2, 3),
  redfin: some(32, 48, 3), crucian: some(8, 12, 1),
  barbel: some(5, 7), carp: some(3, 5), eel: some(4, 6), taimen: some(2, 3),
  gizzardshad: some(36, 54, 2), halfbeak: some(24, 36, 2), mullet: some(12, 18, 1), maruta: some(6, 9, 1),
  mahaze: some(14, 21), puffer: some(8, 12), blackbream: some(5, 8), seabass: some(3, 5), akame: some(2, 3),
  ponyfish: some(36, 54, 2), biringo: some(24, 36, 2),
};
export const ESTUARY = cut(E, 'estuary', '河口', 0.55, [TIDE_STOCK]);

/** 小川。浅く細く、大きな魚は入ってこない。小さな生き物の隠れ家 */
const BROOK_STOCK: Area['stock'] = {
  mayflynymph: some(6, 10),
  insect: some(9), cicada: some(1), eveningcicada: some(2), acrida: some(1), goldenring: some(1), mayfly: some(7), firefly: some(9), strider: some(5), earthworm: some(4),
  marshshrimp: some(20, 30), streamcrab: some(9, 13), nativecrayfish: some(4, 6), treefrog: some(5, 7), tadpole: some(12, 18, 1), newt: some(3, 5), salamander: some(2, 3),
  ricefish: some(18, 27, 2), fatminnow: some(8, 12), goby: some(5, 8), loach: some(6, 9),
  stickleback: some(8, 12, 1), oilybitterling: some(5, 8, 1), fieldgudgeon: some(6, 9, 1), hotokeloach: some(7, 10, 1), sleeper: some(1, 2),
};
export const BROOKLET: Area = reach('brook', 'brook', '小川', 5, 300, 0.12, BROOK_STOCK, BROOK);

const FARM_STOCK: Area['stock'] = {
  insect: some(18), acrida: some(5), darter: some(6), goldenring: some(1), mayfly: some(5), firefly: some(7), strider: some(10), earthworm: some(7),
  divingbeetle: some(7, 11), waterbug: some(5, 8), shrimp: some(10, 16), marshshrimp: some(20, 30), prawn: some(10, 15), crayfish: some(12, 18),
  treefrog: some(8, 12), pondfrog: some(9, 13), tadpole: some(26, 38, 2), pondturtle: some(2, 3), newt: some(4, 6),
  ricefish: some(34, 50, 3), moroko: some(22, 33, 2), bitterling: some(8, 12, 1), loach: some(14, 20), crucian: some(7, 11, 1), catfish: some(1, 2),
  mosquitofish: some(14, 18, 2), goldenmoroko: some(14, 18, 2), rosybitterling: some(8, 10, 1), fieldgudgeon: some(12, 16, 1), swampeel: some(2, 3),
};
/** 田の並ぶ所の箱。その前に用水路、後ろに排水路を、長さの向きにつなげて数える */
const PADDY = { minX: -138, maxX: 28, minZ: 148, maxZ: 380 } as const;
const [LEAD_IN, PLOTS, LEAD_OUT] = [80, PADDY.maxZ - PADDY.minZ, DITCH.to - 24];
const FARM_LONG = LEAD_IN + PLOTS + LEAD_OUT;
/** 用水路は、ここまでを田の手前とみなす */
const TURN_IN = DITCH.from + LEAD_IN;
/** そこから陸を挟まず、まっすぐ泳いで行けるか。need は、要る水の深さ */
const straightSwim = (ax: number, az: number, bx: number, bz: number, need: number): boolean => {
  const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / 3);
  for (let i = 1; i < steps; i++) {
    const [x, z] = [ax + ((bx - ax) * i) / steps, az + ((bz - az) * i) / steps];
    if (waterAt(x, z) - floorHeight(x, z) < need) return false;
  }
  return true;
};
/** 用水路と、田んぼと、排水路。人の作った、浅く温かい水。餌が多く、大きな敵は少ない */
export const FARM: Area = {
  id: 'farm', zone: 'farm', name: '田んぼ', roomy: false,
  width: PADDY.maxX - PADDY.minX, depth: FARM_LONG, shoaling: 0.15,
  start: [CANAL.pointAt(150)[0], FARM_LEVEL - 4, CANAL.pointAt(150)[1]],
  stock: FARM_STOCK,
  place(u, v) {
    const at = (v + 0.5) * FARM_LONG;
    if (at < LEAD_IN) return CANAL.pointAt(DITCH.from + at, u * 1.8 * CANAL.halfAt(DITCH.from + at));
    if (at < LEAD_IN + PLOTS) return [PADDY.minX + (u + 0.5) * (PADDY.maxX - PADDY.minX), PADDY.minZ + at - LEAD_IN];
    const s = 24 + at - LEAD_IN - PLOTS;
    return DRAIN.pointAt(s, u * 1.8 * DRAIN.halfAt(s));
  },
  within(x, z, span = SPAN) {
    const v = this.share(x, z)[1];
    return [Math.max(EVERYWHERE[0], v - span / FARM_LONG), Math.min(EVERYWHERE[1], v + span / FARM_LONG)];
  },
  linked: (ax, az, bx, bz) => straightSwim(ax, az, bx, bz, 1.4),
  share(x, z) {
    const long = (at: number) => clamp(at / FARM_LONG - 0.5, -0.5, 0.5);
    const across = (n: number, half: number) => clamp(n / (1.8 * half), -0.5, 0.5);
    const [cs, cn] = branchSpotOf(CANAL, x, z) ?? [0, Infinity];
    if (cs < TURN_IN && Math.abs(cn) < CANAL.halfAt(cs) + 6) return [across(cn, CANAL.halfAt(cs)), long(cs - DITCH.from)];
    const [ds, dn] = branchSpotOf(DRAIN, x, z) ?? [0, Infinity];
    if (ds > 24 && Math.abs(dn) < DRAIN.halfAt(ds) + 6) return [across(dn, DRAIN.halfAt(ds)), long(LEAD_IN + PLOTS + ds - 24)];
    return [clamp((x - PADDY.minX) / (PADDY.maxX - PADDY.minX) - 0.5, -0.5, 0.5), long(LEAD_IN + clamp(z - PADDY.minZ, 0, PLOTS))];
  },
  fence(position) {
    const { x, z } = position;
    const [cs, cn] = branchSpotOf(CANAL, x, z) ?? [Infinity, 0];
    if (cs < DITCH.from - BORDER) return void ([position.x, position.z] = CANAL.pointAt(DITCH.from - BORDER, clamp(cn, -CANAL.halfAt(cs), CANAL.halfAt(cs))));
    const [ds, dn] = branchSpotOf(DRAIN, x, z) ?? [0, 0];
    if (ds > DITCH.to + BORDER) [position.x, position.z] = DRAIN.pointAt(DITCH.to + BORDER, clamp(dn, -DRAIN.halfAt(ds), DRAIN.halfAt(ds)));
  },
  washed: (x, z) => (branchSpotOf(DRAIN, x, z)?.[0] ?? 0) > DITCH.to - 6 || (branchSpotOf(CANAL, x, z)?.[0] ?? 0) > CANAL.plan.length - 30,
  middle(x, z) {
    const [dx, dz] = [floorHeight(x + 1.5, z) - floorHeight(x - 1.5, z), floorHeight(x, z + 1.5) - floorHeight(x, z - 1.5)];
    const steep = Math.hypot(dx, dz);
    return steep > 0.05 ? [x - (dx / steep) * 5, z - (dz / steep) * 5] : [(PADDY.minX + PADDY.maxX) / 2, (PADDY.minZ + PADDY.maxZ) / 2];
  },
  holds: inFarm,
  gap: (x, z) => Math.min(...[CANAL.pointAt(DITCH.from), DRAIN.pointAt(100), DRAIN.pointAt(DITCH.to)].map(([px, pz]) => Math.hypot(px - x, pz - z)), Math.max(0, -farmInshore(x, z))),
};

/** 沼。濁って温かく、餌が多い。ヨシの陰に、カムルチーとナマズが潜む */
const MARSH_STOCK: Area['stock'] = {
  insect: some(24), acrida: some(3), darter: some(6), mayfly: some(8), firefly: some(5), strider: some(14), earthworm: some(5),
  divingbeetle: some(8, 12), waterbug: some(5, 8), shrimp: some(26, 38), marshshrimp: some(16, 24), prawn: some(16, 24), crayfish: some(16, 24), redclawcrab: some(3, 5),
  treefrog: some(5, 7), pondfrog: some(8, 12), bullfrog: some(4, 6), tadpole: some(24, 36, 2), pondturtle: some(3, 5), slider: some(4, 6), softshell: some(4, 6), alligatorsnapper: some(2, 2), newt: some(2, 3),
  ricefish: some(24, 36, 3), moroko: some(34, 51, 3), bitterling: some(20, 30, 2), loach: some(12, 18),
  crucian: some(14, 21, 2), whitecrucian: some(8, 12, 1), hunter: some(4, 6), apex: some(5, 7), carp: some(4, 6), eel: some(3, 5), catfish: some(5, 7),
  mosquitofish: some(12, 18, 1), rosybitterling: some(10, 15, 1), mudgudgeon: some(10, 15), sleeper: some(3, 5), wataka: some(6, 9, 1), swampeel: some(3, 4),
};
const [MARSH_WIDE, MARSH_LONG] = [MARSH_BOX.maxX - MARSH_BOX.minX - 60, MARSH_BOX.maxZ - MARSH_BOX.minZ - 60];
const MARSH_AT = { x: (MARSH_BOX.minX + MARSH_BOX.maxX) / 2, z: (MARSH_BOX.minZ + MARSH_BOX.maxZ) / 2 } as const;
export const MARSH: Area = {
  id: 'marsh', zone: 'marsh', name: '沼', roomy: true,
  width: MARSH_WIDE, depth: MARSH_LONG, shoaling: 0.36,
  start: [HOLE.x, MARSH_LEVEL - 6, HOLE.z],
  stock: MARSH_STOCK,
  place(u, v) {
    const [x, z] = [MARSH_AT.x + u * MARSH_WIDE, MARSH_AT.z + v * MARSH_LONG];
    // 箱の角は、川や陸にかかる。そこを指したら、深みのまわりに置く
    return inMarsh(x, z) && marshInshore(x, z) > 0 ? [x, z] : [HOLE.x + u * HOLE.wide * 2.4, HOLE.z + v * HOLE.long * 2.4];
  },
  within(_x, z, span = SPAN) {
    const at = clamp((z - MARSH_AT.z) / MARSH_LONG, ...EVERYWHERE);
    return [Math.max(EVERYWHERE[0], at - span / MARSH_LONG), Math.min(EVERYWHERE[1], at + span / MARSH_LONG)];
  },
  linked(ax, az, bx, bz) {
    if (Math.hypot(bx - ax, bz - az) > LAKE_SPAN_ONCE) return false;
    for (let t = 0.1; t < 1; t += 0.1) if (marshFloor(ax + (bx - ax) * t, az + (bz - az) * t) > MARSH_LEVEL - 1.4) return false;
    return true;
  },
  share: (x, z) => [clamp((x - MARSH_AT.x) / MARSH_WIDE, -0.5, 0.5), clamp((z - MARSH_AT.z) / MARSH_LONG, -0.5, 0.5)],
  fence(position) {
    const { x, z } = position;
    const [s, n] = spotOf(x, z) ?? [0, -Infinity];
    const shore = -MAIN.halfAt(s) + BORDER;
    if (n > shore) return void ([position.x, position.z] = MAIN.pointAt(s, shore));
    const [ds, dn] = branchSpotOf(DRAIN, x, z) ?? [Infinity, 0];
    if (ds < DITCH.to - BORDER && Math.abs(dn) < DRAIN.halfAt(ds) + 6) [position.x, position.z] = DRAIN.pointAt(DITCH.to - BORDER, clamp(dn, -DRAIN.halfAt(ds), DRAIN.halfAt(ds)));
  },
  washed: (x, z) => marshInshore(x, z) < 1,
  middle(x, z) {
    const [dx, dz] = [marshInshore(x + 5, z) - marshInshore(x - 5, z), marshInshore(x, z + 5) - marshInshore(x, z - 5)];
    const steep = Math.hypot(dx, dz);
    return steep > 0.5 ? [x + (dx / steep) * 10, z + (dz / steep) * 10] : [HOLE.x, HOLE.z];
  },
  holds: inMarsh,
  gap: (x, z) => Math.max(0, -marshInshore(x, z)),
};

/** 湖から流れ出る川。小さな流れで、大物は少なく、小魚とエビが多い */
const OUTLET_STOCK: Area['stock'] = {
  mayflynymph: some(10, 17), stoneflynymph: some(5, 9),
  insect: some(12), cicada: some(1), eveningcicada: some(2), acrida: some(2), darter: some(2), mayfly: some(9), firefly: some(6), strider: some(5), earthworm: some(3),
  shrimp: some(16, 24), marshshrimp: some(10, 16), prawn: some(5, 8), nativecrayfish: some(4, 6), streamcrab: some(4, 6),
  treefrog: some(4, 6), pondfrog: some(2, 3), tadpole: some(12, 18, 1), pondturtle: some(1, 2),
  minnow: some(18, 27, 2), dace: some(10, 15), sweetfish: some(6, 9), hunter: some(3, 5), bass: some(2, 3),
  fatminnow: some(5, 8), redfin: some(8, 12, 1), goby: some(6, 9), loach: some(4, 6), crucian: some(4, 6, 1), cherrysalmon: some(3, 5),
  stickleback: some(10, 15, 1), oilybitterling: some(10, 15, 1), hotokeloach: some(6, 9, 1), eyespotperch: some(3, 5),
};
export const OUTFLOW: Area = reach('outlet', 'midstream', '湖から出る川', DOOR, JOINED, 0.6, OUTLET_STOCK, OUTLET);

/** 本流の水域。上流から順に並ぶ */
const RIVER = [...RAVINE, ...UPSTREAM, ...MIDSTREAM, BASIN, ...DOWNSTREAM, ...ESTUARY];
/** それぞれの水域が始まる道のり */
const STARTS = [...R!.slice(0, -1), ...U!.slice(0, -1), ...M!, ...D!.slice(0, -1), ...E.slice(0, -1)];

export const AREAS: readonly Area[] = [POND, LAKE, OUTFLOW, BROOKLET, FARM, MARSH, ...RIVER];

export const areaOf = (id: AreaId): Area => AREAS.find((a) => a.id === id)!;

/** その場所がどの水域か */
export function areaAt(x: number, z: number): Area {
  if (nearPond(x, z)) return POND;
  if (inLake(x, z)) return LAKE;
  if (inFarm(x, z)) return FARM;
  if (inMarsh(x, z)) return MARSH;
  const course = riverAt(x, z)?.course;
  if (course === OUTLET) return OUTFLOW;
  if (course === BROOK) return BROOKLET;
  const s = spotOf(x, z)?.[0] ?? 0;
  let i = STARTS.length - 1;
  while (i > 0 && s < STARTS[i]!) i--;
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
