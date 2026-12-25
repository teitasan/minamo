import { Color, MathUtils, Vector3 } from 'three';
import { curve, type Curve } from '../fish/curve';
import type { Mold } from '../fish/mold';
import type { Level } from '../shoal';
import { addBall, addPatch, addTube, Mirror, type Rig } from '../shell/form';

/** アメンボの形。写真から測った割合で、頭の先から腹の先までを 1 とする。原点は水面で、体は脚に支えられて浮き、足先だけが触れる */

const { lerp } = MathUtils;

/** 部位の番号。rig は（部位, 脚の番号, 脚の節, 左右） */
export const PIECE = { trunk: 0, head: 1, leg: 2, horn: 3, eye: 4, beak: 5, spine: 6, dimple: 7 } as const;
/** 脚の節 */
export const JOINT = { coxa: 0, femur: 1, tibia: 2, tarsus: 3 } as const;

/** 水面から体の芯までの高さ */
export const LIFT = 0.12;
/** s は頭の先からの距離、y は体の芯からの高さ */
const spot = (x: number, y: number, s: number) => new Vector3(x, LIFT + y, 0.5 - s);

/** 前、中、後ろの脚。右側の付け根、ひざ、足首、つま先。中脚がいちばん長く、体の約 1.5 倍ある。足首から先は、くぼみの中に寝かせる */
export const LEGS = [
  { hip: spot(0.046, -0.02, 0.135), knee: spot(0.135, 0.002, -0.095), ankle: new Vector3(0.215, -0.01, 0.745), toe: new Vector3(0.232, -0.014, 0.815) },
  { hip: spot(0.081, -0.018, 0.4), knee: spot(0.71, 0.034, -0.055), ankle: new Vector3(1.12, -0.018, 0.86), toe: new Vector3(1.29, -0.012, 0.99) },
  { hip: spot(0.074, -0.018, 0.505), knee: spot(0.61, 0.012, 0.9), ankle: new Vector3(0.92, -0.018, -0.79), toe: new Vector3(1.01, -0.012, -0.97) },
] as const;
/** 足先が水面を押し下げたくぼみの、長さと幅の半分、深さ */
const HOLLOW = [[0.07, 0.058, 0.02], [0.165, 0.098, 0.032], [0.15, 0.09, 0.03]] as const;
/** くぼみの真ん中。足首より先に寄せる */
export const hollowAt = (leg: 0 | 1 | 2) => LEGS[leg].ankle.clone().lerp(LEGS[leg].toe, leg ? 0.42 : 0.7).setY(0);

export const EYE = { at: [0.05, 0.004, 0.052], radii: [0.018, 0.02, 0.022] } as const;

const WHITE = new Color(1, 1, 1);
const ORIGIN = new Vector3();

interface Detail {
  readonly trunk: readonly [around: number, steps: number];
  readonly head: readonly [around: number, steps: number];
  readonly eye: readonly [around: number, steps: number];
  /** 腿とすね。足先は半分の段で足りる */
  readonly limb: readonly [around: number, steps: number];
  readonly horn: readonly [around: number, steps: number];
  readonly hollow: readonly [around: number, rings: number];
  /** 細い脚を太らせる倍率 */
  readonly thick: number;
  /** 基節、口、腹の先の棘 */
  readonly fine: boolean;
}
const DETAILS: Readonly<Record<Level, Detail>> = {
  near: { trunk: [22, 28], head: [16, 10], eye: [12, 8], limb: [8, 12], horn: [6, 16], hollow: [24, 6], thick: 1, fine: true },
  mid: { trunk: [12, 11], head: [8, 5], eye: [6, 4], limb: [4, 5], horn: [3, 5], hollow: [14, 3], thick: 1.5, fine: true },
  far: { trunk: [6, 5], head: [4, 2], eye: [4, 2], limb: [3, 2], horn: [3, 1], hollow: [8, 2], thick: 2, fine: false },
};

// ---- 胴 ----
/** 上から見た幅の半分。中胸がいちばん広く、腹は先へ細る */
const girth = curve([[0.075, 0.032], [0.1, 0.044], [0.16, 0.055], [0.25, 0.066], [0.36, 0.075], [0.44, 0.074], [0.52, 0.068], [0.7, 0.064], [0.84, 0.05], [0.93, 0.034], [0.965, 0.02], [0.982, 0.001]]);
const back = curve([[0.075, 0.024], [0.12, 0.033], [0.22, 0.05], [0.32, 0.058], [0.42, 0.05], [0.6, 0.041], [0.8, 0.035], [0.93, 0.028], [0.965, 0.017], [0.982, 0.001]]);
/** 腹の側。中胸の下が丸くふくらみ、脚の付け根の後ろで一段浅くなる */
const keel = curve([[0.075, 0.022], [0.12, 0.036], [0.2, 0.05], [0.32, 0.06], [0.44, 0.058], [0.52, 0.047], [0.65, 0.042], [0.82, 0.034], [0.93, 0.024], [0.965, 0.015], [0.982, 0.001]]);
const [FRONT, END] = [0.075, 0.982];
/** 腹の節。始まりと幅 */
export const RINGS = { from: 0.52, wide: 0.066, count: 7 } as const;

function addTrunk(mold: Mold, [around, steps]: Detail['trunk']): void {
  const at = (v: number) => lerp(FRONT, END, v);
  addTube(mold, { path: (v) => spot(0, 0, at(v)), radius: (v) => [girth(at(v)), back(at(v)), keel(at(v))], around, steps, rig: () => [PIECE.trunk, 0, 0, 0], base: ORIGIN, tint: () => WHITE });
}

/** 頭。目の間から前へ、丸く細る */
const brow = { wide: curve([[0, 0.004], [0.012, 0.019], [0.035, 0.03], [0.07, 0.038], [0.1, 0.035]], true), tall: curve([[0, 0.004], [0.012, 0.017], [0.04, 0.027], [0.1, 0.03]], true) };
function addHead(mold: Mold, { head: [around, steps] }: Detail): void {
  addTube(mold, { path: (v) => spot(0, 0, 0.1 * v), radius: (v) => [brow.wide(0.1 * v), brow.tall(0.1 * v), brow.tall(0.1 * v) * 0.95], around, steps, rig: () => [PIECE.head, 0, 0, 0], base: ORIGIN, tint: () => WHITE });
}

// ---- 脚 ----
const coxa = curve([[0, 0.013], [0.2, 0.021], [0.5, 0.0222], [0.72, 0.019], [0.88, 0.0135], [0.96, 0.0085], [1, 0.003]]);
interface Slim { readonly femur: Curve; readonly tibia: Curve; readonly tarsus: Curve }
/** 前脚の腿は、獲物を押さえるため太い。中脚と後ろ脚は、先まで細い針のよう */
const grasping: Slim = {
  femur: curve([[0, 0.009], [0.25, 0.0155], [0.7, 0.0135], [0.94, 0.0105], [1, 0.005]]),
  tibia: curve([[0, 0.0065], [0.08, 0.0088], [0.8, 0.0072], [1, 0.007]]),
  tarsus: curve([[0, 0.0065], [0.7, 0.005], [1, 0.001]]),
};
const rowing: Slim = {
  femur: curve([[0, 0.0105], [0.1, 0.0128], [0.6, 0.0108], [0.95, 0.0094], [1, 0.006]]),
  tibia: curve([[0, 0.0066], [0.03, 0.0092], [0.1, 0.0076], [0.9, 0.0058], [1, 0.0056]]),
  tarsus: curve([[0, 0.0056], [0.6, 0.0048], [0.96, 0.0036], [1, 0.001]]),
};

function addLeg(mold: Mold, { limb: [around, steps], thick, fine }: Detail, leg: 0 | 1 | 2): void {
  const { hip, knee, ankle, toe } = LEGS[leg];
  const { femur, tibia, tarsus } = leg ? rowing : grasping;
  const rod = (from: Vector3, to: Vector3, joint: number, size: Curve, rows: number, arch = 0, grow = thick, sides = around) => addTube(mold, {
    path: (v) => from.clone().lerp(to, v).add(new Vector3(0, arch * Math.sin(v * Math.PI), 0)),
    radius: (v) => [size(v) * grow, size(v) * grow], around: sides, steps: rows,
    rig: (): Rig => [PIECE.leg, leg, joint, 1], base: hip, tint: () => WHITE,
  });
  // 基節。腹の側の脇から出て、中脚と後ろ脚では、外へ太く張り出す
  if (fine) rod(leg ? spot(0.034, -0.038, leg === 1 ? 0.372 : 0.47) : spot(0.016, -0.028, 0.115), hip, JOINT.coxa, coxa, Math.ceil(steps * 0.6), 0, leg ? 1 : 0.72, around + 2);
  rod(hip, knee, JOINT.femur, femur, steps, leg ? 0.014 : 0);
  rod(knee, ankle, JOINT.tibia, tibia, steps, leg ? 0.01 : 0);
  // 足先は、くぼみの底にわずかに沈み、下から黒い針に見える
  rod(ankle, toe, JOINT.tarsus, tarsus, Math.ceil(steps / 2), leg ? -0.026 : -0.012);
}

/** 足先が押し下げた水面のくぼみ。u は周り、v は真ん中から縁へ。下から見つける目印になる */
function addHollow(mold: Mold, { hollow: [around, rings], thick }: Detail, leg: 0 | 1 | 2): void {
  const centre = hollowAt(leg);
  const along = LEGS[leg].toe.clone().sub(LEGS[leg].ankle).setY(0).normalize();
  const aside = new Vector3(along.z, 0, -along.x);
  const [long, wide, deep] = HOLLOW[leg];
  // 遠くでは1画素を割らないよう、少し広げる
  const grow = lerp(1, thick, 0.25);
  addPatch(mold, {
    at: (u, v) => {
      const turn = u * Math.PI * 2;
      return centre.clone().addScaledVector(along, Math.cos(turn) * long * grow * v).addScaledVector(aside, Math.sin(turn) * wide * grow * v).setY(-0.003 - deep * (1 - v * v) ** 1.5);
    },
    columns: around, rows: rings, inside: () => new Vector3(centre.x, 1, centre.z),
    rig: () => [PIECE.dimple, leg, JOINT.tarsus, 1], base: centre, tint: () => WHITE,
  });
}

// ---- 触角、口、腹の先 ----
function addHorn(mold: Mold, { horn: [around, steps], thick }: Detail): void {
  const base = spot(0.022, 0.008, 0.012);
  // 四つの節。付け根の節がいちばん長く、節ごとに少し折れる
  const path = (v: number) => base.clone().add(new Vector3(0.1 * v + 0.035 * v * v, 0.075 * v - 0.075 * v * v, 0.345 * v - 0.03 * v * v));
  const size = curve([[0, 0.0066], [0.38, 0.0074], [0.41, 0.0056], [0.6, 0.0066], [0.63, 0.0054], [0.78, 0.0062], [0.81, 0.0052], [0.94, 0.0058], [1, 0.002]]);
  addTube(mold, { path, radius: (v) => [size(v) * thick, size(v) * thick], around, steps, rig: () => [PIECE.horn, 0, 0, 1], base, tint: () => WHITE });
}
/** 針のような口。使わないときは、頭の下に沿って後ろへ畳む */
function addBeak(mold: Mold, around: number): void {
  addTube(mold, { path: (v) => spot(0, -0.022 - 0.03 * Math.sin(v * 2.2) - 0.002 * v, 0.012 + 0.165 * v), radius: (v) => { const r = 0.0088 * (1 - v * 0.7) * Math.min(1, Math.sqrt(v * 14)); return [r, r]; }, around, steps: around, rig: () => [PIECE.beak, 0, 0, 0], base: ORIGIN, tint: () => WHITE });
}
/** 腹の先の両脇から後ろへ伸びる棘 */
function addSpine(mold: Mold): void {
  addTube(mold, { path: (v) => spot(0.04 - 0.012 * v, 0.008 + 0.006 * v, 0.9 + 0.1 * v), radius: (v) => [0.0075 * (1 - v), 0.0075 * (1 - v)], around: 5, steps: 3, rig: () => [PIECE.spine, 0, 0, 1], base: ORIGIN, tint: () => WHITE });
}

export function build(mold: Mold, level: Level): void {
  const detail = DETAILS[level];
  addTrunk(mold, detail.trunk);
  addHead(mold, detail);
  if (detail.fine) addBeak(mold, detail.head[0] / 2);
  for (const half of [mold, new Mirror(mold)]) {
    addBall(half, { centre: spot(...EYE.at), radii: EYE.radii, around: detail.eye[0], steps: detail.eye[1], rig: () => [PIECE.eye, 0, 0, 1], base: ORIGIN, tint: () => WHITE });
    for (const leg of [0, 1, 2] as const) {
      addLeg(half, detail, leg);
      addHollow(half, detail, leg);
    }
    addHorn(half, detail);
    addSpine(half);
  }
}
