import { Color, MathUtils, Vector3 } from 'three';
import { curve, type Curve } from '../fish/curve';
import type { Mold } from '../fish/mold';
import { addBall, addPatch, addTube, Mirror, type Rig } from '../shell/form';
import type { Level } from '../shoal';

/** セミの形。頭の先から、たたんだ翅の先までを 1 とする。水面に落ちて、翅を半ば開いて張り付かせた姿勢で作る。ヒグラシも、寸法を変えてこれを使う */

const { lerp, smoothstep } = MathUtils;

/** 部位の番号。rig は（部位, 脚の番号か翅の縁, 脚の節か翅の先へ向かう割合, 左右） */
export const PIECE = { thorax: 0, collar: 1, belly: 2, head: 3, nose: 4, eye: 5, fore: 6, hind: 7, leg: 8, lid: 9, beak: 10, spine: 11, horn: 12 } as const;
/** 脚の節 */
export const JOINT = { coxa: 0, femur: 1, tibia: 2, tarsus: 3 } as const;

/** 胴を輪切りにした形。横の半径、下と上の高さ、角ばり（2 で丸く、大きいほど四角い） */
interface Loft { readonly girth: Curve; readonly low: Curve; readonly high: Curve; readonly square: number }

export interface WingShape {
  /** 付け根。中心からの隔たりと、頭の先からの距離 */
  readonly root: readonly [x: number, s: number];
  readonly long: number;
  /** 体の軸から外へ開く角度 */
  readonly lean: number;
  /** 前と後ろの縁。付け根と先を結ぶ線からの隔たりで、後ろの縁が正。単位は翅の長さ */
  readonly front: Curve;
  readonly back: Curve;
  /** 前の縁を走る太い脈の半径 */
  readonly rim: number;
  /** 水面からの高さと、背に被さる所で背から浮く高さ。後翅は前翅の下に重なる */
  readonly level: number;
  readonly lift: number;
}

export interface CicadaShape {
  readonly head: Loft;
  /** 鼻のように膨らんだ額の板 */
  readonly nose: { readonly at: readonly [y: number, s: number]; readonly radii: readonly [number, number, number] };
  readonly eye: { readonly at: readonly [x: number, y: number, s: number]; readonly radii: readonly [number, number, number] };
  /** 口吻の先の位置 */
  readonly beak: number;
  readonly thorax: Loft;
  /** 前胸の背の板。横幅と、背の中央の前後の縁 */
  readonly collar: { readonly wide: Curve; readonly front: number; readonly back: number };
  readonly belly: Loft & { readonly rings: Rings; readonly end: number };
  /** 腹弁。中央の隙間、幅、前の縁、長さ */
  readonly lid: { readonly gap: number; readonly wide: number; readonly from: number; readonly long: number };
  readonly fore: WingShape;
  readonly hind: WingShape;
  /** 脚の太さの倍率 */
  readonly limb: number;
}
/** 腹の節の始まり、幅、数 */
export interface Rings { readonly from: number; readonly wide: number; readonly count: number }

const spot = (x: number, y: number, s: number) => new Vector3(x, y, 0.5 - s);

/** 前、中、後ろの脚。右側の、体の中の根元、付け根、ひざ、足首、つま先。水の中へ下ろして左右へ広げる */
export const LEGS = [
  { root: spot(0.018, -0.056, 0.1), hip: spot(0.054, -0.093, 0.14), knee: spot(0.136, -0.074, 0.074), ankle: spot(0.202, -0.098, 0.002), toe: spot(0.226, -0.11, -0.034) },
  { root: spot(0.018, -0.064, 0.176), hip: spot(0.064, -0.098, 0.21), knee: spot(0.166, -0.074, 0.186), ankle: spot(0.268, -0.1, 0.22), toe: spot(0.302, -0.112, 0.25) },
  { root: spot(0.018, -0.066, 0.25), hip: spot(0.064, -0.1, 0.28), knee: spot(0.172, -0.074, 0.316), ankle: spot(0.268, -0.102, 0.432), toe: spot(0.292, -0.113, 0.478) },
] as const;

const WHITE = new Color(1, 1, 1);
const ORIGIN = new Vector3();

interface Detail {
  readonly head: readonly [around: number, steps: number];
  readonly nose: readonly [around: number, steps: number];
  readonly eye: readonly [around: number, steps: number];
  readonly collar: readonly [columns: number, rows: number];
  readonly thorax: readonly [around: number, steps: number];
  /** 腹の周りと、一節の中の段の位置。省けば、節をまとめて steps 段で作る */
  readonly belly: readonly [around: number, steps: number, parts?: readonly number[]];
  readonly fore: readonly [columns: number, rows: number];
  readonly hind: readonly [columns: number, rows: number];
  /** 翅の前の縁と、脚の角の数。奇数だと左右で形がずれる */
  readonly rim: number;
  readonly limb: readonly [around: number, steps: number];
  /** 口吻の周りの数と、脚と口吻の太さの倍率。遠くで消えないよう太らせる */
  readonly beak: number;
  readonly thick: number;
  /** 足先、棘、触角などの細かなもの */
  readonly fine: boolean;
}
const DETAILS: Readonly<Record<Level, Detail>> = {
  near: { head: [26, 9], nose: [16, 10], eye: [12, 8], collar: [22, 7], thorax: [22, 11], belly: [24, 0, [0.02, 0.32, 0.97]], fore: [10, 20], hind: [8, 11], rim: 6, limb: [8, 7], beak: 6, thick: 1, fine: true },
  mid: { head: [12, 5], nose: [8, 5], eye: [8, 5], collar: [10, 3], thorax: [12, 4], belly: [14, 0, [0.05, 0.9]], fore: [6, 11], hind: [4, 6], rim: 4, limb: [4, 3], beak: 4, thick: 1.2, fine: false },
  far: { head: [8, 3], nose: [6, 3], eye: [4, 3], collar: [4, 1], thorax: [8, 2], belly: [8, 4], fore: [3, 6], hind: [2, 4], rim: 0, limb: [4, 1], beak: 4, thick: 1.6, fine: false },
};

/** 角の丸い四角の輪 */
const bent = (x: number, n: number) => Math.sign(x) * Math.abs(x) ** (2 / n);

function addLoft(mold: Mold, { girth, low, high, square }: Loft, stations: readonly number[], around: number, piece: number, base = ORIGIN, plump: (s: number) => number = () => 1): void {
  const rows = stations.length - 1;
  const place = (v: number) => {
    const i = Math.min(rows - 1, Math.floor(v * rows + 1e-9));
    return lerp(stations[i]!, stations[i + 1]!, v * rows - i);
  };
  addPatch(mold, {
    at(u, v) {
      const [s, turn] = [place(v), u * Math.PI * 2];
      const [middle, half, swell] = [(low(s) + high(s)) / 2, (high(s) - low(s)) / 2, plump(s)];
      return spot(girth(s) * swell * bent(Math.sin(turn), square), middle - half * swell * bent(Math.cos(turn), square), s);
    },
    columns: around, rows, inside: (_, v) => spot(0, (low(place(v)) + high(place(v))) / 2, place(v)),
    rig: () => [piece, 0, 0, 0], base, tint: () => WHITE,
  });
}
const evenly = (from: number, to: number, steps: number) => Array.from({ length: steps + 1 }, (_, i) => lerp(from, to, i / steps));

// ---- 頭 ----
/** 頭の後ろの縁。襟の下に隠れる */
const NAPE = 0.125;

function addHead(mold: Mold, { head, nose, beak }: CicadaShape, detail: Detail): void {
  // 前の縁ほど細かく刻む
  addLoft(mold, head, evenly(0, 1, detail.head[1]).map((v) => 0.008 + (NAPE - 0.008) * v ** 1.5), detail.head[0], PIECE.head);
  addBall(mold, { centre: spot(0, ...nose.at), radii: nose.radii, around: detail.nose[0], steps: detail.nose[1], rig: () => [PIECE.nose, 0, 0, 0], base: ORIGIN, tint: () => WHITE });
  // 額の板の下から細くなり、口吻へ続く
  const [y, s] = nose.at;
  const chin = spot(0, y - nose.radii[1] * 0.72, s + nose.radii[2] * 0.35);
  const lip = spot(0, -0.098, s + 0.066);
  const tip = spot(0, -0.1, beak);
  const sag = new Vector3();
  const along = (v: number) => (v < 0.25 ? chin.clone().lerp(lip, v * 4) : lip.clone().lerp(tip, (v - 0.25) / 0.75).add(sag.set(0, -0.011 * Math.sin(((v - 0.25) / 0.75) * Math.PI), 0)));
  const wide = curve([[0, 0.021], [0.12, 0.015], [0.25, 0.0088], [0.32, 0.0072], [0.8, 0.0056], [0.97, 0.0042], [1, 0.0008]]);
  addTube(mold, {
    path: along, radius: (v) => [wide(v) * detail.thick, wide(v) * 0.8 * detail.thick], around: detail.beak, steps: detail.fine ? 14 : detail.beak === 4 && detail.thick > 1.5 ? 2 : 5,
    rig: (_, v) => [PIECE.beak, 0, v, 0], base: chin, tint: () => WHITE,
  });
}

function addEye(mold: Mold, { eye }: CicadaShape, [around, steps]: Detail['eye']): void {
  addBall(mold, { centre: spot(...eye.at), radii: eye.radii, around, steps, rig: () => [PIECE.eye, 0, 0, 1], base: ORIGIN, tint: () => WHITE });
}
/** 目の前から出る、短い毛のような触角 */
function addHorn(mold: Mold, { eye: { at: [x, y, s] } }: CicadaShape): void {
  const base = spot(x * 0.56, y - 0.008, s - 0.022);
  const path = (v: number) => base.clone().add(new Vector3(0.056 * v, 0.004 + 0.012 * v * (1 - v), 0.034 * v - 0.022 * v * v));
  const thick = (v: number) => (v < 0.16 ? 0.0034 : 0.0017 * (1 - 0.6 * v));
  addTube(mold, { path, radius: (v) => [thick(v), thick(v)], around: 4, steps: 7, rig: () => [PIECE.horn, 0, 0, 1], base, tint: () => WHITE });
}

// ---- 胸 ----
const THORAX = [0.09, 0.372] as const;

/** 前胸の背の板。背を覆い、横へ垂れて、後ろの角が張り出す。背の中央が 0、横の裾が 1 */
const drape = { x: curve([[0, 0], [0.3, 0.52], [0.55, 0.86], [0.75, 1], [1, 0.93]]), y: curve([[0, 1], [0.3, 0.9], [0.55, 0.62], [0.75, 0.3], [1, 0]]) };

function addCollar(mold: Mold, { collar: { wide, front, back }, thorax }: CicadaShape, [columns, rows]: Detail['collar']): void {
  addPatch(mold, {
    at(u, v) {
      const t = Math.abs(2 * u - 1);
      const s = lerp(front + 0.004 * t, back + 0.02 * t * t, v);
      const top = lerp(0.052, thorax.high(back) + 0.007, smoothstep(v, 0, 0.85));
      return spot(Math.sign(2 * u - 1) * wide(s) * drape.x(t), lerp(-0.034, top, drape.y(t)), s);
    },
    columns, rows, inside: (_, v) => spot(0, 0, lerp(front, back, v)), rig: () => [PIECE.collar, 0, 0, 0], base: ORIGIN, tint: () => WHITE,
  });
}

/** 鳴く穴を塞ぐ腹弁。後ろの縁の丸い、固い板 */
function addLid(mold: Mold, { lid: { gap, wide, from, long }, thorax }: CicadaShape, fine: boolean): void {
  const [breadth, depth] = [thorax.girth(0.3) * 1.06, thorax.low(0.3)];
  addPatch(mold, {
    at(u, v) {
      const x = gap + wide * u;
      const reach = Math.sqrt(1 - ((u - 0.4) / 0.62) ** 2);
      const round = (1 - Math.min(1, x / breadth) ** 2.6) ** (1 / 2.6);
      // 後ろの縁が、腹からわずかに浮く
      return spot(x, (depth - 0.005) * round - 0.006 * smoothstep(v, 0, 0.25) - 0.002, from + long * v * reach);
    },
    columns: fine ? 8 : 4, rows: fine ? 5 : 2, inside: () => spot(0, 0.05, from + long / 2), rig: () => [PIECE.lid, 0, 0, 1], base: ORIGIN, tint: () => WHITE,
  });
}

// ---- 腹 ----
/** 腹の付け根。雌の短い腹は、ここへ向かって縮める */
export const WAIST = 0.345;

function addBelly(mold: Mold, { belly }: CicadaShape, [around, steps, parts]: Detail['belly']): void {
  const { rings: { from, wide, count }, end } = belly;
  const last = from + count * wide;
  const inner = parts ? Array.from({ length: count }, (_, i) => parts.map((f) => from + (i + f) * wide)).flat() : evenly(from, last, steps - 1);
  const tail = parts ? [0.06, 0.35, 0.7, 0.92] : [];
  const stations = [WAIST, ...inner, ...tail.map((f) => lerp(last, end, f)), end];
  /** 節の後ろの縁が、次の節に被さって段になる */
  const swell = (s: number) => {
    const ring = (s - from) / wide;
    if (!parts || ring < 0) return 1;
    return ring < count ? 1 - 0.055 * (1 - smoothstep(ring % 1, 0, 0.32)) : 0.93;
  };
  addLoft(mold, belly, stations, around, PIECE.belly, spot(0, 0, WAIST), swell);
}

// ---- 翅 ----
/** 翅の上の点。体に触れる所は背に被さって盛り上がり、その外は水面に張り付く */
function wingAt({ thorax, belly }: CicadaShape, { root: [x0, s0], long, lean, front, back, level, lift }: WingShape, u: number, v: number): Vector3 {
  // 付け根と先を細かく刻み、先を丸くする
  const a = 1 - (1 - v ** 1.35) ** 1.9;
  const b = lerp(front(a), back(a), u);
  const [x, s] = [x0 + long * (a * Math.sin(lean) - b * Math.cos(lean)), s0 + long * (a * Math.cos(lean) + b * Math.sin(lean))];
  const [wide, top] = [Math.max(thorax.girth(s), belly.girth(s)) + 0.01, Math.max(0, thorax.high(s), belly.high(s)) + lift * (1 - smoothstep(s, 0.6, 0.8))];
  return spot(x, level + top * (1 - smoothstep(x, 0.35 * wide, 1.55 * wide)), s);
}

function addWing(mold: Mold, shape: CicadaShape, piece: number, [columns, rows]: Detail['fore'], rim: number): void {
  const wing = piece === PIECE.fore ? shape.fore : shape.hind;
  const shared = { base: wingAt(shape, wing, 0, 0), tint: () => WHITE };
  addPatch(mold, { at: (u, v) => wingAt(shape, wing, u, v), columns, rows, rig: (_, v) => [piece, 0, v, 1], ...shared });
  if (!rim) return;
  const thick = curve([[0, wing.rim * 1.25], [0.3, wing.rim], [0.8, wing.rim * 0.5], [1, wing.rim * 0.06]]);
  addTube(mold, { path: (v) => wingAt(shape, wing, 0, v * 0.92), radius: (v) => [thick(v), thick(v) * 0.8], around: rim, steps: rows, rig: (_, v) => [piece, 1, v, 1], ...shared });
}

// ---- 脚 ----
const slim = {
  coxa: curve([[0, 0.018], [0.3, 0.021], [0.62, 0.0185], [0.84, 0.0122], [0.92, 0.0132], [1, 0.006]]),
  /** 前脚の腿は太い */
  thigh: curve([[0, 0.008], [0.16, 0.0155], [0.5, 0.0185], [0.8, 0.013], [0.93, 0.0115], [1, 0.006]]),
  femur: curve([[0, 0.0075], [0.2, 0.0115], [0.65, 0.0112], [0.9, 0.0088], [1, 0.0055]]),
  tibia: curve([[0, 0.0062], [0.1, 0.0075], [0.4, 0.0056], [0.85, 0.0052], [1, 0.006]]),
  tarsus: curve([[0, 0.0042], [0.2, 0.0052], [0.3, 0.004], [0.85, 0.0038], [1, 0.0022]]),
} as const;

function addSpine(mold: Mold, from: Vector3, towards: Vector3, size: number, rig: Rig, base: Vector3): void {
  addTube(mold, { path: (v) => from.clone().addScaledVector(towards, size * v), radius: (v) => [size * 0.2 * (1 - v), size * 0.2 * (1 - v)], up: new Vector3(0.3, 1, 0.2), around: 3, steps: 1, rig: () => rig, base, tint: () => WHITE });
}

function addLeg(mold: Mold, { limb }: CicadaShape, detail: Detail, leg: 0 | 1 | 2): void {
  const { root, hip, knee, ankle, toe } = LEGS[leg];
  const { fine, limb: [around, steps] } = detail;
  const rig = (joint: number, piece: number = PIECE.leg): Rig => [piece, leg, joint, 1];
  const rod = (from: Vector3, to: Vector3, joint: number, size: Curve, count: number, grow = 1) => {
    const thick = (v: number) => size(v) * limb * grow * detail.thick;
    addTube(mold, { path: (v) => from.clone().lerp(to, v), radius: (v) => [thick(v), thick(v)], around, steps: count, rig: () => rig(joint), base: hip, tint: () => WHITE });
  };
  if (fine || detail.thick < 1.5) rod(root, hip, JOINT.coxa, slim.coxa, fine ? 7 : 2, leg ? 1 : 1.08);
  rod(hip, knee, JOINT.femur, leg ? slim.femur : slim.thigh, steps);
  rod(knee, ankle, JOINT.tibia, slim.tibia, fine ? 5 : 1);
  if (!fine) return;
  rod(ankle, toe, JOINT.tarsus, slim.tarsus, 5);

  const down = new Vector3(0, -1, 0);
  const foot = toe.clone().sub(ankle).normalize();
  const across = new Vector3().crossVectors(foot, down).normalize();
  for (const edge of [1, -1]) addSpine(mold, toe.clone().addScaledVector(foot, -0.003), foot.clone().addScaledVector(across, edge * 0.75).addScaledVector(down, 0.3).normalize(), 0.014, rig(JOINT.tarsus, PIECE.spine), hip);
  if (leg === 0) {
    // 前脚の腿の下に並ぶ棘
    const behind = new Vector3().crossVectors(knee.clone().sub(hip), down).normalize();
    if (behind.z < 0) behind.negate();
    for (const [v, size] of [[0.34, 0.017], [0.62, 0.015], [0.84, 0.011]] as const) {
      addSpine(mold, hip.clone().lerp(knee, v).addScaledVector(behind, slim.thigh(v) * limb * 0.8), behind.clone().addScaledVector(down, 0.35).normalize(), size, rig(JOINT.femur, PIECE.spine), hip);
    }
    return;
  }
  // すねの先寄りに、細い棘がまばらに出る
  const shin = ankle.clone().sub(knee).normalize();
  const aside = new Vector3().crossVectors(shin, down).normalize();
  for (const [v, edge] of [[0.5, 1], [0.66, -1], [0.82, 1], [0.97, -1], [0.97, 1]] as const) {
    addSpine(mold, knee.clone().lerp(ankle, v), shin.clone().multiplyScalar(0.8).addScaledVector(aside, edge).normalize(), 0.0125, rig(JOINT.tibia, PIECE.spine), hip);
  }
}

export function createCicada(shape: CicadaShape): (mold: Mold, level: Level) => void {
  return (mold, level) => {
    const detail = DETAILS[level];
    addHead(mold, shape, detail);
    addLoft(mold, shape.thorax, evenly(...THORAX, detail.thorax[1]), detail.thorax[0], PIECE.thorax);
    addCollar(mold, shape, detail.collar);
    addBelly(mold, shape, detail.belly);
    // 右側だけを作り、左へ写す
    for (const half of [mold, new Mirror(mold)]) {
      addEye(half, shape, detail.eye);
      addWing(half, shape, PIECE.fore, detail.fore, detail.rim);
      addWing(half, shape, PIECE.hind, detail.hind, detail.rim && 4);
      for (const leg of [0, 1, 2] as const) addLeg(half, shape, detail, leg);
      if (level !== 'far') addLid(half, shape, detail.fine);
      if (detail.fine) addHorn(half, shape);
    }
  };
}

/** 翅の上の点の並び。付け根から先へ、前の縁から後ろの縁へ、どちらも翅の長さの千分の一で書く */
export const dots = (text: string) => text.split(', ').map((pair) => pair.split(' ').map((n) => Number(n) / 1000) as [along: number, across: number]);
const knots = (text: string) => curve(dots(text));

/** 後翅の輪郭。どのセミもよく似ている */
export const HINDWING = {
  front: knots('0 0, 180 -27, 383 -66, 554 -92, 725 -119, 850 -110, 945 -77, 985 -45, 1000 0'),
  back: knots('0 14, 107 118, 209 196, 332 280, 449 335, 556 339, 706 299, 849 225, 954 133, 985 80, 1000 0'),
  /** 翅脈。写真の線をなぞった折れ線 */
  veins: [
    '8 -2, 365 17, 535 -14, 741 -43, 946 -73', '545 -94, 584 -33', '535 -14, 588 36', '10 3, 262 30, 493 56, 588 36, 790 26, 968 15', '608 41, 767 84, 924 100',
    '493 56, 522 78, 690 135, 840 178', '30 17, 273 81, 443 102, 522 78', '496 96, 625 166, 748 246', '443 102, 541 184, 631 280', '34 78, 212 129, 406 212, 539 302', '66 106, 250 227, 413 334',
    '546 -91, 727 -111, 852 -101, 946 -73, 986 -32, 968 15, 924 100, 840 178, 748 246, 631 280, 539 302, 456 325',
  ],
} as const;

// ---- アブラゼミ ----
/** 前翅の脈。縁に沿う脈の内側に、八つの部屋が並ぶ */
export const VEINS = [
  '20 8, 101 -12, 210 -11, 387 -66, 438 -102, 508 -130, 538 -137', '210 -11, 316 24, 401 17, 496 33, 558 85, 551 102, 499 120', '387 -66, 480 -46, 572 -46, 648 -30, 692 10, 653 41, 565 20, 496 33',
  '506 -126, 609 -95, 722 -68, 723 -35, 662 -43, 648 -30', '722 -68, 792 -60, 826 -76, 820 -95, 766 -124', '824 -89, 896 -56, 981 -26', '792 -60, 871 -15, 947 25', '723 -35, 817 7, 909 52',
  '692 10, 778 36, 867 68', '653 41, 727 74, 796 109', '558 85, 643 103, 720 140', '499 120, 563 143, 624 174', '499 120, 436 117, 378 124, 390 161', '378 124, 302 84, 189 45, 95 4', '101 -12, 64 25, 30 16',
  '27 24, 175 81, 384 157', '390 161, 503 180, 624 174, 720 140, 796 109, 867 68, 909 52, 947 25, 974 -1, 981 -26, 970 -57, 885 -99, 766 -124',
] as const;

export const SHAPE: CicadaShape = {
  head: {
    girth: curve([[0.008, 0.001], [0.012, 0.03], [0.022, 0.054], [0.042, 0.078], [0.07, 0.092], [0.1, 0.097], [NAPE, 0.095]]),
    low: curve([[0.008, 0.004], [0.02, -0.012], [0.045, -0.036], [0.08, -0.058], [NAPE, -0.07]]),
    high: curve([[0.008, 0.005], [0.02, 0.022], [0.045, 0.037], [0.08, 0.046], [NAPE, 0.053]]),
    square: 2.4,
  },
  nose: { at: [-0.028, 0.046], radii: [0.039, 0.052, 0.046] },
  eye: { at: [0.089, 0.013, 0.058], radii: [0.022, 0.024, 0.026] },
  beak: 0.305,
  thorax: {
    girth: curve([[0.09, 0.084], [0.14, 0.108], [0.2, 0.114], [0.3, 0.113], [0.33, 0.108], [0.35, 0.09], [0.372, 0.056]]),
    low: curve([[0.09, -0.062], [0.13, -0.08], [0.2, -0.09], [0.33, -0.091], [0.35, -0.072], [0.372, -0.045]]),
    high: curve([[0.09, 0.05], [0.17, 0.068], [0.24, 0.084], [0.3, 0.08], [0.35, 0.068], [0.372, 0.045]]),
    square: 2.6,
  },
  collar: { wide: curve([[0.08, 0.098], [0.12, 0.112], [0.16, 0.124], [0.2, 0.134]]), front: 0.082, back: 0.172 },
  belly: {
    girth: curve([[WAIST, 0.103], [0.4, 0.112], [0.44, 0.111], [0.52, 0.09], [0.58, 0.064], [0.615, 0.046], [0.64, 0.038], [0.655, 0.024], [0.662, 0.002]]),
    low: curve([[WAIST, -0.086], [0.4, -0.094], [0.5, -0.087], [0.58, -0.064], [0.62, -0.046], [0.65, -0.03], [0.662, -0.012]]),
    high: curve([[WAIST, 0.055], [0.42, 0.07], [0.52, 0.055], [0.6, 0.026], [0.662, -0.004]]),
    square: 2.2, rings: { from: 0.366, wide: 0.0355, count: 7 }, end: 0.662,
  },
  lid: { gap: 0.004, wide: 0.103, from: 0.302, long: 0.112 },
  fore: {
    root: [0.092, 0.213], long: 0.82, lean: 0.3, rim: 0.0056, level: -0.012, lift: 0.034,
    front: knots('0 0, 30 -27, 80 -64, 152 -97, 256 -130, 357 -156, 500 -169, 637 -167, 768 -152, 868 -126, 948 -90, 985 -55, 1000 0'),
    back: knots('0 12, 60 54, 139 112, 213 143, 293 154, 388 169, 462 191, 540 203, 615 200, 697 176, 774 142, 832 112, 888 85, 940 60, 980 32, 1000 0'),
  },
  hind: { root: [0.09, 0.262], long: 0.45, lean: 0.44, rim: 0.0034, level: -0.018, lift: -0.01, ...HINDWING },
  limb: 1,
};
export const build = createCicada(SHAPE);
