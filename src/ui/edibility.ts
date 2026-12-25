/** 食べられない相手の枠の色 */
export const DEADLY = '#ff4b3e';

/** 食べられる確率（0〜1）を表す色。0 は赤で、少しでも見込みがあれば橙から緑へ移っていく */
export function edibilityColor(chance: number): string {
  if (chance <= 0) return DEADLY;
  const hue = 32 + 83 * Math.min(1, chance);
  return `hsl(${hue.toFixed(0)} 100% 62%)`;
}
