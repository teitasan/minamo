import { Color, MathUtils, Vector3 } from 'three';
import { curve, type Curve } from '../fish/curve';
import type { Mold } from '../fish/mold';
import type { Level } from '../shoal';
import { addBall, addPatch, addTube, type Rig } from '../shell/form';

/** トンボの成虫の形。アキアカネの寸法はこの下に、オニヤンマの寸法は oniyanma/form.ts に書く。頭の先から腹の先までを 1 とし、水面に翅を広げて張り付いた姿 */

const { lerp, smoothstep } = MathUtils;

/** 部位の番号。rig は（部位, 脚か翅の番号, 脚の節か先へ向かう割合, 左右） */
export const PIECE = { trunk: 0, face: 1, eye: 2, nape: 3, horn: 4, leg: 5, spine: 6, wing: 7, tail: 8 } as const;
/** 脚の節 */
export const JOINT = { coxa: 0, femur: 1, tibia: 2, tarsus: 3 } as const;

export const spot = (x: number, y: number, s: number) => new Vector3(x, y, 0.5 - s);
const flip = (p: Vector3, side: number) => new Vector3(p.x * side, p.y, p.z);

interface Limb { readonly hip: Vector3; readonly knee: Vector3; readonly ankle: Vector3; readonly toe: Vector3 }
interface Wing {
  /** 前の縁の付け根 */
  readonly hinge: Vector3;
  readonly length: number;
  /** 翅の先を前へ振る角度 */
  readonly sweep: number;
  /** 付け根から先へ向かう割合ごとの、前の縁と後ろの縁の位置。後ろへ向かって測る */
  readonly front: Curve;
  readonly back: Curve;
}
export interface Dragonfly {
  /** 胸と腹の、横の半径、上の縁、下の縁、いちばん幅の広い高さ、断面の角ばり */
  readonly girth: Curve;
  readonly top: Curve;
  readonly bottom: Curve;
  readonly waist: Curve;
  readonly square: Curve;
  /** 胸は、上ほど後ろへずれて傾く */
  readonly lean: Curve;
  /** 胸の輪切りの位置と、腹の10の節の境目 */
  readonly thorax: readonly number[];
  readonly seams: readonly number[];
  /** 顔。高さごとの、頭の先からの距離、後ろの縁、横の半径 */
  readonly face: { readonly crown: number; readonly chin: number; readonly core: number; readonly front: Curve; readonly nape: Curve; readonly cheek: Curve };
  /** 複眼。lean は、上の端が内側へ倒れる角度。中心を離すほど、左右の接する所が短くなる */
  readonly eye: { readonly at: Vector3; readonly radii: readonly [number, number, number]; readonly lean: number };
  /** 頭の後ろの面 */
  readonly nape: { readonly at: Vector3; readonly radii: readonly [number, number, number] };
  readonly horn: Vector3;
  readonly wings: readonly [fore: Wing, hind: Wing];
  readonly legs: readonly [Limb, Limb, Limb];
  /** 脚の太さの倍率 */
  readonly stout: number;
  /** 腹の先の突起の、長さと太さ */
  readonly tail: readonly [long: number, thick: number];
}

/** 翅が水面に張り付く高さ。水面より上に出ると、下からは水の色に隠れて見えないので、わずかに沈める */
const FILM = -0.006;

const WHITE = new Color(1, 1, 1);
const CLAW = new Color(0x1a1310);
const ORIGIN = new Vector3();

interface Detail {
  /** 胴の周りと、腹の一節あたりの段 */
  readonly trunk: readonly [around: number, rings: number];
  readonly face: readonly [around: number, steps: number];
  readonly eye: readonly [around: number, steps: number];
  readonly wing: readonly [columns: number, rows: number];
  readonly limb: readonly [around: number, steps: number];
  /** 脚の太さの倍率。遠くで消えないように太らせる */
  readonly thick: number;
  /** 足先、棘、触角などの細かなもの */
  readonly fine: boolean;
}
const DETAILS: Readonly<Record<Level, Detail>> = {
  near: { trunk: [22, 3], face: [22, 16], eye: [18, 12], wing: [5, 28], limb: [8, 5], thick: 1, fine: true },
  mid: { trunk: [12, 1], face: [10, 6], eye: [10, 6], wing: [3, 14], limb: [4, 2], thick: 1.25, fine: false },
  far: { trunk: [8, 0], face: [6, 3], eye: [6, 3], wing: [2, 8], limb: [4, 1], thick: 1.7, fine: false },
};

const bent = (x: number, n: number) => Math.sign(x) * Math.abs(x) ** (2 / n);

// ---- 胸と腹 ----
/** 腹の節は、後ろの縁が次の節に被さって段になる */
const PARTS = [0.02, 0.35, 0.96];
const swell = (part: number) => 1 - 0.045 * (1 - smoothstep(part, 0, 0.35)) + 0.015 * smoothstep(part, 0.7, 0.96);

function addTrunk(mold: Mold, shape: Dragonfly, [around, rings]: Detail['trunk']): void {
  const { girth, top, bottom, waist, square, lean, thorax, seams } = shape;
  const spread = (i: number, part: number) => ({ s: lerp(seams[i]!, seams[i + 1]!, part), plump: rings === 3 ? swell(part) : 1 });
  const abdomen = rings === 3 ? Array.from({ length: seams.length - 1 }, (_, i) => PARTS.map((part) => spread(i, part))).flat()
    : rings ? Array.from({ length: seams.length - 1 }, (_, i) => spread(i, 0.5)) : [1, 3, 5, 7].map((i) => spread(i, 0.5));
  const chest = thorax.filter((_, i) => rings === 3 || i % (rings ? 3 : 5) === 0);
  const stations = [...chest.map((s) => ({ s, plump: 1 })), ...abdomen, { s: seams.at(-1)!, plump: 0.9 }];
  const rows = stations.length - 1;
  const place = (v: number) => {
    const i = Math.min(rows - 1, Math.floor(v * rows));
    const [a, b, t] = [stations[i]!, stations[i + 1]!, v * rows - i];
    return { s: lerp(a.s, b.s, t), plump: lerp(a.plump, b.plump, t) };
  };
  addPatch(mold, {
    at(u, v) {
      const { s, plump } = place(v);
      const [turn, n, wide] = [u * Math.PI * 2, square(s), waist(s)];
      const down = Math.cos(turn);
      const y = wide + (down > 0 ? bottom(s) - wide : wide - top(s)) * plump * bent(down, n);
      return spot(girth(s) * plump * bent(Math.sin(turn), n), y, s + lean(s) * (y - wide));
    },
    columns: around, rows, inside: (_, v) => spot(0, waist(place(v).s), place(v).s),
    rig: () => [PIECE.trunk, 0, 0, 0], base: ORIGIN, tint: () => WHITE,
  });
}

/** 腹の先の突起。上に二本、下に一枚 */
function addTail(mold: Mold, { seams, waist, tail: [long, thick] }: Dragonfly): void {
  const from = seams.at(-1)! - 0.006;
  const y = waist(from);
  const taper = (v: number) => thick * (1 - 0.35 * v) * Math.sqrt(1 - v ** 6);
  for (const side of [1, -1]) {
    addTube(mold, { path: (v) => spot(side * thick * (0.85 + 0.5 * v), y + thick * (0.7 - 0.5 * v), from + (long + 0.006) * v), radius: (v) => [taper(v), taper(v) * 0.8], around: 6, steps: 4, rig: () => [PIECE.tail, 0, 0, side], base: ORIGIN, tint: () => WHITE });
  }
  addTube(mold, { path: (v) => spot(0, y - thick * 0.9, from + long * 0.72 * v), radius: (v) => [taper(v) * 1.2, taper(v) * 0.6], around: 6, steps: 3, rig: () => [PIECE.tail, 1, 0, 0], base: ORIGIN, tint: () => WHITE });
}

// ---- 頭 ----
function addHead(mold: Mold, { face, eye, nape, horn }: Dragonfly, { face: [around, steps], eye: [ring, stack], fine }: Detail): void {
  const { crown, chin, core } = face;
  const level = (v: number) => (crown + chin) / 2 + ((crown - chin) / 2) * Math.cos(v * Math.PI);
  addPatch(mold, {
    at(u, v) {
      const y = level(v);
      const ahead = -Math.cos(u * Math.PI * 2);
      const reach = ahead > 0 ? core - face.front(y) : face.nape(y) - core;
      return spot(face.cheek(y) * bent(Math.sin(u * Math.PI * 2), 2.4), y, core - reach * bent(ahead, 2.4));
    },
    columns: around, rows: steps, inside: (_, v) => spot(0, lerp(level(v), (crown + chin) / 2, 0.4), core),
    rig: () => [PIECE.face, 0, 0, 0], base: ORIGIN, tint: () => WHITE,
  });
  const [cos, sin] = [Math.cos(eye.lean), Math.sin(eye.lean)];
  const [a, b, c] = eye.radii;
  for (const side of [1, -1]) {
    addPatch(mold, {
      at(u, v) {
        const [turn, tip] = [u * Math.PI * 2, v * Math.PI];
        const [x, y] = [Math.cos(turn) * Math.sin(tip) * a, Math.sin(turn) * Math.sin(tip) * b];
        return new Vector3(side * (eye.at.x + x * cos - y * sin), eye.at.y + x * sin + y * cos, eye.at.z + Math.cos(tip) * c);
      },
      columns: ring, rows: stack, inside: () => flip(eye.at, side),
      rig: () => [PIECE.eye, 0, 0, side], base: ORIGIN, tint: () => WHITE,
    });
  }
  addBall(mold, { centre: nape.at, radii: nape.radii, around: ring, steps: fine ? 8 : 3, rig: () => [PIECE.nape, 0, 0, 0], base: ORIGIN, tint: () => WHITE });
  if (!fine) return;
  for (const side of [1, -1]) {
    // 触角は、短い毛のように細い
    const root = flip(horn, side);
    addTube(mold, { path: (v) => root.clone().add(new Vector3(side * 0.022 * v, 0.012 * v - 0.014 * v * v, 0.04 * v)), radius: (v) => { const r = v < 0.25 ? 0.0026 : 0.0013 * (1.2 - v); return [r, r]; }, around: 4, steps: 5, rig: () => [PIECE.horn, 0, 0, side], base: root, tint: () => WHITE });
  }
}

// ---- 翅 ----
function addWing(mold: Mold, { hinge, length, sweep, front, back }: Wing, [columns, rows]: Detail['wing'], order: 0 | 1, side: number): void {
  const [cos, sin] = [Math.cos(sweep), Math.sin(sweep)];
  // 付け根の角と丸い先を出すため、両端ほど細かく刻む
  const out = (v: number) => lerp(v, 0.5 - 0.5 * Math.cos(v * Math.PI), 0.8);
  const middle = (front(1) + back(1)) / 2;
  const local = (u: number, v: number) => {
    const t = out(v);
    // 先は、円を描いて閉じる
    const open = Math.sqrt(1 - Math.max(0, (t - 0.9) / 0.1) ** 2);
    const [lead, trail] = [lerp(middle, front(t), open), lerp(middle, back(t), open)];
    return { t, along: length * t, behind: lerp(lead, trail, u), lead, trail };
  };
  const base = flip(hinge, side);
  addPatch(mold, {
    at(u, v) {
      const { t, along, behind } = local(u, v);
      // 付け根では背の高さにあり、すぐ水面へ下りる。後ろの翅は、前の翅の下に重なる
      const y = lerp(hinge.y, FILM - 0.004 * order, smoothstep(t, 0, 0.1));
      return new Vector3(side * (hinge.x + along * cos + behind * sin), y, hinge.z + along * sin - behind * cos);
    },
    columns, rows,
    rig: (_, v) => [PIECE.wing, order, out(v), side], base,
    // 翅脈を描くための、付け根からの距離、前の縁からの距離、その所の幅
    tint: (u, v) => { const { along, behind, lead, trail } = local(u, v); return new Color(along, behind - lead, trail - lead); },
  });
}

// ---- 脚 ----
const hipbone = curve([[0, 0.0175], [0.35, 0.0158], [0.62, 0.0118], [0.8, 0.0082], [0.9, 0.0088], [1, 0.0066]]);
const slim: { readonly femur: Curve; readonly tibia: Curve; readonly tarsus: Curve } = {
  femur: curve([[0, 0.0066], [0.05, 0.0084], [0.16, 0.0094], [0.5, 0.008], [0.88, 0.0062], [0.95, 0.007], [1, 0.0045]]),
  tibia: curve([[0, 0.0048], [0.08, 0.0056], [0.3, 0.0046], [0.9, 0.0042], [1, 0.003]]),
  tarsus: curve([[0, 0.0032], [0.25, 0.0038], [0.31, 0.0026], [0.55, 0.0034], [0.61, 0.0024], [0.93, 0.0032], [1, 0.001]]),
};

function addSpine(mold: Mold, from: Vector3, towards: Vector3, size: number, thick: number, rig: Rig, base: Vector3): void {
  const up = Math.abs(towards.y) > 0.9 ? new Vector3(0, 0, 1) : new Vector3(0, 1, 0);
  addTube(mold, { path: (v) => from.clone().addScaledVector(towards, size * v), radius: (v) => [thick * (1 - v), thick * (1 - v)], up, around: 3, steps: 1, rig: () => rig, base, tint: () => CLAW });
}

function addLeg(mold: Mold, { legs, stout, bottom }: Dragonfly, { limb: [around, steps], thick, fine }: Detail, leg: 0 | 1 | 2, side: number): void {
  const [hip, knee, ankle, toe] = (['hip', 'knee', 'ankle', 'toe'] as const).map((name) => flip(legs[leg][name], side)) as [Vector3, Vector3, Vector3, Vector3];
  const rig = (joint: number, piece: number = PIECE.leg): Rig => [piece, leg, joint, side];
  const shared = { base: hip, tint: () => WHITE };
  const rod = (from: Vector3, to: Vector3, sag = 0) => (v: number) => from.clone().lerp(to, v).add(new Vector3(0, sag * Math.sin(v * Math.PI), 0));
  const round = (size: Curve) => (v: number) => { const r = size(v) * stout * thick; return [r, r] as const; };
  if (fine) {
    // 胸の下に寄り集まった基節
    const root = new Vector3(hip.x * 0.36, bottom(0.5 - hip.z) + 0.018, hip.z - 0.02);
    addTube(mold, { path: rod(root, hip), radius: round(hipbone), up: new Vector3(0, 0, 1), around: 12, steps: 7, rig: () => rig(JOINT.coxa), ...shared });
  }
  addTube(mold, { path: rod(hip, knee, 0.004), radius: round(slim.femur), around, steps, rig: () => rig(JOINT.femur), ...shared });
  addTube(mold, { path: rod(knee, ankle), radius: round(slim.tibia), around: fine ? 6 : around, steps: fine ? 4 : 1, rig: () => rig(JOINT.tibia), ...shared });
  if (!fine) return;
  addTube(mold, { path: rod(ankle, toe, -0.002), radius: round(slim.tarsus), around: 6, steps: 7, rig: () => rig(JOINT.tarsus), ...shared });

  // 獲物を抱えるための長い棘が、腿とすねの下に二列に並ぶ
  for (const [from, to, joint, count, long] of [[hip, knee, JOINT.femur, 5, 0.012], [knee, ankle, JOINT.tibia, 7, 0.019]] as const) {
    const axis = to.clone().sub(from).normalize();
    const out = new Vector3(0, 1, 0).cross(axis).normalize();
    const down = out.clone().cross(axis).normalize();
    if (down.y > 0) down.negate();
    for (const edge of [1, -1]) {
      for (let i = 0; i < count; i++) {
        const v = lerp(0.22, 0.95, (i + (edge > 0 ? 0 : 0.4)) / count);
        const towards = down.clone().addScaledVector(out, edge * 0.8).addScaledVector(axis, 0.75).normalize();
        addSpine(mold, from.clone().lerp(to, v).addScaledVector(down, 0.003), towards, long * (1 - 0.35 * v), 0.0014 * stout, rig(joint, PIECE.spine), hip);
      }
    }
  }
  const foot = toe.clone().sub(ankle).normalize();
  const across = new Vector3(0, 1, 0).cross(foot).normalize();
  for (const edge of [1, -1]) {
    addSpine(mold, toe.clone().addScaledVector(foot, -0.003), foot.clone().addScaledVector(across, edge * 0.7).add(new Vector3(0, -0.4, 0)).normalize(), 0.009, 0.0016, rig(JOINT.tarsus, PIECE.spine), hip);
  }
}

export const buildDragonfly = (shape: Dragonfly) => (mold: Mold, level: Level): void => {
  const detail = DETAILS[level];
  addTrunk(mold, shape, detail.trunk);
  addHead(mold, shape, detail);
  if (detail.fine) addTail(mold, shape);
  for (const side of [1, -1]) {
    for (const order of [0, 1] as const) addWing(mold, shape.wings[order], detail.wing, order, side);
    for (const leg of [0, 1, 2] as const) addLeg(mold, shape, detail, leg, side);
  }
};

/** アキアカネ。体長 40mm に対して後ろの翅は約 30mm と長く、腹は胸の半分ほどの太さ */
export const SHAPE: Dragonfly = {
  girth: curve([[0.095, 0.018], [0.112, 0.028], [0.13, 0.036], [0.15, 0.052], [0.19, 0.064], [0.25, 0.066], [0.31, 0.057], [0.35, 0.044], [0.375, 0.039], [0.42, 0.035], [0.5, 0.031], [0.62, 0.031], [0.74, 0.034], [0.83, 0.035], [0.9, 0.031], [0.945, 0.023], [0.965, 0.015]]),
  top: curve([[0.095, -0.012], [0.112, 0], [0.13, 0.006], [0.16, 0.032], [0.2, 0.046], [0.27, 0.046], [0.32, 0.036], [0.36, 0.022], [0.42, 0.014], [0.55, 0.008], [0.75, 0.006], [0.88, 0.002], [0.965, -0.012]]),
  bottom: curve([[0.095, -0.05], [0.115, -0.075], [0.135, -0.094], [0.17, -0.114], [0.22, -0.118], [0.28, -0.105], [0.33, -0.08], [0.36, -0.066], [0.42, -0.056], [0.55, -0.05], [0.75, -0.05], [0.88, -0.046], [0.965, -0.034]]),
  waist: curve([[0.095, -0.03], [0.13, -0.044], [0.2, -0.03], [0.3, -0.03], [0.38, -0.028], [0.5, -0.028], [0.75, -0.029], [0.965, -0.024]]),
  square: curve([[0.095, 2], [0.16, 2.3], [0.22, 2.7], [0.3, 2.5], [0.38, 2.1], [0.6, 1.95], [0.965, 2]]),
  lean: curve([[0.13, 0], [0.18, 0.36], [0.29, 0.36], [0.35, 0.1], [0.39, 0]]),
  thorax: [0.095, 0.105, 0.115, 0.13, 0.145, 0.16, 0.18, 0.2, 0.225, 0.25, 0.275, 0.3, 0.325, 0.345],
  seams: [0.358, 0.378, 0.428, 0.514, 0.6, 0.686, 0.77, 0.848, 0.902, 0.94, 0.965],
  face: {
    crown: 0.018, chin: -0.1, core: 0.052,
    front: curve([[-0.1, 0.05], [-0.092, 0.028], [-0.078, 0.013], [-0.062, 0.008], [-0.053, 0.0105], [-0.045, 0.002], [-0.028, 0], [-0.012, 0.004], [0, 0.014], [0.01, 0.026], [0.018, 0.045]]),
    nape: curve([[-0.1, 0.055], [-0.085, 0.08], [-0.04, 0.088], [0, 0.075], [0.018, 0.05]]),
    cheek: curve([[-0.1, 0], [-0.093, 0.026], [-0.078, 0.037], [-0.055, 0.042], [-0.03, 0.037], [-0.01, 0.025], [0.008, 0.014], [0.018, 0]]),
  },
  // 左右の複眼が、頭の上で線になって接する
  eye: { at: spot(0.0365, -0.022, 0.056), radii: [0.038, 0.056, 0.046], lean: 0.35 },
  nape: { at: spot(0, -0.026, 0.084), radii: [0.058, 0.045, 0.02] },
  horn: spot(0.013, -0.002, 0.014),
  wings: [
    {
      hinge: spot(0.046, 0.016, 0.212), length: 0.735, sweep: 0.2,
      front: curve([[0, 0], [0.25, 0.002], [0.5, 0], [0.75, 0.001], [0.88, 0.007], [0.95, 0.015], [1, 0.024]]),
      back: curve([[0, 0.028], [0.06, 0.05], [0.18, 0.1], [0.34, 0.138], [0.55, 0.155], [0.74, 0.152], [0.87, 0.137], [0.95, 0.12], [1, 0.104]]),
    },
    {
      hinge: spot(0.044, 0.014, 0.272), length: 0.71, sweep: -0.01,
      front: curve([[0, 0], [0.25, 0.004], [0.42, 0], [0.7, 0.001], [0.86, 0.007], [0.94, 0.016], [1, 0.027]]),
      back: curve([[0, 0.07], [0.03, 0.108], [0.09, 0.158], [0.2, 0.198], [0.36, 0.206], [0.58, 0.192], [0.78, 0.166], [0.9, 0.138], [0.965, 0.12], [1, 0.108]]),
    },
  ],
  // どの脚も、水の中に収める
  legs: [
    { hip: spot(0.028, -0.104, 0.124), knee: spot(0.088, -0.078, 0.062), ankle: spot(0.1, -0.112, -0.028), toe: spot(0.112, -0.12, -0.068) },
    { hip: spot(0.038, -0.121, 0.162), knee: spot(0.155, -0.074, 0.134), ankle: spot(0.226, -0.122, 0.054), toe: spot(0.25, -0.13, 0.004) },
    { hip: spot(0.041, -0.124, 0.212), knee: spot(0.165, -0.07, 0.302), ankle: spot(0.236, -0.124, 0.43), toe: spot(0.262, -0.132, 0.486) },
  ],
  stout: 1,
  tail: [0.035, 0.0062],
};
