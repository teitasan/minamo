/** 準備の段階。weight は、かかる時間の目安（ほかの段階との比が合っていればよい）。steps は、段階をいくつの仕事に分けるか */
export interface Stage {
  readonly weight: number;
  readonly steps?: number;
}

/** 済んだ仕事の数から、全体の進み具合（0〜1）を出す。数え違いがあっても、段階の重みを超えては進まない */
export function progressOf<K extends string>(stages: Readonly<Record<K, Stage>>, done: ReadonlyMap<K, number>): number {
  let [sum, total] = [0, 0];
  for (const [key, { weight, steps = 1 }] of Object.entries(stages) as [K, Stage][]) {
    total += weight;
    sum += weight * Math.min(1, (done.get(key) ?? 0) / steps);
  }
  return total > 0 ? sum / total : 1;
}

/** 進み具合を、水底から昇った割合に直す */
export const climbOf = (progress: number, ease: number): number => Math.min(1, Math.max(0, progress)) ** ease;

/** 重い仕事を、組ごとにまとめる。前から順に size 個ずつ */
export function batches<T>(items: readonly T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));
}
