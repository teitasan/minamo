import { clamp01, mix } from './noise';

/** 囲まれた水（湖と沼）の、水ぎわの線 */
type Point = readonly [x: number, z: number];
export interface Box {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

/** 折れ線の角を、なめらかな閉じた線にする */
export const rounded = (shore: readonly Point[]): readonly Point[] => shore.flatMap((_, i) => {
  const [a, b, c, d] = [-1, 0, 1, 2].map((k) => shore[(i + k + shore.length) % shore.length]!) as [Point, Point, Point, Point];
  return Array.from({ length: 8 }, (_, k): Point => {
    const t = k / 8;
    return [0, 1].map((j) => b[j]! + 0.5 * t * (c[j]! - a[j]! + t * (2 * a[j]! - 5 * b[j]! + 4 * c[j]! - d[j]! + t * (3 * (b[j]! - c[j]!) + d[j]! - a[j]!)))) as unknown as Point;
  });
});

/** 閉じた線までの隔たり。内側が正 */
export function gapTo(line: readonly Point[], x: number, z: number): number {
  let [near, inside] = [Infinity, false];
  for (let i = 0; i < line.length; i++) {
    const [ax, az] = line[i]!;
    const [bx, bz] = line[(i + 1) % line.length]!;
    const [dx, dz] = [bx - ax, bz - az];
    const f = clamp01(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
    near = Math.min(near, Math.hypot(x - ax - dx * f, z - az - dz * f));
    if (az > z !== bz > z && x < ax + (dx * (z - az)) / dz) inside = !inside;
  }
  return inside ? near : -near;
}

/** gapTo を、先に粗い網目に写しておき、速く読む。箱の外では、箱までの隔たりを足す */
export function shoreline(line: readonly Point[], box: Box, stride: number): (x: number, z: number) => number {
  const columns = (box.maxX - box.minX) / stride + 1;
  const rows = (box.maxZ - box.minZ) / stride + 1;
  const gaps = new Float32Array(columns * rows).map((_, k) => gapTo(line, box.minX + (k % columns) * stride, box.minZ + Math.floor(k / columns) * stride));
  return (x, z) => {
    const [ix, iz] = [Math.min(box.maxX, Math.max(box.minX, x)), Math.min(box.maxZ, Math.max(box.minZ, z))];
    const [u, v] = [(ix - box.minX) / stride, (iz - box.minZ) / stride];
    const [i, j] = [Math.min(columns - 2, Math.floor(u)), Math.min(rows - 2, Math.floor(v))];
    const [fu, fv, at] = [u - i, v - j, j * columns + i];
    const gap = mix(mix(gaps[at]!, gaps[at + 1]!, fu), mix(gaps[at + columns]!, gaps[at + columns + 1]!, fu), fv);
    return ix !== x || iz !== z ? gap - Math.hypot(x - ix, z - iz) : gap;
  };
}
