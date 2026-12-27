import { alongPath, clamp01, fbm, mix, noise, smooth, smoothMax, smoothMin } from '../noise';
import { DOOR, nearOutlet, OUTLET } from '../river/outlet';

/**
 * 湖の地形。湧き水と、泳げないほど細い沢がたまった深い水で、四方を陸に囲まれ、川とはじかにつながらない。
 * 南東の浅い口から一本の川が流れ出し（outlet.ts）、中流へ合流する。
 * 深さは、水面から測る。
 */

/** 湖の水面。流れ出る川の始まりと同じ高さで、合流する中流より高い */
export const LAKE_LEVEL = OUTLET.levelAt(0);
/** この箱の外には、湖は及ばない */
export const LAKE_BOX = { minX: -205, maxX: 225, minZ: -1000, maxZ: -450 } as const;

type Point = readonly [x: number, z: number];
/** 水ぎわの線。湧き水の入り江から、北、西、南、東の順に一回りする */
const SHORE: readonly Point[] = [
  // 北：湧き水の入り江と、切り立った山ぎわ
  [140, -838], [114, -874], [58, -884], [22, -920], [-24, -912], [-68, -932],
  // 西：沢の入る入り江と、沈んだ林
  [-112, -880], [-104, -800], [-140, -738], [-114, -664], [-68, -628],
  // 南：湿地の入り江と、岬
  [-64, -566], [-10, -522], [54, -530], [90, -584],
  // 南東：流れ出しの口
  [118, -572], [147, -560], [176, -568],
  // 東：川との間の尾根のふもと
  [200, -606], [195, -654], [174, -698], [186, -748], [162, -802],
];
/** 山から細い沢の入る所と、沖への向き */
export const INFLOWS = ([[-24, -910], [-139, -738], [-8, -524]] as const).map(([x, z]) => {
  const [dx, dz] = [30 - x, -735 - z];
  const far = Math.hypot(dx, dz);
  return { x, z, dx: dx / far, dz: dz / far };
});
/** 砂を巻き上げて湧く所。x, z, 半径 */
export const LAKE_SPRINGS = [[114, -842, 4.2], [126, -829, 3.2], [101, -850, 2.8], [108, -826, 2.2]] as const;
/** 流れ出しの口から一番の深みへ続く、水底の谷。たどれば沖へ出られる */
export const VALLEY: readonly Point[] = [[161, -568], [147, -604], [124, -650], [94, -704], [42, -756], [-12, -792]];
/** 流れ出しの口の敷居。一番浅い所 */
const SILL = [165, -558] as const;
/** 南の岬から沖の浅根へ続く、岩の尾根 */
export const REEF: readonly Point[] = [[94, -578], [82, -612], [60, -642], [32, -668]];
/** 沖の浅根。水面の近くまで盛り上がる */
export const SHOAL = { x: 26, z: -676, wide: 24, long: 36 } as const;
/** 沈んだ林の真ん中 */
export const DROWNED = { x: -76, z: -706 } as const;
/** 流れ出しの口の脇の、ヨシの小島。真ん中と、半径 */
export const ISLETS = [[111, -592, 3.8, 6], [182, -640, 4, 8]] as const;

/** 水ぎわの線を、なめらかな閉じた折れ線にする */
const outline: Point[] = SHORE.flatMap((_, i) => {
  const [a, b, c, d] = [-1, 0, 1, 2].map((k) => SHORE[(i + k + SHORE.length) % SHORE.length]!) as [Point, Point, Point, Point];
  return Array.from({ length: 8 }, (_, k): Point => {
    const t = k / 8;
    return [0, 1].map((j) => b[j]! + 0.5 * t * (c[j]! - a[j]! + t * (2 * a[j]! - 5 * b[j]! + 4 * c[j]! - d[j]! + t * (3 * (b[j]! - c[j]!) + d[j]! - a[j]!)))) as unknown as Point;
  });
});
/** 水ぎわの上の点。川が流れ出る所は除く */
export const LAKE_SHORE: readonly Point[] = outline.filter(([x, z]) => {
  const [s, n] = nearOutlet(x, z) ?? [0, Infinity];
  return Math.abs(n) > OUTLET.halfAt(s) + 6;
});

/** 水ぎわまでの隔たり。水の中が正。先に粗い網目に写しておく */
const STRIDE = 5;
const COLUMNS = (LAKE_BOX.maxX - LAKE_BOX.minX) / STRIDE + 1;
const ROWS = (LAKE_BOX.maxZ - LAKE_BOX.minZ) / STRIDE + 1;
const gaps = new Float32Array(COLUMNS * ROWS).map((_, k) => {
  const [x, z] = [LAKE_BOX.minX + (k % COLUMNS) * STRIDE, LAKE_BOX.minZ + Math.floor(k / COLUMNS) * STRIDE];
  let [near, inside] = [Infinity, false];
  outline.forEach(([ax, az], i) => {
    const [bx, bz] = outline[(i + 1) % outline.length]!;
    const [dx, dz] = [bx - ax, bz - az];
    const f = clamp01(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
    near = Math.min(near, Math.hypot(x - ax - dx * f, z - az - dz * f));
    if (az > z !== bz > z && x < ax + (dx * (z - az)) / dz) inside = !inside;
  });
  return inside ? near : -near;
});

/** 水ぎわから湖の内側への隔たり。陸では負。箱の外では、箱までの隔たりを足す */
export function lakeInshore(x: number, z: number): number {
  const [ix, iz] = [Math.min(LAKE_BOX.maxX, Math.max(LAKE_BOX.minX, x)), Math.min(LAKE_BOX.maxZ, Math.max(LAKE_BOX.minZ, z))];
  const [u, v] = [(ix - LAKE_BOX.minX) / STRIDE, (iz - LAKE_BOX.minZ) / STRIDE];
  const [i, j] = [Math.min(COLUMNS - 2, Math.floor(u)), Math.min(ROWS - 2, Math.floor(v))];
  const [fu, fv, at] = [u - i, v - j, j * COLUMNS + i];
  const gap = mix(mix(gaps[at]!, gaps[at + 1]!, fu), mix(gaps[at + COLUMNS]!, gaps[at + COLUMNS + 1]!, fu), fv);
  if (ix !== x || iz !== z) return gap - Math.hypot(x - ix, z - iz);
  return gap + noise(x * 0.07, z * 0.07, 110) * 3 + noise(x * 0.24, z * 0.24, 111) * 1.1;
}

const around = (x: number, z: number, cx: number, cz: number, r: number) => Math.exp(-(((x - cx) ** 2 + (z - cz) ** 2) / (r * r)));
/** 南の湿地、北の切り立った山ぎわ、湧き水の入り江、沈んだ林、流れ出しの口の、それぞれの近さ（0〜1） */
export const marshAt = (x: number, z: number): number => around(x, z, -8, -540, 62);
export const cliffAt = (x: number, z: number) => around(x, z, 10, -925, 70);
const coveAt = (x: number, z: number) => around(x, z, 122, -846, 46);
export const drownedAt = (x: number, z: number): number => around(x, z, DROWNED.x, DROWNED.z, 52);
export const mouthAt = (x: number, z: number): number => around(x, z, 156, -582, 46);

/** 沢の口を原点に、沖へ s、横へ t */
const axis = ({ x: ox, z: oz, dx, dz }: (typeof INFLOWS)[number], x: number, z: number): readonly [s: number, t: number] =>
  [(x - ox) * dx + (z - oz) * dz, (z - oz) * dx - (x - ox) * dz];

/** 陸の高さ（水面から）。山ぎわは土手になり、流れ出しと湿地のまわりは低い */
function landAt(out: number, x: number, z: number): number {
  const low = clamp01(mouthAt(x, z) * 0.9 + marshAt(x, z) * 0.9);
  const steep = 0.35 * out + mix(1.7, 2.3, cliffAt(x, z)) * Math.max(0, out - 5);
  const gentle = 0.12 * out + 1.3 * Math.max(0, out - 17);
  let land = mix(steep, gentle, low) + noise(x * 0.12, z * 0.12, 112) * Math.min(1.6, out * 0.12);
  for (const inflow of INFLOWS) {
    // 沢の刻んだ細い谷。口のあたりだけ、水が入り込む
    const [s, t] = axis(inflow, x, z);
    if (s < 8 && s > -70) land = Math.min(land, -0.9 + 0.42 * Math.max(0, -s - 14) + Math.max(0, Math.abs(t + Math.sin(s * 0.16) * 2.4) - 2.2) * 1.4);
  }
  return Math.min(70, land);
}

/** 岩の根の、角ばった段と割れ目（およそ -1〜0.6） */
const crag = (x: number, z: number) => {
  const step = (noise(x * 0.075, z * 0.095, 124) + 1) * 2.2;
  const crack = Math.abs(noise(x * 0.09 + 7, z * 0.07, 125));
  return (Math.floor(step) + smooth(0.55, 1, step % 1)) * 0.36 - 0.9 - smooth(0.16, 0, crack) * 0.55;
};

/** 湖の水底と、まわりの陸の高さ */
export function lakeFloor(x: number, z: number): number {
  const d = lakeInshore(x, z);
  if (d <= 0) return LAKE_LEVEL + landAt(-d, x, z);
  const [marsh, cliff, cove, drowned] = [marshAt(x, z), cliffAt(x, z), coveAt(x, z), drownedAt(x, z)];

  // 岸の棚と、深みへのかけ上がり
  const shelf = mix(7 + 7 * cove + 6 * drowned, 4.5, marsh) - 2 * cliff;
  const width = 9 + 34 * marsh + 18 * cove + 24 * drowned - 6 * cliff;
  const drop = mix(58, 32, cliff);
  const edge = d + fbm(x * 0.05, z * 0.05, 2, 113) * 9;
  const valley = alongPath(VALLEY, x, z);
  const basin = 42 + 18 * around(x, z, -8, -790, 78) + 5 * smooth(24, 5, valley.gap) + fbm(x * 0.03, z * 0.03, 3, 114) * 4;
  let depth = mix(shelf * clamp01(d / 9) ** 0.8, basin, smooth(width, width + drop, edge));

  // 流れ出しの口は、浅い敷居になって水をせき止める。沖からは、じょうごのように少しずつ浅くなって集まる
  const off = Math.hypot(x - SILL[0], z - SILL[1]);
  const funnel = 4.4 + 0.15 * off + 0.0009 * off * off + 3 * Math.exp(-((valley.gap / 11) ** 2)) * smooth(6, 40, off);
  depth = smoothMin(depth, funnel, 3);
  let floor = LAKE_LEVEL - depth + fbm(x * 0.13, z * 0.13, 3, 116) * 0.9 * clamp01(d / 6);

  // 北の山ぎわは、岩の棚と割れ目が沖まで続く
  if (cliff > 0.05) floor += crag(x, z) * 6 * cliff * smooth(1, 12, d) * smooth(60, 30, d);

  // 岬から沖の浅根へ続く、岩の尾根
  const reef = alongPath(REEF, x, z);
  const lump = crag(x, z) * 5 + fbm(x * 0.16, z * 0.16, 3, 117) * 1.6;
  const saddle = 5 + 13 * Math.sin(Math.PI * clamp01(reef.t)) ** 2;
  floor = smoothMax(floor, LAKE_LEVEL - saddle - (reef.gap / 9) ** 1.6 * 7 + lump * 0.6, 3);
  const q = Math.hypot((x - SHOAL.x) / SHOAL.wide, (z - SHOAL.z) / SHOAL.long);
  floor = smoothMax(floor, LAKE_LEVEL - 7 - 21 * q ** 1.7 + lump, 3);

  // 沢の運んだ砂れきの扇
  for (const inflow of INFLOWS) {
    const [s, t] = axis(inflow, x, z);
    const far = Math.hypot(s, t);
    if (s < -6 || far > 95) continue;
    const spread = Math.atan2(t, Math.max(0.5, s + 6));
    const front = 19 + noise(spread * 2.2, inflow.x, 118) * 9 + noise(x * 0.11, z * 0.11, 121) * 6;
    floor = smoothMax(floor, LAKE_LEVEL - 1.6 - 0.13 * far - spread ** 2 * 5 - Math.max(0, far - front) * 0.9 + fbm(x * 0.14, z * 0.14, 2, 122) * 1.3, 2.4);
  }
  // 湧き水のくぼみ。まわりに、吹き上げた砂が低く積もる
  for (const [sx, sz, r] of LAKE_SPRINGS) {
    const g = Math.hypot(x - sx, z - sz) / r;
    if (g < 3) floor += -1.7 * Math.exp(-((g * 1.35) ** 4)) + 0.5 * Math.exp(-(((g - 1.35) / 0.45) ** 2));
  }
  for (const [ix, iz, wide, long] of ISLETS) {
    const g = ((x - ix) / wide) ** 2 + ((z - iz) / long) ** 2;
    if (g < 6) floor = smoothMax(floor, LAKE_LEVEL + 1.1 - 2.2 * g + noise(x * 0.4, z * 0.4, 119) * 0.35, 1.2);
  }
  return floor;
}

/** その場所が湖か。岸の陸も少し含める。流れ出る川とは、水ぎわで分かれる */
export function inLake(x: number, z: number): boolean {
  const d = lakeInshore(x, z);
  if (d < -30) return false;
  const [s, n] = nearOutlet(x, z) ?? [0, Infinity];
  return Math.abs(n) > OUTLET.halfAt(s) + 14 || s < DOOR;
}

/** 湖の景色が及ぶ割合。流れ出る川へは、少しずつ移る */
export const lakeShare = (x: number, z: number): number => smooth(-34, -14, lakeInshore(x, z));
