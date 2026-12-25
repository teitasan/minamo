import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import type { Mold } from '../fish/mold';
import { addLimb, addThorn, bent, JOINT, spot, type Girths, type Limb } from '../kagero/form';
import { addBall, addPatch, addTube, Mirror } from '../shell/form';
import type { Level } from '../shoal';

/** ゲンジボタルの形。写真から測った割合で、頭の先から翅の鞘の先までを 1 とする。y=0 が水面で、翅の鞘の縁のすぐ下まで水に浸かって浮く */

const { lerp, smoothstep } = MathUtils;

/** 部位の番号。rig は（部位, 脚の番号, 脚の節, 左右）。halo は、腹の先の光のにじみ */
export const PIECE = { trunk: 0, head: 1, eye: 2, shield: 3, sheath: 4, hindwing: 5, leg: 6, horn: 7, neck: 8, halo: 9 } as const;
/** 腹の節の境。最後の3つは、光る2節と、その先の節の始まり */
export const RINGS = [0.47, 0.54, 0.61, 0.68, 0.75, 0.855, 0.95] as const;

/** 前、中、後ろの脚 */
export const LEGS: readonly Limb[] = [
  { hip: spot(0.062, -0.046, 0.16), knee: spot(0.165, -0.03, 0.095), ankle: spot(0.24, -0.066, 0.045), toe: spot(0.272, -0.082, -0.012) },
  { hip: spot(0.074, -0.076, 0.285), knee: spot(0.21, -0.05, 0.262), ankle: spot(0.305, -0.086, 0.305), toe: spot(0.35, -0.1, 0.355) },
  { hip: spot(0.07, -0.083, 0.425), knee: spot(0.205, -0.056, 0.505), ankle: spot(0.282, -0.092, 0.62), toe: spot(0.308, -0.106, 0.695) },
];

const WHITE = new Color(1, 1, 1);
const ORIGIN = new Vector3();

type Grid = readonly [around: number, steps: number];
interface Detail {
  /** 胴の周りと、腹の一節あたりの段 */
  readonly trunk: Grid;
  readonly head: Grid;
  readonly eye: Grid;
  readonly shield: Grid;
  readonly sheath: Grid;
  readonly limb: Grid;
  readonly horn: Grid;
  /** 遠くで消えないように、脚と触角を太らせる倍率 */
  readonly thick: number;
  /** 光のにじみの半径と、その真ん中で塗りつぶす光の点の割合。遠くでも点の光に見えるよう、広げる */
  readonly halo: readonly [radius: number, core: number];
  /** 脚の付け根、口ひげ、爪、たたんだ後翅 */
  readonly fine: boolean;
}
const DETAILS: Readonly<Record<Level, Detail>> = {
  near: { trunk: [24, 3], head: [16, 10], eye: [14, 9], shield: [24, 8], sheath: [11, 18], limb: [8, 6], horn: [6, 33], thick: 1, halo: [0.3, 0], fine: true },
  mid: { trunk: [12, 1], head: [8, 5], eye: [8, 5], shield: [10, 4], sheath: [5, 8], limb: [4, 2], horn: [4, 6], thick: 1.25, halo: [0.4, 0.13], fine: false },
  far: { trunk: [8, 0], head: [6, 3], eye: [4, 3], shield: [6, 2], sheath: [3, 4], limb: [4, 1], horn: [2, 2], thick: 1.8, halo: [0.62, 0.17], fine: false },
};

// ---- 胴。背の側は翅の鞘に隠れる ----
const low = curve([[0.17, -0.03], [0.21, -0.062], [0.28, -0.08], [0.4, -0.088], [0.47, -0.08], [0.6, -0.076], [0.75, -0.068], [0.855, -0.055], [0.95, -0.028], [0.972, -0.008]]);
const high = curve([[0.17, 0.05], [0.28, 0.07], [0.6, 0.078], [0.8, 0.066], [0.9, 0.045], [0.95, 0.026], [0.972, 0.006]]);
const wide = curve([[0.17, 0.08], [0.21, 0.115], [0.28, 0.138], [0.4, 0.145], [0.6, 0.147], [0.75, 0.136], [0.855, 0.112], [0.92, 0.078], [0.95, 0.052], [0.972, 0.008]]);
const END = 0.972;

function addTrunk(mold: Mold, [around, rings]: Grid): void {
  const thorax = rings === 3 ? [0.17, 0.185, 0.205, 0.23, 0.26, 0.3, 0.34, 0.38, 0.42, 0.45] : rings ? [0.17, 0.21, 0.28, 0.38] : [0.17, 0.26, 0.42];
  const parts = rings === 3 ? [0.02, 0.4, 0.95] : [0.02];
  const abdomen = rings ? RINGS.flatMap((from, i) => parts.map((f) => lerp(from, RINGS[i + 1] ?? END, f))) : [0.75, 0.88];
  const stations = [...thorax, ...abdomen, END];
  const rows = stations.length - 1;
  const place = (v: number) => {
    const i = Math.min(rows - 1, Math.floor(v * rows));
    return lerp(stations[i]!, stations[i + 1]!, v * rows - i);
  };
  // 腹の節は、後ろの縁が次の節に被さって段になる
  const swell = (s: number) => {
    const i = RINGS.filter((from) => s >= from).length - 1;
    return i < 0 || rings < 3 ? 1 : 1 - 0.05 * (1 - smoothstep((s - RINGS[i]!) / ((RINGS[i + 1] ?? END) - RINGS[i]!), 0, 0.4));
  };
  addPatch(mold, {
    // u は腹の真ん中が 0 と 1、背の真ん中が 0.5
    at(u, v) {
      const s = place(v);
      const [bottom, top, turn, plump] = [low(s), high(s), u * Math.PI * 2, swell(s)];
      return spot(wide(s) * plump * bent(Math.sin(turn), 2.5), (bottom + top) / 2 - ((top - bottom) / 2) * plump * bent(Math.cos(turn), 2.5), s);
    },
    columns: around, rows, inside: (_, v) => spot(0, (low(place(v)) + high(place(v))) / 2, place(v)),
    rig: () => [PIECE.trunk, 0, 0, 0], base: ORIGIN, tint: () => WHITE,
  });
}

// ---- 頭と前胸 ----
export const EYE = { at: [0.052, 0.018, 0.062], radii: [0.037, 0.042, 0.042] } as const;
const crest = curve([[0.05, 0.05], [0.08, 0.077], [0.13, 0.1], [0.18, 0.108], [0.215, 0.1]]);
const hem = { front: curve([[0, 0.058], [0.35, 0.062], [0.65, 0.076], [0.85, 0.092], [1, 0.112]]), back: curve([[0, 0.202], [0.5, 0.2], [0.8, 0.204], [1, 0.216]]) };
const saddle = curve([[0.05, 0.082], [0.09, 0.112], [0.13, 0.13], [0.18, 0.143], [0.216, 0.153]]);

function addHead(mold: Mold, { head: [around, steps], shield: [columns, rows], trunk }: Detail): void {
  addBall(mold, { centre: spot(0, 0.016, 0.062), radii: [0.056, 0.044, 0.062], around, steps, rig: () => [PIECE.head, 0, 0, 0], base: ORIGIN, tint: () => WHITE });
  // 前胸の背の板。前の縁は丸く、横は下へ反り、後ろの角が少し尖る
  addPatch(mold, {
    at(u, v) {
      const side = 2 * u - 1, t = Math.abs(side);
      const s = lerp(hem.front(t), hem.back(t), v);
      const drop = 1 - Math.sqrt(1 - (0.985 * t) ** 2.6);
      return spot(saddle(s) * Math.sign(side) * t ** 0.92, lerp(crest(s), lerp(-0.006, -0.02, v), drop), s);
    },
    columns, rows, inside: (_, v) => spot(0, 0, lerp(0.1, 0.18, v)), rig: () => [PIECE.shield, 0, 0, 0], base: ORIGIN, tint: () => WHITE,
  });
  // 前胸の下の側
  const under = curve([[0, 0.066], [0.12, 0.093], [0.4, 0.119], [0.75, 0.134], [1, 0.13]]);
  addTube(mold, {
    path: (v) => spot(0, 0.012, lerp(0.076, 0.205, v)), radius: (v) => [under(v), crest(lerp(0.076, 0.205, v)) - 0.02, 0.036 + 0.026 * Math.sin(v * 2.4)],
    around: Math.max(6, trunk[0] - 8), steps: trunk[1] ? 5 : 1, rig: () => [PIECE.neck, 0, 0, 0], base: ORIGIN, tint: () => WHITE,
  });
}

// ---- 翅の鞘 ----
const roof = curve([[0.19, 0.092], [0.25, 0.118], [0.4, 0.132], [0.62, 0.134], [0.8, 0.12], [0.9, 0.095], [0.96, 0.068], [1, 0.042]]);
const eaves = curve([[0.19, 0.016], [0.24, -0.008], [0.34, -0.022], [0.6, -0.03], [0.82, -0.02], [0.94, 0.004], [1, 0.03]]);
const outer = curve([[0.19, 0.118], [0.215, 0.143], [0.26, 0.158], [0.42, 0.169], [0.64, 0.175], [0.78, 0.166], [0.88, 0.143], [0.94, 0.117], [0.975, 0.089], [0.993, 0.064], [1, 0.042]]);
/** 左右の合わせ目。先だけが離れる */
const inner = curve([[0.19, 0], [0.95, 0.0005], [0.98, 0.006], [0.994, 0.017], [1, 0.037]]);
/** 翅の鞘の蝶番 */
const SHOULDER = spot(0.105, 0.075, 0.215);

function addSheath(mold: Mold, [columns, rows]: Grid): void {
  addPatch(mold, {
    // u は合わせ目から縁へ。最後の1割は、縁が下へ折れ返る
    at(u, v) {
      const s = 0.19 + 0.81 * (1 - (1 - v) ** 1.7);
      const t = Math.min(1, u / 0.9), fold = Math.max(0, (u - 0.9) / 0.1);
      const x = lerp(inner(s), outer(s), Math.sin(t * Math.PI * 0.5) ** 0.92);
      return spot(x - 0.02 * fold * smoothstep(outer(s) - inner(s), 0, 0.1), lerp(eaves(s), roof(s), Math.cos(t * Math.PI * 0.5) ** 0.72) - 0.005 * fold, s);
    },
    columns, rows, rig: () => [PIECE.sheath, 0, 0, 1], base: SHOULDER, tint: () => WHITE,
  });
}

/** 鞘の下にたたんだ、くすんだ後翅 */
function addHindwing(mold: Mold): void {
  addPatch(mold, {
    at: (u, v) => {
      const s = lerp(0.23, 0.95, v);
      return spot(lerp(0.004, 0.128 * Math.sqrt(1 - 0.75 * v ** 3), u), lerp(roof(s) - 0.022, 0.066 - 0.03 * v, u * u), s);
    },
    columns: 4, rows: 6, rig: () => [PIECE.hindwing, 0, 0, 1], base: SHOULDER, tint: () => WHITE,
  });
}

// ---- 脚と触角 ----
const STOUT: Girths = {
  femur: curve([[0, 0.009], [0.1, 0.0155], [0.4, 0.0185], [0.8, 0.0145], [0.95, 0.0125], [1, 0.006]]),
  tibia: curve([[0, 0.0075], [0.1, 0.0105], [0.5, 0.0112], [0.9, 0.0128], [1, 0.008]]),
  // 四つの節がくびれ、4番目だけが横へ広がる
  tarsus: curve([[0, 0.0065], [0.2, 0.0088], [0.26, 0.0062], [0.44, 0.0086], [0.5, 0.0062], [0.72, 0.0115], [0.78, 0.0056], [0.94, 0.0062], [1, 0.002]]),
};
const HORN = spot(0.019, 0.022, 0.006);
/** 触角の節の数 */
export const BEADS = 11;

function addHorn(mold: Mold, [around, steps]: Grid, thick: number): void {
  addTube(mold, {
    path: (v) => HORN.clone().add(new Vector3(0.05 * v + 0.13 * v * v, 0.045 * v * v - 0.085 * v, 0.36 * v - 0.05 * v * v)),
    radius: (v) => {
      // 節ごとに、先が少し太い
      const bead = steps > BEADS ? 0.8 + 0.3 * ((v * BEADS) % 1) : 1;
      const r = lerp(0.0105, 0.0062, v) * bead * thick * (v > 0.99 ? 0.3 : 1);
      return [r, r];
    },
    around, steps, rig: () => [PIECE.horn, 0, 0, 1], base: HORN, tint: () => WHITE,
  });
}

function addSide(mold: Mold, detail: Detail): void {
  const { fine, thick } = detail;
  addBall(mold, { centre: spot(...EYE.at), radii: EYE.radii, around: detail.eye[0], steps: detail.eye[1], rig: () => [PIECE.eye, 0, 0, 1], base: ORIGIN, tint: () => WHITE });
  addSheath(mold, detail.sheath);
  LEGS.forEach((leg, order) => addLimb(mold, leg, STOUT, detail.limb, thick, PIECE.leg, order));
  addHorn(mold, detail.horn, thick);
  if (!fine) return;
  addHindwing(mold);
  // 口ひげ
  for (const [x, s, reach] of [[0.026, 0.022, 1], [0.012, 0.034, 0.7]] as const) {
    const root = spot(x, -0.018, s);
    const girth = curve([[0, 0.004], [0.35, 0.0055], [0.45, 0.0045], [0.72, 0.0088], [0.93, 0.0062], [1, 0.001]]);
    addTube(mold, {
      path: (v) => root.clone().add(new Vector3(0.008 * v, -0.034 * v, 0.016 * v + 0.006 * v * v).multiplyScalar(reach)), radius: (v) => [girth(v), girth(v)],
      around: 6, steps: 6, rig: () => [PIECE.head, 0, 0, 1], base: ORIGIN, tint: () => WHITE,
    });
  }
  LEGS.forEach(({ hip, ankle, toe }, order) => {
    // 太い基節が、胸の下から斜めに出る
    const root = spot(0.02, hip.y + 0.012, 0.5 - hip.z - 0.034);
    const girth = curve([[0, 0.016], [0.3, 0.0225], [0.65, 0.0195], [0.86, 0.016], [0.95, 0.0125], [1, 0.0092]]);
    addTube(mold, { path: (v) => root.clone().lerp(hip, v), radius: (v) => [girth(v), girth(v)], around: 8, steps: 7, rig: () => [PIECE.leg, order, -1, 1], base: hip, tint: () => WHITE });
    const ahead = toe.clone().sub(ankle).normalize();
    for (const edge of [1, -1]) {
      addThorn(mold, (v) => toe.clone().addScaledVector(ahead, 0.014 * v - 0.003).add(new Vector3(edge * 0.007 * v, -0.005 * v, edge * 0.004 * v)), 0.0035, [4, 1], [PIECE.leg, order, JOINT.tarsus, 1], hip);
    }
  });
}

/** 光る節の真ん中。にじみは、ここを中心に、いつもカメラの方を向く板で描く */
export const LAMP = spot(0, -0.066, 0.85);
/** にじみの板を畳んでおく倍率。広げるのは光を描くときだけ（skin.ts）。広げたままだと、図鑑の影絵に四角い板が写る */
export const FOLD = 0.01;

function addHalo(mold: Mold, [radius, core]: Detail['halo']): void {
  const tint = new Color(core, 0, 0);
  addPatch(mold, {
    at: (u, v) => LAMP.clone().add(new Vector3(2 * u - 1, 2 * v - 1, 0).multiplyScalar(radius * FOLD)),
    columns: 2, rows: 1, rig: () => [PIECE.halo, 0, 0, 0], base: LAMP, tint: () => tint,
  });
}

export function build(mold: Mold, level: Level): void {
  const detail = DETAILS[level];
  addTrunk(mold, detail.trunk);
  addHead(mold, detail);
  addHalo(mold, detail.halo);
  addSide(mold, detail);
  addSide(new Mirror(mold), detail);
}
