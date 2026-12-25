import { Color, MathUtils, Vector3 } from 'three';
import { curve, type Curve } from '../fish/curve';
import { num } from '../fish/glsl';
import type { Mold } from '../fish/mold';
import { addBall, addPatch, addTube, Mirror, type Rig } from '../shell/form';
import type { Level } from '../shoal';

/** モンカゲロウの形。写真から測った割合で、頭の先から腹の先までを 1 とする。y=0 が水面で、腹を水に着けて浮く。前脚と尾は、長い雄の寸法で作る */

const { lerp, smoothstep } = MathUtils;

/** 部位の番号。rig は（部位, 脚や尾の番号, 脚の節, 左右） */
export const PIECE = { trunk: 0, head: 1, eye: 2, wing: 3, hindwing: 4, leg: 5, tail: 6, clasp: 7, horn: 8 } as const;
/** 脚の節 */
export const JOINT = { femur: 0, tibia: 1, tarsus: 2 } as const;
/** 腹の節の始まりと幅 */
export const RINGS = { from: 0.3, wide: 0.07, count: 10 } as const;

/** 横の隔たり、高さ、頭の先からの距離 */
export const spot = (x: number, y: number, s: number) => new Vector3(x, y, 0.5 - s);
/** 角の丸い四角の輪。n が大きいほど四角い */
export const bent = (x: number, n: number) => Math.sign(x) * Math.abs(x) ** (2 / n);

export interface Limb { readonly hip: Vector3; readonly knee: Vector3; readonly ankle: Vector3; readonly toe: Vector3 }
/** 前、中、後ろの脚。水面より上に出た所は下から見えず、切れて見えるので、水面のすぐ下に寝かせる */
export const LEGS: readonly Limb[] = [
  { hip: spot(0.034, -0.026, 0.13), knee: spot(0.078, -0.008, -0.03), ankle: spot(0.112, -0.02, -0.31), toe: spot(0.175, -0.036, -0.66) },
  { hip: spot(0.048, -0.046, 0.2), knee: spot(0.15, -0.006, 0.168), ankle: spot(0.245, -0.022, 0.205), toe: spot(0.29, -0.03, 0.25) },
  { hip: spot(0.048, -0.048, 0.272), knee: spot(0.142, -0.01, 0.345), ankle: spot(0.222, -0.024, 0.455), toe: spot(0.252, -0.032, 0.52) },
];

const WHITE = new Color(1, 1, 1);
const ORIGIN = new Vector3();

type Grid = readonly [around: number, steps: number];
interface Detail {
  /** 胴の周りと、腹の一節あたりの段 */
  readonly trunk: Grid;
  readonly head: Grid;
  readonly eye: Grid;
  readonly wing: Grid;
  readonly hindwing: Grid;
  /** 脚の一節あたり。周りの数が奇数だと、左右で形がずれる */
  readonly limb: Grid;
  readonly tail: Grid;
  /** 遠くで消えないように、細い脚と尾を太らせる倍率 */
  readonly thick: number;
  /** 触角、爪、尾の先のはさみなどの細かなもの */
  readonly fine: boolean;
}
const DETAILS: Readonly<Record<Level, Detail>> = {
  near: { trunk: [24, 3], head: [18, 10], eye: [14, 9], wing: [12, 16], hindwing: [8, 8], limb: [8, 6], tail: [6, 16], thick: 1, fine: true },
  mid: { trunk: [12, 1], head: [8, 5], eye: [8, 5], wing: [6, 8], hindwing: [4, 4], limb: [4, 2], tail: [4, 6], thick: 1.5, fine: false },
  far: { trunk: [6, 0], head: [4, 3], eye: [4, 3], wing: [3, 4], hindwing: [2, 2], limb: [4, 1], tail: [2, 2], thick: 2.4, fine: false },
};

// ---- 胴 ----
const low = curve([[0.07, 0.016], [0.1, -0.008], [0.15, -0.046], [0.21, -0.063], [0.28, -0.06], [0.34, -0.051], [0.5, -0.047], [0.7, -0.042], [0.9, -0.034], [0.97, -0.026], [1, -0.016]]);
const high = curve([[0.07, 0.058], [0.1, 0.066], [0.125, 0.074], [0.16, 0.112], [0.205, 0.13], [0.25, 0.113], [0.3, 0.066], [0.34, 0.048], [0.5, 0.041], [0.7, 0.036], [0.9, 0.027], [0.97, 0.014], [1, -0.001]]);
const wide = curve([[0.07, 0.026], [0.1, 0.04], [0.13, 0.05], [0.18, 0.068], [0.235, 0.071], [0.29, 0.056], [0.34, 0.049], [0.5, 0.048], [0.7, 0.043], [0.9, 0.034], [0.97, 0.024], [1, 0.007]]);

/** 腹の節は、後ろの縁が少し張り出して次の節に被さる */
function swell(s: number): number {
  const ring = (s - RINGS.from) / RINGS.wide;
  return ring < 0 ? 1 : 1 - 0.07 * (1 - smoothstep(ring % 1, 0, 0.4));
}
function addTrunk(mold: Mold, [around, rings]: Grid): void {
  const thorax = rings === 3 ? [0.07, 0.085, 0.1, 0.115, 0.13, 0.15, 0.17, 0.19, 0.21, 0.235, 0.26, 0.28] : rings ? [0.07, 0.11, 0.15, 0.2, 0.25] : [0.07, 0.15, 0.22];
  const parts = rings === 3 ? [0.02, 0.4, 0.97] : [0.5];
  const abdomen = rings ? Array.from({ length: RINGS.count }, (_, i) => parts.map((f) => RINGS.from + (i + f) * RINGS.wide)).flat() : [0.34, 0.65];
  const stations = [...thorax, ...abdomen, 1];
  const rows = stations.length - 1;
  const place = (v: number) => {
    const i = Math.min(rows - 1, Math.floor(v * rows));
    return lerp(stations[i]!, stations[i + 1]!, v * rows - i);
  };
  addPatch(mold, {
    // u は腹の真ん中が 0 と 1、背の真ん中が 0.5
    at(u, v) {
      const s = place(v);
      const [bottom, top, turn] = [low(s), high(s), u * Math.PI * 2];
      const plump = rings === 3 ? swell(s) : 1;
      return spot(wide(s) * plump * bent(Math.sin(turn), 2.3), (bottom + top) / 2 - ((top - bottom) / 2) * plump * bent(Math.cos(turn), 2.3), s);
    },
    columns: around, rows, inside: (_, v) => spot(0, (low(place(v)) + high(place(v))) / 2, place(v)),
    rig: () => [PIECE.trunk, 0, 0, 0], base: ORIGIN, tint: () => WHITE,
  });
}

// ---- 頭 ----
export const EYE = { at: [0.0335, 0.054, 0.052], radii: [0.03, 0.036, 0.036] } as const;

function addHead(mold: Mold, { head: [around, steps] }: Detail): void {
  addBall(mold, { centre: spot(0, 0.036, 0.052), radii: [0.041, 0.041, 0.052], around, steps, rig: () => [PIECE.head, 0, 0, 0], base: ORIGIN, tint: () => WHITE });
}

// ---- 翅 ----
interface Blade {
  readonly root: Vector3;
  /** 翅の軸の、水平からの角度と長さ */
  readonly pitch: number;
  readonly length: number;
  /** 大きいほど、段を先に寄せて刻む */
  readonly crowd: number;
  /** 軸から測った、前と後ろの縁。どちらも長さに対する割合 */
  readonly lead: Curve;
  readonly trail: Curve;
}
export const FORE: Blade = {
  root: spot(0.034, 0.1, 0.195), pitch: 0.8, length: 0.87, crowd: 1.6,
  lead: curve([[0, -0.012], [0.12, -0.02], [0.3, -0.042], [0.5, -0.06], [0.7, -0.063], [0.85, -0.056], [0.93, -0.04], [0.975, -0.012], [0.993, 0.014], [1, 0.036]]),
  trail: curve([[0, 0.012], [0.04, 0.075], [0.14, 0.235], [0.27, 0.36], [0.36, 0.388], [0.48, 0.374], [0.63, 0.325], [0.78, 0.255], [0.88, 0.196], [0.94, 0.155], [0.975, 0.119], [0.993, 0.089], [1, 0.064]]),
};
export const HIND: Blade = {
  root: spot(0.04, 0.078, 0.268), pitch: 0.42, length: 0.36, crowd: 1.4,
  lead: curve([[0, -0.02], [0.15, -0.09], [0.4, -0.12], [0.7, -0.1], [0.9, -0.03], [1, 0.05]]),
  trail: curve([[0, 0.02], [0.15, 0.2], [0.4, 0.35], [0.65, 0.36], [0.85, 0.27], [0.96, 0.16], [1, 0.11]]),
};

/** 背の上に立てて合わせる翅。u は前の縁から後ろの縁へ、v は付け根から先へ。色には、縁から縁までの幅と、付け根からの距離を入れる */
function addWing(mold: Mold, { root, pitch, length, crowd, lead, trail }: Blade, [columns, rows]: Grid, piece: number): void {
  const reach = (v: number) => 1 - (1 - v) ** crowd;
  addPatch(mold, {
    at(u, v) {
      const a = reach(v);
      const [along, across] = [a * length, lerp(lead(a), trail(a), u) * length];
      const rise = along * Math.sin(pitch) - across * Math.cos(pitch);
      const back = along * Math.cos(pitch) + across * Math.sin(pitch);
      // 付け根は胸の両脇にあり、上へ行くほど左右が寄る。膜は少し反る
      const x = 0.006 + (root.x - 0.006) * Math.exp(-Math.max(0, rise) * 6) + 0.008 * Math.sin(Math.PI * u) * a;
      return new Vector3(x + (piece === PIECE.hindwing ? 0.007 : 0), root.y + rise, root.z - back);
    },
    columns, rows, rig: () => [piece, 0, 0, 1], base: root,
    tint: (_, v) => new Color((trail(reach(v)) - lead(reach(v))) * length, reach(v) * length, 0),
  });
}

// ---- 脚 ----
/** 節ごとの太さ */
export interface Girths { readonly femur: Curve; readonly tibia: Curve; readonly tarsus: Curve }
const SLIM: Girths = {
  femur: curve([[0, 0.006], [0.12, 0.0105], [0.5, 0.0115], [0.88, 0.0085], [0.96, 0.0092], [1, 0.005]]),
  tibia: curve([[0, 0.0055], [0.08, 0.007], [0.3, 0.0056], [0.9, 0.0052], [1, 0.0055]]),
  tarsus: curve([[0, 0.0053], [0.06, 0.0044], [0.25, 0.0048], [0.28, 0.0036], [0.5, 0.0044], [0.53, 0.0034], [0.74, 0.0042], [0.77, 0.0032], [0.95, 0.0038], [1, 0.001]]),
};

/** 三つの節でできた脚。右側だけを作る */
export function addLimb(mold: Mold, { hip, knee, ankle, toe }: Limb, girths: Girths, [around, steps]: Grid, thick: number, piece: number, order: number): void {
  const pieces = [[hip, knee, girths.femur, steps], [knee, ankle, girths.tibia, Math.max(1, steps - 1)], [ankle, toe, girths.tarsus, steps > 2 ? 9 : 1]] as const;
  pieces.forEach(([from, to, size, rows], joint) => {
    addTube(mold, {
      path: (v) => from.clone().lerp(to, v), radius: (v) => { const r = size(v) * thick; return [r, r]; },
      around, steps: rows, rig: () => [piece, order, joint, 1], base: hip, tint: () => WHITE,
    });
  });
}

const vec = ({ x, y, z }: Vector3) => `vec3(${num(x)}, ${num(y)}, ${num(z)})`;
const three = (items: readonly Vector3[]) => `vec3[3](${items.map(vec).join(', ')})`;
/** addLimb で作った3対の脚を動かす GLSL。angle は（足首の曲げ, ひざの曲げ, 前後の振り, 上げ下げ） */
export const limbMotion = (legs: readonly Limb[]) => /* glsl */ `
const vec3 HIP[3] = ${three(legs.map((leg) => leg.hip))};
const vec3 KNEE[3] = ${three(legs.map((leg) => leg.knee))};
const vec3 ANKLE[3] = ${three(legs.map((leg) => leg.ankle))};
/** 腿からすねへ曲がる軸 */
const vec3 BEND[3] = ${three(legs.map(({ hip, knee, ankle }) => knee.clone().sub(hip).cross(ankle.clone().sub(knee)).normalize()))};
void paddle(inout vec3 p, inout vec3 n, vec4 rig, vec4 angle) {
  int leg = int(rig.y + 0.5);
  vec3 mirror = vec3(rig.w, 1.0, 1.0), axis = BEND[leg] * vec3(1.0, rig.w, rig.w);
  if (rig.z > ${num(JOINT.tibia + 0.5)}) hinge(p, n, ANKLE[leg] * mirror, axis, angle.x);
  if (rig.z > ${num(JOINT.femur + 0.5)}) hinge(p, n, KNEE[leg] * mirror, axis, angle.y);
  hinge(p, n, HIP[leg] * mirror, vec3(0.0, 1.0, 0.0), rig.w * angle.z);
  hinge(p, n, HIP[leg] * mirror, vec3(0.0, 0.0, 1.0), rig.w * angle.w);
}`;

/** 先の尖った細い管。爪や触角に使う */
export function addThorn(mold: Mold, path: (v: number) => Vector3, thick: number, [around, steps]: Grid, rig: Rig, base: Vector3, tint = WHITE): void {
  addTube(mold, { path, radius: (v) => { const r = thick * (1 - 0.85 * v); return [r, r]; }, around, steps, rig: () => rig, base, tint: () => tint });
}

// ---- 尾 ----
const TIP = spot(0.009, -0.01, 0.985);
/** 腹の先から、尾の先まで。実物の雄は体の2倍を超えるが、枠に収まる長さに抑える */
export const TAIL = 1.22;

/** side が 0 なら、真ん中の1本 */
function addTail(mold: Mold, [around, steps]: Grid, thick: number, side: number): void {
  const base = TIP.clone().setX(TIP.x * side);
  addTube(mold, {
    path: (v) => base.clone().add(new Vector3(side * (0.06 * v + 0.15 * v * v), -0.034 * v - 0.012 * Math.sin(v * Math.PI), -TAIL * v)),
    radius: (v) => { const r = lerp(0.0078, 0.003, Math.sqrt(v)) * thick * (v > 0.98 ? 0.4 : 1); return [r, r]; },
    around, steps, rig: () => [PIECE.tail, 0, 0, side], base, tint: () => WHITE,
  });
}

function addSide(mold: Mold, detail: Detail): void {
  const { fine, thick } = detail;
  addBall(mold, { centre: spot(...EYE.at), radii: EYE.radii, around: detail.eye[0], steps: detail.eye[1], rig: () => [PIECE.eye, 0, 0, 1], base: ORIGIN, tint: () => WHITE });
  addWing(mold, FORE, detail.wing, PIECE.wing);
  addWing(mold, HIND, detail.hindwing, PIECE.hindwing);
  LEGS.forEach((leg, order) => addLimb(mold, leg, SLIM, detail.limb, thick, PIECE.leg, order));
  addTail(mold, detail.tail, thick, 1);
  if (!fine) return;
  const horn = spot(0.014, 0.05, 0.008);
  addThorn(mold, (v) => horn.clone().add(new Vector3(0.022 * v, 0.03 * v - 0.012 * v * v, 0.052 * v)), 0.0042, [4, 4], [PIECE.horn, 0, 0, 1], horn);
  // 雄の腹の先にある、一対のはさみ
  const clasp = spot(0.01, -0.021, 0.972);
  addThorn(mold, (v) => clasp.clone().add(new Vector3(0.026 * Math.sin(v * 2.7), -0.006 * Math.sin(v * 3), -0.066 * v)), 0.0062, [6, 6], [PIECE.clasp, 0, 0, 1], clasp);
  LEGS.forEach(({ hip, ankle, toe }, order) => {
    const ahead = toe.clone().sub(ankle).normalize();
    for (const edge of [1, -1]) {
      addThorn(mold, (v) => toe.clone().addScaledVector(ahead, 0.011 * v - 0.002).add(new Vector3(edge * 0.005 * v, -0.004 * v, 0)), 0.0026, [4, 1], [PIECE.leg, order, JOINT.tarsus, 1], hip);
    }
  });
}

export function build(mold: Mold, level: Level): void {
  const detail = DETAILS[level];
  addTrunk(mold, detail.trunk);
  addHead(mold, detail);
  addTail(mold, detail.tail, detail.thick, 0);
  addSide(mold, detail);
  addSide(new Mirror(mold), detail);
}
