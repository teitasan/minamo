/** 地形づくりに使う、場所だけで決まる乱れ。毎回同じ値になる */

/** 格子点ごとの乱数（0〜1） */
export function hash(ix: number, iz: number, salt = 0): number {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(salt, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** なめらかな乱れ（-1〜1） */
export function noise(x: number, z: number, salt = 0): number {
  const [ix, iz] = [Math.floor(x), Math.floor(z)];
  const [fx, fz] = [x - ix, z - iz];
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const v = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const [a, b] = [hash(ix, iz, salt), hash(ix + 1, iz, salt)];
  const [c, d] = [hash(ix, iz + 1, salt), hash(ix + 1, iz + 1, salt)];
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}

/** 細かさを変えて重ねた乱れ（およそ -1〜1） */
export function fbm(x: number, z: number, octaves: number, salt = 0): number {
  let [sum, size, total] = [0, 1, 0];
  for (let i = 0; i < octaves; i++) {
    sum += noise(x, z, salt + i) * size;
    total += size;
    size *= 0.5;
    // 格子の向きが揃って見えないよう、重ねるたびに回す
    [x, z] = [x * 1.6 + z * 1.2 + 5.3, z * 1.6 - x * 1.2 - 2.7];
  }
  return sum / total;
}

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export function smooth(from: number, to: number, x: number): number {
  const t = clamp01((x - from) / (to - from));
  return t * t * (3 - 2 * t);
}
/** 角を丸めた大きい方・小さい方。k は丸める幅 */
export function smoothMax(a: number, b: number, k: number): number {
  const h = clamp01(0.5 + (a - b) / (2 * k));
  return mix(b, a, h) + k * h * (1 - h);
}
export const smoothMin = (a: number, b: number, k: number) => -smoothMax(-a, -b, k);

/** 折れ線の上で一番近い所。始まりからの割合、そこまでの隔たり、進む向きの右（正）か左かの隔たり、一番近い所から見た東西のずれ */
export function alongPath(path: readonly (readonly [number, number])[], x: number, z: number): { t: number; gap: number; side: number; east: number } {
  let best = { t: 0, gap: Infinity, side: 0, east: 0 };
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, az] = path[i]!;
    const [bx, bz] = path[i + 1]!;
    const [dx, dz] = [bx - ax, bz - az];
    const f = clamp01(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
    const [px, pz] = [x - ax - dx * f, z - az - dz * f];
    const gap = Math.hypot(px, pz);
    if (gap < best.gap) best = { t: (i + f) / (path.length - 1), gap, side: (dx * pz - dz * px) / Math.hypot(dx, dz), east: px };
  }
  return best;
}
