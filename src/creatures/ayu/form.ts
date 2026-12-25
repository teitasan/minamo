import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** アユの形。写真から測った割合で、体高は体長の約0.18。鼻先は低く、背は首の後ろまでなだらかに上がる */

const { lerp } = MathUtils;
const END = 0.862;

const top = curve([
  [0, -0.003], [0.008, 0.01], [0.02, 0.02], [0.05, 0.039], [0.08, 0.053], [0.11, 0.065], [0.15, 0.077], [0.2, 0.087], [0.27, 0.094],
  [0.35, 0.097], [0.43, 0.094], [0.5, 0.087], [0.58, 0.075], [0.66, 0.062], [0.73, 0.05], [0.79, 0.041], [0.83, 0.039], [END, 0.041],
], true);
const bottom = curve([
  [0, -0.006], [0.006, -0.018], [0.02, -0.028], [0.05, -0.04], [0.08, -0.049], [0.11, -0.057], [0.15, -0.066], [0.2, -0.075], [0.27, -0.083],
  [0.35, -0.086], [0.43, -0.084], [0.5, -0.079], [0.58, -0.07], [0.65, -0.06], [0.72, -0.047], [0.78, -0.037], [0.825, -0.034], [END, -0.036],
], true);
const width = curve([
  [0, 0], [0.008, 0.014], [0.025, 0.024], [0.05, 0.032], [0.08, 0.037], [0.12, 0.043], [0.2, 0.05], [0.28, 0.053], [0.38, 0.053],
  [0.48, 0.048], [0.58, 0.039], [0.68, 0.028], [0.77, 0.017], [0.83, 0.009], [END, 0.002],
], true);
const widest = curve([[0, -0.005], [0.1, 0], [0.3, 0.006], [0.5, 0.004], [END, 0.002]], true);
/** 側線は、体の真ん中をまっすぐ通る */
const lateral = curve([[0, 0.018], [0.2, 0.02], [0.4, 0.013], [0.6, 0.005], [END, 0.002]]);

const PALE = new Color(0xc2bc94);
const DORSAL = new Color(0x6f6d48);
/** あぶらびれは、背と同じ色の皮がのびたもの */
const ADIPOSE = new Color(0x6b6a45);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0xcfc48e;
const TAIL = new Color(TAIL_ROOT);

/** 背びれの付け根。肌にも、条の根元の白い点を描く */
export const DORSAL_BASE = { from: 0.424, to: 0.572, rays: 11 } as const;

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  const dorsalAt = (u: number) => lerp(DORSAL_BASE.from, DORSAL_BASE.to, u);
  /** 縄張りをもつ夏の姿の、大きく伸びた背びれ。ふだんの姿では、描くときに先を消して低く見せる */
  const dorsalTip = curve([[0, 0.17], [0.1, 0.202], [0.22, 0.212], [0.4, 0.2], [0.7, 0.163], [1, 0.121]]);
  const dorsalLean = curve([[0, 0.488], [0.1, 0.515], [0.22, 0.54], [0.4, 0.572], [0.7, 0.612], [1, 0.632]]);
  const analAt = (u: number) => 0.645 + 0.12 * u;
  const analLean = curve([[0, 0.678], [0.12, 0.708], [0.25, 0.732], [0.5, 0.762], [0.75, 0.782], [1, 0.796]]);
  const analTip = curve([[0, -0.108], [0.12, -0.13], [0.25, -0.131], [0.5, -0.103], [0.75, -0.078], [1, -0.06]]);
  /** あぶらびれ。丸い山の形で、後ろの端は背から離れて浮く */
  const fatAt = (u: number) => 0.702 + 0.048 * u;
  const fatLean = curve([[0, 0.706], [0.2, 0.718], [0.4, 0.734], [0.6, 0.751], [0.8, 0.765], [1, 0.768]]);
  const fatRise = curve([[0, 0.001], [0.2, 0.014], [0.4, 0.024], [0.6, 0.028], [0.8, 0.023], [1, 0.01]]);
  /** 尾びれは、幅の広い二股 */
  const tailReach = curve([[0, 0.918], [0.25, 0.927], [0.5, 0.95], [0.75, 0.98], [0.93, 1], [1, 0.986]]);
  const tailSpan = curve([[0, 0], [0.25, 0.022], [0.5, 0.049], [0.75, 0.077], [0.93, 0.1], [1, 0.105]]);
  return [
    {
      kind: FIN.soft, rays: DORSAL_BASE.rays, spines: 0, notch: 0, sweep: 0.012, thickness: 0.002, tint: DORSAL, side: 0,
      base: (u) => along(dorsalAt(u), top(dorsalAt(u)) - 0.004), tip: (u) => along(dorsalLean(u), dorsalTip(u)),
    },
    {
      kind: FIN.anal, rays: 15, spines: 0, notch: 0, sweep: 0.006, thickness: 0.002, tint: PALE, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.004), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.adipose, rays: 5, spines: 0, notch: 0, sweep: 0.002, thickness: 0.003, tint: ADIPOSE, side: 0,
      base: (u) => along(fatAt(u), top(fatAt(u)) - 0.004), tip: (u) => along(fatLean(u), top(fatLean(u)) + fatRise(u)),
    },
    {
      kind: FIN.tail, rays: 19, spines: 0, notch: 0, sweep: 0, thickness: 0.003, tint: TAIL, side: 0,
      base: (u) => along(0.844 + 0.012 * (1 - (2 * u - 1) ** 2), lerp(0.038, -0.033, u)),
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
  const pectoral = fan(new Vector3(0.4 * side, -0.2, -0.9), new Vector3(0, -1, 0), [-0.2, 0.36],
    curve([[0, 0.112], [0.12, 0.13], [0.3, 0.13], [0.65, 0.1], [1, 0.056]]));
  const pelvic = fan(new Vector3(0.26 * side, -0.4, -0.88), new Vector3(-0.2 * side, 0.3, -1), [-0.2, 0.46],
    curve([[0, 0.092], [0.18, 0.108], [0.45, 0.098], [1, 0.054]]));
  const shoulder = (u: number) => onSkin(0.207 + 0.009 * u, lerp(-0.046, -0.063, u), 0.003);
  const hip = (u: number) => onSkin(0.436 + 0.02 * u, bottom(0.44) + lerp(0.013, 0.006, u), 0.003);
  return [
    {
      kind: FIN.pectoral, rays: 13, spines: 0, notch: 0, sweep: 0.003, thickness: 0.0015, tint: PALE, side,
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
  round: [1, 0.94],
  eye: { s: 0.075, y: 0.014, radius: 0.019 },
  gill: { s: 0.197, y: -0.006, above: 7, apex: 0.1, reach: 0.096, round: 0.005 },
  gillStep: 0.002,
  // 口は大きく裂け、目の後ろの縁の下まで続く
  lip: { start: -0.009, fall: 0.33, end: 0.1 },
  // 白く厚い唇を大きく開き、石にあてて藻をはぎ取る。口の中は赤い
  jaw: { open: 0.8, joint: [0.112, -0.047], reach: [0.006, 0.004], veil: 0.42, lift: 0.16, throat: 0.012, flare: 0.02, flesh: 0xc4574e, rim: 0xf3e3d6, deep: 0x38100f },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
