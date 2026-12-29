import { Color, MathUtils, Vector3 } from 'three';
import { curve, type Curve } from '../fish/curve';
import type { Mold } from '../fish/mold';
import { addFringe, addSegment, addThorn, behind, BLANK, JOINT, type LegPoints } from '../gengoro/form';
import { addBall, addPatch, addTube, Mirror, type Rig } from '../shell/form';
import type { Level } from '../shoal';

/**
 * カワゲラの幼虫（オオヤマカワゲラ）の形。写真から測った割合で、頭の先から腹の先までを 1 とする。触角は前へ、2本の尾は後ろへはみ出す。
 * 水底に立つ6本脚の骨組みと、節ごとの甲は、カゲロウの幼虫（tanigawa）も使う
 */

const { lerp, smoothstep, clamp } = MathUtils;

/** 部位の番号。rig は（部位, 番号, 先へ向かう割合か脚の節, 左右） */
export const PIECE = { core: 0, head: 1, chest: 2, belly: 3, eye: 4, leg: 5, claw: 6, hair: 7, gill: 8, horn: 9, tail: 10, palp: 11 } as const;

export const spot = (x: number, y: number, s: number) => new Vector3(x, y, 0.5 - s);
const ORIGIN = new Vector3();

// ---- 2種で使う部品 ----
/** 節ごとの甲。上下の丸みがちがう輪で、前と後ろの口はすぼめて芯に被せる。wide などは、頭の先からの距離 s で決まる */
export interface Plate {
  readonly piece: number;
  readonly order: number;
  readonly from: number;
  readonly to: number;
  readonly wide: Curve;
  readonly roof: Curve;
  readonly keel: Curve;
  /** 縁の高さと、下の面の幅の割合 */
  readonly rim: number;
  readonly under: number;
  /** 後ろの角の伸び。真ん中からの隔たり（0〜1）で決まる。翅になる袋に使う */
  readonly sweep?: Curve;
  /** 前と後ろの口を、どれだけすぼめるか。先の閉じる頭では 0 */
  readonly tuck?: readonly [front: number, rear: number];
  readonly grid: readonly [columns: number, rows: number];
  /** 縦の刻み方。省けば等分 */
  readonly pace?: (v: number) => number;
}
export function addPlate(mold: Mold, { piece, order, from, to, wide, roof, keel, rim, under, sweep, tuck: [front, rear] = [0.14, 0.14], grid: [columns, rows], pace = (v) => v }: Plate): void {
  const place = (v: number) => lerp(from, to, pace(v));
  const at = (u: number, v: number) => {
    const turn = u * Math.PI * 2;
    const [c, n] = [Math.cos(turn), Math.sin(turn)];
    const s = place(v);
    const shut = 1 - front * (1 - smoothstep(pace(v), 0, 0.1)) - rear * smoothstep(pace(v), 0.9, 1);
    const across = Math.sign(c) * Math.abs(c) ** 0.82;
    const narrow = n < 0 ? lerp(1, under, Math.abs(n) ** 0.6) : 1;
    const y = lerp(rim, n < 0 ? keel(s) : roof(s), Math.abs(n) ** 0.92);
    const back = sweep && n > -0.25 ? sweep(Math.abs(across)) * pace(v) ** 2 * smoothstep(n, -0.25, 0) : 0;
    return spot(wide(s) * across * shut * narrow, rim + (y - rim) * shut, s + back);
  };
  addPatch(mold, {
    at, columns, rows, inside: (_, v) => spot(0, rim, place(v)),
    // 色分けで使うため、その位置での横の張り出しを、色の r に入れる
    rig: () => [piece, order, 0, 0], base: ORIGIN, tint: (_, v) => new Color(wide(place(v)), 0, 0),
  });
}
/** 腹の輪。節ごとに後ろへ広がり、次の節に被さる。count は節の数 */
export const ringed = (count: number, from: number, to: number, size: Curve, flare: number): Curve => (s) => {
  const r = clamp((s - from) / (to - from), 0, 0.9999) * count;
  return size(s) * (1 - flare + flare * smoothstep(r - Math.floor(r), 0, 0.55) - flare * 0.8 * smoothstep(r - Math.floor(r), 0.93, 1));
};
/** 腹の輪の、縦の刻み。節の境の前後だけ細かくする */
export const ringPace = (count: number) => (v: number) => {
  const r = clamp(v, 0, 1) * count;
  const ring = Math.min(count - 1, Math.floor(r));
  const t = r - ring;
  return (ring + (t < 0.25 ? t * 1.6 : t < 0.5 ? 0.4 + (t - 0.25) * 1.2 : t < 0.75 ? 0.7 + (t - 0.5) * 0.92 : 0.93 + (t - 0.75) * 0.28)) / count;
};

/** 先へ細る、しなやかな糸。触角と尾 */
export function addWhip(mold: Mold, path: (v: number) => Vector3, thin: Curve, [around, steps]: readonly [number, number], rig: (v: number) => Rig): void {
  addTube(mold, {
    path, radius: (v) => [thin(v), thin(v)], around, steps, rig: (_, v) => rig(v), base: path(0), tint: () => BLANK,
  });
}

export interface LegSize {
  readonly femur: { readonly wide: Curve; readonly deep: Curve };
  readonly tibia: Curve;
  readonly tarsus: Curve;
  /** すねの後ろに並ぶ毛の長さ */
  readonly hair: number;
  readonly claws: 1 | 2;
}
export interface LegGrid { readonly femur: readonly [number, number]; readonly shin: readonly [number, number]; readonly fine: boolean; readonly thick: number }
/** 右側の脚を1本。付け根の節、腿、すね、足先と爪 */
export function addCrawler(mold: Mold, { hip, knee, ankle, toe }: LegPoints, order: number, { femur, tibia, tarsus, hair, claws }: LegSize, { femur: [around, steps], shin, fine, thick }: LegGrid): void {
  const rig = (joint: number, piece: number = PIECE.leg): Rig => [piece, order, joint, 1];
  const by = (size: Curve, times: number): Curve => (v) => size(v) * times;
  if (fine) addSegment(mold, { from: hip.clone().add(new Vector3(-0.032, 0.004, 0.002)), to: hip.clone().lerp(knee, 0.1), wide: curve([[0, 0.012], [0.3, 0.026], [0.75, 0.024], [1, 0.013]]), deep: curve([[0, 0.012], [0.3, 0.02], [0.75, 0.018], [1, 0.011]]), around: 8, steps: 4, rig: rig(JOINT.coxa) });
  addSegment(mold, { from: hip.clone().lerp(knee, -0.03), to: knee, wide: by(femur.wide, Math.sqrt(thick)), deep: by(femur.deep, thick), around, steps, rig: rig(JOINT.femur) });
  addSegment(mold, { from: knee.clone().lerp(ankle, -0.05), to: ankle, wide: by(tibia, thick), deep: by(tibia, 0.68 * thick), around: shin[0], steps: shin[1], rig: rig(JOINT.tibia) });
  addSegment(mold, { from: ankle.clone().lerp(toe, -0.05), to: toe, wide: by(tarsus, thick), deep: by(tarsus, 0.8 * thick), around: shin[0], steps: fine ? 3 : 1, rig: rig(JOINT.tarsus) });
  if (!fine) return;
  const back = behind(ankle.clone().sub(knee));
  if (hair) {
    addFringe(mold, knee, ankle, back, tibia, curve([[0, 0.2 * hair], [0.2, hair], [0.8, 0.9 * hair], [1, 0.4 * hair]]), 5, rig(JOINT.tibia, PIECE.hair));
    addFringe(mold, hip.clone().lerp(knee, 0.25), knee, behind(knee.clone().sub(hip)), femur.wide, curve([[0, 0.1 * hair], [0.4, 0.45 * hair], [1, 0.5 * hair]]), 4, rig(JOINT.femur, PIECE.hair));
  }
  const out = toe.clone().sub(ankle).normalize();
  for (const edge of claws === 2 ? [0.5, -0.5] : [0]) {
    addThorn(mold, toe.clone().addScaledVector(out, -0.003), out.clone().addScaledVector(back, edge).add(new Vector3(0, -0.35, 0)).normalize(), 0.022, rig(JOINT.tarsus, PIECE.claw), 0.16);
  }
}

// ---- オオヤマカワゲラ ----
/** 右側の、前、中、後ろの脚。すねを前へ折って、石に張りつく姿勢 */
export const LEGS: readonly LegPoints[] = [
  { hip: spot(0.072, -0.034, 0.195), knee: spot(0.222, 0.004, 0.176), ankle: spot(0.282, -0.062, 0.086), toe: spot(0.318, -0.092, 0.038) },
  { hip: spot(0.076, -0.036, 0.352), knee: spot(0.232, 0.01, 0.42), ankle: spot(0.325, -0.06, 0.352), toe: spot(0.378, -0.092, 0.33) },
  { hip: spot(0.074, -0.034, 0.508), knee: spot(0.214, 0.014, 0.702), ankle: spot(0.33, -0.056, 0.7), toe: spot(0.382, -0.092, 0.748) },
];
export const EYE = { at: [0.081, 0.01, 0.086], radii: [0.0155, 0.016, 0.0185] } as const;
/** 前胸、中胸、後胸の甲と、腹の始まり */
export const CHEST = [[0.128, 0.268], [0.27, 0.43], [0.43, 0.585]] as const;
export const BELLY = { from: 0.58, rings: 10 } as const;

const HEAD = {
  wide: curve([[0, 0], [0.004, 0.034], [0.018, 0.062], [0.045, 0.083], [0.08, 0.096], [0.105, 0.094], [0.13, 0.076]], true),
  roof: curve([[0, -0.014], [0.012, 0.004], [0.04, 0.026], [0.08, 0.039], [0.13, 0.036]]),
  keel: curve([[0, -0.018], [0.015, -0.032], [0.06, -0.044], [0.13, -0.044]]),
};
const NOTUM = curve([[0.128, 0.078], [0.137, 0.1], [0.155, 0.116], [0.195, 0.127], [0.235, 0.122], [0.257, 0.106], [0.268, 0.086]]);
const MESO = curve([[0.27, 0.096], [0.31, 0.118], [0.37, 0.133], [0.41, 0.132], [0.43, 0.124]]);
const META = curve([[0.43, 0.096], [0.47, 0.114], [0.53, 0.128], [0.565, 0.126], [0.585, 0.118]]);
const ABDOMEN = curve([[0.58, 0.097], [0.68, 0.102], [0.8, 0.098], [0.9, 0.086], [0.96, 0.07], [1, 0.048]]);
const ROOF = curve([[0.12, 0.044], [0.2, 0.053], [0.35, 0.058], [0.5, 0.058], [0.7, 0.054], [0.88, 0.044], [1, 0.026]]);
const KEEL = curve([[0.12, -0.044], [0.3, -0.052], [0.5, -0.054], [0.7, -0.05], [0.9, -0.038], [1, -0.024]]);
/** 翅になる袋。後ろの角が、羽根の先のように伸びる */
const PAD = curve([[0, 0], [0.42, 0], [0.62, 0.022], [0.8, 0.05], [0.93, 0.046], [1, 0.014]]);

const LEG: LegSize = {
  femur: { wide: curve([[0, 0.013], [0.12, 0.022], [0.5, 0.0275], [0.85, 0.023], [1, 0.012]]), deep: curve([[0, 0.012], [0.3, 0.018], [0.8, 0.0155], [1, 0.0095]]) },
  tibia: curve([[0, 0.009], [0.12, 0.0135], [0.6, 0.0128], [0.95, 0.0105], [1, 0.007]]),
  tarsus: curve([[0, 0.0066], [0.2, 0.0088], [0.8, 0.0072], [1, 0.004]]),
  hair: 0.024, claws: 2,
};

interface Detail {
  readonly core: readonly [number, number];
  readonly head: readonly [number, number];
  readonly chest: readonly [number, number];
  readonly belly: readonly [number, number];
  readonly eye: readonly [number, number];
  readonly whip: readonly [number, number];
  /** えらの房の、糸の数 */
  readonly tuft: number;
  readonly leg: LegGrid;
}
const DETAILS: Readonly<Record<Level, Detail>> = {
  near: { core: [10, 10], head: [20, 10], chest: [22, 8], belly: [16, 40], eye: [10, 7], whip: [4, 12], tuft: 20, leg: { femur: [8, 7], shin: [6, 4], fine: true, thick: 1 } },
  mid: { core: [6, 4], head: [12, 5], chest: [12, 4], belly: [8, 12], eye: [6, 3], whip: [4, 4], tuft: 3, leg: { femur: [4, 2], shin: [4, 1], fine: false, thick: 1.25 } },
  far: { core: [4, 1], head: [8, 2], chest: [8, 2], belly: [6, 2], eye: [4, 2], whip: [2, 2], tuft: 1, leg: { femur: [4, 1], shin: [4, 1], fine: false, thick: 1.8 } },
};

/** 白い糸の房になったえら。脚の付け根の前と後ろから、外へはみ出す。最後の1つは尾の付け根 */
const TUFTS = [
  { root: spot(0.086, -0.018, 0.27), towards: new Vector3(0.9, 0.3, 0.3), size: 0.088 },
  { root: spot(0.096, -0.02, 0.41), towards: new Vector3(0.92, 0.26, -0.25), size: 0.084 },
  { root: spot(0.092, -0.02, 0.448), towards: new Vector3(0.9, 0.3, 0.36), size: 0.084 },
  { root: spot(0.088, -0.018, 0.588), towards: new Vector3(0.9, 0.26, -0.36), size: 0.084 },
  { root: spot(0.03, -0.012, 0.99), towards: new Vector3(0.6, 0.12, -0.8), size: 0.04 },
] as const;
function addTuft(mold: Mold, order: number, strands: number): void {
  const { root, towards, size } = TUFTS[order]!;
  const out = towards.clone().normalize();
  const side = new Vector3(0, 1, 0).cross(out).normalize();
  const rise = out.clone().cross(side).normalize();
  for (let i = 0; i < strands; i++) {
    // ひまわりの種のように散らして、どの向きから見ても房に見せる
    const [turn, open] = [i * 2.4, strands === 1 ? 0 : 0.95 * Math.sqrt((i + 0.4) / strands)];
    const ray = out.clone().addScaledVector(side, Math.cos(turn) * open).addScaledVector(rise, Math.sin(turn) * open * 0.75).normalize();
    const flat = ray.clone().cross(new Vector3(0, 1, 0)).normalize();
    const long = size * (0.75 + 0.25 * Math.cos(i * 5.1));
    const wide = strands === 1 ? 0.045 : strands < 5 ? 0.026 : 0.0058;
    addPatch(mold, {
      at: (u, v) => root.clone().addScaledVector(ray, long * v).addScaledVector(flat, (u - 0.5) * wide * (strands > 5 ? 1 - 0.75 * v : 0.5 + 0.6 * v)).add(new Vector3(0, 0.012 * v * v, 0)),
      columns: 1, rows: strands > 5 ? 2 : 1, rig: (_, v) => [PIECE.gill, order, v, 1], base: root, tint: () => BLANK,
    });
  }
}

export function build(mold: Mold, level: Level): void {
  const detail = DETAILS[level];
  // 粗い段では腹の先が早く細るので、芯がはみ出さないよう手前で止める
  const end = level === 'near' ? 0.93 : 0.7;
  addTube(mold, {
    path: (v) => spot(0, 0, lerp(0.1, end, v)), radius: (v) => { const s = lerp(0.1, end, v); return [0.8 * (s < 0.58 ? 0.098 : ABDOMEN(s)), 0.86 * ROOF(s), -0.86 * KEEL(s)]; },
    around: detail.core[0], steps: detail.core[1], rig: () => [PIECE.core, 0, 0, 0], base: ORIGIN, tint: () => BLANK,
  });
  addPlate(mold, { piece: PIECE.head, order: 0, from: 0, to: 0.13, ...HEAD, rim: -0.012, under: 0.86, tuck: [0, 0.12], grid: detail.head, pace: (v) => v ** 1.5 });
  [NOTUM, MESO, META].forEach((wide, order) => {
    const [from, to] = CHEST[order]!;
    addPlate(mold, { piece: PIECE.chest, order, from, to, wide, roof: ROOF, keel: KEEL, rim: 0.006, under: 0.76, sweep: order ? PAD : undefined, grid: detail.chest });
  });
  const { from, rings } = BELLY;
  addPlate(mold, {
    piece: PIECE.belly, order: 0, from, to: 1, wide: ringed(rings, from, 1, ABDOMEN, 0.09), roof: ringed(rings, from, 1, ROOF, 0.1), keel: ringed(rings, from, 1, KEEL, 0.07),
    rim: 0, under: 0.96, tuck: [0.05, 0.96], grid: detail.belly, pace: level === 'near' ? ringPace(rings) : undefined,
  });
  const [ex, ey, es] = EYE.at;
  const thick = level === 'near' ? 1 : detail.leg.thick * 1.1;
  for (const half of [mold, new Mirror(mold)]) {
    addBall(half, { centre: spot(ex, ey, es), radii: EYE.radii, around: detail.eye[0], steps: detail.eye[1], rig: () => [PIECE.eye, 0, 0, 1], base: ORIGIN, tint: () => BLANK });
    LEGS.forEach((leg, order) => addCrawler(half, leg, order, LEG, detail.leg));
    TUFTS.forEach((_, order) => { if (order < 4 || level === 'near') addTuft(half, order, order < 4 ? detail.tuft : 12); });
    // 触角は、目の前から左右へ開く
    addWhip(half, (v) => spot(0.066 + 0.2 * v + 0.05 * v * v, -0.004 + 0.05 * v - 0.03 * v * v, 0.03 - 0.36 * v + 0.05 * v * v),
      curve([[0, 0.0085 * thick], [0.05, 0.0085 * thick], [0.09, 0.0056 * thick], [0.7, 0.0032 * thick], [1, 0.0008]]), detail.whip, (v) => [PIECE.horn, 0, v, 1]);
    addWhip(half, (v) => spot(0.03 + 0.15 * v + 0.04 * v * v, -0.002 + 0.03 * v - 0.045 * v * v, 0.982 + 0.47 * v),
      curve([[0, 0.0135 * thick], [0.1, 0.012 * thick], [0.6, 0.0062 * thick], [1, 0.0012]]), detail.whip, (v) => [PIECE.tail, 0, v, 1]);
    if (level !== 'near') continue;
    // 小あごと下唇のひげ
    for (const [i, [x, y, s]] of ([[0.05, -0.03, 0.012], [0.024, -0.038, 0.006]] as const).entries()) {
      const root = spot(x, y, s + 0.02);
      addWhip(half, (v) => root.clone().add(new Vector3(0.022 * v, -0.014 * v, 0.04 * v - 0.012 * v * v)), curve([[0, 0.0052], [0.8, 0.004], [1, 0.001]]), [4, 4], (v) => [PIECE.palp, i, v, 1]);
    }
  }
}
