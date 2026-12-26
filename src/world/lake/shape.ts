import { alongPath, clamp01, fbm, mix, noise, smooth, smoothMax } from '../noise';
import { halfAt, levelAt, pointAt } from '../river/course';

/**
 * 湖の地形。山ぎわの沢と湧き水がたまり、東の一か所だけで川へ開いた、行き止まりの深い水。
 * 川の水面が長く平らな所に接しているので、口に段差はできない。川とは、砂州の陰の浅瀬で分かれる（池の口と同じ作り）。
 * 深さは、水面から測る。
 */

/** 湖の水面。口の前の川と同じ高さ */
export const LAKE_LEVEL = levelAt(830);
/** 口で、川の岸が途切れる区間（川の道のり） */
export const LAKE_SPAN = [735, 945] as const;
/** この箱の外には、湖は及ばない */
export const LAKE_BOX = { minX: -120, maxX: 345, minZ: -1000, maxZ: -450 } as const;

type Point = readonly [x: number, z: number];
/** 水ぎわの線。口の砂州の先から、北、西、南の順に一回りする。両端は川の中にある */
const SHORE: readonly Point[] = [
  // 砂州の先と、その陰
  [306, -790], [262, -794], [236, -808], [222, -838],
  // 北：湧き水の入り江と、切り立った山ぎわ
  [196, -874], [140, -884], [104, -920], [58, -912], [14, -932],
  // 西：沢の入る入り江と、沈んだ林
  [-30, -880], [-22, -800], [-58, -738], [-32, -664], [14, -628],
  // 南：湿地の入り江と、岬
  [18, -566], [72, -522], [136, -530], [172, -584], [206, -566], [254, -588], [286, -606], [322, -632],
];
/** 山から細い沢の入る所と、沖への向き */
export const INFLOWS = ([[58, -910], [-57, -738], [74, -524]] as const).map(([x, z]) => {
  const [dx, dz] = [112 - x, -735 - z];
  const far = Math.hypot(dx, dz);
  return { x, z, dx: dx / far, dz: dz / far };
});
/** 砂を巻き上げて湧く所。x, z, 半径 */
export const LAKE_SPRINGS = [[196, -842, 4.2], [208, -829, 3.2], [183, -850, 2.8], [190, -826, 2.2]] as const;
/** 口から一番の深みへ続く、水底の谷。たどれば沖へ出られる */
export const VALLEY: readonly Point[] = [[306, -662], [272, -670], [232, -688], [180, -716], [124, -756], [70, -792]];
/** 南の岬から沖の浅根へ続く、岩の尾根 */
export const REEF: readonly Point[] = [[176, -578], [164, -612], [142, -642], [114, -668]];
/** 沖の浅根。水面の近くまで盛り上がる */
export const SHOAL = { x: 108, z: -676, wide: 24, long: 36 } as const;
/** 沈んだ林の真ん中 */
export const DROWNED = { x: 6, z: -706 } as const;
/** 口の砂の帯と、その上のヨシの小島。真ん中と、半径 */
const BAR: readonly Point[] = [[257, -796], [250, -768], [254, -738], [259, -702]];
export const ISLETS = [[251, -756, 5, 11], [257, -708, 4, 8], [273, -636, 4, 7]] as const;

/** 水ぎわの線を、なめらかな閉じた折れ線にする */
const outline: Point[] = SHORE.flatMap((_, i) => {
  const [a, b, c, d] = [-1, 0, 1, 2].map((k) => SHORE[(i + k + SHORE.length) % SHORE.length]!) as [Point, Point, Point, Point];
  return Array.from({ length: 8 }, (_, k): Point => {
    const t = k / 8;
    return [0, 1].map((j) => b[j]! + 0.5 * t * (c[j]! - a[j]! + t * (2 * a[j]! - 5 * b[j]! + 4 * c[j]! - d[j]! + t * (3 * (b[j]! - c[j]!) + d[j]! - a[j]!)))) as unknown as Point;
  });
});
/** 水ぎわの上の点。口の、川の中にある所は除く */
export const LAKE_SHORE: readonly Point[] = outline.filter(([x], i) => i > 4 && i < outline.length - 12 && x < 290);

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

/** 口の前の、川の岸の線。z から x を引く */
const bank: Point[] = Array.from({ length: 60 }, (_, i) => 690 + i * 5).map((s) => pointAt(s, -halfAt(s)));
/** 川の岸から、川の側への隔たり */
export function towardRiver(x: number, z: number): number {
  let i = 0;
  while (i < bank.length - 2 && bank[i + 1]![1] < z) i++;
  const [[ax, az], [bx, bz]] = [bank[i]!, bank[i + 1]!];
  return x - mix(ax, bx, clamp01((z - az) / (bz - az)));
}

const around = (x: number, z: number, cx: number, cz: number, r: number) => Math.exp(-(((x - cx) ** 2 + (z - cz) ** 2) / (r * r)));
/** 南の湿地、北の切り立った山ぎわ、湧き水の入り江、沈んだ林、口の、それぞれの近さ（0〜1） */
export const marshAt = (x: number, z: number): number => around(x, z, 74, -540, 62);
export const cliffAt = (x: number, z: number) => around(x, z, 92, -925, 70);
const coveAt = (x: number, z: number) => around(x, z, 204, -846, 46);
export const drownedAt = (x: number, z: number): number => around(x, z, DROWNED.x, DROWNED.z, 52);
export const mouthAt = (x: number, z: number): number => smooth(-78, -30, towardRiver(x, z)) * smooth(-832, -796, z);

/** 沢の口を原点に、沖へ s、横へ t */
const axis = ({ x: ox, z: oz, dx, dz }: (typeof INFLOWS)[number], x: number, z: number): readonly [s: number, t: number] =>
  [(x - ox) * dx + (z - oz) * dz, (z - oz) * dx - (x - ox) * dz];

/** 陸の高さ（水面から）。山ぎわは土手になり、砂州と湿地のまわりは低い */
function landAt(out: number, x: number, z: number): number {
  const low = clamp01(around(x, z, 254, -818, 46) + around(x, z, 280, -598, 30) + marshAt(x, z) * 0.9);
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
  const [marsh, cliff, cove, drowned, mouth] = [marshAt(x, z), cliffAt(x, z), coveAt(x, z), drownedAt(x, z), mouthAt(x, z)];

  // 岸の棚と、深みへのかけ上がり
  const shelf = mix(7 + 7 * cove + 6 * drowned, 4.5, marsh) - 2 * cliff;
  const width = 9 + 34 * marsh + 18 * cove + 24 * drowned - 6 * cliff;
  const drop = mix(58, 32, cliff);
  const edge = d + fbm(x * 0.05, z * 0.05, 2, 113) * 9;
  const valley = alongPath(VALLEY, x, z);
  const basin = 42 + 18 * around(x, z, 74, -790, 78) + 5 * smooth(24, 5, valley.gap) + fbm(x * 0.03, z * 0.03, 3, 114) * 4;
  let depth = mix(shelf * clamp01(d / 9) ** 0.8, basin, smooth(width, width + drop, edge));

  // 口。砂州の陰の浅瀬が、川との境目になる。谷の続きが一本だけ深い
  if (mouth > 0) {
    const out = towardRiver(x, z);
    let sill = 8.4 * smooth(0, 17, d) + 7.5 * smooth(-10, 20, out + noise(z * 0.06, 3.7, 115) * 6) * smooth(0, 14, d);
    sill = mix(sill, Math.min(sill, 3.4), Math.exp(-((alongPath(BAR, x, z).gap / 8) ** 2)));
    sill += 5 * Math.exp(-((valley.gap / 10) ** 2)) * smooth(0, 10, d);
    depth = mix(depth, Math.min(depth, sill), mouth);
  }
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

/** その場所が、川ではなく湖か。境目は、口の前の川岸の線 */
export const inLake = (x: number, z: number): boolean => x < 330 && z > -960 && z < -500 && towardRiver(x, z) < 0 && lakeInshore(x, z) > -30;

/** 湖の景色が及ぶ割合。口から川へは、少しずつ移る */
export const lakeShare = (x: number, z: number): number => {
  if (x > 330 || z < -985 || z > -465) return 0;
  return smooth(-34, -14, lakeInshore(x, z)) * smooth(22, -34, towardRiver(x, z));
};
