/** 描いたコマの間隔（ミリ秒）から分かること */
export interface FrameStats {
  readonly fps: number;
  /** 1コマの平均と、一番長くかかったコマ */
  readonly mean: number;
  readonly worst: number;
}

export function frameStats(gaps: readonly number[]): FrameStats {
  if (gaps.length === 0) return { fps: 0, mean: 0, worst: 0 };
  const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  return { fps: mean > 0 ? 1000 / mean : 0, mean, worst: Math.max(...gaps) };
}
