/** 狩りを始める腹の減り具合。どちらも活力の最大値 */
export interface Hunt {
  /** これを下回ると、目の前に来た獲物に噛みつく */
  readonly from: number;
  /** ここまで減ると、見える範囲の獲物をすべて狙う */
  readonly full: number;
}

/** 狩りへの積極さ（0〜1）。境目で切り替わらず、腹が減るほど増える。0 なら狩りをしない */
export function appetite({ from, full }: Hunt, maxEnergy: number): number {
  return Math.min(1, Math.max(0, (from - maxEnergy) / (from - full)));
}

/** 獲物を狙う距離。食欲がわずかなら体長ひとつ分、最大なら見える限り */
export function huntingRange(eagerness: number, bodyLength: number, sight: number): number {
  return eagerness > 0 ? bodyLength + (sight - bodyLength) * eagerness : 0;
}
