import { Color, MathUtils, Vector3 } from 'three';
import { curve, type Curve } from '../fish/curve';
import { num } from '../fish/glsl';
import type { Mold } from '../fish/mold';
import { addBall, addPatch, addTube, Mirror, type Rig } from '../shell/form';
import type { Level } from '../shoal';

/** ゲンゴロウの形。写真から測った割合で、頭の先から翅の先までを 1 とする。水底で休むとき、腹と足先が着く高さ（-0.12）に作る */

const { lerp, smoothstep } = MathUtils;

/** 部位の番号。rig は（部位, 脚の番号, 脚の節, 左右）。毛の列だけは、脚の番号の代わりに、後ろの縁が 0、前の縁が 1 */
export const PIECE = { back: 0, belly: 1, head: 2, eye: 3, leg: 4, fringe: 5, horn: 6, palp: 7, bubble: 8, pad: 9 } as const;
/** 脚の節 */
export const JOINT = { coxa: 0, femur: 1, tibia: 2, tarsus: 3 } as const;

const spot = (x: number, y: number, s: number) => new Vector3(x, y, 0.5 - s);
export const BLANK = new Color(1, 1, 1);
const ORIGIN = new Vector3();

/** 右側の脚の、付け根、ひざ、足首、つま先 */
export interface LegPoints { readonly hip: Vector3; readonly knee: Vector3; readonly ankle: Vector3; readonly toe: Vector3 }
/** 前、中、後ろの脚。前と中の足先は水底に着き、後ろ脚は横へ開く */
export const LEGS: readonly LegPoints[] = [
  { hip: spot(0.046, -0.092, 0.156), knee: spot(0.138, -0.082, 0.112), ankle: spot(0.17, -0.1, 0.055), toe: spot(0.18, -0.117, -0.028) },
  { hip: spot(0.042, -0.108, 0.256), knee: spot(0.156, -0.086, 0.222), ankle: spot(0.262, -0.098, 0.262), toe: spot(0.345, -0.117, 0.322) },
  { hip: spot(0.036, -0.119, 0.606), knee: spot(0.252, -0.084, 0.572), ankle: spot(0.376, -0.074, 0.62), toe: spot(0.62, -0.07, 0.712) },
];
export const vec = ({ x, y, z }: Vector3) => `vec3(${num(x)}, ${num(y)}, ${num(z)})`;
/** 脚の関節の位置を、シェーダーの定数にする */
export const legPoints = (legs: readonly LegPoints[]) => (['hip', 'knee', 'ankle', 'toe'] as const).map((name) =>
  `const vec3 ${name.toUpperCase()}[${legs.length}] = vec3[${legs.length}](${legs.map((leg) => vec(leg[name])).join(', ')});`).join('\n');
export const EYE = { at: [0.091, 0.012, 0.07], radii: [0.037, 0.039, 0.041] } as const;
export const BUBBLE = { at: spot(0, -0.068, 0.984), radii: [0.052, 0.031, 0.045] } as const;

interface Detail {
  readonly back: readonly [columns: number, rows: number];
  readonly belly: readonly [columns: number, rows: number];
  readonly head: readonly [around: number, steps: number];
  readonly eye: readonly [around: number, steps: number];
  readonly bubble: readonly [around: number, steps: number];
  /** 後ろ脚と、前と中の脚。周りの数が奇数だと、左右で形がずれる */
  readonly oar: readonly [around: number, steps: number];
  readonly limb: readonly [around: number, steps: number];
  readonly fringe: number;
  readonly horn: readonly [around: number, steps: number];
  /** とげ、爪、口ひげなどの細かなもの */
  readonly fine: boolean;
  /** 遠くで消えないように太らせる倍率 */
  readonly thick: number;
}
const DETAILS: Readonly<Record<Level, Detail>> = {
  near: { back: [28, 30], belly: [22, 26], head: [26, 12], eye: [14, 9], bubble: [14, 9], oar: [10, 9], limb: [8, 6], fringe: 9, horn: [4, 12], fine: true, thick: 1 },
  mid: { back: [14, 12], belly: [10, 8], head: [12, 5], eye: [7, 4], bubble: [8, 5], oar: [4, 3], limb: [4, 2], fringe: 3, horn: [4, 3], fine: false, thick: 1.15 },
  far: { back: [8, 6], belly: [6, 4], head: [6, 3], eye: [4, 3], bubble: [4, 3], oar: [4, 2], limb: [4, 1], fringe: 1, horn: [2, 1], fine: false, thick: 1.5 },
};

// ---- 胴 ----
/** 背の稜、背と腹の合わせ目、腹の底の高さと、横の張り出し。どれも頭の先からの距離 s で決まる */
const ridge = curve([[0.08, 0.079], [0.12, 0.111], [0.2, 0.143], [0.3, 0.16], [0.42, 0.166], [0.6, 0.149], [0.75, 0.112], [0.85, 0.072], [0.93, 0.027], [1, -0.031]]);
const rim = curve([[0.08, -0.028], [0.3, -0.033], [0.6, -0.046], [0.85, -0.046], [1, -0.032]]);
const keel = curve([[0.09, -0.074], [0.2, -0.102], [0.35, -0.117], [0.5, -0.12], [0.62, -0.116], [0.75, -0.1], [0.88, -0.074], [0.97, -0.049], [1, -0.033]]);
const girth = curve([[0.08, 0.148], [0.12, 0.168], [0.18, 0.195], [0.235, 0.213], [0.25, 0.219], [0.35, 0.246], [0.5, 0.265], [0.62, 0.268], [0.72, 0.254], [0.8, 0.226], [0.87, 0.184], [0.93, 0.13], [0.97, 0.082], [0.99, 0.046], [1, 0]]);
/** 丸い先を滑らかにするため、後ろほど細かく刻む */
const crowd = (v: number) => v + 0.55 * v * (1 - v);
/** 前の縁は内側へ折れて、頭の周りの襟になる */
const collar = (v: number) => lerp(0.82, 1, smoothstep(v, 0, 0.035));

/** 色分けで使うため、その位置での横の張り出しを、色の r に入れる */
const widthTint = (s: number) => new Color(girth(s), 0, 0);

function addBack(mold: Mold, [columns, rows]: Detail['back']): void {
  const place = (u: number, v: number) => {
    const t = 2 * u - 1;
    // 前の角は、目の後ろまで前へ出る
    return { across: Math.sin((t * Math.PI) / 2), s: lerp(0.106 - 0.024 * t * t, 1, crowd(v)) };
  };
  addPatch(mold, {
    at(u, v) {
      const { across, s } = place(u, v);
      const tall = 1 - Math.abs(across) ** 2.05;
      return spot(girth(s) * across * collar(v), lerp(rim(s), ridge(s), tall * collar(v)), s);
    },
    columns, rows, inside: (u, v) => { const { s } = place(u, v); return spot(0, rim(s) - 0.05, s); },
    rig: () => [PIECE.back, 0, 0, 0], base: ORIGIN, tint: (u, v) => widthTint(place(u, v).s),
  });
}
function addBelly(mold: Mold, [columns, rows]: Detail['belly']): void {
  const at = (u: number, v: number) => {
    const s = lerp(0.092, 1, crowd(v));
    const across = Math.sin(((2 * u - 1) * Math.PI) / 2);
    return spot(girth(s) * across * collar(v), lerp(rim(s), keel(s), (1 - Math.abs(across) ** 2.1) * collar(v)), s);
  };
  addPatch(mold, {
    at, columns, rows, inside: (_, v) => { const s = lerp(0.092, 1, crowd(v)); return spot(0, rim(s) + 0.05, s); },
    rig: () => [PIECE.belly, 0, 0, 0], base: ORIGIN, tint: (_, v) => widthTint(lerp(0.092, 1, crowd(v))),
  });
}

/** 尻の先に抱えた、息をするための空気 */
function addBubble(mold: Mold, [around, steps]: Detail['bubble']): void {
  addBall(mold, { centre: BUBBLE.at, radii: BUBBLE.radii, around, steps, rig: () => [PIECE.bubble, 0, 0, 0], base: BUBBLE.at, tint: () => BLANK });
}

// ---- 頭 ----
const crown = curve([[0, -0.042], [0.012, -0.014], [0.03, 0.02], [0.06, 0.06], [0.1, 0.096], [0.16, 0.112]]);
const chin = curve([[0, -0.046], [0.01, -0.063], [0.035, -0.078], [0.08, -0.086], [0.16, -0.085]]);
const cheek = curve([[0, 0], [0.004, 0.036], [0.018, 0.064], [0.045, 0.094], [0.07, 0.117], [0.1, 0.132], [0.16, 0.13]], true);

function addHead(mold: Mold, { head: [around, steps], eye, fine }: Detail): void {
  const place = (v: number) => 0.16 * v ** 1.4;
  addPatch(mold, {
    at(u, v) {
      const s = place(v);
      const turn = u * Math.PI * 2;
      return spot(cheek(s) * Math.sin(turn), (crown(s) + chin(s)) / 2 - ((crown(s) - chin(s)) / 2) * Math.cos(turn), s);
    },
    columns: around, rows: steps, inside: (_, v) => spot(0, (crown(place(v)) + chin(place(v))) / 2, place(v) + 0.03),
    rig: () => [PIECE.head, 0, 0, 0], base: ORIGIN, tint: () => BLANK,
  });
  for (const half of [mold, new Mirror(mold)]) {
    addBall(half, { centre: spot(...EYE.at), radii: EYE.radii, around: eye[0], steps: eye[1], rig: () => [PIECE.eye, 0, 0, 1], base: ORIGIN, tint: () => BLANK });
    if (!fine) continue;
    // 小あごと下唇の口ひげ、大あご
    addWhisker(half, [spot(0.034, -0.052, 0.014), spot(0.066, -0.06, -0.014), spot(0.074, -0.082, -0.042)], 0.0052, 4);
    addWhisker(half, [spot(0.014, -0.068, 0.024), spot(0.034, -0.084, 0.002), spot(0.036, -0.1, -0.02)], 0.0046, 4);
    addWhisker(half, [spot(0.03, -0.056, 0.02), spot(0.022, -0.06, 0), spot(0.002, -0.062, -0.006)], 0.0095, 6, 0.25);
  }
}
/** 口ひげと大あご。3つの点を通り、kind が 0 でなければ黒い */
function addWhisker(mold: Mold, [from, via, to]: readonly [Vector3, Vector3, Vector3], wide: number, around: number, kind = 0): void {
  addTube(mold, {
    path: (v) => from.clone().lerp(via, v).lerp(via.clone().lerp(to, v), v), up: new Vector3(0, 1, 0.2).normalize(),
    radius: (v) => { const r = wide * (1 - 0.35 * v) * Math.sqrt(1 - v ** 8); return [r, r]; },
    around, steps: 5, rig: () => [PIECE.palp, 0, kind, 1], base: from, tint: () => BLANK,
  });
}

/** 糸のような触角。目の前から、横へ張り出す */
function addHorn(mold: Mold, { horn: [around, steps], thick }: Detail): void {
  const base = spot(0.076, -0.008, 0.034);
  addTube(mold, {
    path: (v) => base.clone().add(new Vector3(0.25 * v, 0.055 * v - 0.03 * v * v, 0.13 * v - 0.04 * v * v)),
    radius: (v) => { const r = 0.0044 * (1 - 0.4 * v - 0.55 * v ** 12) * thick; return [r, r]; },
    around, steps, rig: () => [PIECE.horn, 0, 0, 1], base, tint: () => BLANK,
  });
}

// ---- 脚。タガメの脚にも使う ----
export interface Segment {
  readonly from: Vector3;
  readonly to: Vector3;
  /** 前後の幅と厚みの半分 */
  readonly wide: Curve;
  readonly deep: Curve;
  /** 途中のふくらみ。真ん中で、この分だけずれる */
  readonly bow?: Vector3;
  readonly around: number;
  readonly steps: number;
  readonly rig: Rig;
  readonly base?: Vector3;
}
/** 脚の節を1つ。付け根と先は、隣の節に潜る */
export function addSegment(mold: Mold, { from, to, wide, deep, bow = ORIGIN, around, steps, rig, base = from }: Segment): void {
  addTube(mold, {
    path: (v) => from.clone().lerp(to, v).addScaledVector(bow, Math.sin(v * Math.PI)),
    radius: (v) => [wide(v), deep(v)], around, steps, rig: () => rig, base, tint: () => BLANK,
  });
}
/** 先の尖ったとげや爪 */
export function addThorn(mold: Mold, from: Vector3, towards: Vector3, size: number, rig: Rig, share = 0.1): void {
  const up = Math.abs(towards.y) > 0.9 ? new Vector3(0, 0, 1) : new Vector3(0, 1, 0);
  addTube(mold, { path: (v) => from.clone().addScaledVector(towards, size * v), radius: (v) => [size * share * (1 - v), size * share * (1 - v)], up, around: 4, steps: 1, rig: () => rig, base: from, tint: () => BLANK });
}
/**
 * 泳ぐための毛の列。脚の縁から、膜のように張る。
 * 畳むときに縮められるよう、縁からの隔たりを tint に入れる（左側でも、右側の向きのまま）
 */
export function addFringe(mold: Mold, from: Vector3, to: Vector3, towards: Vector3, wide: Curve, long: Curve, rows: number, rig: Rig): void {
  const root = (v: number) => from.clone().lerp(to, v);
  const along = to.clone().sub(from).normalize();
  const offset = (u: number, v: number) => towards.clone().multiplyScalar(wide(v) * 0.6 + u * long(v)).addScaledVector(along, u * long(v) * 0.45);
  addPatch(mold, {
    at: (u, v) => root(v).add(offset(u, v)), columns: 1, rows, rig: () => rig, base: from,
    tint: (u, v) => { const { x, y, z } = offset(u, v); return new Color(x, y, z); },
  });
}
/** 水平な面の中で、脚の向きに垂直で、後ろを向く */
export const behind = ({ x, z }: Vector3) => new Vector3(z, 0, -x).normalize();

const scaled = (size: Curve, by: number): Curve => (v) => size(v) * by;
const OAR = {
  femur: { wide: curve([[0, 0.01], [0.1, 0.021], [0.4, 0.037], [0.75, 0.036], [0.95, 0.027], [1, 0.012]]), deep: curve([[0, 0.009], [0.3, 0.018], [0.7, 0.016], [1, 0.008]]) },
  tibia: { wide: curve([[0, 0.012], [0.1, 0.02], [0.6, 0.027], [0.93, 0.031], [1, 0.02]]), deep: curve([[0, 0.009], [0.3, 0.0125], [0.95, 0.012], [1, 0.006]]) },
  // 五つの節の先が、一つずつ張り出す
  tarsus: { wide: curve([[0, 0.013], [0.03, 0.021], [0.27, 0.0225], [0.31, 0.0185], [0.47, 0.0195], [0.51, 0.0155], [0.64, 0.016], [0.68, 0.0125], [0.79, 0.0125], [0.83, 0.0095], [0.95, 0.006], [1, 0.0008]]), deep: curve([[0, 0.008], [0.3, 0.0085], [0.8, 0.005], [1, 0.0008]]) },
} as const;
const LIMB = {
  femur: { fore: curve([[0, 0.009], [0.3, 0.019], [0.75, 0.0165], [1, 0.0085]]), mid: curve([[0, 0.008], [0.3, 0.0155], [0.8, 0.0125], [1, 0.007]]) },
  // 前脚のすねは、先へ向かって三角に広がる
  tibia: { fore: curve([[0, 0.0075], [0.3, 0.0115], [0.92, 0.0185], [1, 0.0125]]), mid: curve([[0, 0.0065], [0.25, 0.0085], [0.92, 0.0115], [1, 0.0065]]) },
  tarsus: { fore: curve([[0, 0.006], [0.6, 0.0065], [1, 0.0042]]), mid: curve([[0, 0.0055], [0.22, 0.0072], [0.27, 0.0052], [0.45, 0.0065], [0.5, 0.0048], [0.7, 0.0058], [0.75, 0.0044], [1, 0.0036]]) },
} as const;

function addOar(mold: Mold, { oar: [around, steps], fringe, fine, thick }: Detail): void {
  const { hip, knee, ankle, toe } = LEGS[2]!;
  const rig = (joint: number, piece: number = PIECE.leg): Rig => [piece, 2, joint, 1];
  // 付け根の後ろの、小さな転節
  if (fine) addBall(mold, { centre: spot(0.072, -0.114, 0.634), radii: [0.03, 0.009, 0.0135], around: 8, steps: 5, rig: () => rig(JOINT.coxa), base: hip, tint: () => BLANK });
  addSegment(mold, { from: hip, to: knee, wide: OAR.femur.wide, deep: OAR.femur.deep, bow: new Vector3(0, -0.004, 0), around, steps, rig: rig(JOINT.femur) });
  addSegment(mold, { from: knee.clone().lerp(ankle, -0.1), to: ankle, wide: OAR.tibia.wide, deep: scaled(OAR.tibia.deep, thick), around: Math.max(4, around - 2), steps: Math.ceil(steps * 0.6), rig: rig(JOINT.tibia) });
  addSegment(mold, { from: ankle.clone().lerp(toe, -0.03), to: toe, wide: scaled(OAR.tarsus.wide, thick), deep: scaled(OAR.tarsus.deep, thick), bow: new Vector3(0, 0, 0.012), around: Math.max(4, around - 2), steps: fine ? 14 : steps, rig: rig(JOINT.tarsus) });
  const back = behind(toe.clone().sub(ankle));
  const [shin, foot] = [curve([[0, 0.016], [0.5, 0.036], [1, 0.05]]), curve([[0, 0.05], [0.12, 0.074], [0.5, 0.082], [0.85, 0.052], [1, 0.014]])];
  for (const edge of [0, 1]) {
    const towards = edge ? back.clone().negate() : back;
    const share = edge ? 0.6 : 1;
    if (fine) addFringe(mold, knee, ankle, towards, OAR.tibia.wide, scaled(shin, share), 5, [PIECE.fringe, edge, JOINT.tibia, 1]);
    if (fine || !edge) addFringe(mold, ankle, toe, towards, OAR.tarsus.wide, scaled(foot, share), fringe, [PIECE.fringe, edge, JOINT.tarsus, 1]);
  }
  if (!fine) return;
  const out = toe.clone().sub(ankle).normalize();
  addThorn(mold, ankle.clone().addScaledVector(back, 0.018), back.clone().addScaledVector(out, 0.55).normalize(), 0.088, rig(JOINT.tibia), 0.075);
  addThorn(mold, ankle.clone().addScaledVector(back, -0.018), back.clone().multiplyScalar(-0.3).addScaledVector(out, 1).normalize(), 0.075, rig(JOINT.tibia), 0.075);
}

function addLimb(mold: Mold, detail: Detail, order: 0 | 1): void {
  const { limb: [around, steps], fine, thick } = detail;
  const { hip, knee, ankle, toe } = LEGS[order]!;
  const kind = order ? 'mid' : 'fore';
  const rig = (joint: number, piece: number = PIECE.leg): Rig => [piece, order, joint, 1];
  const segment = (from: Vector3, to: Vector3, size: Curve, joint: number, flat = 0.85) =>
    addSegment(mold, { from, to, wide: scaled(size, thick), deep: scaled(size, thick * flat), around, steps, rig: rig(joint) });
  if (fine) addBall(mold, { centre: order ? spot(0.036, -0.098, 0.262) : spot(0.03, -0.078, 0.17), radii: order ? [0.031, 0.022, 0.026] : [0.034, 0.025, 0.021], around: 10, steps: 6, rig: () => rig(JOINT.coxa), base: hip, tint: () => BLANK });
  segment(hip, knee, LIMB.femur[kind], JOINT.femur);
  segment(knee.clone().lerp(ankle, -0.06), ankle, LIMB.tibia[kind], JOINT.tibia, 0.6);
  if (!order) {
    // 雄の前脚の、丸い吸盤。雌では、描くときに細く縮める
    const pad = ankle.clone().lerp(toe, 0.36);
    addBall(mold, { centre: pad, radii: [0.031 * thick, 0.0085, 0.028 * thick], around: fine ? 14 : around, steps: fine ? 7 : 3, rig: () => rig(JOINT.tarsus, PIECE.pad), base: pad, tint: () => BLANK });
  }
  if (order || fine) segment(ankle, toe, LIMB.tarsus[kind], JOINT.tarsus);
  if (!fine) return;
  const out = toe.clone().sub(ankle).normalize();
  const back = behind(out);
  for (const edge of [1, -1]) {
    addThorn(mold, toe.clone().addScaledVector(out, -0.003), out.clone().addScaledVector(back, edge * 0.6).add(new Vector3(0, -0.2, 0)).normalize(), order ? 0.024 : 0.019, rig(JOINT.tarsus), 0.12);
    for (let i = 0; i < (order ? 4 : 1); i++) {
      const v = lerp(0.36, 0.97, order ? i / 3 : 1);
      addThorn(mold, knee.clone().lerp(ankle, v).addScaledVector(back, edge * 0.007), out.clone().addScaledVector(back, edge * 0.8).normalize(), i === 3 ? 0.03 : 0.017, rig(JOINT.tibia));
    }
  }
}

export function build(mold: Mold, level: Level): void {
  const detail = DETAILS[level];
  addBack(mold, detail.back);
  addBelly(mold, detail.belly);
  addBubble(mold, detail.bubble);
  addHead(mold, detail);
  for (const half of [mold, new Mirror(mold)]) {
    addLimb(half, detail, 0);
    addLimb(half, detail, 1);
    addOar(half, detail);
    if (level !== 'far') addHorn(half, detail);
  }
}
