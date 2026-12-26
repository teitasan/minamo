import { CONFIG } from '../../config';
import type { Limb, Rock, WeedPatch } from '../layout';
import { bow as limb } from '../limb';
import { ISLET } from './mouth';
import { shoreAt } from './shape';

const { waterLevel } = CONFIG.world;
type Floor = (x: number, z: number) => number;
type Between = (min: number, max: number) => number;
type Point = readonly [x: number, y: number, z: number];

/** 岩壁の足元で、二つの大岩に板状の岩が乗った、くぐれる門 */
const GATE = { x: 6, z: -33 } as const;

/** 池の岩。どれも、そこにある訳のある場所に置く */
export function pondRocks(floor: Floor, between: Between): Rock[] {
  const rocks: Rock[] = [];
  /** 底に sunk の割合だけ埋めて置く */
  const put = (x: number, z: number, r: number, { sunk = 0.35, flat = 1, long = 1 } = {}) => {
    const radii = [r * long * between(0.9, 1.2), r * flat * between(0.75, 1), r * between(0.85, 1.05)] as const;
    // 斜面では、低い側が浮かないように据える
    const e = r * long * 0.7;
    const bed = Math.min(floor(x, z), (floor(x + e, z) + floor(x - e, z)) / 2, Math.min(floor(x + e, z), floor(x - e, z), floor(x, z + e), floor(x, z - e)) + r * 0.45);
    rocks.push({ center: [x, bed + radii[1] * (1 - 2 * sunk), z], radii, yaw: between(0, Math.PI * 2) });
  };
  const set = (x: number, y: number, z: number, radii: Point, yaw: number) => rocks.push({ center: [x, y, z], radii, yaw });

  // 岩壁の足元に崩れて積もった岩。壁に近いほど大きい
  const { x: gx, z: gz } = GATE;
  set(gx - 6.4, floor(gx - 6.4, gz) + 3.4, gz, [4, 6.4, 4.8], 0.25);
  set(gx + 6.2, floor(gx + 6.2, gz - 0.6) + 3, gz - 0.6, [4.3, 5.8, 4.6], -0.35);
  set(gx - 0.2, floor(gx, gz) + 11, gz - 0.8, [8.8, 2.7, 5], 0.08);
  for (const [x, z, r] of [
    [-19, -38, 3.6], [-14.5, -34.5, 2.2], [-11, -39, 4.4], [-7.5, -28, 1.5], [18.5, -36, 3.9], [22, -31.5, 2.4],
    [15.5, -28.5, 1.7], [-22.5, -32.5, 1.9], [1.5, -26.5, 1.1], [11, -25.5, 1.3], [-3, -38.5, 2.6], [25, -36.5, 2.2],
  ] as const) put(x, z, r);

  // 岬から沈み島まで、波に洗われて残った石
  for (const [x, z, r] of [
    [13.5, 45, 2.2], [9.6, 41.5, 1.5], [14.6, 38.5, 1.7], [11.2, 35, 1.2], [15.2, 30.5, 2], [20.4, 25.2, 2.9],
    [16.4, 21.6, 1.7], [22.6, 19.4, 2.1], [19.2, 15.4, 2.6], [24.6, 24.2, 1.4], [14, 25.6, 1.3], [17.2, 47.5, 1.4],
  ] as const) put(x, z, r, { sunk: 0.3 });

  // 流れ込みの両岸と、落ち込みの石
  for (const [s, t, r] of [
    [-3.4, -3.2, 1.9], [-2.6, 3.4, 2.2], [-1, -1.5, 0.95], [-1.4, 1.2, 1.1], [2.4, -4.4, 1.4], [3.2, 4.9, 1.6],
    [6.5, -2.6, 0.8], [8.2, 3.4, 0.9], [11.5, 0.4, 0.7], [-6.2, 2.6, 1.6], [-6, -2.8, 1.5],
  ] as const) put(-52.5 + s * 0.89 - t * 0.456, -26 + s * 0.456 + t * 0.89, r, { sunk: 0.3, flat: 0.85 });

  // 入り江の、苔むした平たい岩
  put(24, -29, 2.6, { flat: 0.7, long: 1.3 });
  put(41, -31, 2.2, { flat: 0.7, long: 1.2 });
  put(33.5, -44.5, 1.8, { flat: 0.8 });
  // 口の敷居
  for (const [x, z, r] of [[37, 11.5, 1.6], [40.5, -12.4, 1.9], [35, -10, 1.1]] as const) put(x, z, r);
  // 昔の流れが運び、泥に半分埋まった石
  for (const [x, z, r] of [[-12, 13.5, 1.8], [-4, 3.6, 1.2], [8.5, 11.8, 2.3], [17.5, 5.6, 1.6], [28.5, -8.6, 1.5], [-22, -3.5, 1.4]] as const) put(x, z, r, { sunk: 0.5 });
  // 南の棚の先
  for (const [x, z, r] of [[-14, 37.5, 1.7], [-24, 41, 1.3], [-1.5, 39.5, 1.2], [33, 32.5, 1.6]] as const) put(x, z, r, { sunk: 0.42 });
  return rocks;
}

/** 池の倒木と流木 */
export function pondLimbs(floor: Floor, between: Between): Limb[] {
  const limbs: Limb[] = [];
  const grow = (from: Point, way: Point, length: number, thick: number, depth: number) => {
    const size = Math.hypot(...way);
    const to = way.map((w, k) => from[k]! + (w / size) * length) as unknown as Point;
    // 枝先が、底や水面を突き抜けないようにする
    const end: Point = [to[0], Math.min(waterLevel - 1, Math.max(floor(to[0], to[2]) + thick, to[1])), to[2]];
    const branch = limb(from, end, [thick, thick * 0.4], [between(-1, 1) * length * 0.07, between(-0.2, 1) * length * 0.09, between(-1, 1) * length * 0.07], 5, 'branch');
    limbs.push(branch);
    if (depth === 0) return;
    for (let i = 0; i < 2 + depth; i++) {
      const at = branch.points[2 + (i % 3)]!;
      grow(at, [way[0] / size + between(-0.9, 0.9), way[1] / size + between(-0.5, 0.8), way[2] / size + between(-0.9, 0.9)], length * between(0.35, 0.6), thick * 0.5, depth - 1);
    }
  };

  // 南西の岸から、深みへ倒れ込んだ大木。根は岸に残っている
  const [bx, bz] = shoreAt(151, -1.5);
  const tip: Point = [-15.5, floor(-15.5, 25) + 2.4, 25];
  const trunk = limb([bx, waterLevel + 1.6, bz], tip, [2, 0.75], [0, 2.6, 2.4], 9, 'trunk');
  limbs.push(trunk);
  for (const [i, way, length, thick] of [
    [4, [0.45, 0.55, -1], 10, 0.55], [5, [0.5, 0.35, 1], 11, 0.6], [6, [0.6, 0.9, -0.5], 11, 0.5],
    [7, [0.7, 0.2, -1], 10, 0.48], [7, [0.7, 0.7, 0.9], 10, 0.45], [8, [1, 0.8, 0.1], 9, 0.42], [9, [1, 0.1, -0.35], 8, 0.4], [3, [0.2, -0.4, 1], 7, 0.45],
  ] as const) grow(trunk.points[i]!, way, length, thick, 1);
  // 岸の土がえぐられて、水中にむき出しになった根
  for (let i = 0; i < 9; i++) {
    const [x, z] = shoreAt(143 + i * 2.3, between(0.2, 1.2));
    const [x2, z2] = shoreAt(143 + i * 2.3 + between(-5, 5), between(3, 5.5));
    limbs.push(limb([x, waterLevel + between(-0.6, 0.8), z], [x2, Math.max(floor(x2, z2) + 0.1, waterLevel - between(4, 8.5)), z2], [between(0.28, 0.5), 0.09], [0, between(0.3, 1.2), 0], 5, 'root'));
  }

  // 深みに沈んで久しい丸太。泥に半分埋まっている
  const lay = (x: number, z: number, angle: number, length: number, thick: number, lift: number) => {
    const [x2, z2] = [x + Math.cos(angle) * length, z + Math.sin(angle) * length];
    limbs.push(limb([x, floor(x, z) + thick * 0.35, z], [x2, floor(x2, z2) + thick * 0.5 + lift, z2], [thick, thick * 0.72], [0, between(-0.2, 0.3), between(-0.8, 0.8)], 6, 'trunk'));
  };
  lay(-13, -13.5, -0.42, 17, 1.25, 0.4);
  lay(9, -9, 2.1, 13, 0.85, 2.8);
  lay(28, 13, 1.1, 12, 0.8, 3.4);
  // 切り株。根が底をつかんでいる
  const [sx, sz] = [26.5, -17];
  const base = floor(sx, sz);
  limbs.push(limb([sx, base - 0.6, sz], [sx + 0.5, base + 5.6, sz - 0.3], [2.3, 1.7], [0, 0, 0], 4, 'stump'));
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + between(-0.25, 0.25);
    const [x, z] = [sx + Math.cos(a) * between(5, 7.5), sz + Math.sin(a) * between(5, 7.5)];
    limbs.push(limb([sx + Math.cos(a) * 1.4, base + 1.5, sz + Math.sin(a) * 1.4], [x, floor(x, z) - 0.1, z], [0.75, 0.2], [0, 0.7, 0], 5, 'root'));
  }
  // 出口のそばに引っかかった流れ木
  const [ox, oz] = [37.5, 15];
  for (const [dx, dz, up, length, thick] of [[-0.3, 0.95, 0.35, 10, 0.5], [0.6, 0.8, 0.15, 9, 0.38], [-0.9, 0.5, 0.25, 8, 0.32]] as const) {
    const from: Point = [ox, floor(ox, oz) + thick, oz];
    limbs.push(limb(from, [ox + dx * length, Math.max(floor(ox + dx * length, oz + dz * length) + thick, from[1] + up * length), oz + dz * length], [thick, thick * 0.4], [0.3, 0.5, -0.3], 5, 'branch'));
  }
  return limbs;
}

/** 池の水草。浅い方から、ヨシ、葉の広い沈水植物、深い所のセキショウモと、すむ深さの順に帯になる */
export function pondWeeds(): WeedPatch[] {
  const along = (degrees: number, into: number, radius: number, kind: WeedPatch['kind']): WeedPatch => {
    const [x, z] = shoreAt(degrees, into);
    return { x, z, radius, kind };
  };
  return [
    along(94, 4.5, 4, 'reed'), along(103, 6, 5.2, 'reed'), along(112, 6.5, 5.6, 'reed'), along(121, 6.5, 5.4, 'reed'), along(130, 6, 4.8, 'reed'),
    along(226, 5.5, 4, 'reed'), along(52, 5, 4.2, 'reed'),
    along(99, 17, 4, 'pondweed'), along(116, 19, 4.4, 'pondweed'), along(38, 12, 4, 'pondweed'), along(20, 9.5, 3.8, 'pondweed'), along(338, 13, 4, 'pondweed'),
    { x: 23.5, z: 21.5, radius: 3.6, kind: 'pondweed' }, { x: 14.5, z: 22.5, radius: 3.4, kind: 'pondweed' },
    { x: -17, z: -20, radius: 5, kind: 'ribbon' }, { x: -9.5, z: -22, radius: 4.6, kind: 'ribbon' }, { x: -15, z: -7.5, radius: 4.8, kind: 'ribbon' }, { x: 4, z: -17.5, radius: 4.6, kind: 'ribbon' },
    // 口の小島と、砂州の先、両岸の浅瀬。奥が見え隠れする
    { x: ISLET.x - 5, z: ISLET.z - 5, radius: 4, kind: 'reed' }, { x: ISLET.x - 5.5, z: ISLET.z + 5, radius: 4.4, kind: 'reed' }, { x: ISLET.x + 3.5, z: ISLET.z + 10, radius: 3.4, kind: 'reed' }, { x: 87, z: -4, radius: 3.8, kind: 'reed' },
    { x: 77, z: -17, radius: 4.8, kind: 'reed' }, { x: 69, z: -26, radius: 5, kind: 'reed' }, { x: 60, z: -33, radius: 4.2, kind: 'reed' },
    { x: 62, z: 41, radius: 4.6, kind: 'reed' }, { x: 75, z: 45, radius: 5, kind: 'reed' }, { x: 91, z: 53, radius: 4, kind: 'reed' },
    { x: 74, z: -8, radius: 5, kind: 'pondweed' }, { x: 84, z: 4, radius: 4.4, kind: 'pondweed' }, { x: 62, z: 27, radius: 4, kind: 'pondweed' },
    { x: 82, z: 16, radius: 4.2, kind: 'ribbon' }, { x: 101, z: 28, radius: 4.4, kind: 'ribbon' }, { x: 66, z: -13, radius: 3.8, kind: 'hornwort' },
    { x: 21, z: -21.5, radius: 3.8, kind: 'hornwort' }, { x: -5, z: 23, radius: 4, kind: 'hornwort' }, { x: 31, z: -3, radius: 3.6, kind: 'hornwort' }, { x: -37, z: 2, radius: 3.6, kind: 'hornwort' },
  ];
}
