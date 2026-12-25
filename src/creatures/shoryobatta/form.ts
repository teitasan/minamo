import { Color, MathUtils, Vector3 } from 'three';
import { curve, type Curve } from '../fish/curve';
import type { Mold } from '../fish/mold';
import type { Level } from '../shoal';
import { addBall, addPatch, addTube, Mirror, type Rig } from '../shell/form';

/** ショウリョウバッタの形。写真から測った割合で、とがった頭の先から、たたんだ翅の先までを 1 とする。原点は水面で、体の下半分と脚が水に浸かる */

const { lerp, smoothstep } = MathUtils;

/** 部位の番号。rig は（部位, 脚の番号, 脚の節, 左右） */
export const PIECE = { trunk: 0, head: 1, shield: 2, wing: 3, leg: 4, horn: 5, eye: 6, palp: 7, spine: 8 } as const;
/** 脚の節 */
export const JOINT = { coxa: 0, femur: 1, tibia: 2, tarsus: 3 } as const;
/** 腹の節の始まりと幅 */
export const RINGS = { from: 0.395, wide: 0.059, count: 8 } as const;
export const EYE = { at: [0.0178, 0.0115, 0.07], radii: [0.0085, 0.0115, 0.0205] } as const;

/** s は頭の先からの距離、y は水面からの高さ */
const spot = (x: number, y: number, s: number) => new Vector3(x, y, 0.5 - s);

/** 前、中、後ろの脚。右側の付け根、ひざ、足首、つま先。後ろ脚は横から後ろへ投げ出す。水面の上に出ると下から切れて見えるので、どれも水の中に収める */
export const LEGS = [
  { hip: spot(0.032, -0.046, 0.204), knee: spot(0.125, -0.016, 0.142), ankle: spot(0.2, -0.062, 0.072), toe: spot(0.236, -0.07, 0.032) },
  { hip: spot(0.043, -0.046, 0.292), knee: spot(0.155, -0.014, 0.306), ankle: spot(0.252, -0.066, 0.366), toe: spot(0.295, -0.075, 0.402) },
  { hip: spot(0.049, -0.028, 0.375), knee: spot(0.37, -0.012, 0.705), ankle: spot(0.352, -0.112, 1.075), toe: spot(0.348, -0.13, 1.14) },
] as const;

const WHITE = new Color(1, 1, 1);
const PALE = new Color(0xcdb083);
const THORN = new Color(0xc9a878);
const CLAW = new Color(0x2c1a12);
const ORIGIN = new Vector3();

interface Detail {
  /** 胴の周りと、腹の一節あたりの段 */
  readonly trunk: readonly [around: number, rings: number];
  readonly head: readonly [around: number, steps: number];
  readonly shield: readonly [columns: number, rows: number];
  readonly wing: readonly [columns: number, rows: number];
  readonly eye: readonly [around: number, steps: number];
  /** 後ろ脚の腿とすね */
  readonly thigh: readonly [around: number, steps: number];
  readonly shin: readonly [around: number, steps: number];
  /** 前と中の脚 */
  readonly limb: readonly [around: number, steps: number];
  readonly horn: readonly [around: number, steps: number];
  /** 細い脚と触角を太らせる倍率 */
  readonly thick: number;
  /** 足先、棘、口ひげなどの細かなもの */
  readonly fine: boolean;
}
const DETAILS: Readonly<Record<Level, Detail>> = {
  near: { trunk: [24, 3], head: [26, 18], shield: [24, 8], wing: [10, 18], eye: [12, 8], thigh: [10, 14], shin: [8, 8], limb: [8, 6], horn: [8, 14], thick: 1, fine: true },
  mid: { trunk: [12, 1], head: [12, 7], shield: [10, 3], wing: [5, 8], eye: [7, 4], thigh: [6, 5], shin: [4, 3], limb: [4, 3], horn: [4, 5], thick: 1.3, fine: false },
  far: { trunk: [6, 0], head: [6, 3], shield: [4, 1], wing: [2, 4], eye: [4, 2], thigh: [4, 2], shin: [3, 2], limb: [3, 1], horn: [4, 2], thick: 2, fine: false },
};

/** 角の丸い四角の輪。n が大きいほど四角い */
const bent = (x: number, n: number) => Math.sign(x) * Math.abs(x) ** (2 / n);

// ---- 胴 ----
const girth = curve([[0.175, 0.026], [0.2, 0.034], [0.24, 0.042], [0.3, 0.048], [0.36, 0.05], [0.42, 0.047], [0.55, 0.045], [0.68, 0.039], [0.78, 0.029], [0.85, 0.017], [0.885, 0.006]]);
const belly = curve([[0.175, -0.04], [0.2, -0.05], [0.25, -0.056], [0.36, -0.057], [0.42, -0.052], [0.6, -0.047], [0.74, -0.037], [0.84, -0.022], [0.885, -0.006]]);
const ridge = curve([[0.175, 0.03], [0.3, 0.05], [0.4, 0.05], [0.6, 0.04], [0.78, 0.022], [0.885, 0.002]]);
/** 胸は四角く、腹は丸い */
const square = curve([[0.175, 2.3], [0.26, 3], [0.36, 3], [0.44, 2.4], [0.885, 2.1]]);
const [NECK, END] = [0.175, 0.883];

/** 腹の節の縁は、次の節に被さって段になる */
function swell(s: number): number {
  const ring = (s - RINGS.from) / RINGS.wide;
  return ring < 0 ? 1 : 1 - 0.05 * (1 - smoothstep(ring % 1, 0, 0.32));
}
function addTrunk(mold: Mold, [around, rings]: Detail['trunk']): void {
  const fine = rings === 3;
  const thorax = fine ? [NECK, 0.19, 0.205, 0.225, 0.25, 0.275, 0.3, 0.325, 0.35, 0.375] : rings ? [NECK, 0.21, 0.26, 0.34] : [NECK, 0.24];
  const parts = fine ? [0.01, 0.3, 0.97] : [0.5];
  const abdomen = rings ? Array.from({ length: RINGS.count }, (_, i) => parts.map((f) => RINGS.from + (i + f) * RINGS.wide)).flat() : [0.4, 0.68];
  const stations = [...thorax, ...abdomen, END];
  const rows = stations.length - 1;
  const place = (v: number) => {
    const i = Math.min(rows - 1, Math.floor(v * rows));
    return lerp(stations[i]!, stations[i + 1]!, v * rows - i);
  };
  const middle = (s: number) => (belly(s) + ridge(s)) / 2;
  addPatch(mold, {
    at(u, v) {
      const s = place(v);
      const [tall, n, turn, plump] = [(ridge(s) - belly(s)) / 2, square(s), u * Math.PI * 2, fine ? swell(s) : 1];
      return spot(girth(s) * plump * bent(Math.sin(turn), n), middle(s) - tall * plump * bent(Math.cos(turn), n), s);
    },
    columns: around, rows, inside: (_, v) => spot(0, middle(place(v)), place(v)),
    rig: () => [PIECE.trunk, 0, 0, 0], base: ORIGIN, tint: () => WHITE,
  });
}

/** 腹の先の、上下に開く産卵弁 */
function addValves(mold: Mold, around: number): void {
  for (const lift of [1, -1]) {
    addTube(mold, { path: (v) => spot(0.0035, -0.004 + lift * (0.0045 + 0.004 * v * v), 0.868 + 0.036 * v), radius: (v) => [0.0052 * Math.sqrt(1 - v), 0.004 * Math.sqrt(1 - v)], around, steps: 3, rig: () => [PIECE.palp, 0, 0, 0], base: ORIGIN, tint: () => PALE });
  }
}

// ---- 円錐の頭。額から口まで、顔が後ろ下へ長く傾く ----
const crown = curve([[0, 0.0015], [0.004, 0.0075], [0.015, 0.0125], [0.07, 0.0225], [0.13, 0.035], [0.185, 0.046], [0.2, 0.046]], true);
const face = curve([[0, -0.0005], [0.004, -0.004], [0.015, -0.0065], [0.04, -0.0135], [0.08, -0.0275], [0.13, -0.046], [0.165, -0.0605], [0.178, -0.063], [0.187, -0.056], [0.2, -0.044]], true);
const cheek = curve([[0, 0.002], [0.004, 0.0072], [0.014, 0.0112], [0.03, 0.0142], [0.07, 0.0185], [0.11, 0.0245], [0.15, 0.0315], [0.175, 0.035], [0.2, 0.032]], true);
const HEAD = 0.2;

function addHead(mold: Mold, { head: [around, steps], eye }: Detail): void {
  // 先ほど細かく刻み、丸い先を出す
  const at = (v: number) => HEAD * v ** 1.35;
  const middle = (s: number) => (crown(s) + face(s)) / 2;
  addPatch(mold, {
    at(u, v) {
      const s = at(v);
      const turn = u * Math.PI * 2;
      const [x, y] = [bent(Math.sin(turn), 2.5), bent(Math.cos(turn), 2.5)];
      // 顔の真ん中に、二本の稜にはさまれた帯が縦に通る
      const strip = y > 0 ? 0.0022 * smoothstep(0.0095 - Math.abs(x * cheek(s)), 0, 0.004) * smoothstep(s, 0.01, 0.04) * (1 - smoothstep(s, 0.125, 0.14)) : 0;
      // 下へ向かって、頬が少しすぼまる
      return spot(cheek(s) * x * (1 - 0.14 * Math.max(0, y)), middle(s) - ((crown(s) - face(s)) / 2) * y - strip, s);
    },
    columns: around, rows: steps, inside: (_, v) => spot(0, middle(at(v)), at(v) + 0.004),
    rig: () => [PIECE.head, 0, 0, 0], base: ORIGIN, tint: () => WHITE,
  });
  for (const half of [mold, new Mirror(mold)]) {
    addBall(half, { centre: spot(...EYE.at), radii: EYE.radii, around: eye[0], steps: eye[1], rig: () => [PIECE.eye, 0, 0, 1], base: ORIGIN, tint: () => WHITE });
  }
}

// ---- 前胸背板。背は平らで、三本の稜が通る ----
const roofline = curve([[0.17, 0.0462], [0.22, 0.051], [0.3, 0.0582], [0.335, 0.0592], [0.35, 0.0588]]);
const saddle = curve([[0.17, 0.0365], [0.22, 0.041], [0.28, 0.048], [0.35, 0.052]]);
/** 背の中央が 0、横の裾が 1 */
const drape = { x: curve([[0, 0], [0.3, 0.6], [0.42, 0.8], [0.5, 0.88], [0.75, 1], [1, 0.97]]), y: curve([[0, 1], [0.3, 0.98], [0.42, 0.93], [0.5, 0.82], [0.75, 0.42], [1, 0]]) };
const hem = { front: curve([[0, 0.172], [0.42, 0.176], [1, 0.186]]), back: curve([[0, 0.348], [0.3, 0.33], [0.45, 0.31], [0.62, 0.304], [0.85, 0.298], [1, 0.272]]) };
/** 背の両脇の稜の位置。淡い筋が通る */
export const CARINA = 0.42;

function addShield(mold: Mold, [columns, rows]: Detail['shield']): void {
  const at = (u: number, v: number) => {
    const t = Math.abs(2 * u - 1);
    const s = lerp(hem.front(t), hem.back(t), v);
    const keel = 0.002 * smoothstep(0.08 - t, 0, 0.08) + 0.0022 * smoothstep(0.08 - Math.abs(t - CARINA), 0, 0.08);
    return spot(Math.sign(2 * u - 1) * saddle(s) * drape.x(t), lerp(lerp(-0.022, -0.034, v), roofline(s), drape.y(t)) + keel, s);
  };
  addPatch(mold, { at, columns, rows, inside: (_, v) => spot(0, 0, lerp(0.18, 0.29, v)), rig: () => [PIECE.shield, 0, 0, 0], base: ORIGIN, tint: () => WHITE });
}

// ---- 背にたたんだ前翅。先へ細くとがる ----
const roof = curve([[0.3, 0.0565], [0.4, 0.0605], [0.55, 0.057], [0.75, 0.043], [0.9, 0.027], [0.97, 0.017], [1, 0.008]]);
/** 翅の下の縁。水に触れ、下から見ると腹の両脇を縁どる */
const eaves = curve([[0.3, 0.012], [0.4, -0.004], [0.55, -0.008], [0.75, -0.012], [0.9, -0.0105], [0.97, -0.005], [1, 0.006]]);
const flat = curve([[0.3, 0.032], [0.4, 0.031], [0.55, 0.024], [0.75, 0.014], [0.9, 0.006], [1, 0.0008]]);
const flare = curve([[0.3, 0.049], [0.36, 0.055], [0.45, 0.0565], [0.6, 0.053], [0.75, 0.0425], [0.88, 0.027], [0.96, 0.0115], [1, 0.0015]]);
/** 翅の上で、背の平らな所が占める割合 */
export const FOLD = 0.3;

function addWing(mold: Mold, [columns, rows]: Detail['wing']): void {
  const at = (u: number, v: number) => {
    const s = 0.3 + 0.7 * (v + 0.35 * v * (1 - v));
    if (u < FOLD) return spot((flat(s) * u) / FOLD, roof(s) - 0.003 * (u / FOLD) ** 2, s);
    const t = (u - FOLD) / (1 - FOLD);
    return spot(lerp(flat(s), flare(s), Math.sin(t * Math.PI * 0.5) ** 0.9), lerp(roof(s) - 0.003, eaves(s), t), s);
  };
  addPatch(mold, { at, columns, rows, inside: (_, v) => spot(0, 0, 0.3 + 0.7 * v), rig: () => [PIECE.wing, 0, 0, 1], base: ORIGIN, tint: () => WHITE });
}

// ---- 脚。どれも細長い ----
const thigh: { readonly tall: Curve; readonly thick: Curve } = {
  tall: curve([[0, 0.003], [0.02, 0.01], [0.07, 0.0165], [0.18, 0.019], [0.34, 0.0165], [0.6, 0.0108], [0.86, 0.0078], [0.93, 0.0098], [0.98, 0.0088], [1, 0.004]]),
  thick: curve([[0, 0.003], [0.02, 0.0075], [0.08, 0.0108], [0.25, 0.0108], [0.55, 0.0078], [0.86, 0.006], [0.94, 0.0078], [1, 0.0035]]),
};
const hipbone = curve([[0, 0.007], [0.16, 0.0135], [0.4, 0.0155], [0.62, 0.013], [0.8, 0.0088], [0.88, 0.0076], [0.96, 0.0082], [1, 0.004]]);
const slim: { readonly femur: Curve; readonly tibia: Curve; readonly tarsus: Curve } = {
  femur: curve([[0, 0.006], [0.2, 0.0083], [0.6, 0.0078], [0.86, 0.0064], [0.95, 0.0076], [1, 0.004]]),
  tibia: curve([[0, 0.0046], [0.08, 0.006], [0.25, 0.0046], [0.85, 0.0044], [1, 0.0056]]),
  // 三つの節がくびれる
  tarsus: curve([[0, 0.004], [0.14, 0.0054], [0.38, 0.0046], [0.44, 0.0054], [0.58, 0.0038], [0.8, 0.0032], [0.94, 0.0048], [1, 0.001]]),
};

/** 先の尖った小さな棘 */
function addSpine(mold: Mold, from: Vector3, towards: Vector3, size: number, rig: Rig, tint: (v: number) => Color, base: Vector3): void {
  const up = Math.abs(towards.y) > 0.9 ? new Vector3(0, 0, 1) : new Vector3(0, 1, 0);
  addTube(mold, { path: (v) => from.clone().addScaledVector(towards, size * v), radius: (v) => [size * 0.17 * (1 - v), size * 0.17 * (1 - v)], up, around: 3, steps: 1, rig: () => rig, base, tint: (_, v) => tint(v) });
}

function addLeg(mold: Mold, { fine, thick, thigh: [around, steps], shin, limb }: Detail, leg: 0 | 1 | 2): void {
  const { hip, knee, ankle, toe } = LEGS[leg];
  const hind = leg === 2;
  const rig = (joint: number, piece: number = PIECE.leg): Rig => [piece, leg, joint, 1];
  const shared = { base: hip, tint: () => WHITE };
  const rod = (from: Vector3, to: Vector3, sag = 0) => (v: number) => from.clone().lerp(to, v).add(new Vector3(0, sag * Math.sin(v * Math.PI), 0));
  const round = (size: Curve, grow = 1) => (v: number) => [size(v) * grow * thick, size(v) * grow * thick] as const;

  if (fine) {
    // 付け根の基節。胸の下から斜めに出て、くびれた転節で腿につながる
    const root = hind ? spot(0.022, -0.036, 0.355) : leg ? spot(0.016, -0.036, 0.276) : spot(0.01, -0.03, 0.212);
    addTube(mold, { path: rod(root, hip), radius: round(hipbone, hind ? 1.15 : 1), around: 10, steps: 7, rig: () => rig(JOINT.coxa), ...shared });
  }
  if (hind) {
    // 腿の太い根元が、転節のくびれに被さる
    const socket = hip.clone().add(new Vector3(-0.01, 0, 0.01));
    addTube(mold, { path: rod(socket, knee), radius: (v) => [thigh.thick(v) * lerp(1, thick, 0.6), thigh.tall(v) * lerp(1, thick, 0.6)], around, steps, rig: () => rig(JOINT.femur), ...shared });
    addTube(mold, { path: rod(knee, ankle, 0.005), radius: round(slim.tibia, 1.15), around: shin[0], steps: shin[1], rig: () => rig(JOINT.tibia), ...shared });
  } else {
    addTube(mold, { path: rod(hip, knee), radius: round(slim.femur), around: limb[0], steps: limb[1], rig: () => rig(JOINT.femur), ...shared });
    addTube(mold, { path: rod(knee, ankle), radius: round(slim.tibia), around: limb[0], steps: fine ? 5 : 1, rig: () => rig(JOINT.tibia), ...shared });
  }
  if (!fine) return;
  addTube(mold, { path: rod(ankle, toe, -0.002), radius: round(slim.tarsus, hind ? 1.15 : 1), around: 6, steps: 8, rig: () => rig(JOINT.tarsus), ...shared });

  // すねの後ろに、棘が二列に並ぶ。先は黒い
  const along = ankle.clone().sub(knee).normalize();
  const out = new Vector3(1, 0, 0).addScaledVector(along, -along.x).normalize();
  const behind = new Vector3().crossVectors(along, out);
  if (behind.y > 0 !== hind) behind.negate();
  const rows = hind ? 11 : 5;
  for (const edge of [1, -1]) {
    for (let i = 0; i < rows; i++) {
      const v = lerp(hind ? 0.18 : 0.42, 0.97, i / (rows - 1));
      const towards = behind.clone().addScaledVector(out, edge * 0.75).addScaledVector(along, 0.75).normalize();
      const from = knee.clone().lerp(ankle, v).addScaledVector(behind, 0.004).addScaledVector(out, edge * 0.0028);
      addSpine(mold, from, towards, hind ? 0.0155 : 0.0085, rig(JOINT.tibia, PIECE.spine), (tip) => (tip > 0.5 ? CLAW : THORN), hip);
    }
  }
  const foot = toe.clone().sub(ankle).normalize();
  for (const edge of [1, -1]) {
    addSpine(mold, toe.clone().addScaledVector(foot, -0.004), foot.clone().addScaledVector(out, edge * 0.7).add(new Vector3(0, -0.45, 0)).normalize(), 0.011, rig(JOINT.tarsus, PIECE.spine), () => CLAW, hip);
  }
}

// ---- 触角と口ひげ ----
/** 平たい剣の形の触角。額の先のすぐ下から、二本並んで前へ伸びる */
function addHorn(mold: Mold, { horn: [around, steps], thick }: Detail): void {
  const base = spot(0.0068, -0.0035, 0.016);
  const path = (v: number) => base.clone().add(new Vector3(0.03 * v + 0.045 * v * v, -0.013 * v + 0.006 * v * v, 0.235 * v - 0.012 * v * v));
  const wide = curve([[0, 0.0042], [0.04, 0.0052], [0.08, 0.0068], [0.18, 0.0106], [0.34, 0.0102], [0.65, 0.0066], [0.94, 0.0026], [1, 0.0008]]);
  const grow = lerp(1, thick, 0.5);
  addTube(mold, { path, radius: (v) => [wide(v) * grow, Math.min(0.0036, wide(v) * 0.5) * grow], around, steps, rig: () => [PIECE.horn, 0, 0, 1], base, tint: () => WHITE });
}
function addPalps(mold: Mold): void {
  for (const [x, s, reach] of [[0.02, 0.176, 1], [0.0085, 0.184, 0.75]] as const) {
    const root = spot(x, -0.055, s);
    const path = (v: number) => root.clone().add(new Vector3(0.007 * Math.sin(v * 3), -0.018 * v + 0.004 * v * v, 0.008 * v - 0.012 * v * v).multiplyScalar(reach));
    addTube(mold, { path, radius: (v) => { const r = 0.0024 * (1 + 0.3 * v) * Math.sqrt(1 - v ** 12); return [r, r]; }, up: new Vector3(0, 0, 1), around: 5, steps: 4, rig: () => [PIECE.palp, 0, 0, 1], base: root, tint: () => PALE });
  }
}

export function build(mold: Mold, level: Level): void {
  const detail = DETAILS[level];
  addTrunk(mold, detail.trunk);
  addHead(mold, detail);
  addShield(mold, detail.shield);
  for (const half of [mold, new Mirror(mold)]) {
    addWing(half, detail.wing);
    for (const leg of [0, 1, 2] as const) addLeg(half, detail, leg);
    addHorn(half, detail);
    if (!detail.fine) continue;
    addPalps(half);
    addValves(half, 6);
  }
}
