import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** カジカ（大卵型）の形。標本の写真から測った割合で、大きく平たい頭から、尾へ向かって細くなる。腹びれは左右に離れ、吸盤にならない */

const { lerp } = MathUtils;
const END = 0.843;

/** 口先から目へ急に上がり、目の上がわずかに盛り上がる。背は第1背びれのあたりが一番高い */
const top = curve([
  [0, -0.003], [0.004, 0.0105], [0.012, 0.0195], [0.025, 0.029], [0.04, 0.0405], [0.055, 0.0515], [0.07, 0.0585], [0.09, 0.0635], [0.13, 0.0725], [0.18, 0.0825],
  [0.24, 0.0895], [0.3, 0.0905], [0.38, 0.0855], [0.45, 0.078], [0.55, 0.0635], [0.635, 0.05], [0.7, 0.0405], [0.745, 0.0345], [0.79, 0.0335], [0.82, 0.04], [END, 0.0495],
], true);
/** あごから腹までは、石に伏せられるように平ら */
const bottom = curve([
  [0, -0.007], [0.004, -0.021], [0.012, -0.0345], [0.025, -0.0455], [0.045, -0.054], [0.075, -0.0595], [0.12, -0.0645], [0.17, -0.071], [0.22, -0.076],
  [0.28, -0.0775], [0.36, -0.0745], [0.44, -0.068], [0.55, -0.0595], [0.635, -0.0535], [0.7, -0.0475], [0.75, -0.0435], [0.79, -0.0425], [0.82, -0.048], [END, -0.0565],
], true);
/** 上から見ると、頭がうちわのように丸く広く、えらぶたの所で一番太い。胴はその3分の2ほど */
const width = curve([
  [0, 0], [0.004, 0.0245], [0.012, 0.0405], [0.03, 0.0555], [0.06, 0.0685], [0.1, 0.0815], [0.15, 0.0905], [0.19, 0.092], [0.23, 0.0855], [0.28, 0.0745],
  [0.36, 0.0645], [0.45, 0.055], [0.55, 0.0425], [0.65, 0.0305], [0.73, 0.0215], [0.78, 0.0145], [0.815, 0.008], [END, 0.002],
], true);
/** 頭は、ほおの張る低い所が一番太い */
const widest = curve([[0, -0.0061], [0.03, -0.014], [0.1, -0.017], [0.2, -0.014], [0.35, -0.004], [0.55, 0], [END, -0.002]], true);
/** 側線。頭では目の中心を通し、うなじの下から尾へまっすぐ下がる */
const lateral = curve([[0, 0.006], [0.03, 0.022], [0.062, 0.0415], [0.12, 0.045], [0.2, 0.044], [0.34, 0.034], [0.5, 0.019], [0.66, 0.004], [0.78, -0.003], [END, -0.003]]);

const DORSAL = new Color(0x776546);
const PALE = new Color(0xc9b88e);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0x4a3a25;
const TAIL = new Color(TAIL_ROOT);

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  /** 第1背びれは低く丸い帆。弱い棘で、第2背びれの手前まで下がる */
  const spinyAt = (u: number) => 0.247 + 0.19 * u;
  const spinyLean = curve([[0, 0.262], [0.15, 0.296], [0.4, 0.346], [0.7, 0.4], [1, 0.452]]);
  const spinyTip = curve([[0, 0.122], [0.15, 0.146], [0.4, 0.15], [0.7, 0.128], [1, 0.088]]);
  /** 第2背びれは高く長い。前寄りが一番高い */
  const softAt = (u: number) => 0.456 + 0.279 * u;
  const softLean = curve([[0, 0.468], [0.1, 0.502], [0.3, 0.57], [0.6, 0.667], [0.85, 0.741], [1, 0.776]]);
  const softTip = curve([[0, 0.112], [0.1, 0.143], [0.3, 0.157], [0.6, 0.134], [0.85, 0.1], [1, 0.071]]);
  const analAt = (u: number) => 0.474 + 0.254 * u;
  const analLean = curve([[0, 0.48], [0.12, 0.521], [0.4, 0.604], [0.7, 0.69], [1, 0.76]]);
  const analTip = curve([[0, -0.094], [0.12, -0.129], [0.4, -0.15], [0.7, -0.131], [1, -0.078]]);
  /** 尾びれは、角の丸いうちわ */
  const tailReach = curve([[0, 1], [0.3, 0.998], [0.55, 0.99], [0.8, 0.973], [0.92, 0.955], [1, 0.926]]);
  const tailSpan = curve([[0, 0], [0.3, 0.032], [0.55, 0.061], [0.8, 0.089], [0.92, 0.0985], [1, 0.0975]]);
  return [
    {
      kind: FIN.spiny, rays: 9, spines: 9, notch: 0.12, sweep: 0.006, thickness: 0.002, tint: DORSAL, side: 0,
      base: (u) => along(spinyAt(u), top(spinyAt(u)) - 0.004), tip: (u) => along(spinyLean(u), spinyTip(u)),
    },
    {
      kind: FIN.soft, rays: 17, spines: 17, notch: 0.035, sweep: 0.008, thickness: 0.002, tint: DORSAL, side: 0,
      base: (u) => along(softAt(u), top(softAt(u)) - 0.004), tip: (u) => along(softLean(u), softTip(u)),
    },
    {
      // 膜が条の間で切れ込み、縁が波を打つ
      kind: FIN.anal, rays: 13, spines: 13, notch: 0.09, sweep: 0.006, thickness: 0.002, tint: PALE, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.004), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.tail, rays: 13, spines: 0, notch: 0, sweep: 0, thickness: 0.003, tint: TAIL, side: 0,
      base: (u) => along(0.815 + 0.012 * (1 - (2 * u - 1) ** 2), lerp(0.0385, -0.046, u)),
      tip: (u) => {
        const p = 1 - 2 * u;
        return along(tailReach(Math.abs(p)), Math.sign(p) * tailSpan(Math.abs(p)) - 0.002);
      },
    },
  ];
}

function pairedFins(surface: Surface, side: number): FinPlan[] {
  const onSkin = (s: number, y: number, sink: number) => {
    const at = surface.at(s, surface.angleAt(s, y));
    return at.setX((at.x - sink) * side);
  };
  /** 胸びれは体のどのひれより大きい扇。横へ張り出し、下の太い条で石を押さえる */
  const pectoral = fan(new Vector3(0.74 * side, -0.04, -0.67), new Vector3(0, -1, 0.12), [-0.56, 0.62],
    curve([[0, 0.155], [0.15, 0.2], [0.35, 0.222], [0.55, 0.208], [0.8, 0.152], [1, 0.1]]));
  const shoulder = (u: number) => onSkin(0.244 - 0.012 * u + 0.005 * Math.sin(u * Math.PI), lerp(0.03, -0.053, u), 0.004);
  /** 腹びれは細長く、左右に離れて、斜め後ろへ伸びる */
  const pelvic = fan(new Vector3(0.38 * side, -0.09, -0.92), new Vector3(0.75 * side, 0, 0.6), [-0.12, 0.2],
    curve([[0, 0.132], [0.35, 0.138], [0.7, 0.122], [1, 0.086]]));
  const hip = (u: number) => new Vector3((0.019 + 0.013 * u) * side, bottom(0.232) + 0.0035, 0.5 - 0.232);
  return [
    {
      kind: FIN.pectoral, rays: 13, spines: 13, notch: 0.06, sweep: 0.004, thickness: 0.002, tint: PALE, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 5, spines: 5, notch: 0.14, sweep: 0, thickness: 0.002, tint: PALE, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
  ];
}

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  // 頭の上も腹も平たい
  round: [0.9, 0.84],
  eye: { s: 0.064, y: 0.0415, radius: 0.0195 },
  gill: { s: 0.226, y: 0.022, above: 9, apex: 0.142, reach: 0.142, round: 0.02 },
  gillStep: 0.0032,
  // 厚い唇の大きな口が、斜め下へ裂けて、目の真ん中の下で終わる
  lip: { start: -0.0056, fall: 0.44, end: 0.076 },
  jaw: { open: 0.66, joint: [0.108, -0.043], reach: [0.013, 0.004], veil: 0.62, lift: 0.18, throat: 0.014, flare: 0.024, flesh: 0xb48f7e, rim: 0xa08d6e, deep: 0x23120e },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
