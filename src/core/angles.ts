import type { Vector3 } from 'three';

/** 向き。yaw 0 が +Z、pitch は上が正。 */
export function directionOf(yaw: number, pitch: number, out: Vector3): Vector3 {
  const c = Math.cos(pitch);
  return out.set(Math.sin(yaw) * c, Math.sin(pitch), Math.cos(yaw) * c);
}

/** 差を -π〜π に収め、近い側へ回れるようにする */
export function shortestTurn(from: number, to: number): number {
  const d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) return d - Math.PI * 2;
  if (d < -Math.PI) return d + Math.PI * 2;
  return d;
}
