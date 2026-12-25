import { Color, MathUtils, Vector3 } from 'three';
import { curve, type Curve } from '../fish/curve';
import type { Mold } from '../fish/mold';
import type { Level } from '../shoal';
import { addBall, addPatch, addTube, type Rig } from '../shell/form';

/** トノサマバッタの形。写真から測った割合で、頭の先から、たたんだ翅の先までを 1 とする。腹の下と脚が水に浸かる高さに置く */

const { clamp, lerp, smoothstep } = MathUtils;

/** 部位の番号。rig は（部位, 脚の番号, 脚の節, 左右） */
export const PIECE = { trunk: 0, head: 1, shield: 2, wing: 3, leg: 4, horn: 5, eye: 6, palp: 7, spine: 8 } as const;
/** 脚の節 */
export const JOINT = { coxa: 0, femur: 1, tibia: 2, tarsus: 3 } as const;
/** 腹の節の始まりと幅 */
export const RINGS = { from: 0.345, wide: 0.0535, count: 8 } as const;
export const EYE = { at: [0.0418, 0.093, 0.051], radii: [0.0185, 0.0275, 0.02] } as const;

/** 体が水に沈む深さ。下の寸法は、これを引く前の高さで書く */
export const SINK = 0.02;
const spot = (x: number, y: number, s: number) => new Vector3(x, y - SINK, 0.5 - s);
const flip = (p: Vector3, side: number) => new Vector3(p.x * side, p.y, p.z);

/** 前、中、後ろの脚。右側の付け根、ひざ、足首、つま先。水面の上に出た所は下から見えず、脚が切れて見えるので、どれも水の中に収める */
export const LEGS = [
  { hip: spot(0.039, -0.035, 0.13), knee: spot(0.11, 0.006, 0.083), ankle: spot(0.156, -0.05, 0.02), toe: spot(0.186, -0.058, -0.025) },
  { hip: spot(0.066, -0.034, 0.24), knee: spot(0.152, 0.008, 0.262), ankle: spot(0.218, -0.052, 0.318), toe: spot(0.25, -0.06, 0.364) },
  { hip: spot(0.07, -0.015, 0.342), knee: spot(0.25, 0, 0.655), ankle: spot(0.25, -0.18, 0.92), toe: spot(0.26, -0.202, 1.006) },
] as const;

const WHITE = new Color(1, 1, 1);
const PALE = new Color(0x9f8058);
const THORN = new Color(0xb98c5a);
const CLAW = new Color(0x2c1a12);
const ORIGIN = new Vector3();

interface Detail {
  /** 胴の周りと、腹の一節あたりの段 */
  readonly trunk: readonly [around: number, rings: number];
  readonly head: readonly [around: number, steps: number];
  readonly shield: readonly [columns: number, rows: number];
  readonly wing: readonly [columns: number, rows: number];
  readonly eye: readonly [around: number, steps: number];
  /** 後ろ脚の腿、すね。周りの数が奇数だと、左右で形がずれる */
  readonly thigh: readonly [around: number, steps: number];
  readonly shin: readonly [around: number, steps: number];
  /** 前と中の脚 */
  readonly limb: readonly [around: number, steps: number];
  readonly horn: readonly [around: number, steps: number];
  /** 足先、棘、口ひげなどの細かなもの */
  readonly fine: boolean;
}
const DETAILS: Readonly<Record<Level, Detail>> = {
  near: { trunk: [26, 3], head: [30, 14], shield: [26, 10], wing: [11, 18], eye: [12, 8], thigh: [12, 12], shin: [8, 7], limb: [8, 6], horn: [5, 10], fine: true },
  mid: { trunk: [12, 1], head: [12, 7], shield: [12, 4], wing: [5, 8], eye: [7, 4], thigh: [6, 5], shin: [4, 2], limb: [4, 2], horn: [3, 4], fine: false },
  far: { trunk: [8, 0], head: [8, 4], shield: [6, 2], wing: [3, 4], eye: [5, 3], thigh: [4, 3], shin: [4, 1], limb: [4, 1], horn: [3, 1], fine: false },
};

/** 角の丸い四角の輪。n が大きいほど四角い */
const bent = (x: number, n: number) => Math.sign(x) * Math.abs(x) ** (2 / n);

// ---- 胴 ----
const girth = curve([[0.09, 0.036], [0.12, 0.044], [0.165, 0.057], [0.2, 0.065], [0.27, 0.068], [0.33, 0.064], [0.37, 0.056], [0.45, 0.053], [0.6, 0.048], [0.68, 0.041], [0.74, 0.03], [0.775, 0.012]]);
const belly = curve([[0.09, -0.008], [0.12, -0.026], [0.16, -0.04], [0.2, -0.046], [0.3, -0.047], [0.36, -0.044], [0.5, -0.041], [0.65, -0.034], [0.73, -0.02], [0.775, 0.004]]);
const ridge = curve([[0.09, 0.06], [0.2, 0.075], [0.33, 0.082], [0.5, 0.066], [0.68, 0.046], [0.775, 0.016]]);
/** 胸は四角く、腹は丸い */
const square = curve([[0.09, 2.2], [0.18, 3.2], [0.3, 3.4], [0.38, 2.6], [0.775, 2.1]]);
const END = 0.773;

/** 腹の節の縁は、次の節に被さって段になる */
function swell(s: number): number {
  const ring = (s - RINGS.from) / RINGS.wide;
  if (ring < 0) return 1;
  return 1 - 0.055 * (1 - smoothstep(ring % 1, 0, 0.32));
}
function addTrunk(mold: Mold, [around, rings]: Detail['trunk']): void {
  const thorax = rings === 3 ? [0.09, 0.115, 0.14, 0.165, 0.185, 0.21, 0.24, 0.27, 0.3, 0.325] : rings ? [0.09, 0.15, 0.2, 0.28] : [0.09, 0.18, 0.3];
  const parts = rings === 3 ? [0.01, 0.3, 0.97] : [0.5];
  const abdomen = rings ? Array.from({ length: RINGS.count }, (_, i) => parts.map((f) => RINGS.from + (i + f) * RINGS.wide)).flat() : [0.5, 0.65];
  const stations = [...thorax, ...abdomen.filter((s) => s < END - 0.004), END];
  const rows = stations.length - 1;
  const place = (v: number) => {
    const i = Math.min(rows - 1, Math.floor(v * rows));
    return lerp(stations[i]!, stations[i + 1]!, v * rows - i);
  };
  addPatch(mold, {
    at(u, v) {
      const s = place(v);
      const [low, high, n, turn] = [belly(s), ridge(s), square(s), u * Math.PI * 2];
      const plump = rings === 3 ? swell(s) : 1;
      return spot(girth(s) * plump * bent(Math.sin(turn), n), (low + high) / 2 - ((high - low) / 2) * plump * bent(Math.cos(turn), n), s);
    },
    columns: around, rows, inside: (_, v) => spot(0, (belly(place(v)) + ridge(place(v))) / 2, place(v)),
    rig: () => [PIECE.trunk, 0, 0, 0], base: ORIGIN, tint: () => WHITE,
  });
}

/** 腹の先の、小さな尾角 */
function addCercus(mold: Mold, side: number): void {
  addTube(mold, { path: (v) => spot(side * (0.012 + 0.003 * v), 0.02 + 0.004 * v, 0.752 + 0.024 * v), radius: (v) => [0.0042 * (1 - v), 0.0042 * (1 - v)], around: 5, steps: 2, rig: () => [PIECE.palp, 0, 0, 0], base: ORIGIN, tint: () => PALE });
}

// ---- 頭 ----
const [CROWN, CHIN] = [0.152, -0.025];
/** 顔の前の縁と、うなじ。高さごとの、頭の先からの距離 */
const face = curve([[CHIN, 0.07], [-0.02, 0.055], [-0.0075, 0.04], [0.0116, 0.0225], [0.034, 0.0095], [0.0626, 0.002], [0.0946, 0], [0.12, 0.0085], [0.138, 0.025], [0.149, 0.045], [CROWN, 0.062]]);
const nape = curve([[CHIN, 0.075], [-0.018, 0.096], [0.01, 0.106], [0.12, 0.108], [0.142, 0.1], [CROWN, 0.062]]);
const cheek = curve([[CHIN, 0], [-0.022, 0.018], [-0.01, 0.034], [0.01, 0.05], [0.04, 0.0575], [0.08, 0.0535], [0.115, 0.045], [0.138, 0.032], [0.149, 0.016], [CROWN, 0]]);

function addHead(mold: Mold, { head: [around, steps], eye }: Detail): void {
  const level = (v: number) => (CROWN + CHIN) / 2 + ((CROWN - CHIN) / 2) * Math.cos(v * Math.PI);
  const core = 0.062;
  addPatch(mold, {
    at(u, v) {
      const y = level(v);
      const ahead = -Math.cos(u * Math.PI * 2);
      const reach = ahead > 0 ? core - face(y) : nape(y) - core;
      const x = cheek(y) * bent(Math.sin(u * Math.PI * 2), 2.3);
      // 額の真ん中が、縦に盛り上がる
      const brow = ahead > 0 ? 0.0032 * Math.exp(-((x / 0.0125) ** 2)) * smoothstep(y, 0.02, 0.05) : 0;
      return spot(x, y, core - reach * bent(ahead, 2.3) - brow);
    },
    columns: around, rows: steps, inside: (_, v) => spot(0, clamp(level(v), 0.01, 0.12), core),
    rig: () => [PIECE.head, 0, 0, 0], base: ORIGIN, tint: () => WHITE,
  });
  for (const side of [1, -1]) {
    addBall(mold, { centre: flip(spot(...EYE.at), side), radii: EYE.radii, around: eye[0], steps: eye[1], rig: () => [PIECE.eye, 0, 0, side], base: ORIGIN, tint: () => WHITE });
  }
}

// ---- 鞍の形をした前胸背板 ----
const crest = curve([[0.08, 0.146], [0.15, 0.15], [0.2, 0.156], [0.24, 0.152], [0.27, 0.1425]]);
const saddle = curve([[0.08, 0.058], [0.13, 0.0595], [0.2, 0.0685], [0.27, 0.071]]);
// 背の中央が 0、横の裾が 1
const drape = { x: curve([[0, 0], [0.2, 0.42], [0.38, 0.77], [0.5, 0.92], [0.7, 1], [1, 0.93]]), y: curve([[0, 1], [0.2, 0.93], [0.38, 0.75], [0.5, 0.58], [0.7, 0.32], [1, 0]]) };
const hem = { front: curve([[0, 0.082], [0.5, 0.086], [1, 0.1]]), back: curve([[0, 0.27], [0.2, 0.247], [0.38, 0.227], [0.52, 0.214], [0.75, 0.204], [1, 0.186]]) };

function addShield(mold: Mold, [columns, rows]: Detail['shield']): void {
  const at = (u: number, v: number) => {
    const t = Math.abs(2 * u - 1);
    const s = lerp(hem.front(t), hem.back(t), v);
    // 裾は、後ろの角へ向かって少し下がる
    const low = lerp(-0.012, -0.022, v);
    const keel = 0.0045 * smoothstep(0.09 - t, 0, 0.09);
    return spot(Math.sign(2 * u - 1) * saddle(s) * drape.x(t), lerp(low, crest(s), drape.y(t)) + keel, s);
  };
  addPatch(mold, { at, columns, rows, inside: (_, v) => spot(0, 0.05, lerp(0.09, 0.22, v)), rig: () => [PIECE.shield, 0, 0, 0], base: ORIGIN, tint: () => WHITE });
}

// ---- 背にたたんだ前翅 ----
const roof = curve([[0.2, 0.137], [0.35, 0.143], [0.5, 0.139], [0.7, 0.127], [0.85, 0.117], [0.93, 0.109], [0.97, 0.1], [0.99, 0.09], [1, 0.078]]);
/** 翅の下の縁。水面より上に収める */
const eaves = curve([[0.2, 0.068], [0.35, 0.04], [0.5, 0.03], [0.7, 0.026], [0.84, 0.026], [0.92, 0.03], [0.96, 0.036], [0.985, 0.045], [1, 0.056]]);
/** 背で重なる平らな所の幅と、横へ垂れる縁の張り出し */
const flat = curve([[0.2, 0.036], [0.24, 0.039], [0.33, 0.036], [0.5, 0.024], [0.7, 0.013], [0.85, 0.007], [1, 0.001]]);
const flare = curve([[0.2, 0.062], [0.24, 0.0725], [0.33, 0.079], [0.5, 0.068], [0.7, 0.047], [0.85, 0.03], [0.95, 0.016], [1, 0.004]]);
/** 翅の上で、背の平らな所が占める割合 */
export const FOLD = 0.27;

function addWing(mold: Mold, [columns, rows]: Detail['wing'], side: number): void {
  const at = (u: number, v: number) => {
    // 先ほど細かく刻み、丸い先を出す
    const s = 0.2 + 0.8 * (v + 0.5 * v * (1 - v));
    if (u < FOLD) {
      const t = u / FOLD;
      return spot(side * flat(s) * t, roof(s) - 0.004 * t * t, s);
    }
    const t = (u - FOLD) / (1 - FOLD);
    return spot(side * lerp(flat(s), flare(s), Math.sin(t * Math.PI * 0.5) ** 0.85), lerp(roof(s) - 0.004, eaves(s), t), s);
  };
  addPatch(mold, { at, columns, rows, inside: (_, v) => spot(0, 0.05, 0.2 + 0.8 * v), rig: () => [PIECE.wing, 0, 0, side], base: ORIGIN, tint: () => WHITE });
}

// ---- 脚 ----
const thigh: { readonly tall: Curve; readonly thick: Curve } = {
  tall: curve([[0, 0.003], [0.02, 0.016], [0.07, 0.03], [0.2, 0.0375], [0.36, 0.034], [0.6, 0.0215], [0.8, 0.0125], [0.88, 0.012], [0.94, 0.017], [0.985, 0.0135], [1, 0.006]]),
  thick: curve([[0, 0.003], [0.02, 0.0105], [0.08, 0.0165], [0.25, 0.018], [0.5, 0.0125], [0.8, 0.0085], [0.93, 0.0115], [1, 0.005]]),
};
const hipbone = curve([[0, 0.009], [0.16, 0.0165], [0.38, 0.0195], [0.6, 0.0165], [0.78, 0.0115], [0.86, 0.0092], [0.95, 0.0102], [1, 0.004]]);
const slim: { readonly femur: Curve; readonly tibia: Curve; readonly tarsus: Curve } = {
  femur: curve([[0, 0.0075], [0.2, 0.0115], [0.6, 0.0115], [0.86, 0.0082], [0.95, 0.0098], [1, 0.005]]),
  tibia: curve([[0, 0.0055], [0.1, 0.0068], [0.3, 0.0052], [0.85, 0.0052], [1, 0.0066]]),
  // 三つの節がくびれる
  tarsus: curve([[0, 0.0045], [0.14, 0.0062], [0.38, 0.0052], [0.44, 0.0062], [0.58, 0.0044], [0.8, 0.0036], [0.94, 0.0054], [1, 0.001]]),
};

/** 先の尖った小さな棘 */
function addSpine(mold: Mold, from: Vector3, towards: Vector3, size: number, rig: Rig, tint: (v: number) => Color, base: Vector3): void {
  const up = Math.abs(towards.y) > 0.9 ? new Vector3(0, 0, 1) : new Vector3(0, 1, 0);
  addTube(mold, { path: (v) => from.clone().addScaledVector(towards, size * v), radius: (v) => [size * 0.17 * (1 - v), size * 0.17 * (1 - v)], up, around: 3, steps: 1, rig: () => rig, base, tint: (_, v) => tint(v) });
}

function addLeg(mold: Mold, detail: Detail, leg: 0 | 1 | 2, side: number): void {
  const { fine } = detail;
  const [hip, knee, ankle, toe] = (['hip', 'knee', 'ankle', 'toe'] as const).map((name) => flip(LEGS[leg][name], side)) as [Vector3, Vector3, Vector3, Vector3];
  const hind = leg === 2;
  const rig = (joint: number, piece: number = PIECE.leg): Rig => [piece, leg, joint, side];
  const shared = { base: hip, tint: () => WHITE };
  const rod = (from: Vector3, to: Vector3, sag = 0) => (v: number) => from.clone().lerp(to, v).add(new Vector3(0, sag * Math.sin(v * Math.PI), 0));
  const round = (size: Curve, grow = 1) => (v: number) => [size(v) * grow, size(v) * grow] as const;
  const [around, steps] = detail.limb;

  if (fine) {
    // 付け根の基節。胸の中から斜めに出て、くびれた転節で腿につながる
    const root = flip(leg === 2 ? spot(0.03, -0.014, 0.32) : leg ? spot(0.026, -0.015, 0.224) : spot(0.01, -0.008, 0.152), side);
    addTube(mold, { path: rod(root, hip), radius: round(hipbone, hind ? 1.35 : 1), around: 10, steps: 7, rig: () => rig(JOINT.coxa), ...shared });
  }
  if (hind) {
    // 腿の太い根元が、転節のくびれに被さる
    const socket = hip.clone().add(new Vector3(-0.012 * side, 0, 0.012));
    addTube(mold, { path: rod(socket, knee), radius: (v) => [thigh.thick(v), thigh.tall(v)], around: detail.thigh[0], steps: detail.thigh[1], rig: () => rig(JOINT.femur), ...shared });
    addTube(mold, { path: rod(knee, ankle, 0.006), radius: round(slim.tibia, 1.2), around: detail.shin[0], steps: detail.shin[1], rig: () => rig(JOINT.tibia), ...shared });
  } else {
    addTube(mold, { path: rod(hip, knee), radius: round(slim.femur), around, steps, rig: () => rig(JOINT.femur), ...shared });
    addTube(mold, { path: rod(knee, ankle), radius: round(slim.tibia), around, steps: fine ? 5 : 1, rig: () => rig(JOINT.tibia), ...shared });
  }
  if (!fine) return;
  addTube(mold, { path: rod(ankle, toe, -0.002), radius: round(slim.tarsus, hind ? 1.15 : 1), around: 6, steps: 8, rig: () => rig(JOINT.tarsus), ...shared });

  // すねの後ろに、棘が二列に並ぶ。先は黒い
  const shin = ankle.clone().sub(knee).normalize();
  const out = new Vector3(side, 0, 0).addScaledVector(shin, -shin.x * side).normalize();
  const behind = new Vector3().crossVectors(shin, out).multiplyScalar(side);
  if (behind.y > 0 !== hind) behind.negate();
  const rows = hind ? 9 : 5;
  for (const edge of [1, -1]) {
    for (let i = 0; i < rows; i++) {
      const v = lerp(hind ? 0.26 : 0.42, 0.97, i / (rows - 1));
      const towards = behind.clone().addScaledVector(out, edge * 0.75).addScaledVector(shin, 0.75).normalize();
      const from = knee.clone().lerp(ankle, v).addScaledVector(behind, 0.004).addScaledVector(out, edge * 0.003);
      addSpine(mold, from, towards, hind ? 0.0165 : 0.0095, rig(JOINT.tibia, PIECE.spine), (tip) => (tip > 0.5 ? CLAW : THORN), hip);
    }
  }
  const foot = toe.clone().sub(ankle).normalize();
  for (const edge of [1, -1]) {
    addSpine(mold, toe.clone().addScaledVector(foot, -0.004), foot.clone().addScaledVector(out, edge * 0.7).add(new Vector3(0, -0.45, 0)).normalize(), 0.013, rig(JOINT.tarsus, PIECE.spine), () => CLAW, hip);
  }
}

// ---- 触角と口ひげ ----
const HORN = spot(0.0165, 0.095, 0.006);

function addHorn(mold: Mold, [around, steps]: Detail['horn'], side: number): void {
  const base = flip(HORN, side);
  const path = (v: number) => base.clone().add(new Vector3(side * (0.03 * v + 0.05 * v * v), 0.115 * v - 0.02 * v * v, 0.105 * v + 0.022 * v * v));
  const thick = curve([[0, 0.0058], [0.05, 0.0056], [0.08, 0.0034], [0.6, 0.0036], [1, 0.0018]]);
  addTube(mold, { path, radius: (v) => [thick(v), thick(v)], around, steps, rig: () => [PIECE.horn, 0, 0, side], base, tint: () => WHITE });
}
function addPalps(mold: Mold, side: number): void {
  for (const [x, s, reach] of [[0.031, 0.083, 1], [0.014, 0.092, 0.72]] as const) {
    const root = flip(spot(x, -0.013, s), side);
    const path = (v: number) => root.clone().add(new Vector3(side * (0.005 * Math.sin(v * 3) - 0.016 * v * v), -0.019 * v + 0.003 * v * v, 0.004 * v + 0.004 * v * v).multiplyScalar(reach));
    addTube(mold, { path, radius: (v) => { const r = 0.003 * (1 + 0.35 * v) * Math.sqrt(1 - v ** 12); return [r, r]; }, around: 5, steps: 6, rig: () => [PIECE.palp, 0, 0, side], base: root, tint: () => PALE });
  }
}

export function build(mold: Mold, level: Level): void {
  const detail = DETAILS[level];
  addTrunk(mold, detail.trunk);
  addHead(mold, detail);
  addShield(mold, detail.shield);
  for (const side of [1, -1]) {
    addWing(mold, detail.wing, side);
    for (const leg of [0, 1, 2] as const) addLeg(mold, detail, leg, side);
    addHorn(mold, detail.horn, side);
    if (!detail.fine) continue;
    addPalps(mold, side);
    addCercus(mold, side);
  }
}
