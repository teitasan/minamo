/**
 * 川の設計図。人が決めるのはここだけで、瀬と淵、断面、流れの速さ、底の質は、ここから導く（course.ts）。
 * 位置は、川の線に沿って上流から測った道のり s と、線からの隔たり n（下流を向いて左が正）で表す。1 = 10cm
 */

/** 川の長さ */
export const LENGTH = 4600;
/** 渓流が中流に変わる区間と、中流が下流に変わる区間 */
export const RAVINE_END = [650, 750] as const;
export const MID_END = [2400, 2600] as const;
/** 池から来た水路が注ぐ所 */
export const MOUTH = 1672;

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
 * skew は、段が川を斜めに横切る傾き。一番上は、大人（40cm）にならないと越えられない
 */
export interface Step {
  readonly at: number;
  readonly drop: number;
  readonly run: number;
  readonly skew: number;
}
export const STEPS: readonly Step[] = [
  { at: 70, drop: 14, run: 0, skew: 0.1 },
  { at: 146, drop: 6, run: 0, skew: -0.35 },
  { at: 164, drop: 3, run: 0, skew: 0.25 },
  { at: 228, drop: 4.5, run: 46, skew: 0 },
  { at: 318, drop: 8, run: 0, skew: 0.3 },
  { at: 374, drop: 3.5, run: 26, skew: -0.2 },
  { at: 430, drop: 2.5, run: 0, skew: -0.4 },
  { at: 444, drop: 2.5, run: 0, skew: 0.3 },
  { at: 457, drop: 2, run: 0, skew: -0.15 },
  { at: 550, drop: 4, run: 40, skew: 0 },
  { at: 620, drop: 3.5, run: 0, skew: 0.35 },
  { at: 662, drop: 4, run: 34, skew: 0 },
];
/** 渓流の広がる所と狭まる所。位置、及ぶ長さ、川幅の半分の増減 */
export const BULGES: readonly (readonly [at: number, reach: number, more: number])[] = [
  [30, 30, 4], [102, 26, 6], [152, 12, -4], [196, 22, 3], [250, 24, -3], [296, 16, 2], [342, 20, 5], [388, 16, -4], [442, 16, 3], [500, 34, 7], [570, 22, -3], [606, 14, 4],
];

/** 中州。位置と、長さと幅の半分 */
export const ISLES: readonly (readonly [s: number, n: number, long: number, wide: number])[] = [[1405, 6, 78, 17]];

/** 名のある大岩。位置と半径。まわりを掘り、下流に砂をためる */
export const BOULDERS: readonly (readonly [s: number, n: number, r: number])[] = [
  [2150, 33, 15], [2205, 22, 9], [1180, 26, 9], [1000, -18, 5], [985, 12, 6], [1035, 4, 4], [1950, 14, 6], [1975, -20, 5], [1905, -8, 4],
  [2440, 10, 5], [2465, -16, 4], [860, -24, 8], [3420, 30, 10],
];

/** 倒木。根元の位置、長さ、沖への向き（流れの向きが 0）。下を掘る */
export const LOGS: readonly (readonly [s: number, n: number, long: number, way: number])[] = [
  [1590, -46, 46, 0.9], [1745, -44, 38, 0.6], [2730, -54, 60, 0.7], [2690, -52, 40, 1.1], [3520, 54, 56, -0.8], [4170, -54, 50, 0.8],
];

/** 三日月湖。昔の流れの跡で、下流側の口だけが川とつながる。川岸からの隔たり、輪の半径、幅の半分、口の位置 */
export const OXBOW = { at: 2470, gap: 54, radius: 80, width: 26, mouth: 2575 } as const;
