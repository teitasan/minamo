import { CONFIG } from '../config';
import type { Species, SpeciesId } from '../creatures/species';
import type { Trait } from '../rules/lineage';
import { riverCenter } from './terrain';

const { width, depth, waterLevel } = CONFIG.world;
const R = CONFIG.river;

export type AreaId = 'pond' | 'midstream';

/** その水域での、始めの数、これ以上は増えない数、群れの数 */
export interface Stock {
  readonly population: number;
  readonly crowd: number;
  readonly schools: number;
}

/** 一つの生態系が回る水域 */
export interface Area {
  readonly id: AreaId;
  readonly name: string;
  /** 囲む箱の中心と大きさ */
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly depth: number;
  /** ここで生まれた子が泳ぎ始める場所 */
  readonly start: readonly [x: number, y: number, z: number];
  /** 住む種。なければ、種のデータにある数（池の値）を使う */
  readonly stock: Partial<Record<SpeciesId, Stock>> | null;
  /** ここで出会う相手が持っていることの多い力 */
  readonly gift: Trait | null;
  /** 岸から離れるときに目指す、水域の真ん中 */
  middle(z: number): readonly [x: number, z: number];
  /** プレイヤーがこの水域の生き物に狙われる範囲にいるか。水路の途中はどちらでもない */
  holds(x: number): boolean;
}

export const POND: Area = {
  id: 'pond', name: '池',
  x: 0, z: 0, width, depth,
  start: [0, waterLevel * 0.6, 0],
  stock: null,
  gift: null,
  middle: () => [0, 0],
  holds: (x) => x < 62,
};

export const MIDSTREAM: Area = {
  id: 'midstream', name: '中流',
  x: R.x, z: 0, width: (R.bend + R.half) * 2, depth: R.length,
  start: [riverCenter(0), waterLevel * 0.6, 0],
  stock: {
    insect: { population: 22, crowd: 0, schools: 0 },
    cicada: { population: 2, crowd: 0, schools: 0 },
    eveningcicada: { population: 3, crowd: 0, schools: 0 },
    acrida: { population: 3, crowd: 0, schools: 0 },
    darter: { population: 2, crowd: 0, schools: 0 },
    goldenring: { population: 2, crowd: 0, schools: 0 },
    mayfly: { population: 14, crowd: 0, schools: 0 },
    firefly: { population: 8, crowd: 0, schools: 0 },
    strider: { population: 6, crowd: 0, schools: 0 },
    earthworm: { population: 4, crowd: 0, schools: 0 },
    shrimp: { population: 22, crowd: 34, schools: 0 },
    marshshrimp: { population: 10, crowd: 16, schools: 0 },
    prawn: { population: 8, crowd: 13, schools: 0 },
    nativecrayfish: { population: 6, crowd: 9, schools: 0 },
    streamcrab: { population: 7, crowd: 11, schools: 0 },
    mittencrab: { population: 4, crowd: 6, schools: 0 },
    redclawcrab: { population: 3, crowd: 5, schools: 0 },
    treefrog: { population: 4, crowd: 7, schools: 0 },
    pondfrog: { population: 3, crowd: 5, schools: 0 },
    tadpole: { population: 14, crowd: 22, schools: 1 },
    pondturtle: { population: 2, crowd: 3, schools: 0 },
    softshell: { population: 2, crowd: 3, schools: 0 },
    giantsalamander: { population: 2, crowd: 3, schools: 0 },
    minnow: { population: 72, crowd: 110, schools: 5 },
    dace: { population: 18, crowd: 28, schools: 0 },
    sweetfish: { population: 24, crowd: 38, schools: 0 },
    hunter: { population: 10, crowd: 14, schools: 0 },
    bass: { population: 4, crowd: 6, schools: 0 },
  },
  gift: 'swim',
  middle: (z) => [riverCenter(z), z],
  holds: (x) => x > 88,
};

export const AREAS: readonly Area[] = [POND, MIDSTREAM];

export const areaOf = (id: AreaId): Area => AREAS.find((a) => a.id === id)!;

/** その場所がどの水域か。水路は、近い方の水域に含める */
export const areaAt = (x: number): Area => (x > 78 ? MIDSTREAM : POND);

const NONE: Stock = { population: 0, crowd: 0, schools: 0 };

/** その水域での、その種の数 */
export function stockOf({ stock }: Area, { id, population, schools, life }: Species): Stock {
  return stock ? (stock[id] ?? NONE) : { population, schools, crowd: life?.crowd ?? 0 };
}
