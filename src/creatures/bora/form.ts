import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** ボラの形。標本写真から測った割合で、上から押したように平たく幅の広い頭から、筒のような太い胴が続く */

const { lerp } = MathUtils;
const END = 0.848;

/** 頭の上は、ほとんどまっすぐ背へ上がる */
const top = curve([
  [0, 0.0024], [0.003, 0.0088], [0.012, 0.0172], [0.03, 0.0272], [0.058, 0.0395], [0.1, 0.0515], [0.15, 0.064], [0.2, 0.0745], [0.26, 0.0845],
  [0.33, 0.091], [0.42, 0.0935], [0.5, 0.0895], [0.6, 0.077], [0.65, 0.0685], [0.7, 0.056], [0.75, 0.0455], [0.8, 0.0405], [0.825, 0.0405], [END, 0.0425],
], true);
const bottom = curve([
  [0, 0.0022], [0.003, -0.0055], [0.008, -0.0135], [0.016, -0.0225], [0.03, -0.0325], [0.058, -0.0475], [0.1, -0.0625], [0.15, -0.0765], [0.2, -0.0875], [0.26, -0.0965],
  [0.33, -0.102], [0.42, -0.1035], [0.5, -0.1005], [0.58, -0.0905], [0.64, -0.0745], [0.7, -0.0565], [0.75, -0.0455], [0.8, -0.041], [0.825, -0.0415], [END, -0.0435],
], true);
/** 上から見ると、鼻先は半円に丸く、目の所でもう胴に近い幅がある */
const width = curve([
  [0, 0], [0.003, 0.0165], [0.01, 0.0285], [0.025, 0.0415], [0.05, 0.053], [0.075, 0.059], [0.11, 0.0645], [0.16, 0.0715], [0.22, 0.0765], [0.3, 0.078],
  [0.4, 0.0745], [0.5, 0.0645], [0.6, 0.05], [0.69, 0.0345], [0.76, 0.0225], [0.81, 0.0125], [END, 0.002],
], true);
/** 前半は上寄りが一番太く、背が平たい逆三角の輪切りになる */
const widest = curve([[0, 0.0023], [0.03, 0.006], [0.08, 0.012], [0.16, 0.018], [0.28, 0.014], [0.45, 0.002], [0.65, 0], [END, -0.0005]], true);
/** ボラに側線はない。うろこの列と縦筋を、体に沿ってまっすぐ並べるための線 */
const lateral = curve([[0, 0.012], [0.2, 0.012], [0.5, 0.005], [END, -0.0005]]);

const DUSK = new Color(0x5a5f58);
const PALE = new Color(0xc9c3a4);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0x8b8f80;
const TAIL = new Color(TAIL_ROOT);
/** 胸びれの付け根にある青黒い斑。肌とひれの両方に描く */
export const BLOTCH = { s: 0.224, y: 0.022 } as const;

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  /** 前の背びれは棘が4本だけで、付け根が寄り集まる。5本目の位置は、膜の終わり */
  const spinyAt = curve([[0, 0.42], [0.25, 0.431], [0.5, 0.444], [0.75, 0.46], [1, 0.52]]);
  const spinyLean = curve([[0, 0.462], [0.25, 0.485], [0.5, 0.502], [0.75, 0.51], [1, 0.526]]);
  const spinyHigh = curve([[0, 0.083], [0.25, 0.079], [0.5, 0.062], [0.75, 0.037], [1, 0.002]]);
  /** 後ろの背びれは小さく、尻びれの真上から始まる。縁は内へ入る */
  const softAt = (u: number) => 0.618 + 0.1 * u;
  const softLean = curve([[0, 0.654], [0.12, 0.677], [0.3, 0.697], [0.6, 0.722], [1, 0.757]]);
  const softTip = curve([[0, 0.133], [0.12, 0.147], [0.3, 0.13], [0.6, 0.095], [1, 0.071]]);
  const analAt = (u: number) => 0.592 + 0.113 * u;
  const analLean = curve([[0, 0.622], [0.15, 0.652], [0.3, 0.676], [0.6, 0.704], [1, 0.745]]);
  const analTip = curve([[0, -0.13], [0.15, -0.161], [0.3, -0.156], [0.6, -0.112], [1, -0.077]]);
  /** 尾びれは大きく、二股は中ほどの深さで、先が尖る */
  const tailReach = curve([[0, 0.922], [0.25, 0.934], [0.5, 0.955], [0.75, 0.982], [0.92, 1], [0.97, 0.998], [1, 0.984]]);
  const tailSpan = curve([[0, 0], [0.25, 0.027], [0.5, 0.058], [0.75, 0.093], [0.92, 0.121], [0.97, 0.127], [1, 0.127]]);
  return [
    {
      kind: FIN.spiny, rays: 5, spines: 4, notch: 0.12, sweep: 0.003, thickness: 0.002, tint: DUSK, side: 0,
      base: (u) => along(spinyAt(u), top(spinyAt(u)) - 0.004), tip: (u) => along(spinyLean(u), top(spinyLean(u)) + spinyHigh(u)),
    },
    {
      kind: FIN.soft, rays: 9, spines: 0, notch: 0, sweep: 0.008, thickness: 0.002, tint: DUSK, side: 0,
      base: (u) => along(softAt(u), top(softAt(u)) - 0.004), tip: (u) => along(softLean(u), softTip(u)),
    },
    {
      kind: FIN.anal, rays: 11, spines: 0, notch: 0, sweep: 0.007, thickness: 0.002, tint: PALE, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.004), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.tail, rays: 17, spines: 0, notch: 0, sweep: 0, thickness: 0.003, tint: TAIL, side: 0,
      base: (u) => along(0.82 + 0.012 * (1 - (2 * u - 1) ** 2), lerp(0.0395, -0.0405, u)),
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
  /** 胸びれは体の高い所に付き、上の条が長い */
  const pectoral = fan(new Vector3(0.36 * side, 0.02, -0.93), new Vector3(0, -1, 0), [-0.1, 0.62],
    curve([[0, 0.122], [0.1, 0.152], [0.25, 0.15], [0.55, 0.112], [1, 0.052]]));
  const pelvic = fan(new Vector3(0.24 * side, -0.46, -0.86), new Vector3(-0.2 * side, 0.3, -1), [-0.2, 0.42],
    curve([[0, 0.082], [0.2, 0.108], [0.5, 0.092], [1, 0.05]]));
  const shoulder = (u: number) => onSkin(0.221 + 0.009 * u, lerp(0.034, 0.005, u), 0.003);
  const hip = (u: number) => onSkin(0.32 + 0.024 * u, bottom(0.33) + lerp(0.013, 0.005, u), 0.003);
  return [
    {
      kind: FIN.pectoral, rays: 15, spines: 0, notch: 0, sweep: 0.003, thickness: 0.0015, tint: DUSK, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 6, spines: 0, notch: 0, sweep: 0.004, thickness: 0.0015, tint: PALE, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
  ];
}

/** 口角の位置。目の前の縁の、すぐ手前の下で終わる */
const LIP_END = 0.041;
/** 口の線。鼻先が一番高く、口角へ急に下がるので、前や上から見ると「へ」の字になる */
const cleft = curve([[0, 0.0023], [0.003, -0.0002], [0.01, -0.0052], [0.02, -0.0112], [0.032, -0.0175], [LIP_END, -0.0218]], true);

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  round: [0.77, 0.95],
  eye: { s: 0.066, y: 0.0005, radius: 0.0205 },
  gill: { s: 0.213, y: -0.02, above: 7, apex: 0.094, reach: 0.108, round: 0.005 },
  gillStep: 0.0026,
  // start と fall は、口の線の後ろ半分を延ばした値
  lip: { start: -0.0004, fall: 0.525, end: LIP_END, line: cleft },
  // 泥や石の表面を吸う口。上唇が斜め下へ伸び、大きくは開かない
  jaw: { open: 0.6, joint: [0.07, -0.026], reach: [0.012, 0.011], veil: 0.8, lift: 0.08, throat: 0.009, flare: 0.022, flesh: 0xa87f72, rim: 0xb9ad9b, deep: 0x1c100e },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
