import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** スズキの形。標本の写真から測った割合で、細長い流線型の体に、大きな頭とあごが付く */

const { lerp } = MathUtils;
const END = 0.866;

/** 下あごの先が、上あごより前へ出る。鼻先の段は、その上に上あごがかぶさる所 */
const top = curve([
  [0, -0.004], [0.003, 0.0015], [0.007, 0.004], [0.0095, 0.0055], [0.0125, 0.0125], [0.0175, 0.0185], [0.03, 0.0265], [0.05, 0.038], [0.075, 0.0505], [0.1, 0.062],
  [0.13, 0.0755], [0.165, 0.089], [0.217, 0.105], [0.27, 0.114], [0.32, 0.1165], [0.38, 0.1135], [0.455, 0.104], [0.54, 0.09],
  [0.61, 0.0725], [0.68, 0.052], [0.74, 0.0415], [0.8, 0.0375], [0.84, 0.0395], [END, 0.044],
], true);
const bottom = curve([
  [0, -0.0065], [0.003, -0.0125], [0.01, -0.0185], [0.025, -0.0245], [0.05, -0.0345], [0.086, -0.0505], [0.12, -0.061], [0.165, -0.071], [0.217, -0.079],
  [0.29, -0.087], [0.37, -0.092], [0.45, -0.0935], [0.52, -0.091], [0.595, -0.079], [0.68, -0.052], [0.74, -0.0405], [0.8, -0.0375], [0.84, -0.0395], [END, -0.044],
], true);
const width = curve([
  [0, 0], [0.004, 0.011], [0.012, 0.0185], [0.03, 0.0275], [0.06, 0.0365], [0.1, 0.044], [0.16, 0.0515], [0.23, 0.0565], [0.31, 0.058],
  [0.42, 0.0555], [0.53, 0.0475], [0.64, 0.035], [0.73, 0.024], [0.8, 0.0155], [0.84, 0.0085], [END, 0.002],
], true);
const widest = curve([[0, -0.005], [0.02, -0.003], [0.1, 0], [0.25, 0.002], [0.5, 0], [END, 0]], true);
/** 側線は、えらの上から背に沿ってゆるく下がり、尾の付け根の真ん中を通る */
const lateral = curve([[0, 0.04], [0.22, 0.052], [0.33, 0.049], [0.43, 0.037], [0.53, 0.018], [0.62, 0.005], [0.7, 0.001], [END, 0]]);

const SPINY = new Color(0x55564a);
const SOFT = new Color(0x4f5048);
const PECTORAL = new Color(0x33342e);
const PELVIC = new Color(0x8a8a7e);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0x83877c;
const TAIL = new Color(TAIL_ROOT);

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  /** 前の背びれは棘だけの帆。4〜5本目が一番長く、後ろの背びれの手前で低く終わる */
  const spinyAt = (u: number) => 0.292 + 0.21 * u;
  const spiny = curve([[0, 0.014], [0.09, 0.034], [0.18, 0.062], [0.27, 0.088], [0.36, 0.1], [0.46, 0.096], [0.6, 0.074], [0.75, 0.05], [0.88, 0.032], [1, 0.018]]);
  const spinyLean = curve([[0, 0.008], [0.3, 0.026], [0.5, 0.034], [1, 0.02]]);
  /** 後ろの背びれは、前の角が高い三角の帆 */
  const softAt = (u: number) => 0.528 + 0.154 * u;
  const softLean = curve([[0, 0.566], [0.09, 0.6], [0.2, 0.628], [0.4, 0.65], [0.7, 0.688], [1, 0.722]]);
  const softTip = curve([[0, 0.132], [0.09, 0.158], [0.2, 0.166], [0.4, 0.149], [0.7, 0.112], [1, 0.071]]);
  const analAt = (u: number) => 0.606 + 0.086 * u;
  /** 前の3本は硬い棘で、軟条の前の角がいちばん深い */
  const analLean = curve([[0, 0.622], [0.1, 0.641], [0.2, 0.657], [0.32, 0.677], [0.6, 0.708], [1, 0.737]]);
  const analTip = curve([[0, -0.096], [0.1, -0.118], [0.2, -0.132], [0.32, -0.142], [0.6, -0.114], [1, -0.058]]);
  /** 尾びれの切れ込みは浅い */
  const tailReach = curve([[0, 0.945], [0.25, 0.952], [0.5, 0.968], [0.75, 0.988], [0.92, 1], [1, 0.985]]);
  const tailSpan = curve([[0, 0], [0.25, 0.026], [0.5, 0.054], [0.75, 0.08], [0.92, 0.097], [1, 0.1]]);
  return [
    {
      kind: FIN.spiny, rays: 12, spines: 12, notch: 0.2, sweep: 0.004, thickness: 0.0022, tint: SPINY, side: 0,
      base: (u) => along(spinyAt(u), top(spinyAt(u)) - 0.005), tip: (u) => along(spinyAt(u) + spinyLean(u), top(spinyAt(u)) + spiny(u)),
    },
    {
      kind: FIN.soft, rays: 14, spines: 1, notch: 0.1, sweep: 0.007, thickness: 0.0025, tint: SOFT, side: 0,
      base: (u) => along(softAt(u), top(softAt(u)) - 0.005), tip: (u) => along(softLean(u), softTip(u)),
    },
    {
      kind: FIN.anal, rays: 11, spines: 3, notch: 0.12, sweep: 0.006, thickness: 0.0025, tint: SOFT, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.005), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.tail, rays: 15, spines: 0, notch: 0, sweep: 0, thickness: 0.0035, tint: TAIL, side: 0,
      base: (u) => along(0.835 + 0.014 * (1 - (2 * u - 1) ** 2), lerp(0.0385, -0.0385, u)),
      tip: (u) => {
        const p = 1 - 2 * u;
        return along(tailReach(Math.abs(p)), Math.sign(p) * tailSpan(Math.abs(p)));
      },
    },
  ];
}

function pairedFins(surface: Surface, side: number): FinPlan[] {
  const onSkin = (s: number, y: number, sink: number) => {
    const at = surface.at(s, surface.angleAt(s, y));
    return at.setX((at.x - sink) * side);
  };
  const pectoral = fan(new Vector3(0.34 * side, 0.02, -0.94), new Vector3(0, -1, 0), [-0.12, 0.44],
    curve([[0, 0.112], [0.15, 0.133], [0.35, 0.13], [0.7, 0.096], [1, 0.056]]));
  const pelvic = fan(new Vector3(0.24 * side, -0.44, -0.86), new Vector3(-0.2 * side, 0.3, -1), [-0.2, 0.42],
    curve([[0, 0.098], [0.2, 0.12], [0.45, 0.11], [1, 0.056]]));
  const shoulder = (u: number) => onSkin(0.262 + 0.008 * u, lerp(-0.012, -0.043, u), 0.004);
  const hip = (u: number) => onSkin(0.292 + 0.02 * u, bottom(0.3) + lerp(0.013, 0.006, u), 0.003);
  return [
    {
      kind: FIN.pectoral, rays: 15, spines: 0, notch: 0, sweep: 0.003, thickness: 0.002, tint: PECTORAL, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 6, spines: 1, notch: 0.06, sweep: 0.005, thickness: 0.002, tint: PELVIC, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
  ];
}

const LIP_END = 0.1;
/** 口の線の高さ。先では、突き出た下あごの上へ下がる。肌の絵でも、同じ値から式を作る */
export const LIP = { start: 0.0165, fall: 0.45, dip: 0.0145, wide: 0.0105 } as const;
const lineAt = (s: number) => LIP.start - LIP.fall * s - LIP.dip * Math.exp(-((s / LIP.wide) ** 2));

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  round: [1, 0.92],
  eye: { s: 0.086, y: 0.0225, radius: 0.0198 },
  gill: { s: 0.26, y: 0.025, above: 10, apex: 0.13, reach: 0.137, round: 0.006 },
  gillStep: 0.003,
  lip: { start: LIP.start, fall: LIP.fall, end: LIP_END, line: lineAt },
  // 大きく裂けた口が丸い筒になって開く。歯はやすりのように細かく、見えない
  jaw: { open: 0.82, joint: [0.118, -0.036], reach: [0.02, 0.005], under: 0.0135, veil: 0.62, lift: 0.22, throat: 0.018, flare: 0.028, flesh: 0xd8b8ae, rim: 0xe6e0d4, deep: 0x2a1614 },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
