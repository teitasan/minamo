/** 泳ぎの波の形。振れ幅は、中心から片側へ、体長に対する割合 */
export interface Gait {
  /** 頭から尾までに入る波の数 */
  readonly waves: number;
  /** 尾の振れ幅。ゆっくり泳ぐときと、全力のとき。波の数が多いほど、大きく振ると折れて見える */
  readonly slow: number;
  readonly fast: number;
  /** 進まずにいるときに残る振れ幅の割合 */
  readonly still: number;
}

/** 体つきごとの波。胴が長いほど、細かくうねる。波の数は実物の測定に合わせた（docs/design.md） */
export const GAITS = {
  /** ウナギ、ドジョウ */
  eel: { waves: 1.65, slow: 0.062, fast: 0.08, still: 0.15 },
  /** ナマズの仲間など、胴の長い魚 */
  long: { waves: 1.3, slow: 0.07, fast: 0.105, still: 0.3 },
  /** コイやマスの仲間など、ふつうの体つき */
  trout: { waves: 1.05, slow: 0.07, fast: 0.13, still: 0.3 },
  /** フナやタナゴなど、体高のある魚 */
  deep: { waves: 0.9, slow: 0.06, fast: 0.14, still: 0.3 },
  /** フグ。硬い体で、尾の近くだけを振る */
  stiff: { waves: 0.67, slow: 0.05, fast: 0.19, still: 1 },
} as const satisfies Record<string, Gait>;
