import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** オヤニラミの形。標本の写真から測った割合で、とがった大きな頭と、丸い尾びれを持つ。体高は体長の3割で、ブルーギルより低い */

const { lerp } = MathUtils;
const END = 0.812;

/** 下あごの先が、上あごよりわずかに前へ出る。目の上はまっすぐ上がり、うなじから背びれへ丸く盛り上がる */
const top = curve([
  [0, -0.003], [0.003, 0.0015], [0.0065, 0.004], [0.009, 0.011], [0.015, 0.02], [0.032, 0.035], [0.055, 0.051], [0.08, 0.0675], [0.11, 0.0835], [0.145, 0.1025],
  [0.195, 0.1275], [0.25, 0.1505], [0.31, 0.1665], [0.38, 0.1735], [0.46, 0.17], [0.54, 0.156], [0.61, 0.133], [0.665, 0.1045], [0.71, 0.0775],
  [0.75, 0.0635], [0.78, 0.0625], [END, 0.067],
], true);
const bottom = curve([
  [0, -0.009], [0.003, -0.018], [0.01, -0.0285], [0.025, -0.0425], [0.05, -0.0605], [0.09, -0.079], [0.145, -0.0945], [0.205, -0.107], [0.26, -0.117],
  [0.32, -0.1225], [0.4, -0.1255], [0.47, -0.1255], [0.54, -0.121], [0.6, -0.105], [0.655, -0.081], [0.7, -0.063], [0.75, -0.0545], [0.78, -0.0545], [END, -0.059],
], true);
const width = curve([
  [0, 0], [0.004, 0.0145], [0.012, 0.0235], [0.03, 0.0345], [0.06, 0.0435], [0.1, 0.0515], [0.16, 0.0605], [0.23, 0.0665], [0.31, 0.068],
  [0.4, 0.065], [0.5, 0.0555], [0.6, 0.0405], [0.68, 0.027], [0.74, 0.018], [0.78, 0.0105], [END, 0.002],
], true);
const widest = curve([[0, -0.006], [0.03, -0.006], [0.1, -0.008], [0.25, -0.003], [0.45, 0.002], [0.65, 0.004], [END, 0.004]], true);
/** 側線は背に沿って高く弧を描き、尾の付け根で中ほどへ下りる */
const lateral = curve([[0, 0.03], [0.2, 0.068], [0.29, 0.086], [0.37, 0.1], [0.46, 0.096], [0.55, 0.074], [0.63, 0.043], [0.7, 0.018], [0.76, 0.006], [END, 0.004]]);

/**
 * えらぶたの後ろの、目玉の形の皮。だ円で、肌にも同じ形を描いて、体から浮いた所と一続きに見せる。
 * kind は腹びれと同じく体に添う動きをさせ、色だけを分けるための値。from と to は、だ円の中心から見た、浮く皮を張る範囲。
 * 付け根の幅 root は、だ円からはみ出さないように狭くする
 */
export const EYESPOT = { s: 0.262, y: 0.03, long: 0.0238, tall: 0.031, kind: FIN.pelvic + 0.4, from: -0.75, to: 1.1, root: 0.74, tip: 1.4 } as const;

const DUSK = new Color(0x57402c);
const TAN = new Color(0x7d6238);
const AMBER = new Color(0xa48a58);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0x5f4c2f;
const TAIL = new Color(TAIL_ROOT);
const TEAL = new Color(0x1c4d57);

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  /** 前の背びれは長く、膜が棘ごとに深く切れ込んで、のこぎりのように見える */
  const spinyAt = (u: number) => 0.303 + 0.277 * u;
  const spiny = curve([[0, 0.027], [0.09, 0.049], [0.2, 0.073], [0.32, 0.081], [0.5, 0.074], [0.75, 0.065], [1, 0.062]]);
  /** 後ろの背びれは、丸いうちわ */
  const softAt = (u: number) => 0.58 + 0.13 * u;
  const softLean = curve([[0, 0.6], [0.15, 0.638], [0.35, 0.695], [0.55, 0.748], [0.72, 0.786], [0.87, 0.794], [1, 0.768]]);
  const softTip = curve([[0, 0.204], [0.15, 0.229], [0.35, 0.236], [0.55, 0.217], [0.72, 0.178], [0.87, 0.13], [1, 0.087]]);
  const analAt = (u: number) => 0.538 + 0.158 * u;
  /** 前の3本は硬い棘で、軟条より短い */
  const analLean = curve([[0, 0.555], [0.09, 0.588], [0.18, 0.62], [0.32, 0.668], [0.5, 0.73], [0.7, 0.782], [0.86, 0.792], [1, 0.768]]);
  const analTip = curve([[0, -0.161], [0.09, -0.178], [0.18, -0.186], [0.32, -0.202], [0.5, -0.207], [0.7, -0.182], [0.86, -0.137], [1, -0.092]]);
  /** 尾びれは切れ込みのない、大きな丸いうちわ */
  const tailReach = curve([[0, 1], [0.3, 0.996], [0.55, 0.981], [0.78, 0.951], [0.92, 0.921], [1, 0.888]]);
  const tailSpan = curve([[0, 0], [0.3, 0.046], [0.55, 0.086], [0.78, 0.119], [0.92, 0.133], [1, 0.131]]);
  return [
    {
      kind: FIN.spiny, rays: 13, spines: 13, notch: 0.36, sweep: 0.004, thickness: 0.0022, tint: DUSK, side: 0,
      base: (u) => along(spinyAt(u), top(spinyAt(u)) - 0.005), tip: (u) => along(spinyAt(u) + 0.02 + 0.02 * u, top(spinyAt(u)) + spiny(u)),
    },
    {
      kind: FIN.soft, rays: 13, spines: 0, notch: 0, sweep: 0.01, thickness: 0.003, tint: TAN, side: 0,
      base: (u) => along(softAt(u), top(softAt(u)) - 0.005), tip: (u) => along(softLean(u), softTip(u)),
    },
    {
      kind: FIN.anal, rays: 12, spines: 3, notch: 0.26, sweep: 0.01, thickness: 0.003, tint: TAN, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.005), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.tail, rays: 15, spines: 0, notch: 0, sweep: 0, thickness: 0.004, tint: TAIL, side: 0,
      base: (u) => along(0.779 + 0.013 * (1 - (2 * u - 1) ** 2), lerp(0.0615, -0.0535, u)),
      tip: (u) => {
        const p = 1 - 2 * u;
        return along(tailReach(Math.abs(p)), Math.sign(p) * tailSpan(Math.abs(p)) + 0.004);
      },
    },
  ];
}

function pairedFins(surface: Surface, side: number): FinPlan[] {
  const onSkin = (s: number, y: number, sink: number) => {
    const at = surface.at(s, surface.angleAt(s, y));
    return at.setX((at.x - sink) * side);
  };
  /** 胸びれは透けた丸いうちわ。物陰に浮くとき、これで水を漕ぐ */
  const pectoral = fan(new Vector3(0.44 * side, -0.02, -0.9), new Vector3(0, -1, 0), [-0.36, 0.56],
    curve([[0, 0.128], [0.2, 0.162], [0.45, 0.172], [0.75, 0.142], [1, 0.092]]));
  const pelvic = fan(new Vector3(0.2 * side, -0.68, -0.72), new Vector3(-0.2 * side, 0.4, -1), [-0.24, 0.44],
    curve([[0, 0.106], [0.25, 0.148], [0.55, 0.152], [0.8, 0.128], [1, 0.086]]));
  const shoulder = (u: number) => onSkin(0.298 + 0.006 * u, lerp(-0.012, -0.062, u), 0.003);
  const hip = (u: number) => onSkin(0.302 + 0.022 * u, bottom(0.31) + lerp(0.014, 0.007, u), 0.004);
  const lobe = (u: number, v: number) => {
    const up = (1 - 2 * u) * lerp(EYESPOT.root, EYESPOT.tip, v);
    // 前の端は肌の下から出して、皮の始まりに段を見せない
    const at = onSkin(EYESPOT.s + EYESPOT.long * lerp(EYESPOT.from, EYESPOT.to, v), EYESPOT.y, 0.0012 - 0.0077 * v);
    // 体の丸みに合わせ、上ほど内へ傾ける
    return at.add(new Vector3(-0.0028 * up * side, EYESPOT.tall * up, 0));
  };
  return [
    {
      kind: FIN.pectoral, rays: 13, spines: 0, notch: 0, sweep: 0.004, thickness: 0.002, tint: AMBER, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 6, spines: 1, notch: 0.1, sweep: 0.006, thickness: 0.0024, tint: TAN, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
    {
      // 条を1本にすると、ひれの筋が出ず、なめらかな皮になる
      kind: EYESPOT.kind, rays: 1, spines: 0, notch: 0, sweep: 0, thickness: 0.002, tint: TEAL, side,
      base: (u) => lobe(u, 0), tip: (u) => lobe(u, 1),
    },
  ];
}

const LIP_END = 0.1;
/** 口の線の高さ。先では、わずかに突き出た下あごの上へ下がる */
export const LIP = { start: 0.006, fall: 0.62, dip: 0.0075, wide: 0.007 } as const;
const lineAt = (s: number) => LIP.start - LIP.fall * s - LIP.dip * Math.exp(-((s / LIP.wide) ** 2));

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  round: [1.05, 0.95],
  eye: { s: 0.103, y: 0.031, radius: 0.0295 },
  gill: { s: 0.276, y: 0.026, above: 5, apex: 0.13, reach: 0.17, round: 0.007 },
  gillStep: 0.0036,
  lip: { start: LIP.start, fall: LIP.fall, end: LIP_END, line: lineAt },
  // 目の下まで裂けた大きな口が、丸い筒になって小魚を吸い込む
  jaw: { open: 0.72, joint: [0.128, -0.05], reach: [0.021, 0.006], under: 0.009, veil: 0.72, lift: 0.16, throat: 0.017, flare: 0.028, flesh: 0xb08672, rim: 0xb7a17c, deep: 0x180b08 },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
