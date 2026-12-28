import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import type { Mold } from '../fish/mold';
import { buildTurtle, eyeOf, headAt, PIECE, type Detail, type TurtleShape } from '../kusagame/form';
import { addTube, Mirror, type Rig } from '../shell/form';
import type { Level } from '../shoal';

/** ワニガメの寸法。組み立てはクサガメ（kusagame/form.ts）と同じ。甲羅に3列の突起が並び、大きな三角の頭に鉤のくちばしが付く */

const { clamp, lerp, smoothstep } = MathUtils;
const at3 = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** 突起の頂。前の縁からの割合と、高さ。鱗板の後ろの端に立つ */
export const PEAKS = {
  spine: [[0.17, 0.03], [0.365, 0.042], [0.56, 0.046], [0.745, 0.042], [0.9, 0.026]],
  rib: [[0.27, 0.036], [0.465, 0.046], [0.655, 0.044], [0.83, 0.032]],
  /** 脇の列の、真ん中から縁への割合 */
  aside: 0.5,
} as const;

/** 前はなだらかに上がり、頂の後ろで急に落ちる */
const fin = (f: number, peak: number) => { const gap = f - peak; return Math.max(0, 1 - Math.abs(gap) / (gap < 0 ? 0.17 : 0.05)) ** 1.35; };
function knobs(f: number, across: number): number {
  const row = (list: readonly (readonly [number, number])[], gap: number, wide: number) => {
    const side = Math.max(0, 1 - Math.abs(gap) / wide);
    // 突起の間も、低い筋でつながる
    const keel = 0.012 * side ** 2.2 * smoothstep(f, 0.03, 0.16) * (1 - smoothstep(f, 0.88, 0.98));
    return keel + Math.max(...list.map(([at, high]) => high * fin(f, at))) * side ** 1.5;
  };
  return Math.max(row(PEAKS.spine, across, 0.27), row(PEAKS.rib, across - PEAKS.aside, across < PEAKS.aside ? 0.27 : 0.4));
}

export const WANIGAME_SHAPE: TurtleShape = {
  shell: {
    front: 0.15, square: 0.6,
    half: curve([[0, 0.2], [0.2, 0.226], [0.45, 0.252], [0.7, 0.272], [0.88, 0.272], [1, 0.25]]),
    ridge: curve([[0, 0.07], [0.06, 0.098], [0.2, 0.134], [0.42, 0.152], [0.6, 0.148], [0.76, 0.122], [0.9, 0.076], [1, 0.016]]),
    rim: curve([[0, 0.07], [0.05, 0.046], [0.13, 0.012], [0.3, -0.012], [0.6, -0.018], [0.82, -0.004], [1, 0.016]]),
    arch: curve([[0, 1], [0.25, 0.97], [0.5, 0.87], [0.7, 0.66], [0.85, 0.38], [0.94, 0.15], [1, 0]]),
    keel: [0, 0, 0.5], knobs, notch: 0.024, thick: 0.013, skirt: [0.06, 0.08],
  },
  belly: {
    // 腹甲は小さな十字形で、脚と体の皮が大きく見える
    front: 0.125, back: -0.37, square: 0.5,
    half: curve([[0, 0.075], [0.2, 0.088], [0.36, 0.13], [0.48, 0.138], [0.6, 0.11], [0.76, 0.066], [1, 0.03]]),
    level: curve([[0, -0.084], [0.2, -0.1], [0.5, -0.106], [0.8, -0.1], [1, -0.08]]),
    bridge: [0.36, 0.6], notch: 0, thick: 0.011,
  },
  head: {
    axis: curve([[0, 0.026], [0.05, 0.02], [0.15, 0.002], [0.27, -0.008], [0.4, -0.024], [0.62, -0.034]]),
    top: curve([[0, 0], [0.004, 0.011], [0.012, 0.02], [0.03, 0.0225], [0.055, 0.029], [0.085, 0.043], [0.12, 0.054], [0.18, 0.068], [0.23, 0.075], [0.27, 0.072], [0.305, 0.058], [0.36, 0.055], [0.62, 0.06]], true),
    low: curve([[0, 0], [0.004, 0.024], [0.009, 0.052], [0.015, 0.07], [0.023, 0.06], [0.031, 0.052], [0.05, 0.059], [0.08, 0.072], [0.12, 0.082], [0.19, 0.094], [0.25, 0.088], [0.3, 0.074], [0.36, 0.064], [0.62, 0.07]], true),
    wide: curve([[0, 0], [0.004, 0.014], [0.015, 0.021], [0.035, 0.028], [0.06, 0.042], [0.1, 0.066], [0.15, 0.093], [0.2, 0.112], [0.24, 0.114], [0.28, 0.1], [0.32, 0.077], [0.37, 0.07], [0.46, 0.066], [0.62, 0.08]], true),
    // 上のくちばしの先が下あごの前へ垂れ、そのすぐ後ろで口の線が切れ上がる
    lips: curve([[0, -0.066], [0.015, -0.0695], [0.024, -0.048], [0.036, -0.0345], [0.06, -0.034], [0.085, -0.0365], [0.13, -0.043], [0.185, -0.05], [0.3, -0.054]]),
    round: 0.72, mouth: [0.015, 0.18], nape: 0.29, root: 0.62,
  },
  eye: { s: 0.07, y: 0.031, radius: 0.0112, aim: [0.5, 0.28] },
  fore: {
    points: [at3(0.12, -0.04, 0.03), at3(0.226, -0.046, 0.095), at3(0.262, -0.092, 0.165), at3(0.292, -0.1125, 0.232)],
    up: at3(0.3, 1, 0.35).normalize(),
    // 付け根は丸くすぼめる。太いままだと、後ろへ掻いたときに筒の端が体の外へ出る
    wide: curve([[0, 0.012], [0.22, 0.045], [0.5, 0.061], [1, 0.052], [1.6, 0.044], [2, 0.041], [2.5, 0.047], [3, 0.048]]),
    thick: curve([[0, 0.01], [0.22, 0.038], [0.5, 0.052], [1, 0.045], [1.6, 0.034], [2, 0.026], [2.5, 0.017], [3, 0.01]]),
    toe: 0.026, claws: [-0.8, -0.4, 0, 0.4, 0.8], claw: 0.042,
  },
  hind: {
    points: [at3(0.12, -0.042, -0.3), at3(0.22, -0.05, -0.335), at3(0.252, -0.094, -0.4), at3(0.286, -0.1125, -0.462)],
    up: at3(0.25, 1, -0.35).normalize(),
    wide: curve([[0, 0.012], [0.22, 0.048], [0.5, 0.067], [1, 0.057], [1.6, 0.046], [2, 0.043], [2.5, 0.05], [3, 0.051]]),
    thick: curve([[0, 0.01], [0.22, 0.04], [0.5, 0.056], [1, 0.047], [1.6, 0.035], [2, 0.026], [2.5, 0.017], [3, 0.01]]),
    toe: 0.026, claws: [0.8, 0.4, 0, -0.4], claw: 0.036,
  },
  tail: { from: at3(0, -0.04, -0.38), to: at3(0, -0.112, -0.92), radius: 0.05 },
};

const FINER: Readonly<Record<Level, Partial<Detail>>> = {
  near: { shell: [54, 18], hand: [40, 6], limb: [18, 9], tail: [12, 14], head: [24, 24] },
  mid: { shell: [24, 8], hand: [20, 2], tail: [6, 5] },
  // 待つ間は口を開けるので、遠くでも口の奥を閉じておく
  far: { shell: [12, 4], mouth: 2 },
};
const BLANK = new Color(1, 1, 1);

/** 皮から生える、先の尖ったいぼ */
function addThorn(mold: Mold, root: Vector3, tip: Vector3, wide: number, rig: Rig, steps = 2): void {
  const ahead = tip.clone().sub(root);
  // 芯と平行にならない向きを、横への向きから作る。左右の対称を崩さない
  const up = Math.abs(ahead.y) > ahead.length() * 0.7 ? at3(0, 0, 1) : at3(0, 1, 0);
  addTube(mold, {
    path: (v) => root.clone().addScaledVector(ahead, v), up, around: 4, steps, radius: (v) => { const r = wide * (1 - v) ** 0.8 + 0.0004; return [r, r]; },
    rig: () => rig, base: root, tint: () => BLANK,
  });
}

/** 目を星形に囲むいぼ、あごと首の肉ひげ、頭の横の棘 */
function addThorns(half: Mold): void {
  const { centre, aim } = eyeOf(WANIGAME_SHAPE);
  const across = new Vector3().crossVectors(at3(0, 1, 0), aim).normalize();
  const rise = new Vector3().crossVectors(aim, across);
  const { radius } = WANIGAME_SHAPE.eye;
  for (let i = 0; i < 9; i++) {
    const turn = ((i + 0.3) / 9) * 2 * Math.PI;
    const out = across.clone().multiplyScalar(Math.cos(turn)).addScaledVector(rise, Math.sin(turn));
    const root = centre.clone().addScaledVector(out, radius * 1.2).addScaledVector(aim, radius * 0.5);
    addThorn(half, root, root.clone().addScaledVector(out, radius * [0.5, 0.24, 0.62, 0.34, 0.2, 0.55, 0.3, 0.45, 0.26][i]!).addScaledVector(aim, radius * 0.25), radius * 0.26, [PIECE.lid, 0, 0.4, 1], 1);
  }
  const grow = (s: number, turn: number, long: number, wide: number, piece: number, share: number, back = 0.3) => {
    const skin = headAt(WANIGAME_SHAPE, s, turn);
    const core = at3(0, WANIGAME_SHAPE.head.axis(s), 0.5 - s);
    const out = skin.clone().sub(core).normalize().add(at3(0, -0.25, -back)).normalize();
    addThorn(half, skin.addScaledVector(out, piece === PIECE.jaw ? -0.0015 : -0.006), skin.clone().addScaledVector(out, long), wide, [piece, share, 0, 1]);
  };
  // 下あごの肉ひげ
  for (const [s, turn, long] of [[0.05, 2.7, 0.012], [0.072, 2.35, 0.018], [0.108, 2.75, 0.011], [0.118, 2.25, 0.02], [0.155, 2.55, 0.014]] as const) grow(s, turn, long, 0.0036, PIECE.jaw, 1);
  // 頬から首の横へ並ぶ棘
  for (const [s, turn, long] of [[0.222, 1.95, 0.014], [0.246, 1.5, 0.011], [0.258, 2.3, 0.019], [0.3, 1.75, 0.02], [0.292, 1.1, 0.011], [0.318, 2.4, 0.014], [0.338, 2.05, 0.019], [0.35, 1.45, 0.012]] as const) grow(s, turn, long, 0.0055, PIECE.neck, 0);
}

/** 尾の背に並ぶ、のこぎりのような鱗 */
function addCrest(mold: Mold): void {
  const { from, to, radius } = WANIGAME_SHAPE.tail;
  const bow = from.clone().lerp(to, 0.5).add(at3(0, 0.012, 0));
  for (let i = 0; i < 9; i++) {
    const v = 0.24 + i * 0.075;
    const root = from.clone().lerp(bow, v).lerp(bow.clone().lerp(to, v), v);
    const high = radius * (1 - v) ** 0.75;
    root.y += high * 0.7;
    addThorn(mold, root, root.clone().add(at3(0, high * 0.34 + 0.011, -0.012)), 0.012 * lerp(1, 0.5, v), [PIECE.tail, 0, v, 0], 1);
  }
}

/** 舌の先で二股に分かれ、ミミズのように動く疑似餌 */
function addLure(half: Mold, steps: number): void {
  const { axis, lips } = WANIGAME_SHAPE.head;
  const s = 0.098;
  const root = at3(0.002, axis(s) + lips(s) - 0.002, 0.5 - s);
  addTube(half, {
    path: (v) => root.clone().add(at3(0.013 * Math.sin(v * 1.7), 0.007 * v, 0.036 * v)), up: at3(0, 1, 0),
    around: 6, steps, radius: (v) => { const r = 0.0046 * Math.sqrt(clamp(1.02 - v * v, 0, 1)); return [r, r]; },
    rig: (_, v) => [PIECE.lure, 1, v, 1], base: root, tint: () => BLANK,
  });
}

export function buildWanigame(mold: Mold, level: Level): void {
  buildTurtle(mold, level, WANIGAME_SHAPE, FINER[level]);
  if (level === 'far') return;
  addCrest(mold);
  for (const half of [mold, new Mirror(mold)]) {
    addLure(half, level === 'near' ? 6 : 2);
    if (level === 'near') addThorns(half);
  }
}
