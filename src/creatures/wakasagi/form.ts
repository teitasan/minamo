import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** ワカサギの形。写真から測った割合で、体高は体長の約0.15。断面は丸みのある細い筒で、背と腹の線がほぼ平行に続く */

const { lerp } = MathUtils;
const END = 0.874;

const top = curve([
  [0, 0], [0.006, 0.009], [0.018, 0.017], [0.04, 0.027], [0.068, 0.037], [0.1, 0.046], [0.14, 0.054], [0.18, 0.06], [0.25, 0.067],
  [0.33, 0.071], [0.42, 0.072], [0.5, 0.066], [0.58, 0.057], [0.66, 0.047], [0.74, 0.037], [0.8, 0.03], [0.84, 0.028], [END, 0.03],
], true);
const bottom = curve([
  [0, -0.003], [0.006, -0.013], [0.018, -0.022], [0.04, -0.033], [0.068, -0.043], [0.1, -0.051], [0.14, -0.058], [0.18, -0.063], [0.25, -0.071],
  [0.33, -0.075], [0.42, -0.074], [0.5, -0.069], [0.58, -0.061], [0.65, -0.052], [0.72, -0.041], [0.78, -0.03], [0.83, -0.025], [END, -0.027],
], true);
const width = curve([
  [0, 0], [0.006, 0.012], [0.02, 0.02], [0.045, 0.027], [0.08, 0.034], [0.12, 0.039], [0.2, 0.044], [0.3, 0.046], [0.4, 0.045],
  [0.5, 0.041], [0.6, 0.033], [0.7, 0.023], [0.78, 0.015], [0.84, 0.008], [END, 0.002],
], true);
const widest = curve([[0, -0.003], [0.1, 0.001], [0.3, 0.004], [0.5, 0.003], [END, 0.002]], true);
/** 側線は、胸びれの上までの短いもの。うろこの並びの基準として、体の真ん中をまっすぐ通す */
const lateral = curve([[0, 0.012], [0.2, 0.012], [0.45, 0.007], [0.7, 0.003], [END, 0.002]]);

const PALE = new Color(0xd5d6c6);
const DORSAL = new Color(0xb4b398);
const ADIPOSE = new Color(0xa5a283);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0xbdb89b;
const TAIL = new Color(TAIL_ROOT);

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

/** あぶらびれの付け根 */
export const FAT = { from: 0.752, to: 0.782 } as const;

function medianFins(): FinPlan[] {
  const dorsalAt = (u: number) => lerp(0.452, 0.532, u);
  const dorsalTip = curve([[0, 0.124], [0.12, 0.15], [0.25, 0.152], [0.6, 0.12], [1, 0.084]]);
  const dorsalLean = curve([[0, 0.5], [0.12, 0.522], [0.25, 0.536], [0.6, 0.55], [1, 0.558]]);
  const analAt = (u: number) => lerp(0.646, 0.765, u);
  const analLean = curve([[0, 0.672], [0.12, 0.69], [0.25, 0.706], [0.5, 0.738], [0.75, 0.768], [1, 0.79]]);
  const analTip = curve([[0, -0.094], [0.12, -0.108], [0.25, -0.103], [0.5, -0.08], [0.75, -0.062], [1, -0.05]]);
  /** あぶらびれ。小さな舌のような形で、後ろの端は背から離れて浮く */
  const fatAt = (u: number) => lerp(FAT.from, FAT.to, u);
  const fatLean = curve([[0, 0.756], [0.2, 0.766], [0.4, 0.779], [0.6, 0.791], [0.8, 0.8], [1, 0.801]]);
  const fatRise = curve([[0, 0.001], [0.2, 0.01], [0.4, 0.016], [0.6, 0.018], [0.8, 0.014], [1, 0.006]]);
  /** 尾びれは、上下の先が尖った深い二股 */
  const tailReach = curve([[0, 0.921], [0.25, 0.932], [0.5, 0.954], [0.75, 0.981], [0.93, 1], [1, 0.988]]);
  const tailSpan = curve([[0, 0], [0.25, 0.018], [0.5, 0.04], [0.75, 0.063], [0.93, 0.081], [1, 0.084]]);
  return [
    {
      kind: FIN.soft, rays: 9, spines: 0, notch: 0, sweep: 0.008, thickness: 0.002, tint: DORSAL, side: 0,
      base: (u) => along(dorsalAt(u), top(dorsalAt(u)) - 0.004), tip: (u) => along(dorsalLean(u), dorsalTip(u)),
    },
    {
      kind: FIN.anal, rays: 15, spines: 0, notch: 0, sweep: 0.005, thickness: 0.002, tint: PALE, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.004), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.adipose, rays: 5, spines: 0, notch: 0, sweep: 0.002, thickness: 0.003, tint: ADIPOSE, side: 0,
      base: (u) => along(fatAt(u), top(fatAt(u)) - 0.004), tip: (u) => along(fatLean(u), top(fatLean(u)) + fatRise(u)),
    },
    {
      kind: FIN.tail, rays: 19, spines: 0, notch: 0, sweep: 0, thickness: 0.003, tint: TAIL, side: 0,
      base: (u) => along(0.854 + 0.012 * (1 - (2 * u - 1) ** 2), lerp(0.028, -0.025, u)),
      tip: (u) => {
        const p = 1 - 2 * u;
        return along(tailReach(Math.abs(p)), Math.sign(p) * tailSpan(Math.abs(p)) + 0.001);
      },
    },
  ];
}

function pairedFins(surface: Surface, side: number): FinPlan[] {
  const onSkin = (s: number, y: number, sink: number) => {
    const at = surface.at(s, surface.angleAt(s, y));
    return at.setX((at.x - sink) * side);
  };
  const pectoral = fan(new Vector3(0.4 * side, -0.2, -0.9), new Vector3(0, -1, 0), [-0.18, 0.32],
    curve([[0, 0.108], [0.12, 0.124], [0.3, 0.122], [0.65, 0.09], [1, 0.05]]));
  const pelvic = fan(new Vector3(0.26 * side, -0.42, -0.88), new Vector3(-0.2 * side, 0.3, -1), [-0.2, 0.44],
    curve([[0, 0.084], [0.18, 0.098], [0.45, 0.088], [1, 0.048]]));
  const shoulder = (u: number) => onSkin(0.192 + 0.008 * u, lerp(-0.034, -0.048, u), 0.003);
  // 腹びれは、背びれの始まりの真下か、少し前から生える
  const hip = (u: number) => onSkin(0.44 + 0.016 * u, bottom(0.445) + lerp(0.012, 0.006, u), 0.003);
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
  round: [1, 0.96],
  eye: { s: 0.068, y: 0.005, radius: 0.0225 },
  gill: { s: 0.177, y: -0.004, above: 8, apex: 0.1, reach: 0.092, round: 0.005 },
  gillStep: 0.0016,
  // 下あごがわずかに前へ出た受け口。上あごは、目の真ん中より手前で終わる
  lip: { start: 0.0005, fall: 0.4, end: 0.057 },
  jaw: { open: 0.62, joint: [0.07, -0.03], reach: [0.008, 0.002], veil: 0.7, lift: 0.12, throat: 0.007, flare: 0.018, flesh: 0xcaa79a, rim: 0xdcd8c8, deep: 0x1f1210 },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
