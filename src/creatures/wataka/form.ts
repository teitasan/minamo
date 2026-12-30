import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** ワタカの形。真横からの標本写真2匹の割合をならした。体高は体長の約2割で、頭は小さく、うなじから背が段をつけて盛り上がる */

const { lerp } = MathUtils;
const END = 0.85;

/** 口は短く、口先から斜め下へ急に切れ込む。口先が上を向いて見える */
export const LIP = { start: 0.0035, fall: 0.8, end: 0.0285 } as const;
/** 腹の下の縁が、峰になって尖る範囲。腹びれの付け根から尻びれまで */
export const KEEL = { from: 0.41, to: 0.565 } as const;

const top = curve([
  [0, LIP.start + 0.0005], [0.003, 0.0105], [0.008, 0.0162], [0.018, 0.0205], [0.035, 0.025], [0.06, 0.0322], [0.09, 0.0402], [0.112, 0.0472], [0.132, 0.0562], [0.16, 0.0684],
  [0.2, 0.0806], [0.25, 0.09], [0.3, 0.0946], [0.36, 0.0962], [0.41, 0.0942], [0.48, 0.0838], [0.57, 0.0662], [0.66, 0.0536], [0.73, 0.0448], [0.79, 0.0406], [0.82, 0.0415], [END, 0.0448],
], true);
const bottom = curve([
  [0, LIP.start - 0.0005], [0.003, -0.0092], [0.008, -0.0182], [0.018, -0.0298], [0.035, -0.0416], [0.06, -0.0532], [0.09, -0.0654], [0.12, -0.0752], [0.16, -0.0868],
  [0.2, -0.0964], [0.26, -0.1072], [0.32, -0.1138], [0.38, -0.116], [0.44, -0.1125], [0.51, -0.1022], [0.57, -0.0886], [0.63, -0.069], [0.7, -0.0506], [0.76, -0.0418], [0.8, -0.0402], [0.825, -0.0408], [END, -0.0438],
], true);
const width = curve([
  [0, 0], [0.003, 0.0085], [0.008, 0.0142], [0.018, 0.0208], [0.035, 0.0272], [0.06, 0.0336], [0.1, 0.0394], [0.16, 0.0442], [0.24, 0.0476], [0.33, 0.0482],
  [0.43, 0.0452], [0.53, 0.0378], [0.63, 0.0282], [0.72, 0.0192], [0.79, 0.0116], [0.825, 0.0068], [END, 0.002],
], true);
const widest = curve([[0, LIP.start], [0.03, 0], [0.1, -0.002], [0.3, 0], [0.55, 0.002], [END, 0.001]], true);
/** 側線は、えらの後ろで急に下がり、腹の近くを通って、尾の付け根の真ん中へ戻る */
const lateral = curve([[0, 0.014], [0.17, 0.012], [0.2, -0.002], [0.25, -0.031], [0.3, -0.0485], [0.38, -0.055], [0.48, -0.052], [0.58, -0.039], [0.68, -0.021], [0.78, -0.004], [END, 0.001]]);

const PALE = new Color(0xc6c8a6);
const DORSAL = new Color(0x99997a);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0xdedfd2;
const TAIL = new Color(TAIL_ROOT);

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  /** 背びれは付け根が短く、先が高く尖る */
  const dorsalAt = (u: number) => lerp(0.4, 0.487, u);
  const dorsalTip = curve([[0, 0.17], [0.1, 0.212], [0.22, 0.216], [0.45, 0.176], [0.75, 0.13], [1, 0.1]]);
  const dorsalLean = curve([[0, 0.468], [0.1, 0.502], [0.22, 0.516], [0.45, 0.524], [0.75, 0.529], [1, 0.529]]);
  /** 尻びれは付け根が長く、前の先だけが下へ尖る */
  const analAt = (u: number) => lerp(0.572, 0.706, u);
  const analTip = curve([[0, -0.142], [0.1, -0.166], [0.22, -0.16], [0.45, -0.121], [0.75, -0.087], [1, -0.066]]);
  const analLean = curve([[0, 0.612], [0.1, 0.632], [0.22, 0.65], [0.45, 0.68], [0.75, 0.71], [1, 0.731]]);
  /** 尾びれは大きな二股で、下の先がわずかに長い */
  const tailReach = curve([[0, 0.916], [0.25, 0.929], [0.5, 0.953], [0.75, 0.98], [0.93, 1], [1, 0.99]]);
  const tailSpan = curve([[0, 0], [0.25, 0.028], [0.5, 0.06], [0.75, 0.094], [0.93, 0.122], [1, 0.127]]);
  return [
    {
      kind: FIN.soft, rays: 10, spines: 0, notch: 0, sweep: 0.008, thickness: 0.0022, tint: DORSAL, side: 0,
      base: (u) => along(dorsalAt(u), top(dorsalAt(u)) - 0.004), tip: (u) => along(dorsalLean(u), dorsalTip(u)),
    },
    {
      kind: FIN.anal, rays: 16, spines: 0, notch: 0, sweep: 0.006, thickness: 0.002, tint: PALE, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.004), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.tail, rays: 19, spines: 0, notch: 0, sweep: 0, thickness: 0.003, tint: TAIL, side: 0,
      base: (u) => along(0.823 + 0.012 * (1 - (2 * u - 1) ** 2), lerp(0.0415, -0.0405, u)),
      tip: (u) => {
        const p = 1 - 2 * u;
        const low = p < 0 ? 1.08 : 1;
        return along(tailReach(Math.abs(p)), Math.sign(p) * tailSpan(Math.abs(p)) * low);
      },
    },
  ];
}

function pairedFins(surface: Surface, side: number): FinPlan[] {
  const onSkin = (s: number, y: number, sink: number) => {
    const at = surface.at(s, surface.angleAt(s, y));
    return at.setX((at.x - sink) * side);
  };
  const pectoral = fan(new Vector3(0.4 * side, -0.1, -0.92), new Vector3(0, -1, 0), [-0.14, 0.34],
    curve([[0, 0.13], [0.12, 0.148], [0.3, 0.142], [0.65, 0.102], [1, 0.054]]));
  const pelvic = fan(new Vector3(0.26 * side, -0.5, -0.83), new Vector3(-0.2 * side, 0.3, -1), [-0.2, 0.46],
    curve([[0, 0.092], [0.18, 0.108], [0.45, 0.098], [1, 0.056]]));
  const shoulder = (u: number) => onSkin(0.19 + 0.008 * u, lerp(-0.052, -0.072, u), 0.003);
  const hip = (u: number) => onSkin(0.374 + 0.02 * u, bottom(0.384) + lerp(0.013, 0.006, u), 0.003);
  return [
    {
      kind: FIN.pectoral, rays: 14, spines: 0, notch: 0, sweep: 0.003, thickness: 0.0015, tint: PALE, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 9, spines: 0, notch: 0, sweep: 0.004, thickness: 0.0015, tint: PALE, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
  ];
}

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  // 腹の断面は下へすぼまり、峰のある腹に見える
  round: [1, 1.12],
  eye: { s: 0.066, y: 0.0005, radius: 0.0232 },
  gill: { s: 0.185, y: -0.012, above: 7.5, apex: 0.1, reach: 0.096, round: 0.005 },
  gillStep: 0.0022,
  lip: LIP,
  // 水面の虫や水草の葉をついばむ、短く上を向いた口
  jaw: { open: 0.6, joint: [0.06, -0.034], reach: [0.007, 0], veil: 0.78, lift: 0.1, throat: 0.008, flare: 0.02, flesh: 0xcfa294, rim: 0xd6cfb8, deep: 0x1c0d0b },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
