import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import type { Mold } from '../fish/mold';
import { addBall, addPatch, addTube, joints, Mirror } from '../shell/form';
import type { Level } from '../shoal';

/** オタマジャクシの形。口の先から尾の先までが 1 で、胴は 0.38 まで。脚は生えそろった長さで作り、描くときに縮める */

const { clamp, lerp, smoothstep } = MathUtils;

/** 部位の番号。aRig の x に入れる。残りは、皮では（体に沿った位置, 0, のどの動き）、ひれでは（体に沿った位置, 縁へ向かう割合, 上下）、脚では（付け根からの節の位置, 指の開き, 左右） */
export const PART = { skin: 0, eye: 1, fin: 2, lips: 3, hind: 4, fore: 5, web: 6 } as const;

/** 芯の線の高さと、そこから横、背、腹まで。どれも口の先からの距離 s で決まる */
const middle = curve([[0, -0.018], [0.05, -0.01], [0.12, -0.002], [0.25, 0], [0.36, 0.006], [0.5, 0.004], [1, 0]]);
const aside = curve([[0, 0], [0.012, 0.037], [0.04, 0.066], [0.09, 0.094], [0.15, 0.11], [0.215, 0.117], [0.27, 0.113], [0.315, 0.094], [0.35, 0.062], [0.38, 0.041], [0.41, 0.034], [0.5, 0.028], [0.65, 0.0195], [0.8, 0.0115], [0.92, 0.0055], [1, 0.0008]], true);
const above = curve([[0, 0], [0.012, 0.031], [0.04, 0.054], [0.09, 0.075], [0.15, 0.087], [0.215, 0.093], [0.27, 0.088], [0.32, 0.073], [0.36, 0.055], [0.4, 0.047], [0.5, 0.04], [0.65, 0.03], [0.8, 0.0185], [0.92, 0.0085], [1, 0.0008]], true);
const below = curve([[0, 0], [0.012, 0.027], [0.04, 0.052], [0.09, 0.079], [0.15, 0.1], [0.215, 0.115], [0.27, 0.118], [0.315, 0.104], [0.347, 0.074], [0.375, 0.052], [0.41, 0.044], [0.5, 0.038], [0.65, 0.0285], [0.8, 0.0175], [0.92, 0.008], [1, 0.0008]], true);

const along = (s: number, y: number, x = 0) => new Vector3(x, y, 0.5 - s);
const core = (s: number) => along(s, middle(s));
/** 目の中心 */
export const EYE = along(0.108, 0.047, 0.067);
const EYE_RADIUS = 0.022;

/** 皮の表面。turn は背からの角度。目の周りは、まぶたのない目に合わせて少しふくらむ */
export function skinAt(s: number, turn: number): Vector3 {
  const rise = Math.cos(turn);
  const spot = along(s, middle(s) + rise * (rise > 0 ? above(s) : below(s)), Math.sin(turn) * aside(s));
  const gap = Math.hypot(spot.z - EYE.z, spot.y - EYE.y, Math.abs(spot.x) - EYE.x) / 0.03;
  return spot.add(spot.clone().sub(core(s)).setZ(0).multiplyScalar(0.05 * Math.exp(-gap * gap)));
}

/** 後ろ脚と前脚の折れ目。付け根、ひざ（ひじ）、かかと（手首）、足の先。生えそろう前は、胴の中の付け根へ縮める */
export const HIND = [along(0.362, -0.018, 0.026), along(0.392, -0.046, 0.115), along(0.472, -0.09, 0.064), along(0.51, -0.108, 0.088)] as const;
export const FORE = [along(0.205, -0.04, 0.076), along(0.262, -0.082, 0.132), along(0.205, -0.112, 0.146), along(0.192, -0.12, 0.147)] as const;

/** ひれの始まり。背は胴の後ろの上から、腹は肛門の後ろから */
const FINS = { back: 0.3, vent: 0.375 } as const;
const crest = curve([[FINS.back, -0.004], [0.35, 0.026], [0.41, 0.053], [0.5, 0.071], [0.6, 0.075], [0.72, 0.066], [0.84, 0.047], [0.94, 0.024], [0.985, 0.009], [1, 0.001]]);
const keel = curve([[FINS.vent, -0.004], [0.41, 0.018], [0.48, 0.043], [0.58, 0.06], [0.69, 0.059], [0.81, 0.046], [0.93, 0.024], [0.985, 0.008], [1, 0.001]]);

/** 色は、どの部位も skin.ts で決める */
const BLANK = new Color(1, 1, 1);
const ORIGIN = new Vector3();

/** 映り方ごとの、面の割り方。遠くでは脚が消えないように太らせる */
interface Detail {
  readonly around: number;
  readonly body: number;
  readonly tail: number;
  readonly fin: readonly [columns: number, rows: number];
  readonly eye: readonly [around: number, steps: number] | null;
  readonly lips: readonly [around: number, steps: number] | null;
  readonly limb: readonly [around: number, steps: number];
  readonly toe: readonly [around: number, steps: number] | null;
  readonly thick: number;
}
const DETAILS: Readonly<Record<Level, Detail>> = {
  near: { around: 26, body: 22, tail: 20, fin: [3, 24], eye: [14, 8], lips: [40, 6], limb: [10, 18], toe: [4, 4], thick: 1 },
  mid: { around: 12, body: 10, tail: 8, fin: [1, 10], eye: [8, 4], lips: null, limb: [4, 6], toe: null, thick: 1.15 },
  far: { around: 6, body: 5, tail: 4, fin: [1, 5], eye: null, lips: null, limb: [4, 3], toe: null, thick: 1.5 },
};

/** 胴の終わり。ここまでに多くの行を置く */
const TRUNK = 0.4;
/** 胴と尾の芯が、1枚の皮で続く。背の真ん中で閉じる */
function addSkin(mold: Mold, { around, body, tail }: Detail): void {
  const rows = body + tail;
  const s = (v: number) => {
    const row = v * rows;
    // 口先は丸いので、前ほど細かく刻む
    return row < body ? TRUNK * (row / body) ** 1.35 : lerp(TRUNK, 1, (row - body) / tail);
  };
  addPatch(mold, {
    at: (u, v) => skinAt(s(v), (2 * u - 1) * Math.PI), columns: around, rows,
    inside: (_, v) => core(clamp(s(v), 0.02, 0.98)),
    // のどの底は、水を吸うたびに上下する
    rig: (u, v) => [PART.skin, s(v), 0, Math.max(0, Math.cos(2 * u * Math.PI)) * smoothstep(s(v), 0.02, 0.07) * (1 - smoothstep(s(v), 0.09, 0.16))],
    base: ORIGIN, tint: () => BLANK,
  });
}

/** 尾の上下に付く、透けた膜。v は前から後ろ、u は付け根から縁 */
function addFins(mold: Mold, { fin: [columns, rows] }: Detail): void {
  for (const [from, edge, body, side] of [[FINS.back, crest, above, 1], [FINS.vent, keel, below, -1]] as const) {
    const s = (v: number) => lerp(from, 1, v);
    const height = (u: number, v: number) => middle(s(v)) + side * lerp(body(s(v)) * 0.72, body(s(v)) + edge(s(v)), u);
    addPatch(mold, {
      at: (u, v) => along(s(v), height(u, v)), columns, rows,
      rig: (u, v) => [PART.fin, s(v), u, side], base: ORIGIN, tint: () => BLANK,
    });
  }
}

/** 口の円盤の中心と、向き。口は、鼻先の下に斜めに付く */
export const MOUTH = { at: along(0.0135, -0.047), wide: 0.038, tall: 0.0265, facing: new Vector3(0, -0.62, 0.785).normalize() } as const;
const MOUTH_UP = new Vector3(0, MOUTH.facing.z, -MOUTH.facing.y);
/** 円盤の上の点。x は横、y は上、lift は外への高さ */
const onLips = (x: number, y: number, lift: number) => MOUTH.at.clone().addScaledVector(MOUTH_UP, y * MOUTH.tall).addScaledVector(MOUTH.facing, lift).setX(x * MOUTH.wide);

/** 吸い付く口。縁に突起の並ぶ、くぼんだ円盤。歯の列とくちばしは skin.ts で描く */
function addMouth(mold: Mold, { lips }: Detail): void {
  if (!lips) return;
  const [around, steps] = lips;
  addPatch(mold, {
    at: (u, v) => {
      const turn = u * Math.PI * 2;
      const [x, y] = [Math.sin(turn), Math.cos(turn)];
      // 突起は横と下の縁だけに並び、上の縁は滑らか
      const fringe = Math.round(u * around) % 2 === 0 ? 0.075 * smoothstep(-y, -0.75, -0.1) : 0;
      const reach = v * (1 + fringe * smoothstep(v, 0.7, 0.9));
      // 真ん中のくぼみが、鼻先の皮より奥へ入らない高さに浮かせる
      const lift = 0.0045 + 0.003 * Math.sin(Math.PI * clamp((v - 0.25) / 0.75, 0, 1)) - 0.0016 * (1 - smoothstep(v, 0, 0.4)) - 0.0155 * reach ** 3;
      return onLips(x * reach, y * reach, lift);
    },
    columns: around, rows: steps, inside: () => MOUTH.at.clone().addScaledVector(MOUTH.facing, -0.03),
    rig: (_, v) => [PART.lips, 0, v, 1], base: MOUTH.at, tint: () => BLANK,
  });
}

function addEye(mold: Mold, { eye }: Detail): void {
  if (!eye) return;
  const [around, steps] = eye;
  addBall(mold, { centre: EYE, radii: [EYE_RADIUS, EYE_RADIUS, EYE_RADIUS], around, steps, rig: () => [PART.eye, 0, 0, 1], base: EYE, tint: () => BLANK });
}

interface Limb {
  readonly kind: number;
  readonly path: readonly Vector3[];
  /** 節の位置（0〜3）での太さ */
  readonly width: ReturnType<typeof curve>;
  /** 指の先。足の先からの向きと長さ */
  readonly toes: readonly (readonly [x: number, y: number, back: number])[];
  readonly toe: number;
  readonly webbed: boolean;
}
const LEG: Limb = {
  kind: PART.hind, path: HIND,
  width: curve([[0, 0.022], [0.35, 0.025], [0.8, 0.0175], [1, 0.0145], [1.35, 0.0175], [1.85, 0.0105], [2, 0.0105], [2.5, 0.0095], [3, 0.011]]),
  toes: [[0.004, -0.018, 0.036], [0.02, -0.022, 0.058], [0.038, -0.024, 0.076], [0.055, -0.02, 0.066], [0.062, -0.013, 0.042]],
  toe: 0.0042, webbed: true,
};
const ARM: Limb = {
  kind: PART.fore, path: FORE,
  width: curve([[0, 0.015], [0.6, 0.0145], [1, 0.0125], [1.5, 0.0125], [2, 0.009], [3, 0.0095]]),
  toes: [[-0.022, -0.008, -0.022], [-0.004, -0.013, -0.036], [0.016, -0.012, -0.033], [0.028, -0.006, -0.016]],
  toe: 0.0038, webbed: false,
};

function addLimb(mold: Mold, { kind, path, width, toes, toe, webbed }: Limb, { limb: [around, steps], toe: digit, thick }: Detail): void {
  const base = path[0]!;
  const palm = path[3]!;
  addTube(mold, {
    path: joints(path, 0.18), up: new Vector3(0.1, 1, 0.12),
    radius: (v) => { const r = width(v * 3) * thick * Math.sqrt(Math.min(1, (1 - v) * 9 + 0.12)); return [r, r * 0.9]; },
    around, steps, rig: (_, v) => [kind, v * 3, 0, 1], base, tint: () => BLANK,
  });
  const tips = toes.map(([x, y, back]) => palm.clone().add(new Vector3(x, y, -back)));
  const fan = (i: number) => (2 * i) / (toes.length - 1) - 1;
  if (digit) tips.forEach((tip, i) => addTube(mold, {
    path: (v) => palm.clone().lerp(tip, v), up: new Vector3(0.1, 1, 0.12),
    radius: (v) => { const r = toe * lerp(1.15, 0.7, v) * Math.sqrt(Math.min(1, (1 - v) * 6 + 0.05)); return [r, r]; },
    around: digit[0], steps: digit[1], rig: (_, v) => [kind, 3 + v, fan(i), 1], base, tint: () => BLANK,
  }));
  // 指の間の水かき。指を描かない細かさでは、これが足の形になる
  if (!webbed && digit) return;
  const last = toes.length - 1;
  const columns = digit ? last * 2 : 2;
  addPatch(mold, {
    at: (u, v) => {
      const place = u * last;
      const i = Math.min(last - 1, Math.floor(place));
      const part = place - i;
      const edge = tips[i]!.clone().lerp(tips[i + 1]!, part);
      // 膜の縁は、指の間でへこむ
      return palm.clone().lerp(edge, v * (digit ? 0.86 - 0.3 * Math.sin(Math.PI * part) : 1));
    },
    columns, rows: digit ? 2 : 1, rig: (u, v) => [PART.web, 3 + v, 2 * u - 1, kind === PART.hind ? 1 : 2], base, tint: () => BLANK,
  });
}

export function buildTadpole(mold: Mold, level: Level): void {
  const detail = DETAILS[level];
  addSkin(mold, detail);
  addFins(mold, detail);
  addMouth(mold, detail);
  for (const half of [mold, new Mirror(mold)]) {
    addEye(half, detail);
    addLimb(half, LEG, detail);
    if (level !== 'far') addLimb(half, ARM, detail);
  }
}
