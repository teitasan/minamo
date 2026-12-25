/**
 * 自分からの差（dx, dz）を、見ている向き look を上にした円い地図の上の位置に直す。
 * 地図の縁までを 1 とし、外にあるものは縁に置く。
 */
export function onMap(dx: number, dz: number, look: number, range: number): { right: number; up: number } {
  const up = dx * Math.sin(look) + dz * Math.cos(look);
  // 見ている向きが +Z のとき、右は −X
  const right = -dx * Math.cos(look) + dz * Math.sin(look);
  const far = Math.max(range, Math.hypot(dx, dz));
  return { right: right / far, up: up / far };
}
