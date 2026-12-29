import { CONFIG } from '../config';

/** 個体として描かない餌。付着藻類、プランクトン、底生小動物、有機物（落ち葉や死骸の砕けたもの） */
export const FOODS = ['algae', 'plankton', 'benthos', 'detritus'] as const;
export type Food = (typeof FOODS)[number];

/** 見えない餌の好み。合わせて 1 になる割合で書く */
export type Menu = Readonly<Partial<Record<Food, number>>>;

/** 見えない餌の食べ方 */
export interface Graze {
  /** 食べる速さ（毎秒） */
  readonly rate: number;
  /** 体長がこれを超えると、獲物を狩って暮らすようになる */
  readonly until: number;
  /** until を超えてからの食べる速さ。腹の足しにはなるが、これだけでは暮らせない。省けば食べない */
  readonly later?: number;
  readonly eats: Menu;
  /** 生まれてしばらくの間の好み。省けば eats と同じ */
  readonly fry?: Menu;
}

/** その体長での、見えない餌を食べる速さ */
export const grazeRate = ({ rate, until, later = 0 }: Graze, size: number): number => (size <= until ? rate : later);

/** その体長での好み。口が小さいうちは、小さな餌に頼る */
export const menuOf = ({ eats, fry }: Graze, size: number, mature: number): Menu => (fry && size < mature * CONFIG.life.forage.fry ? fry : eats);

/** 好みのうち、水底や石の上にある餌の割合 */
export const bedShare = ({ algae = 0, benthos = 0, detritus = 0 }: Menu): number => algae + benthos + detritus;
