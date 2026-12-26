import { CONFIG } from '../../config';
import { alongPath, clamp01, fbm, mix, noise, smooth, smoothMax } from '../noise';

/**
 * 池の地形。山ぎわの湧き水と小川がたまり、東で川へ開いたワンド。口の形は mouth.ts。
 * 実物の池を形づくる要素（岸の棚、かけ上がり、流れ込みの三角州、昔の流路、岩壁、岬と沈み島、入り江、湧き水）を重ねて作る。
 * 角度は東（+X）が 0、南（+Z）が 90 度。
 */

const { waterLevel } = CONFIG.world;
/** 岸までの隔たりを測る、池の真ん中 */
export const HEART = [-2, 0] as const;

/** 岸の一区切り。15度ごとに置き、間はなめらかにつなぐ */
type Sector = readonly [
  /** 真ん中から水ぎわまで */
  shore: number,
  /** 岸の棚の深さと幅。水ぎわから棚の深さになるまでの幅 */
  shelf: number, width: number, ramp: number,
  /** 棚の先で、深みへ落ち込む斜面の幅 */
  drop: number,
];
const SECTORS: readonly Sector[] = [
  // 東：川へ開いた口。浅い敷居になっている
  [53, 12, 7, 5, 13], [55, 10, 6, 5, 13], [59, 7, 7, 6, 12], [63, 6, 11, 7, 13],
  // 南東：岬の付け根
  [57, 6, 7, 5, 12], [50, 5, 4, 3, 10],
  // 南：ヨシの生える遠浅の棚
  [55, 6, 9, 8, 13], [58, 6.5, 12, 10, 12], [61, 6.5, 12, 10, 12], [64, 7, 9, 7, 12],
  // 南西：水にえぐられた、切り立った岸
  [60, 9, 4, 2, 10], [56, 9, 4, 1.8, 10], [55, 7, 5, 3, 12], [55, 5, 6, 4, 13],
  // 北西：流れ込み
  [57, 4, 8, 4, 13], [62, 5, 9, 5, 13], [57, 6, 5, 4, 10],
  // 北：岩壁
  [52, 4, 2, 1.5, 9], [50, 3, 1, 1.2, 8], [51, 4, 2, 1.5, 9], [57, 8, 6, 4, 12],
  // 北東：スイレンの入り江
  [68, 12, 23, 10, 15], [64, 11.5, 18, 8, 15], [56, 11, 9, 6, 13],
];

const wrap = (i: number) => (i + SECTORS.length) % SECTORS.length;
const sector: [number, number, number, number, number] = [0, 0, 0, 0, 0];
/** 向きに応じた岸の作り。返す入れ物は使い回す */
function sectorAt(angle: number): readonly number[] {
  const at = ((angle / (Math.PI * 2)) * SECTORS.length + SECTORS.length) % SECTORS.length;
  const i = Math.floor(at);
  const t = at - i;
  const [a, b, c, d] = [SECTORS[wrap(i - 1)]!, SECTORS[wrap(i)]!, SECTORS[wrap(i + 1)]!, SECTORS[wrap(i + 2)]!];
  for (let k = 0; k < 5; k++) {
    const [p, q, r, s] = [a[k]!, b[k]!, c[k]!, d[k]!];
    sector[k] = q + 0.5 * t * (r - p + t * (2 * p - 5 * q + 4 * r - s + t * (3 * (q - r) + s - p)));
  }
  return sector;
}

/** 水ぎわから池の内側への隔たり。陸では負 */
export function inshore(x: number, z: number): number {
  const [dx, dz] = [x - HEART[0], z - HEART[1]];
  const wobble = noise(x * 0.16, z * 0.16, 40) * 1.3 + noise(x * 0.42, z * 0.42, 41) * 0.5;
  return sectorAt(Math.atan2(dz, dx))[0]! + wobble - Math.hypot(dx, dz);
}

/** その向きの水ぎわの場所。into は、そこから池の内側へ入る分 */
export function shoreAt(degrees: number, into = 0): readonly [x: number, z: number] {
  const angle = (degrees * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  let r = 30;
  while (r < 72 && inshore(HEART[0] + cos * r, HEART[1] + sin * r) > into) r += 0.1;
  return [HEART[0] + cos * r, HEART[1] + sin * r];
}

/** 昔の流路。流れ込みから、うねりながら出口へ続く溝 */
export const OLD_CHANNEL = [[-30, -8], [-20, 2], [-9, 9], [3, 8], [13, 1], [24, -4], [36, -2]] as const;
/** 南東の岸から沖へ伸びる尾根の芯。先端が沈み島になる */
export const RIDGE = [[13, 51], [11, 42], [13, 33], [18, 24], [20, 17]] as const;
/** 流れ込みの口と、流れの向き */
export const INLET = { x: -52.5, z: -26, dx: 0.89, dz: 0.456 } as const;
/** 砂を巻き上げて湧く所。x, z, 半径 */
export const SPRINGS = [[-33, 15, 3.4], [-27, 19.5, 2.3], [-36, 21, 1.8]] as const;
/** 岩壁の、横の広がり（x） */
const CLIFF = [-22, 24] as const;

/** 尾根の芯の高さ。岸から下り、鞍部を経て、沈み島で盛り上がる */
const crestAt = (t: number) => mix(mix(31, 15.5, smooth(0, 0.42, t)), 12.5, smooth(0.35, 0.52, t)) + 7.5 * smooth(0.56, 0.86, t);

/** 流れ込みの口を原点に、沖へ s、横へ t */
export function inletAxis(x: number, z: number): readonly [s: number, t: number] {
  const { dx, dz } = INLET;
  const [px, pz] = [x - INLET.x, z - INLET.z];
  return [px * dx + pz * dz, pz * dx - px * dz];
}

/** 三角州の上を流れる筋。沖へ向かって少し蛇行する */
const rillAt = (s: number) => Math.sin(s * 0.22) * 1.8;

/** 岩壁らしさ（0〜1） */
export function cliffAt(x: number, z: number): number {
  if (z > -24) return 0;
  return smooth(CLIFF[0] - 7, CLIFF[0] + 3, x) * (1 - smooth(CLIFF[1] - 3, CLIFF[1] + 7, x)) * smooth(22, 10, inshore(x, z));
}

/** 三角州の、積もった砂れきの面の高さ。流れ込みの口から扇の形に広がる */
function deltaTop(x: number, z: number): number {
  const [s, t] = inletAxis(x, z);
  const far = Math.hypot(s, t);
  if (s < -6 || far > 52) return -100;
  const spread = Math.atan2(t, Math.max(0.5, s + 5));
  // 先端は、流れの当たる所ほど沖へ張り出し、崩れた跡で細かく出入りする
  const front = 18.5 - (spread / 0.8) ** 2 * 5 + noise(spread * 3.1, 3.1, 50) * 3.2 + noise(spread * 9, 7.7, 51) * 1.1;
  const top = waterLevel - 3.4 - 0.11 * far - (spread / 1.1) ** 2 * 2.6;
  const rill = 1.5 * Math.exp(-(((t - rillAt(s)) / 1.9) ** 2)) * smooth(26, 14, s);
  // 先端からは、砂れきが転がって止まる角度（およそ30度）で落ち、裾は緩む
  const beyond = Math.max(0, far - front);
  const fall = beyond * 0.72 - 2 * smooth(20, 34, beyond);
  return top - rill - fall + fbm(x * 0.16, z * 0.16, 3, 52) * 0.9;
}

/** 陸の高さ。水ぎわは低い草の土手で、その外は急に高くなり、跳んでも越えられない */
function bank(out: number, x: number, z: number): number {
  const cliff = cliffAt(x, z);
  const low = 0.5 * out + 1.1 * smooth(0, 2, out);
  const rise = Math.max(0, out - mix(3, 0.2, cliff)) * mix(2.5, 3.4, cliff);
  return waterLevel + low + rise + noise(x * 0.3, z * 0.3, 60) * Math.min(1, out * 0.2);
}

/** 池の水底と、まわりの陸の高さ */
export function pondFloor(x: number, z: number): number {
  const [hx, hz] = [x - HEART[0], z - HEART[1]];
  const d = inshore(x, z);
  const [s, t] = inletAxis(x, z);
  if (d <= 0) {
    // 小川の刻んだ谷。小さな落ち込みを経て、池へ注ぐ
    const land = bank(-d, x, z);
    const gully = waterLevel + 0.6 + 3.2 * smooth(1, 3.5, -s) + 0.22 * Math.max(0, -s) + Math.max(0, Math.abs(t) - 2.6) * 1.7;
    return s < 6 ? Math.min(land, smoothMax(gully, waterLevel - 2 + -s, 1)) : land;
  }
  const [, shelf, width, ramp, drop] = sectorAt(Math.atan2(hz, hx)) as Sector;

  // 岸の棚と、深みへのかけ上がり
  const old = alongPath(OLD_CHANNEL, x, z);
  const basin = 25.6 + 1.4 * smooth(22, 4, old.gap) + fbm(x * 0.05, z * 0.05, 3, 10) * 1.5;
  const edge = d + noise(x * 0.12, z * 0.12, 11) * 2.2;
  const fall = smooth(width, width + drop, edge);
  let depth = shelf * clamp01(d / ramp) ** 0.75;
  depth = mix(depth, basin, fall);
  let floor = waterLevel - depth + fbm(x * 0.13, z * 0.13, 3, 12) * 0.9 * clamp01(d / 6);

  // 昔の流路。曲がりの外側ほど切り立つ
  const bend = Math.sin(old.t * Math.PI * 4.2);
  const across = old.gap / (4.4 + (1.3 * bend * old.side) / (Math.abs(old.side) + 1.5));
  floor -= 3 * Math.exp(-(across ** 4)) * smooth(0, 0.08, old.t) * smooth(1, 0.8, old.t) * fall;

  // 岬から沈み島へ続く尾根。昔の流れに削られた東側が急
  const ridge = alongPath(RIDGE, x, z);
  const half = mix(6.5, 7.8, smooth(0.6, 1, ridge.t)) * mix(0.78, 1.15, smooth(4, -4, ridge.east));
  const lump = fbm(x * 0.2, z * 0.2, 3, 13) * 1.8;
  floor = smoothMax(floor, crestAt(ridge.t) - (ridge.gap / half) ** 1.7 * 6.4 + lump * 0.7, 1.6);

  // 流れ込みの三角州
  floor = smoothMax(floor, deltaTop(x, z), 2.4);

  // 岩壁。地層に沿って段になり、縦の割れ目が走る
  const cliff = cliffAt(x, z);
  if (cliff > 0) {
    const tilt = floor + x * 0.07 + noise(x * 0.1, z * 0.1, 14);
    const step = 3.1;
    const level = tilt / step;
    const ledge = (Math.floor(level) + smooth(0.62, 0.98, level - Math.floor(level))) * step;
    const crack = Math.exp(-((noise(x * 0.23, z * 0.05, 15) / 0.12) ** 2)) * 1.5;
    floor = mix(floor, floor + (ledge - tilt) * 0.85 - crack + noise(x * 0.7, z * 0.7, 16) * 0.35, cliff * smooth(3, 7, floor));
  }

  // 湧き水のくぼみ。まわりに、吹き上げた砂が低く積もる
  for (const [sx, sz, r] of SPRINGS) {
    const g = Math.hypot(x - sx, z - sz) / r;
    if (g < 3) floor += -1.5 * Math.exp(-((g * 1.35) ** 4)) + 0.45 * Math.exp(-(((g - 1.35) / 0.45) ** 2));
  }
  return Math.max(0.2, floor);
}

/**
 * 小川の水が、池を横切り、口の砂州の脇を通って川へ抜ける筋。x, z, 筋の半分の幅, 毎秒の速さ。
 * 子が泳ぎ始める池の真ん中（0, 0）は外し、じっとしていても親のそばから運ばれないようにする
 */
const STREAM = [[-60, -30, 2.4, 4.5], [-50, -24.8, 2.6, 4], [-37, -17, 6, 1.7], [-18, -13, 9, 0.75], [2, -15, 11, 0.6], [22, -9, 10, 0.65], [38, -1, 10, 0.9], [52, 5, 11, 1], [68, 17, 12, 1.1], [84, 31, 12, 1.2], [99, 41, 12, 1.2], [116, 51, 11, 0.6]] as const;
const COURSE = STREAM.map(([x, z]) => [x, z] as const);

/** 池の水面近くの流れ。筋から外れた深みや入り江では、よどんで動かない */
export function pondFlow(x: number, z: number): readonly [x: number, z: number] {
  if (z < -46 || z > 66) return STILL;
  const { t, gap } = alongPath(COURSE, x, z);
  const at = Math.min(STREAM.length - 1.001, t * (STREAM.length - 1));
  const i = Math.floor(at);
  const [a, b] = [STREAM[i]!, STREAM[i + 1]!];
  const across = 1 - (gap / mix(a[2], b[2], at - i)) ** 2;
  if (across <= 0) return STILL;
  // 折れ目で向きが急に変わらないよう、前後の向きを混ぜる
  const near = STREAM[at - i < 0.5 ? Math.max(0, i - 1) : Math.min(STREAM.length - 2, i + 1)]!;
  const next = STREAM[(at - i < 0.5 ? Math.max(0, i - 1) : Math.min(STREAM.length - 2, i + 1)) + 1]!;
  const share = Math.abs(at - i - 0.5);
  const [ax, az, nx, nz] = [b[0] - a[0], b[1] - a[1], next[0] - near[0], next[1] - near[1]];
  const [al, nl] = [Math.hypot(ax, az), Math.hypot(nx, nz)];
  const [dx, dz] = [mix(ax / al, nx / nl, share), mix(az / al, nz / nl, share)];
  const speed = (mix(a[3], b[3], at - i) * across) / Math.hypot(dx, dz);
  return [dx * speed, dz * speed];
}
const STILL = [0, 0] as const;
