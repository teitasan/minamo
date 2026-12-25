import type { SpeciesId } from '../creatures/species';

/** 獲物に似せたルアー。食いつくまでは、本物とまったく同じ姿で描く。数を絞り、どれも動きで見破れるようにする */
export interface Lure {
  /** 似せている生き物 */
  readonly id: SpeciesId;
  readonly name: string;
  /** 図鑑に載せる説明。見破り方を書く */
  readonly note: string;
  /** 狙うプレイヤーの体長（cm） */
  readonly aimsAt: readonly [min: number, max: number];
  /** ルアーの体長の範囲（cm） */
  readonly size: readonly [min: number, max: number];
  /** 引かれる速さ */
  readonly speed: number;
}

export const LURES: readonly Lure[] = [
  {
    id: 'insect', name: 'バッタのルアー',
    note: '本物は気ままに漂う。まっすぐ岸へ、同じ拍子で跳ねるなら偽物。',
    aimsAt: [0, 18], size: [4, 5], speed: 2.4,
  },
  {
    id: 'minnow', name: 'オイカワのルアー',
    note: '本物は群れで泳ぐ。1匹だけで、進んでは止まるなら偽物。',
    aimsAt: [0, 32], size: [7, 10], speed: 4.2,
  },
  {
    id: 'shrimp', name: 'テナガエビのルアー',
    note: '本物は近づくと後ろへ跳ね、砂に潜る。逃げずに同じ拍子で跳ね続けるなら偽物。',
    aimsAt: [0, 24], size: [5, 7.5], speed: 3.4,
  },
  {
    id: 'hunter', name: 'ブルーギルのルアー',
    note: '近づいても逃げないブルーギルはいない。慌てて噛まず、口元の糸が光らないか見ること。',
    aimsAt: [28, Infinity], size: [16, 22], speed: 5,
  },
];

/** プレイヤーの体長で狙ってくるルアーから、一つ選ぶ */
export function chooseLure(playerSize: number, random: () => number): Lure {
  const fits = LURES.filter(({ aimsAt: [min, max] }) => playerSize >= min && playerSize < max);
  return fits[Math.floor(random() * fits.length)]!;
}
