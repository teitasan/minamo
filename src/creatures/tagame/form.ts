import { Color, MathUtils, Vector3 } from 'three';
import { curve, type Curve } from '../fish/curve';
import type { Mold } from '../fish/mold';
import { addFringe, addSegment, addThorn, behind, BLANK, JOINT, type LegPoints } from '../gengoro/form';
import { addPatch, addTube, Mirror, type Rig } from '../shell/form';
import type { Level } from '../shoal';

/** タガメの形。写真から測った割合で、頭の先から翅の先までを 1 とする。呼吸管は後ろへ、鎌の前脚は前へはみ出す */

const { lerp, smoothstep } = MathUtils;

/** 部位の番号。rig は（部位, 脚の番号, 脚の節, 左右）。毛の列だけは、部位が fringe になる */
export const PIECE = { wing: 0, shield: 1, scutum: 2, belly: 3, head: 4, eye: 5, beak: 6, leg: 7, fringe: 8, siphon: 9, claw: 10 } as const;

const spot = (x: number, y: number, s: number) => new Vector3(x, y, 0.5 - s);
const ORIGIN = new Vector3();

/** 右側の、鎌の前脚、中の脚、後ろの脚。じっと構えているときの姿勢 */
export const LEGS: readonly LegPoints[] = [
  { hip: spot(0.066, -0.054, 0.07), knee: spot(0.276, -0.036, -0.094), ankle: spot(0.268, -0.046, -0.25), toe: spot(0.226, -0.052, -0.318) },
  { hip: spot(0.044, -0.104, 0.288), knee: spot(0.206, -0.072, 0.226), ankle: spot(0.35, -0.086, 0.252), toe: spot(0.432, -0.1, 0.282) },
  { hip: spot(0.046, -0.1, 0.438), knee: spot(0.226, -0.066, 0.474), ankle: spot(0.37, -0.078, 0.63), toe: spot(0.458, -0.09, 0.742) },
];
export const EYE = spot(0.056, 0.008, 0.047);
const BEAK = spot(0, -0.036, 0.014);
/** 前胸の後ろの縁と、三角の小楯板の先 */
export const SHIELD_END = 0.243;
export const SCUTUM_END = 0.41;

interface Detail {
  readonly wing: readonly [columns: number, rows: number];
  readonly shield: readonly [columns: number, rows: number];
  readonly scutum: readonly [columns: number, rows: number];
  readonly belly: readonly [columns: number, rows: number];
  readonly head: readonly [around: number, steps: number];
  readonly eye: readonly [around: number, steps: number];
  readonly beak: readonly [around: number, steps: number];
  /** 鎌の前脚と、中と後ろの脚。周りの数が奇数だと、左右で形がずれる */
  readonly scythe: readonly [around: number, steps: number];
  readonly limb: readonly [around: number, steps: number];
  /** 爪、とげ、脚の付け根などの細かなもの */
  readonly fine: boolean;
  /** 遠くで消えないように太らせる倍率 */
  readonly thick: number;
}
const DETAILS: Readonly<Record<Level, Detail>> = {
  near: { wing: [24, 22], shield: [22, 11], scutum: [10, 8], belly: [24, 24], head: [18, 9], eye: [14, 9], beak: [8, 9], scythe: [12, 11], limb: [8, 6], fine: true, thick: 1 },
  mid: { wing: [12, 9], shield: [12, 4], scutum: [4, 3], belly: [12, 9], head: [8, 4], eye: [6, 4], beak: [4, 2], scythe: [6, 4], limb: [4, 2], fine: false, thick: 1.15 },
  far: { wing: [6, 5], shield: [6, 2], scutum: [2, 1], belly: [6, 4], head: [6, 2], eye: [4, 2], beak: [4, 1], scythe: [4, 2], limb: [4, 1], fine: false, thick: 1.5 },
};

// ---- 背 ----
/** 横の張り出し。胸は台形で、翅は後ろで細く尖る */
const chest = curve([[0.046, 0.07], [0.06, 0.086], [0.09, 0.111], [0.14, 0.142], [0.19, 0.164], [0.235, 0.178], [0.25, 0.178]]);
const girth = curve([[0.05, 0.072], [0.09, 0.109], [0.14, 0.14], [0.19, 0.162], [0.235, 0.175], [0.27, 0.179], [0.34, 0.187], [0.45, 0.195], [0.55, 0.193], [0.66, 0.177], [0.76, 0.148], [0.86, 0.104], [0.93, 0.063], [0.97, 0.035], [0.99, 0.017], [1, 0]]);
/** 縁と、背の真ん中、腹の底の高さ */
const rim = curve([[0.046, -0.012], [0.12, -0.006], [0.25, 0], [0.5, 0.002], [0.8, -0.002], [1, -0.006]]);
const back = curve([[0.2, 0.05], [0.28, 0.061], [0.4, 0.061], [0.55, 0.053], [0.7, 0.04], [0.85, 0.021], [0.95, 0.006], [1, -0.004]]);
const hump = curve([[0.046, 0.03], [0.08, 0.043], [0.14, 0.06], [0.2, 0.072], [0.235, 0.073], [0.25, 0.066]]);
const keel = curve([[0.05, -0.022], [0.075, -0.05], [0.12, -0.074], [0.2, -0.091], [0.3, -0.101], [0.42, -0.099], [0.52, -0.084], [0.7, -0.062], [0.85, -0.041], [0.95, -0.02], [1, -0.008]]);
/** 腹の下の、真ん中を縦に走る平たい稜の幅の半分 */
export const STRIP = { front: 0.05, back: 0.012, from: 0.45, to: 0.96 } as const;
const strip = (s: number) => lerp(STRIP.front, STRIP.back, smoothstep(s, STRIP.from, STRIP.to));

/** 色分けで使うため、その位置での横の張り出しを、色の r に入れる */
const widthTint = (wide: number) => new Color(wide, 0, 0);
const crowd = (v: number) => v + 0.5 * v * (1 - v);

/** 翅の面の高さ。背は平たく、縁で落ちる */
const roof = (x: number, s: number) => lerp(rim(s), back(s), 1 - Math.min(1, x / Math.max(1e-6, girth(s))) ** 2.8);

function addWings(mold: Mold, [columns, rows]: Detail['wing']): void {
  const place = (v: number) => lerp(0.215, 1, crowd(v));
  addPatch(mold, {
    at(u, v) {
      const s = place(v);
      const x = girth(s) * Math.sin(((2 * u - 1) * Math.PI) / 2);
      return spot(x, roof(Math.abs(x), s), s);
    },
    columns, rows, inside: (_, v) => spot(0, rim(place(v)) - 0.05, place(v)),
    rig: () => [PIECE.wing, 0, 0, 0], base: ORIGIN, tint: (_, v) => widthTint(girth(place(v))),
  });
}
/** 胸の背。前の縁は頭を抱え、後ろの縁は翅と小楯板に被さる */
function addShield(mold: Mold, [columns, rows]: Detail['shield']): void {
  const place = (u: number, v: number) => {
    const across = Math.sin(((2 * u - 1) * Math.PI) / 2);
    return { across, s: lerp(0.066 - 0.018 * across * across, SHIELD_END - 0.006 * across * across, v) };
  };
  addPatch(mold, {
    at(u, v) {
      const { across, s } = place(u, v);
      // 後ろの縁は、丸く落ちて翅に接する。前の縁は、頭の周りで内へ折れる
      const drop = 1 - 0.14 * smoothstep(v, 0.93, 1) - 0.4 * (1 - smoothstep(v, 0, 0.07));
      return spot(chest(s) * across, lerp(rim(s), hump(s), (1 - Math.abs(across) ** 2.3) * drop), s);
    },
    columns, rows, inside: (u, v) => { const { s } = place(u, v); return spot(0, rim(s) - 0.06, s); },
    rig: () => [PIECE.shield, 0, 0, 0], base: ORIGIN, tint: (u, v) => widthTint(chest(place(u, v).s)),
  });
}
/** 三角の小楯板。翅の付け根の間に盛り上がる */
function addScutum(mold: Mold, [columns, rows]: Detail['scutum']): void {
  addPatch(mold, {
    at(u, v) {
      const [across, s] = [2 * u - 1, lerp(SHIELD_END - 0.018, SCUTUM_END, v)];
      const x = 0.114 * (1 - v) ** 0.92 * across;
      return spot(x, roof(Math.abs(x), s) + 0.0065 * (1 - Math.abs(across) ** 5) * (1 - v * v) + 0.0004, s);
    },
    columns, rows, inside: (_, v) => spot(0, -0.05, lerp(SHIELD_END, SCUTUM_END, v)),
    rig: () => [PIECE.scutum, 0, 0, 0], base: ORIGIN, tint: () => BLANK,
  });
}

/** 胸と腹の下。腹には平たい稜が縦に走り、脇は斜めに上がって、縁で薄くなる */
function addBelly(mold: Mold, [columns, rows]: Detail['belly']): void {
  const place = (v: number) => lerp(0.052, 1, crowd(v));
  addPatch(mold, {
    at(u, v) {
      const s = place(v);
      const t = Math.abs(2 * u - 1);
      const [wide, ridge] = [girth(s) * 0.995, Math.min(strip(s), girth(s) * 0.4)];
      const x = t < 0.25 ? (t / 0.25) * ridge : lerp(ridge, wide, Math.sin((((t - 0.25) / 0.75) * Math.PI) / 2));
      const slope = Math.max(0, (x - ridge) / Math.max(1e-6, wide - ridge));
      const belly = smoothstep(s, 0.4, 0.5);
      const fall = lerp(1 - (x / Math.max(1e-6, wide)) ** 2.3, 1 - 0.1 * smoothstep(slope, 0, 0.12) - 0.9 * slope ** 1.35, belly);
      return spot(Math.sign(2 * u - 1) * x, lerp(rim(s), keel(s), fall), s);
    },
    columns, rows, inside: (_, v) => spot(0, rim(place(v)) + 0.05, place(v)),
    rig: () => [PIECE.belly, 0, 0, 0], base: ORIGIN, tint: (_, v) => widthTint(girth(place(v))),
  });
}
/** 尻の先の、短い呼吸管。細い板が左右に2枚並ぶ */
function addSiphon(mold: Mold, thick: number, around: number): void {
  addSegment(mold, { from: spot(0.0085, -0.008, 0.955), to: spot(0.0065, -0.003, 1.062), wide: () => 0.0068 * thick, deep: (v) => 0.0034 * thick * (1 - 0.5 * v), around, steps: 3, rig: [PIECE.siphon, 0, 0, 1] });
}

// ---- 頭 ----
const crown = curve([[0, -0.024], [0.008, -0.004], [0.025, 0.014], [0.05, 0.026], [0.11, 0.038]]);
const throat = curve([[0, -0.028], [0.008, -0.04], [0.03, -0.05], [0.11, -0.056]]);
const temple = curve([[0, 0], [0.004, 0.017], [0.015, 0.029], [0.035, 0.038], [0.06, 0.05], [0.11, 0.075]], true);

function addHead(mold: Mold, { head: [around, steps], beak }: Detail): void {
  const place = (v: number) => 0.1 * v ** 1.3;
  addPatch(mold, {
    at(u, v) {
      const s = place(v);
      const turn = u * Math.PI * 2;
      return spot(temple(s) * Math.sin(turn), (crown(s) + throat(s)) / 2 - ((crown(s) - throat(s)) / 2) * Math.cos(turn), s);
    },
    columns: around, rows: steps, inside: (_, v) => spot(0, (crown(place(v)) + throat(place(v))) / 2, place(v) + 0.02),
    rig: () => [PIECE.head, 0, 0, 0], base: ORIGIN, tint: () => BLANK,
  });
  // 針のような口吻。3つの節が細くなりながら、のどの下へ折れている
  const bore = curve([[0, 0.013], [0.12, 0.0155], [0.36, 0.0125], [0.4, 0.0105], [0.44, 0.0118], [0.76, 0.0082], [0.8, 0.0062], [0.85, 0.0058], [1, 0.0012]]);
  addTube(mold, {
    path: (v) => BEAK.clone().add(new Vector3(0, -0.074 * v, 0.01 * Math.sin(v * Math.PI * 0.8) - 0.036 * v * v)), up: new Vector3(0, 0, 1),
    radius: (v) => [bore(v), bore(v) * 0.85], around: beak[0], steps: beak[1], rig: (_, v) => [PIECE.beak, 0, v, 0], base: BEAK, tint: () => BLANK,
  });
}
/** 大きな目。後ろほど外へ開く */
function addEye(mold: Mold, [around, steps]: Detail['eye']): void {
  addPatch(mold, {
    at(u, v) {
      const [turn, lean] = [u * Math.PI * 2, v * Math.PI];
      const ahead = Math.cos(lean) * 0.036;
      return EYE.clone().add(new Vector3(Math.cos(turn) * Math.sin(lean) * 0.023 - ahead * 0.42, Math.sin(turn) * Math.sin(lean) * 0.0235 - ahead * 0.25, ahead));
    },
    columns: around, rows: steps, inside: () => EYE, rig: () => [PIECE.eye, 0, 0, 1], base: ORIGIN, tint: () => BLANK,
  });
}

// ---- 脚 ----
const scaled = (size: Curve, by: number): Curve => (v) => size(v) * by;
const SCYTHE = {
  coxa: curve([[0, 0.012], [0.12, 0.024], [0.4, 0.031], [0.62, 0.03], [0.74, 0.0235], [0.8, 0.026], [0.93, 0.024], [1, 0.012]]),
  femur: { wide: curve([[0, 0.014], [0.06, 0.028], [0.25, 0.043], [0.5, 0.0435], [0.8, 0.029], [0.92, 0.0215], [1, 0.012]]), deep: curve([[0, 0.012], [0.1, 0.024], [0.4, 0.031], [0.8, 0.022], [1, 0.0105]]) },
  tibia: { wide: curve([[0, 0.009], [0.07, 0.0165], [0.5, 0.0175], [1, 0.0155]]), deep: curve([[0, 0.009], [0.1, 0.0135], [1, 0.0125]]) },
  tarsus: { wide: curve([[0, 0.0155], [0.3, 0.0158], [0.34, 0.0135], [0.66, 0.0135], [0.7, 0.0115], [1, 0.0065]]), deep: curve([[0, 0.0125], [1, 0.0055]]) },
} as const;
const LIMB = {
  coxa: curve([[0, 0.008], [0.12, 0.021], [0.4, 0.027], [0.58, 0.022], [0.66, 0.0175], [0.78, 0.0215], [0.92, 0.0195], [1, 0.01]]),
  femur: curve([[0, 0.012], [0.15, 0.0185], [0.6, 0.0175], [0.92, 0.0135], [1, 0.008]]),
  tibia: curve([[0, 0.008], [0.1, 0.0125], [0.5, 0.0145], [0.95, 0.0125], [1, 0.0075]]),
  tarsus: curve([[0, 0.0065], [0.1, 0.0092], [0.36, 0.0095], [0.4, 0.0072], [0.66, 0.0078], [0.7, 0.006], [1, 0.0042]]),
} as const;

/** 鎌の前脚。太い腿に、内へ曲がったすねと、1本の爪が向き合う */
function addScythe(mold: Mold, { scythe: [around, steps], fine, thick }: Detail): void {
  const { hip, knee, ankle, toe } = LEGS[0]!;
  const rig = (joint: number, piece: number = PIECE.leg): Rig => [piece, 0, joint, 1];
  const slim = Math.max(4, around - 4);
  if (fine) addSegment(mold, { from: spot(0.026, -0.07, 0.178), to: hip.clone().add(new Vector3(0.004, 0, 0.012)), wide: SCYTHE.coxa, deep: scaled(SCYTHE.coxa, 0.9), around: 10, steps: 10, rig: rig(JOINT.coxa) });
  addSegment(mold, { from: hip.clone().lerp(knee, -0.04), to: knee, wide: scaled(SCYTHE.femur.wide, Math.sqrt(thick)), deep: SCYTHE.femur.deep, around, steps, rig: rig(JOINT.femur) });
  addSegment(mold, { from: knee.clone().lerp(ankle, -0.05), to: ankle, wide: scaled(SCYTHE.tibia.wide, thick), deep: scaled(SCYTHE.tibia.deep, thick), bow: new Vector3(0.013, 0, 0), around: slim, steps: Math.ceil(steps * 0.7), rig: rig(JOINT.tibia) });
  addSegment(mold, { from: ankle, to: toe, wide: scaled(SCYTHE.tarsus.wide, thick), deep: scaled(SCYTHE.tarsus.deep, thick), bow: new Vector3(0.005, 0, 0.004), around: slim, steps: fine ? 8 : 1, rig: rig(JOINT.tarsus) });
  if (fine) addClaw(mold, toe, new Vector3(-0.72, -0.05, 0.6).normalize(), 0.044, rig(JOINT.tarsus, PIECE.claw));
}
/** 内へ反る爪 */
function addClaw(mold: Mold, from: Vector3, towards: Vector3, size: number, rig: Rig): void {
  const inward = new Vector3(-towards.z, 0, towards.x);
  addTube(mold, {
    path: (v) => from.clone().addScaledVector(towards, size * (v - 0.08)).addScaledVector(inward, size * 0.3 * v * v),
    radius: (v) => { const r = 0.0066 * (1 - v ** 1.4); return [r, r]; }, around: 6, steps: 4, rig: () => rig, base: from, tint: () => BLANK,
  });
}

function addLimb(mold: Mold, detail: Detail, order: 1 | 2): void {
  const { limb: [around, steps], fine, thick } = detail;
  const { hip, knee, ankle, toe } = LEGS[order]!;
  const rig = (joint: number, piece: number = PIECE.leg): Rig => [piece, order, joint, 1];
  const bulk = order === 2 ? 1.15 : 1;
  const segment = (from: Vector3, to: Vector3, size: Curve, joint: number, flat: number) =>
    addSegment(mold, { from, to, wide: scaled(size, thick * bulk), deep: scaled(size, thick * flat), around, steps, rig: rig(joint) });
  segment(hip.clone().lerp(knee, -0.05), knee, LIMB.femur, JOINT.femur, 0.85);
  segment(knee.clone().lerp(ankle, -0.05), ankle, LIMB.tibia, JOINT.tibia, 0.55);
  segment(ankle.clone().lerp(toe, -0.04), toe, LIMB.tarsus, JOINT.tarsus, 0.6);
  if (!fine) return;
  // 付け根の基節は、体の真ん中から斜め前の外へ伸び、くびれた転節で腿につながる
  addSegment(mold, { from: hip.clone().add(new Vector3(-0.03, 0.006, -0.034)), to: hip.clone().lerp(knee, 0.14), wide: LIMB.coxa, deep: scaled(LIMB.coxa, 0.8), around: 10, steps: 8, rig: rig(JOINT.coxa) });
  const rear = behind(ankle.clone().sub(knee));
  // 泳ぐための毛は、すねと足先の後ろの縁に並ぶ
  const hem = curve([[0, 0.006], [0.2, 0.021], [0.8, 0.024], [1, 0.015]]);
  addFringe(mold, knee, ankle, rear, scaled(LIMB.tibia, bulk), scaled(hem, bulk), 6, rig(JOINT.tibia, PIECE.fringe));
  addFringe(mold, ankle, toe, behind(toe.clone().sub(ankle)), scaled(LIMB.tarsus, bulk), scaled(hem, 0.75 * bulk), 5, rig(JOINT.tarsus, PIECE.fringe));
  const out = toe.clone().sub(ankle).normalize();
  for (const edge of [1, -1]) {
    addThorn(mold, toe.clone().addScaledVector(out, -0.003), out.clone().addScaledVector(rear, edge * 0.55).add(new Vector3(0, -0.3, 0)).normalize(), 0.022, rig(JOINT.tarsus, PIECE.claw), 0.13);
    addThorn(mold, ankle.clone().addScaledVector(rear, edge * 0.009), out.clone().addScaledVector(rear, edge * 0.7).normalize(), 0.02, rig(JOINT.tibia, PIECE.claw));
  }
}

export function build(mold: Mold, level: Level): void {
  const detail = DETAILS[level];
  addWings(mold, detail.wing);
  addShield(mold, detail.shield);
  addScutum(mold, detail.scutum);
  addBelly(mold, detail.belly);
  addHead(mold, detail);
  for (const half of [mold, new Mirror(mold)]) {
    addEye(half, detail.eye);
    addSiphon(half, detail.thick, detail.fine ? 6 : 4);
    addScythe(half, detail);
    addLimb(half, detail, 1);
    addLimb(half, detail, 2);
  }
}
