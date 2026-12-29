import { Color, MathUtils, Vector3 } from 'three';
import { curve, type Curve } from '../fish/curve';
import type { Mold } from '../fish/mold';
import { BLANK, type LegPoints } from '../gengoro/form';
import { addCrawler, addPlate, addWhip, PIECE, ringed, ringPace, spot, type LegGrid, type LegSize } from '../kawagera/form';
import { addBall, addPatch, addTube, Mirror } from '../shell/form';
import type { Level } from '../shoal';

/** カゲロウの幼虫（シロタニガワカゲロウ）の形。写真から測った割合で、頭の先から腹の先までを 1 とする。石に張りつく平たい体で、3本の長い尾が後ろへはみ出す */

const { lerp } = MathUtils;
const ORIGIN = new Vector3();

/** 右側の、前、中、後ろの脚。平たい腿を横へ開いて張りつく */
export const LEGS: readonly LegPoints[] = [
  { hip: spot(0.1, -0.03, 0.235), knee: spot(0.29, 0.012, 0.135), ankle: spot(0.405, -0.058, 0.05), toe: spot(0.445, -0.086, -0.012) },
  { hip: spot(0.106, -0.032, 0.35), knee: spot(0.322, 0.016, 0.335), ankle: spot(0.47, -0.058, 0.272), toe: spot(0.53, -0.086, 0.226) },
  { hip: spot(0.1, -0.03, 0.452), knee: spot(0.312, 0.02, 0.572), ankle: spot(0.452, -0.056, 0.68), toe: spot(0.505, -0.086, 0.744) },
];
/** 目は、頭の上の後ろの角に載る */
export const EYE = { at: [0.1, 0.036, 0.118], radii: [0.036, 0.028, 0.042] } as const;
/** 前胸と、翅の袋をもつ中胸 */
export const CHEST = [[0.192, 0.282], [0.276, 0.5]] as const;
export const BELLY = { from: 0.485, rings: 10 } as const;
/** えらの数。腹の1節目から7節目まで */
export const GILLS = 7;

const HEAD = {
  wide: curve([[0, 0], [0.004, 0.05], [0.02, 0.098], [0.05, 0.136], [0.09, 0.16], [0.13, 0.162], [0.17, 0.15], [0.2, 0.128]], true),
  roof: curve([[0, -0.034], [0.012, -0.018], [0.04, 0.012], [0.08, 0.036], [0.14, 0.056], [0.2, 0.062]]),
  keel: curve([[0, -0.04], [0.015, -0.05], [0.08, -0.056], [0.2, -0.054]]),
};
const NOTUM = curve([[0.192, 0.128], [0.215, 0.148], [0.25, 0.155], [0.282, 0.146]]);
const MESO = curve([[0.276, 0.136], [0.33, 0.148], [0.4, 0.143], [0.46, 0.124], [0.5, 0.108]]);
const ABDOMEN = curve([[0.485, 0.106], [0.6, 0.106], [0.72, 0.098], [0.84, 0.08], [0.93, 0.06], [1, 0.038]]);
const ROOF = curve([[0.19, 0.062], [0.26, 0.076], [0.36, 0.088], [0.45, 0.082], [0.55, 0.066], [0.75, 0.052], [0.9, 0.038], [1, 0.022]]);
const KEEL = curve([[0.19, -0.052], [0.35, -0.056], [0.5, -0.05], [0.75, -0.042], [0.9, -0.03], [1, -0.018]]);
/** 前翅になる袋。左右に1枚ずつ、腹の上へ伸びる */
const PAD = curve([[0, 0], [0.08, 0.002], [0.3, 0.05], [0.52, 0.084], [0.72, 0.074], [0.88, 0.03], [1, 0]]);

const LEG: LegSize = {
  // 葉のように平たい腿
  femur: { wide: curve([[0, 0.016], [0.12, 0.03], [0.4, 0.047], [0.7, 0.043], [0.92, 0.024], [1, 0.012]]), deep: curve([[0, 0.012], [0.3, 0.0165], [0.8, 0.013], [1, 0.0085]]) },
  tibia: curve([[0, 0.0095], [0.1, 0.0128], [0.7, 0.0108], [1, 0.0075]]),
  tarsus: curve([[0, 0.0075], [0.3, 0.0088], [1, 0.0045]]),
  hair: 0.012, claws: 1,
};

interface Detail {
  readonly core: readonly [number, number];
  readonly head: readonly [number, number];
  readonly chest: readonly [number, number];
  readonly belly: readonly [number, number];
  readonly eye: readonly [number, number];
  readonly whip: readonly [number, number];
  readonly gill: readonly [number, number] | null;
  readonly leg: LegGrid;
}
const DETAILS: Readonly<Record<Level, Detail>> = {
  near: { core: [10, 8], head: [26, 12], chest: [28, 9], belly: [16, 40], eye: [14, 9], whip: [4, 20], gill: [3, 5], leg: { femur: [8, 8], shin: [6, 4], fine: true, thick: 1 } },
  mid: { core: [6, 3], head: [14, 5], chest: [14, 4], belly: [8, 12], eye: [6, 4], whip: [4, 5], gill: [1, 2], leg: { femur: [4, 3], shin: [4, 1], fine: false, thick: 1.25 } },
  far: { core: [4, 1], head: [8, 2], chest: [8, 2], belly: [6, 2], eye: [4, 2], whip: [2, 3], gill: null, leg: { femur: [4, 1], shin: [4, 1], fine: false, thick: 1.8 } },
};

/** 腹の脇に並ぶ、木の葉の形のえら。根元の下には、細い糸の房が付く */
function addGill(mold: Mold, order: number, [columns, rows]: readonly [number, number], tuft: boolean): void {
  const s = BELLY.from + (1 - BELLY.from) * ((order + 0.72) / BELLY.rings);
  const root = spot(ABDOMEN(s) * 0.9, 0.006, s);
  const long = lerp(0.088, 0.056, order / (GILLS - 1));
  const out = new Vector3(0.66, 0.2, -0.74).normalize();
  const wide = new Vector3(0, 1, 0).cross(out).normalize();
  const leaf: Curve = curve([[0, 0.1], [0.3, 0.78], [0.55, 1], [0.8, 0.72], [1, 0.02]]);
  addPatch(mold, {
    at: (u, v) => root.clone().addScaledVector(out, long * v).addScaledVector(wide, (u - 0.5) * long * 0.6 * leaf(v)).add(new Vector3(0, 0.1 * long * Math.sin(v * Math.PI), 0)),
    columns, rows, rig: (_, v) => [PIECE.gill, order, v, 1], base: root, tint: () => BLANK,
  });
  if (!tuft) return;
  for (let i = 0; i < 4; i++) {
    const ray = out.clone().add(new Vector3(0.1 * i - 0.1, -0.3 - 0.12 * (i % 2), 0.32 * i - 0.5)).normalize();
    addPatch(mold, {
      at: (u, v) => root.clone().add(new Vector3(0, -0.008, 0)).addScaledVector(ray, long * 0.62 * v).addScaledVector(wide, (u - 0.5) * 0.005 * (1 - 0.7 * v)),
      columns: 1, rows: 2, rig: (_, v) => [PIECE.gill, order, v, 1], base: root, tint: () => new Color(0, 0, 0),
    });
  }
}

export function build(mold: Mold, level: Level): void {
  const detail = DETAILS[level];
  // 粗い段では腹の先が早く細るので、芯がはみ出さないよう手前で止める
  const end = level === 'near' ? 0.92 : 0.65;
  addTube(mold, {
    path: (v) => spot(0, 0, lerp(0.15, end, v)), radius: (v) => { const s = lerp(0.15, end, v); return [0.84 * (s < 0.485 ? 0.12 : ABDOMEN(s)), 0.86 * ROOF(s), -0.86 * KEEL(s)]; },
    around: detail.core[0], steps: detail.core[1], rig: () => [PIECE.core, 0, 0, 0], base: ORIGIN, tint: () => BLANK,
  });
  addPlate(mold, { piece: PIECE.head, order: 0, from: 0, to: 0.2, ...HEAD, rim: -0.03, under: 0.92, tuck: [0, 0.08], grid: detail.head, pace: (v) => v ** 1.4 });
  [NOTUM, MESO].forEach((wide, order) => {
    const [from, to] = CHEST[order]!;
    addPlate(mold, { piece: PIECE.chest, order, from, to, wide, roof: ROOF, keel: KEEL, rim: 0, under: 0.8, sweep: order ? PAD : undefined, tuck: order ? [0.08, 0.06] : [0.05, 0.06], grid: detail.chest });
  });
  const { from, rings } = BELLY;
  addPlate(mold, {
    piece: PIECE.belly, order: 0, from, to: 1, wide: ringed(rings, from, 1, ABDOMEN, 0.13), roof: ringed(rings, from, 1, ROOF, 0.08), keel: ringed(rings, from, 1, KEEL, 0.06),
    rim: 0, under: 0.94, tuck: [0.05, 0.96], grid: detail.belly, pace: level === 'near' ? ringPace(rings) : undefined,
  });
  const thick = level === 'near' ? 1 : detail.leg.thick * 1.15;
  const lash = curve([[0, 0.0115 * thick], [0.1, 0.0098 * thick], [0.6, 0.0052 * thick], [1, 0.001]]);
  // 真ん中の尾。左右の尾と、ほぼ同じ長さ
  addWhip(mold, (v) => spot(0, 0.002 + 0.075 * v - 0.055 * v * v, 0.98 + 1.1 * v), lash, detail.whip, (v) => [PIECE.tail, 1, v, 0]);
  const [ex, ey, es] = EYE.at;
  for (const half of [mold, new Mirror(mold)]) {
    addBall(half, { centre: spot(ex, ey, es), radii: EYE.radii, around: detail.eye[0], steps: detail.eye[1], rig: () => [PIECE.eye, 0, 0, 1], base: ORIGIN, tint: () => BLANK });
    LEGS.forEach((leg, order) => addCrawler(half, leg, order, LEG, detail.leg));
    if (detail.gill) for (let i = 0; i < GILLS; i++) addGill(half, i, detail.gill, level === 'near');
    addWhip(half, (v) => spot(0.024 + 0.4 * v + 0.13 * v * v, 0.002 + 0.055 * v - 0.055 * v * v, 0.982 + 0.94 * v - 0.06 * v * v), lash, detail.whip, (v) => [PIECE.tail, 0, v, 1]);
    if (level === 'far') continue;
    // 触角は、目の前から出る短い毛
    addWhip(half, (v) => spot(0.074 + 0.075 * v, 0.018 + 0.05 * v - 0.02 * v * v, 0.066 - 0.15 * v), curve([[0, 0.0065 * thick], [0.12, 0.0058 * thick], [0.2, 0.0032 * thick], [1, 0.0008]]), [4, level === 'near' ? 5 : 1], (v) => [PIECE.horn, 0, v, 1]);
    if (level !== 'near') continue;
    // 小あごのひげが、頭の縁の下からのぞく
    const root = spot(0.075, -0.05, 0.05);
    addWhip(half, (v) => root.clone().add(new Vector3(0.05 * v, -0.006 * v, 0.028 * v - 0.04 * v * v)), curve([[0, 0.0068], [0.8, 0.0062], [1, 0.0015]]), [4, 4], (v) => [PIECE.palp, 0, v, 1]);
  }
}
