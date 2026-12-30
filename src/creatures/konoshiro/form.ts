import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** コノシロの形。写真から測った割合で、体高は体長の約0.24。左右に平たく、腹の縁は薄く締まる */

const { lerp } = MathUtils;
const END = 0.85;

const top = curve([
  [0, -0.004], [0.004, 0.014], [0.012, 0.0265], [0.03, 0.041], [0.06, 0.056], [0.1, 0.073], [0.15, 0.09], [0.2, 0.105], [0.25, 0.116],
  [0.3, 0.124], [0.36, 0.129], [0.42, 0.125], [0.5, 0.108], [0.59, 0.085], [0.68, 0.065], [0.76, 0.048], [0.8, 0.042], [0.83, 0.041], [END, 0.044],
], true);
const bottom = curve([
  [0, -0.007], [0.004, -0.0235], [0.012, -0.0325], [0.03, -0.043], [0.06, -0.058], [0.1, -0.073], [0.15, -0.088], [0.2, -0.098], [0.26, -0.106],
  [0.33, -0.112], [0.4, -0.112], [0.5, -0.102], [0.59, -0.085], [0.68, -0.059], [0.75, -0.04], [0.8, -0.034], [0.83, -0.034], [END, -0.038],
], true);
const width = curve([
  [0, 0], [0.005, 0.0145], [0.018, 0.0245], [0.045, 0.032], [0.08, 0.038], [0.12, 0.042], [0.2, 0.047], [0.3, 0.049], [0.4, 0.047],
  [0.5, 0.041], [0.6, 0.032], [0.7, 0.022], [0.78, 0.014], [0.82, 0.009], [END, 0.003],
], true);
const widest = curve([[0, -0.006], [0.05, -0.001], [0.15, 0.004], [0.35, 0.01], [0.6, 0.004], [END, 0.002]], true);
/** 側線は見えない。うろこと黒い点の並びの基準として、背の線にゆるく沿わせる */
const lateral = curve([[0, 0.014], [0.2, 0.022], [0.4, 0.024], [0.6, 0.014], [0.75, 0.006], [END, 0.003]]);

const PALE = new Color(0xd6d6c4);
const DORSAL = new Color(0x6d6a4c);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0xb8ad78;
const TAIL = new Color(TAIL_ROOT);

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

/** 糸のように伸びた、背びれのいちばん後ろの条。腹びれの仲間の番号にすると、羽ばたかず、背骨の曲がりに付いていく */
export const THREAD = 4.2;
const TRAIL = { from: 0.497, to: 0.778 } as const;

/** 糸は、付け根から斜めに立ち上がり、背の上を後ろへたなびく。u は付け根から先へ、edge は芯からの隔たり */
const threadHeight = curve([[0, -0.004], [0.12, 0.013], [0.28, 0.031], [0.5, 0.045], [0.75, 0.053], [1, 0.056]]);
function thread(u: number, edge: number): Vector3 {
  const s = lerp(TRAIL.from, TRAIL.to, u);
  return along(s, lerp(top(s), 0.086, u * 0.85) + threadHeight(u) + edge * lerp(0.0027, 0.001, u));
}

function medianFins(): FinPlan[] {
  const dorsalAt = (u: number) => lerp(0.358, 0.5, u);
  const dorsalLean = curve([[0, 0.4], [0.06, 0.434], [0.14, 0.466], [0.25, 0.474], [0.5, 0.488], [0.8, 0.508], [1, 0.524]]);
  const dorsalTip = curve([[0, 0.158], [0.06, 0.186], [0.14, 0.205], [0.25, 0.188], [0.5, 0.157], [0.8, 0.137], [1, 0.128]]);
  const analAt = (u: number) => lerp(0.592, 0.76, u);
  const analLean = curve([[0, 0.61], [0.1, 0.628], [0.25, 0.65], [0.5, 0.695], [0.75, 0.742], [1, 0.79]]);
  const analTip = curve([[0, -0.097], [0.1, -0.104], [0.25, -0.092], [0.5, -0.072], [0.75, -0.056], [1, -0.045]]);
  /** 尾びれは深い二股。下の葉がわずかに長い */
  const tailReach = curve([[0, 0.888], [0.25, 0.9], [0.5, 0.928], [0.75, 0.966], [0.93, 0.996], [1, 1]]);
  const tailSpan = curve([[0, 0], [0.25, 0.026], [0.5, 0.058], [0.75, 0.091], [0.93, 0.113], [1, 0.122]]);
  return [
    {
      kind: FIN.soft, rays: 16, spines: 0, notch: 0, sweep: 0.008, thickness: 0.002, tint: DORSAL, side: 0,
      base: (u) => along(dorsalAt(u), top(dorsalAt(u)) - 0.004), tip: (u) => along(dorsalLean(u), dorsalTip(u)),
    },
    {
      kind: THREAD, rays: 9, spines: 0, notch: 0, sweep: 0, thickness: 0, tint: DORSAL, side: 0,
      base: (u) => thread(u, -1), tip: (u) => thread(u, 1),
    },
    {
      kind: FIN.anal, rays: 21, spines: 0, notch: 0, sweep: 0.004, thickness: 0.002, tint: PALE, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.004), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.tail, rays: 19, spines: 0, notch: 0, sweep: 0, thickness: 0.003, tint: TAIL, side: 0,
      base: (u) => along(0.828 + 0.014 * (1 - (2 * u - 1) ** 2), lerp(0.039, -0.032, u)),
      tip: (u) => {
        const p = 1 - 2 * u;
        return along(tailReach(Math.abs(p)), Math.sign(p) * tailSpan(Math.abs(p)) + 0.002);
      },
    },
  ];
}

function pairedFins(surface: Surface, side: number): FinPlan[] {
  const onSkin = (s: number, y: number, sink: number) => {
    const at = surface.at(s, surface.angleAt(s, y));
    return at.setX((at.x - sink) * side);
  };
  const pectoral = fan(new Vector3(0.3 * side, -0.16, -0.94), new Vector3(0, -1, 0), [-0.12, 0.3],
    curve([[0, 0.122], [0.1, 0.134], [0.3, 0.124], [0.65, 0.088], [1, 0.05]]));
  const pelvic = fan(new Vector3(0.24 * side, -0.4, -0.89), new Vector3(-0.2 * side, 0.3, -1), [-0.2, 0.42],
    curve([[0, 0.066], [0.18, 0.076], [0.45, 0.068], [1, 0.036]]));
  const shoulder = (u: number) => onSkin(0.208 + 0.008 * u, lerp(-0.064, -0.077, u), 0.003);
  const hip = (u: number) => onSkin(0.392 + 0.018 * u, bottom(0.4) + lerp(0.014, 0.008, u), 0.003);
  return [
    {
      kind: FIN.pectoral, rays: 14, spines: 0, notch: 0, sweep: 0.003, thickness: 0.0015, tint: PALE, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 8, spines: 0, notch: 0, sweep: 0.004, thickness: 0.0015, tint: PALE, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
  ];
}

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  // 腹は1より大きくして、縁を薄く締める
  round: [1, 1.22],
  eye: { s: 0.061, y: 0.008, radius: 0.0205 },
  gill: { s: 0.206, y: -0.012, above: 7, apex: 0.105, reach: 0.115, round: 0.006 },
  gillStep: 0.0018,
  // 丸い鼻先の下寄りに開く、小さな口。上あごは目の前の縁で終わる
  lip: { start: -0.012, fall: 0.44, end: 0.043 },
  jaw: { open: 0.58, joint: [0.066, -0.042], reach: [0.008, 0.003], veil: 0.9, lift: 0.1, throat: 0.009, flare: 0.02, flesh: 0xc9a79c, rim: 0xd9d6ca, deep: 0x1f1210 },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
