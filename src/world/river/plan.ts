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
  /** 渓流の、岩壁に沿って折れる線。瀬と淵は作らず、向きだけを決める。ここから、曲がりの続く線へ移る区間が tamed */
  readonly crooks: readonly Bend[];
  readonly tamed: readonly [number, number];
  /** 細かく揺れる分の大きさ（ラジアン）。岸の石や根に当たって、線はきれいな弧にならない */
  readonly sway: number;
  /** 終わりの水面の高さ。pooled の所の高さになる。なければ池と同じ */
  readonly base?: number;
  /** 中流のうち、上流の性格を持つ所。end で中流へ移る */
  readonly upper?: { readonly end: readonly [number, number]; readonly width: number; readonly riffle: number; readonly water: number };
  /** 川がふくらんで、池になる所 */
  readonly broad?: typeof BROAD;
  /** 川の果ての河口。海の水が寄せて、広く浅くなる所 */
  readonly tide?: typeof TIDE;
  /** 小川や水路の作り。あれば、瀬と淵を曲がりから導かず、ここに書いた幅と深さをつなぐ */
  readonly small?: Small;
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

/** 小川と水路 */
export interface Small {
  /** 道のり、幅の半分、真ん中の深さ。間はなめらかにつなぐ */
  readonly beds: readonly (readonly [at: number, half: number, depth: number])[];
  /** 人が掘り、丸太で土を留めた水路。底は平らで、岸は切り立つ */
  readonly walled: boolean;
}

/** 川の長さ。果ては砂州で、海と隔てられる */
export const LENGTH = 6620;
/** 渓流が上流に変わる区間、上流が中流に変わる区間、池の出口の、下流に変わる区間 */
export const RAVINE_END = [650, 750] as const;
export const UPPER_END = [1560, 1760] as const;
export const MID_END = [3765, 3880] as const;
/** 川がふくらんだ池の始まりと終わり、真ん中あたりの幅の半分。入口からは徐々に広がり、出口は両岸の岩で急に狭まる */
export const BROAD = { from: 3190, to: 3765, half: 106, gate: 33 } as const;
/** 河口。川幅が広がり、干潟になっていく区間と、広がった所の幅の半分 */
export const TIDE = { from: 5930, to: 6190, half: 122 } as const;
/** 沼がヨシの浅瀬で川へ開く区間（右岸）。どこも浅く、川の深みとは分かれている */
export const MARSH_SPAN = [3935, 4165] as const;
/** 小川が注ぐ所（左岸）と、用水路の水を取る所（右岸）で、池の岸が途切れる区間 */
export const BROOK_SPAN = [3498, 3536] as const;
export const INTAKE_SPAN = [3622, 3652] as const;
/** 池の入り江の口の前。川の線を置く基準にする */
export const MOUTH = 3440;
/** 入り江の口で、岸が途切れる区間 */
export const MOUTH_SPAN = [3400, 3520] as const;

/** 上流、中流、下流の川幅、瀬の一番浅い所の深さ、流れる水の量。湖からの川が加わって、中流の水が増える */
const UPPER = { end: UPPER_END, width: 62, riffle: 4.6, water: 1800 } as const;
export const MID = { width: 90, riffle: 5, water: 2400 } as const;
export const LOW = { width: 110, riffle: 15, water: 3600 } as const;

/** 向きの変わり目 */
export interface Bend {
  readonly at: number;
  /** ここでの流れの向き（ラジアン）。大きいほど左を向く */
  readonly heading: number;
  /**
   * 手前の変わり目からここまで（0〜1）のうち、曲がる範囲。その前後は、まっすぐ流れる。
   * 狭いほど急に折れる。なければ、全体を使ってゆるく曲がる
   */
  readonly bend?: readonly [from: number, to: number];
  /** 曲がる範囲の中で、一番きつい所（0〜1）。真ん中からずらすと、同じ弧の繰り返しに見えない。なければ 0.5 */
  readonly tight?: number;
}
/** 曲がりの切り替わり。流れはここで浅い瀬になる */
export interface Turn extends Bend {
  /** ここで下がる水面の高さ */
  readonly drop: number;
  /** 手前の曲がりにできる淵の、一番深い所 */
  readonly pool: number;
}
/**
 * 渓流の線。岩に当たる淵で折れ、間はまっすぐ走る。滝と廊下では曲げない
 */
export const CROOKS: readonly Bend[] = [
  { at: 88, heading: 0.38 }, { at: 178, heading: -0.22, tight: 0.42 }, { at: 262, heading: 0.52, tight: 0.58 }, { at: 338, heading: 0.52 },
  { at: 424, heading: -0.32, tight: 0.4 }, { at: 530, heading: 0.02 }, { at: 640, heading: 0.42, bend: [0.3, 1] }, { at: 820, heading: 0.42 },
];
/**
 * 上流から下の線。実際の川（釧路川、四万十川）の平面形にならう（docs/design.md の「川の地形」）。
 * 曲がりの角度と間隔を揃えず、まっすぐな所と、同じ側へ続く曲がりを混ぜる
 */
export const TURNS: readonly Turn[] = [
  { at: 720, heading: 0.42, drop: 0, pool: 0 },
  // 上流：谷の岩に当たるたびに、急に折れる
  { at: 995, heading: 0.94, drop: 0, pool: 17, bend: [0.42, 0.98], tight: 0.6 },
  { at: 1255, heading: -0.36, drop: 0, pool: 19, bend: [0.06, 0.98], tight: 0.58 },
  { at: 1590, heading: 0.86, drop: 0, pool: 22, bend: [0.48, 0.97], tight: 0.56 },
  // 中流：湖からの川を受けて太くなり、ゆるく曲がってから、大きく二度回る
  { at: 1960, heading: 0.46, drop: 2.6, pool: 24, bend: [0.1, 0.55], tight: 0.42 },
  { at: 2240, heading: -0.12, drop: 2.2, pool: 18, bend: [0.05, 0.75], tight: 0.4 },
  { at: 2600, heading: -1.62, drop: 3, pool: 25, bend: [0.08, 1], tight: 0.6 },
  { at: 3010, heading: 0.28, drop: 2.4, pool: 28, bend: [0.04, 0.94], tight: 0.42 },
  { at: BROAD.from, heading: 0.04, drop: 1.2, pool: 14 },
  // 池：ほぼまっすぐ抜ける
  { at: BROAD.to, heading: -0.12, drop: 1, pool: 30 },
  // 下流：長くまっすぐ走り、間に大きな曲がりが一つ
  { at: 4210, heading: 0.58, drop: 0.5, pool: 30, bend: [0.38, 1], tight: 0.55 },
  { at: 4640, heading: 1.74, drop: 0.5, pool: 33, bend: [0.06, 0.92], tight: 0.6 },
  { at: 5260, heading: -0.52, drop: 0.5, pool: 38, bend: [0.24, 1], tight: 0.6 },
  { at: 5790, heading: -0.24, drop: 0, pool: 27, bend: [0, 0.3] },
  // 河口：海の前でゆるく向きを変え、広がって終わる
  { at: 6190, heading: 0.3, drop: 0, pool: 25, bend: [0.1, 0.95], tight: 0.42 },
  { at: 6700, heading: 0.06, drop: 0, pool: 18 },
];

/**
 * 渓流の段。run が 0 なら、跳ばないと上れない滝。あれば、その長さをかけて下る早瀬で、泳いで上れる。
 * skew は、段が川を斜めに横切る傾き。
 * 滝は二つだけ。一番上の大滝は川の果てで、育っただけでは越えられず、代を重ねて跳ぶ力を鍛えると越えられる。中ほどの滝は、オショロコマとアマゴのすむ所を分ける
 */
export interface Step {
  readonly at: number;
  readonly drop: number;
  readonly run: number;
  readonly skew: number;
}
export const STEPS: readonly Step[] = [
  { at: 78, drop: 20, run: 0, skew: 0.12 },
  { at: 190, drop: 4, run: 46, skew: 0 },
  { at: 330, drop: 7, run: 0, skew: -0.26 },
  { at: 412, drop: 3, run: 40, skew: 0.15 },
  { at: 474, drop: 3, run: 42, skew: -0.15 },
  { at: 662, drop: 4, run: 34, skew: 0 },
  // 上流の、岩の間を下る早瀬
  { at: 1010, drop: 3.4, run: 44, skew: 0.12 },
  { at: 1272, drop: 3, run: 40, skew: -0.1 },
  { at: 1606, drop: 3.4, run: 46, skew: 0 },
];
/**
 * 渓流の広がる所と狭まる所。位置、及ぶ長さ、川幅の半分の増減、深さの増減。
 * 上流から、源流の淵、大滝の滝つぼ、岩壁に挟まれた廊下、中ほどの滝の滝つぼ、大岩の早瀬、広く緩いトロ場
 */
export const BULGES: readonly (readonly [at: number, reach: number, more: number, deeper: number])[] = [
  [38, 28, 5, 2], [122, 36, 11, 0], [184, 16, -2, 0], [276, 38, -6.5, 5], [350, 20, 9, 0], [396, 14, -2, 0], [464, 44, 4, 0], [574, 46, 10, 2], [640, 18, -4, 0],
];

/** 中州。位置と、長さと幅の半分、底からの高さ。池の入口の二つは、川の運んだ砂れきが、流れの緩む所に積もったもの。河口の三つは、干潟の高い所にできたヨシの島 */
export const ISLES: readonly (readonly [s: number, n: number, long: number, wide: number, high: number])[] = [
  [2268, 6, 78, 17, 8.5], [3292, -34, 46, 13, 8.5], [3338, 26, 30, 9, 8.5], [6262, -66, 40, 13, 4.6], [6352, -28, 34, 9, 4.2], [6424, -80, 30, 14, 4.6],
];

/** 名のある大岩。位置と半径。まわりを掘り、下流に砂をためる */
export const BOULDERS: readonly (readonly [s: number, n: number, r: number])[] = [
  // 渓流の、大岩の早瀬。岩の裏のよどみをつないで上る
  [404, -9, 4.2], [424, 7, 5], [437, -6, 3.6], [452, 12, 4], [462, -1, 4.8], [482, -11, 5], [493, 5, 3.8], [507, -3, 4.4], [521, 11, 4.6],
  // 上流の、折れる所の外側に並ぶ岩。流れはこれを崩せず、向きを変える
  [902, -25, 7], [926, -27, 9.5], [952, -24, 6], [1108, 25, 7], [1138, 27.5, 10.5], [1170, 24, 7.5], [1452, -24, 7.5], [1480, -27.5, 11], [1510, -25, 8],
  // 上流の早瀬に居座る岩
  [1016, -10, 4], [1030, 11, 5], [1045, -3, 4.2], [1280, 8, 4.6], [1297, -12, 5], [1613, 13, 5], [1631, -8, 5.4], [1647, 6, 4],
  // 中流
  [1955, 15, 6], [1982, -20, 5], [2060, -26, 8], [2430, 33, 15], [2486, 22, 9], [2596, -18, 5], [2616, 12, 6], [2640, 3, 4], [2775, -31, 11], [3018, 10, 5], [3044, -16, 4],
  // 池の出口を狭める岩
  [3738, 38, 9], [3760, 33, 11], [3782, 31, 7], [3748, -36, 10], [3772, -32, 9],
  // 下流
  [5010, 34, 10],
];

/** 倒木。根元の位置、長さ、沖への向き（流れの向きが 0）。下を掘る */
export const LOGS: readonly (readonly [s: number, n: number, long: number, way: number])[] = [
  [2720, -46, 46, 0.9], [2880, -44, 38, 0.6], [3560, 104, 56, -1.1], [4070, -54, 60, 0.7], [4430, -52, 40, 1.1], [4950, 54, 56, -0.8],
];

export const RIVER: Plan = {
  length: LENGTH, pin: { at: MOUTH, center: [CONFIG.river.center[0], CONFIG.river.center[1]], turned: true }, pooled: MOUTH,
  ravineEnd: RAVINE_END, upper: UPPER, midEnd: MID_END, crooks: CROOKS, tamed: [680, 800], sway: 0.05, broad: BROAD, tide: TIDE, mid: MID, low: LOW, lag: 32, bar: 36, through: false, flares: [],
  turns: TURNS, steps: STEPS, bulges: BULGES, isles: ISLES, boulders: BOULDERS, logs: LOGS,
};
