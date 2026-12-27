import { CONFIG } from '../../config';

/**
 * 川の設計図。人が決めるのはここだけで、瀬と淵、断面、流れの速さ、底の質は、ここから導く（course.ts）。
 * 位置は、川の線に沿って上流から測った道のり s と、線からの隔たり n（下流を向いて左が正）で表す。1 = 10cm
 */

/** 一本の川を作るのに要る、すべての数。本流と、湖から流れ出る川が、それぞれ持つ */
export interface Plan {
  readonly length: number;
  /** 線を置く基準。道のり at を、世界の center に合わせる。turned なら、そこで +Z へ流れるように全体を回す */
  readonly pin: { readonly at: number; readonly center: readonly [x: number, z: number]; readonly turned: boolean };
  /** この道のりより上流にある曲がりの落差を足した高さが、水面の始まりになる。そこで池と同じ高さになる */
  readonly pooled: number;
  readonly ravineEnd: readonly [number, number];
  readonly midEnd: readonly [number, number];
  /** 渓流の荒れた線から、曲がりの続く線へ移る区間 */
  readonly tamed: readonly [number, number];
  readonly mid: { readonly width: number; readonly riffle: number; readonly water: number };
  readonly low: { readonly width: number; readonly riffle: number; readonly water: number };
  /** 淵が、曲がりの頂点より下流へずれる長さ */
  readonly lag: number;
  /** 曲がりの内側の、砂州の幅 */
  readonly bar: number;
  /** 両端が、別の水につながっているか。そうでなければ、底が上がって行き止まりになる */
  readonly through: boolean;
  /** 幅の広がる所。位置、及ぶ長さ、広がる割合 */
  readonly flares: readonly (readonly [at: number, reach: number, more: number])[];
  readonly turns: readonly Turn[];
  readonly steps: readonly Step[];
  readonly bulges: typeof BULGES;
  readonly isles: typeof ISLES;
  readonly boulders: typeof BOULDERS;
  readonly logs: typeof LOGS;
}

/** 川の長さ */
export const LENGTH = 4600;
/** 渓流が中流に変わる区間と、中流が下流に変わる区間 */
export const RAVINE_END = [650, 750] as const;
export const MID_END = [2400, 2600] as const;
/** 池の口の前。川の線を置く基準にする */
export const MOUTH = 1672;
/** 池の口で、岸が途切れる区間 */
export const MOUTH_SPAN = [1645, 1740] as const;

/** 中流と下流の川幅、瀬の一番浅い所の深さ、流れる水の量 */
export const MID = { width: 90, riffle: 5, water: 2400 } as const;
export const LOW = { width: 110, riffle: 15, water: 3600 } as const;

/** 曲がりの切り替わり。流れはここで反対の岸へ渡り、浅い瀬になる */
export interface Turn {
  readonly at: number;
  /** ここでの流れの向き（ラジアン）。大きいほど左を向く */
  readonly heading: number;
  /** ここで下がる水面の高さ */
  readonly drop: number;
  /** 手前の曲がりにできる淵の、一番深い所 */
  readonly pool: number;
  /**
   * 手前の切り替わりからここまで（0〜1）のうち、曲がる範囲。その前後は、まっすぐ流れる。
   * 狭いほど急に折れる。なければ、全体を使ってゆるく曲がる
   */
  readonly bend?: readonly [from: number, to: number];
}
export const TURNS: readonly Turn[] = [
  { at: 690, heading: -0.5, drop: 0, pool: 0 },
  { at: 960, heading: 0.8, drop: 3.4, pool: 22 },
  { at: 1380, heading: -0.6, drop: 2.7, pool: 19 },
  { at: 1930, heading: 0.95, drop: 3.6, pool: 27 },
  { at: 2420, heading: -0.7, drop: 2.9, pool: 22 },
  { at: 3000, heading: 1.15, drop: 0.5, pool: 31 },
  { at: 3800, heading: -1.35, drop: 0.5, pool: 37 },
  { at: 4500, heading: 1, drop: 0.5, pool: 32 },
  { at: 5100, heading: -1, drop: 0, pool: 30 },
];

/**
 * 渓流の段。run が 0 なら、跳ばないと上れない滝。あれば、その長さをかけて下る早瀬で、泳いで上れる。
 * skew は、段が川を斜めに横切る傾き。
 * 滝は二つだけ。一番上の大滝は川の果てで、大人（40cm）にならないと越えられない。中ほどの滝は、アマゴとヤマメのすむ所を分ける
 */
export interface Step {
  readonly at: number;
  readonly drop: number;
  readonly run: number;
  readonly skew: number;
}
export const STEPS: readonly Step[] = [
  { at: 78, drop: 14, run: 0, skew: 0.12 },
  { at: 190, drop: 4, run: 46, skew: 0 },
  { at: 330, drop: 7, run: 0, skew: -0.26 },
  { at: 412, drop: 3, run: 40, skew: 0.15 },
  { at: 474, drop: 3, run: 42, skew: -0.15 },
  { at: 662, drop: 4, run: 34, skew: 0 },
];
/**
 * 渓流の広がる所と狭まる所。位置、及ぶ長さ、川幅の半分の増減、深さの増減。
 * 上流から、源流の淵、大滝の滝つぼ、岩壁に挟まれた廊下、中ほどの滝の滝つぼ、大岩の早瀬、広く緩いトロ場
 */
export const BULGES: readonly (readonly [at: number, reach: number, more: number, deeper: number])[] = [
  [38, 28, 5, 2], [122, 36, 11, 0], [184, 16, -2, 0], [276, 38, -6.5, 5], [350, 20, 9, 0], [396, 14, -2, 0], [464, 44, 4, 0], [574, 46, 10, 2], [640, 18, -4, 0],
];

/** 中州。位置と、長さと幅の半分 */
export const ISLES: readonly (readonly [s: number, n: number, long: number, wide: number])[] = [[1405, 6, 78, 17]];

/** 名のある大岩。位置と半径。まわりを掘り、下流に砂をためる */
export const BOULDERS: readonly (readonly [s: number, n: number, r: number])[] = [
  // 渓流の、大岩の早瀬。岩の裏のよどみをつないで上る
  [404, -9, 4.2], [424, 7, 5], [437, -6, 3.6], [452, 12, 4], [462, -1, 4.8], [482, -11, 5], [493, 5, 3.8], [507, -3, 4.4], [521, 11, 4.6],
  [2150, 33, 15], [2205, 22, 9], [1180, 26, 9], [1000, -18, 5], [985, 12, 6], [1035, 4, 4], [1950, 14, 6], [1975, -20, 5], [1905, -8, 4],
  [2440, 10, 5], [2465, -16, 4], [860, -24, 8], [3420, 30, 10],
];

/** 倒木。根元の位置、長さ、沖への向き（流れの向きが 0）。下を掘る */
export const LOGS: readonly (readonly [s: number, n: number, long: number, way: number])[] = [
  [1590, -46, 46, 0.9], [1745, -44, 38, 0.6], [2730, -54, 60, 0.7], [2690, -52, 40, 1.1], [3520, 54, 56, -0.8], [4170, -54, 50, 0.8],
];

export const RIVER: Plan = {
  length: LENGTH, pin: { at: MOUTH, center: [CONFIG.river.center[0], CONFIG.river.center[1]], turned: true }, pooled: MOUTH,
  ravineEnd: RAVINE_END, midEnd: MID_END, tamed: [600, 760], mid: MID, low: LOW, lag: 32, bar: 36, through: false, flares: [],
  turns: TURNS, steps: STEPS, bulges: BULGES, isles: ISLES, boulders: BOULDERS, logs: LOGS,
};
