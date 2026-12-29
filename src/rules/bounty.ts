import type { Food } from './diet';

/** 餌の量を決める、その場所の環境。長さは 10cm、流れは毎秒 */
export interface Setting {
  readonly depth: number;
  readonly speed: number;
  /** 底の質。合わせて 1 */
  readonly rock: number;
  readonly gravel: number;
  readonly sand: number;
  readonly mud: number;
  /** 積もった落ち葉（0〜1） */
  readonly litter: number;
  /** 水草の中か、石や倒木のそばか（0〜1） */
  readonly weed: number;
  readonly beside: number;
}

const smooth = (x: number, from: number, to: number): number => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/**
 * その場所の、餌ごとの豊かさ。増える速さと、貯まる量の両方に掛ける。1 が、よく採れる所の目安。
 * 餌場に固まりすぎないよう、向かない所でも少しは採れる
 */
export function bountyOf({ depth, speed, rock, gravel, sand, mud, litter, weed, beside }: Setting): Record<Food, number> {
  const light = 1 - smooth(depth, 6, 30);
  const still = 1 - smooth(speed, 0.4, 3.5);
  const stony = Math.min(1, Math.max(rock + gravel, 0.8 * beside));
  return {
    // 日の届く浅い所の、石と水草に付く。流れが、古い藻と泥を洗い流す
    algae: 0.12 + light * (0.25 + 0.7 * stony + 0.15 * weed) * (1.1 - 0.25 * still),
    // 流れの緩い、開けた水に増える。流れの速い所では、増える前に流される
    plankton: 0.12 + still * (0.45 + 0.5 * smooth(depth, 4, 20) + 0.15 * weed),
    // 泥にはアカムシ、石の隙間には水生昆虫がいる。砂だけの底と、暗い深みには少ない
    benthos: 0.15 + (0.75 * mud + 0.7 * gravel + 0.45 * rock + 0.25 * sand + 0.2 * weed + 0.15 * beside) * (1 - 0.4 * smooth(depth, 24, 50)),
    // 流れの緩む淵と岸ぎわに、落ち葉や死骸の砕けたものが溜まる
    detritus: 0.15 + (0.75 * litter + 0.25 * mud + 0.15 * weed) * (0.5 + 0.5 * still) + 0.2 * still * smooth(depth, 8, 24),
  };
}
