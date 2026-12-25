import type { Hunt } from '../rules/appetite';

export type SpeciesId = 'insect' | 'shrimp' | 'minnow' | 'dace' | 'sweetfish' | 'hunter' | 'bass' | 'apex';

/** 生まれてから死ぬまで。時間は秒、体長は cm */
export interface Life {
  /** 生まれたときと、産めるようになる体長 */
  readonly birth: number;
  readonly mature: number;
  /** 満腹のまま成熟するまでの秒数 */
  readonly matureTime: number;
  /** 空腹で活力の最大値が減る速さ（毎秒） */
  readonly hunger: number;
  /** 一度に産む数と、両親がそれぞれ失う活力の最大値、次に産めるまでの秒数 */
  readonly brood: number;
  readonly cost: number;
  readonly rest: number;
  /** 土台の餌（水底では藻、水中ではプランクトン）を食べる速さ（毎秒）。体長が until を超えると食べない */
  readonly graze: { readonly rate: number; readonly until: number };
  /** 混み合うと産まない。池にこの数がいれば増えない */
  readonly crowd: number;
}

export interface Species {
  readonly id: SpeciesId;
  readonly name: string;
  /** 図鑑に載せる説明 */
  readonly note: string;
  /** 動き方。surface は水面を滑り、bottom は水底を這い、swim は泳ぐ */
  readonly motion: 'surface' | 'bottom' | 'swim';
  /** 大人の体長の範囲（cm） */
  readonly size: readonly [min: number, max: number];
  /** 池での、始めたときの数。虫は、減ると空から落ちてきてこの数に戻る。ほかの水域の数は world/areas.ts にある */
  readonly population: number;
  /** ふだんいる高さの範囲（水底が 2 前後、水面が 30） */
  readonly height: readonly [min: number, max: number];
  /** 水底がこれより高い、浅い瀬だけを行き先に選ぶ */
  readonly shallows?: number;
  readonly cruise: number;
  /** 追うとき、逃げるときの速さ */
  readonly burst: number;
  /** 獲物が見える距離 */
  readonly sight: number;
  /** 天敵に気づいて逃げ始める距離 */
  readonly alarm: number;
  readonly diet: readonly SpeciesId[];
  /** どれだけ腹が減ると狩りをするか。獲物を食べない種は null。小さな種はまめに食べ、大きな種ほど待つ。産める値（CONFIG.life.breedAt）を大きく下回るまで待たせると、子が産まれず絶えやすい */
  readonly hunt: Hunt | null;
  /** 大人がプレイヤーに噛みついたときに、活力の最大値を削る量 */
  readonly damage: number;
  /** 群れの数。0 なら単独 */
  readonly schools: number;
  /** 石や水底に生えた藻を、口で削り取って食べるか */
  readonly scrapes?: boolean;
  /** なければ、育ちも産みもせず、腹も減らない */
  readonly life: Life | null;
}

const ALWAYS = Infinity;

export const SPECIES: readonly Species[] = [
  {
    id: 'insect', name: 'トノサマバッタ',
    note: '岸から水に落ちて、もがいている。緑のものと、褐色のものがいる。水面の波紋が目印。',
    motion: 'surface', size: [3, 5], population: 19, height: [30, 30],
    cruise: 0.5, burst: 1.6, sight: 0, alarm: 0, diet: [], hunt: null, damage: 0, schools: 0, life: null,
  },
  {
    id: 'shrimp', name: 'テナガエビ',
    note: '体ほどもある長いはさみ脚で、水底の藻や死骸を食べる。驚くと後ろへ跳ねて砂に潜る。そっと近づくこと。',
    motion: 'bottom', size: [5, 8], population: 26, height: [0, 8],
    cruise: 0.5, burst: 9, sight: 0, alarm: 5, diet: [], hunt: null, damage: 0, schools: 0,
    life: { birth: 2, mature: 5, matureTime: 60, hunger: 0.29, brood: 2, cost: 46, rest: 30, graze: { rate: 2.5, until: ALWAYS }, crowd: 40 },
  },
  {
    id: 'minnow', name: 'オイカワ',
    note: '銀色の群れで泳ぎ回る。育った雄は青緑と朱に色づく。散ったところを1匹に絞って追う。',
    motion: 'swim', size: [6, 10], population: 96, height: [9, 27],
    cruise: 3, burst: 8.5, sight: 9, alarm: 8, diet: ['insect'], hunt: { from: 95, full: 80 }, damage: 0, schools: 6,
    life: { birth: 2.5, mature: 6, matureTime: 58, hunger: 0.2, brood: 3, cost: 43, rest: 106, graze: { rate: 2.3, until: ALWAYS }, crowd: 150 },
  },
  {
    id: 'dace', name: 'カワムツ',
    note: 'えらから尾まで続く、太い紺の帯が目印。オイカワの群れを追う。小さいうちは、こちらが追われる側になる。',
    motion: 'swim', size: [10, 14], population: 22, height: [8, 26],
    cruise: 3.1, burst: 9.6, sight: 12, alarm: 11, diet: ['insect', 'shrimp', 'minnow'], hunt: { from: 85, full: 60 }, damage: 25, schools: 0,
    life: { birth: 3.5, mature: 10, matureTime: 100, hunger: 0.25, brood: 3, cost: 45, rest: 130, graze: { rate: 1.6, until: 7 }, crowd: 32 },
  },
  {
    id: 'sweetfish', name: 'アユ',
    note: '胸の後ろの黄色い斑と、大きな背びれが目印。川の浅瀬で流れに頭を向け、石の藻をはむ。池にはいない。',
    motion: 'swim', size: [13, 19], population: 0, height: [0, 27], shallows: 13,
    cruise: 3.4, burst: 10.4, sight: 0, alarm: 11, diet: [], hunt: null, damage: 0, schools: 0, scrapes: true,
    life: { birth: 4, mature: 12, matureTime: 110, hunger: 0.22, brood: 3, cost: 44, rest: 150, graze: { rate: 2, until: ALWAYS }, crowd: 1 },
  },
  {
    id: 'hunter', name: 'ブルーギル',
    note: 'えらの後ろの黒い耳と、暗い横帯が目印。虫も小魚も食べる働き者。体が近い大きさなら無視される。',
    motion: 'swim', size: [15, 22], population: 11, height: [6, 25],
    cruise: 3.2, burst: 10.5, sight: 15, alarm: 13, diet: ['insect', 'shrimp', 'minnow', 'dace', 'sweetfish'], hunt: { from: 75, full: 50 }, damage: 35, schools: 0,
    life: { birth: 5, mature: 15, matureTime: 143, hunger: 0.23, brood: 3, cost: 46, rest: 240, graze: { rate: 1.6, until: 8 }, crowd: 15 },
  },
  {
    id: 'bass', name: 'ハス',
    note: '「へ」の字に裂けた大きな口で、ブルーギルまで丸呑みにする。腹が減ると、しつこく獲物を探し回る。',
    motion: 'swim', size: [24, 34], population: 5, height: [6, 22],
    cruise: 3.1, burst: 11.8, sight: 18, alarm: 14, diet: ['shrimp', 'minnow', 'dace', 'sweetfish', 'hunter'], hunt: { from: 65, full: 42 }, damage: 42, schools: 0,
    life: { birth: 6.5, mature: 24, matureTime: 195, hunger: 0.2, brood: 2, cost: 45, rest: 240, graze: { rate: 1.6, until: 11 }, crowd: 7 },
  },
  {
    id: 'apex', name: 'カムルチー',
    note: 'ライギョとも呼ばれる、池でいちばん大きな魚。体に並ぶ黒い斑紋が見えたら、水草か岩陰へ。',
    motion: 'swim', size: [35, 50], population: 2, height: [6, 18],
    cruise: 3, burst: 13, sight: 22, alarm: 14, diet: ['minnow', 'dace', 'sweetfish', 'hunter', 'bass'], hunt: { from: 64, full: 40 }, damage: 50, schools: 0,
    life: { birth: 8, mature: 35, matureTime: 245, hunger: 0.18, brood: 2, cost: 37, rest: 228, graze: { rate: 1.6, until: 13 }, crowd: 3 },
  },
];

export function speciesOf(id: SpeciesId): Species {
  return SPECIES.find((s) => s.id === id)!;
}
