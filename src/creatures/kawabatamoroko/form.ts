import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** カワバタモロコの形。写真から測った割合で、大きな目と、下へ丸く張った腹をもつ、平たく小さな魚 */

const { lerp } = MathUtils;
const END = 0.832;

const top = curve([
  [0, 0.003], [0.004, 0.0135], [0.012, 0.022], [0.025, 0.031], [0.05, 0.0455], [0.08, 0.058], [0.12, 0.0705], [0.16, 0.0815], [0.2, 0.0905],
  [0.28, 0.1015], [0.36, 0.1085], [0.44, 0.111], [0.5, 0.1035], [0.56, 0.0885], [0.62, 0.075], [0.68, 0.063], [0.74, 0.0545], [0.79, 0.051], [END, 0.0515],
], true);
/** 腹は、腹びれの前で一番深く、尻びれの付け根に沿って急に上がる */
const bottom = curve([
  [0, -0.004], [0.005, -0.016], [0.018, -0.029], [0.045, -0.0505], [0.08, -0.069], [0.12, -0.084], [0.16, -0.0945], [0.22, -0.106],
  [0.3, -0.116], [0.38, -0.1195], [0.45, -0.116], [0.52, -0.105], [0.575, -0.0885], [0.62, -0.069], [0.67, -0.052], [0.72, -0.0435], [0.78, -0.0415], [END, -0.045],
], true);
const width = curve([
  [0, 0], [0.004, 0.0112], [0.012, 0.0182], [0.03, 0.0272], [0.055, 0.0345], [0.09, 0.0405], [0.14, 0.046], [0.21, 0.0495],
  [0.3, 0.051], [0.4, 0.0485], [0.5, 0.0415], [0.6, 0.0315], [0.7, 0.0205], [0.78, 0.0125], [END, 0.002],
], true);
const widest = curve([[0, 0], [0.05, -0.001], [0.12, 0], [0.3, 0.004], [0.5, 0.006], [END, 0.003]], true);
/** うろこの列の通り道。本物の側線は胸びれの上で終わるので、肌の絵で別に描く */
const lateral = curve([[0, 0.02], [0.2, 0.014], [0.34, 0.002], [0.48, -0.001], [0.64, 0.004], [END, 0.004]]);

/** 口は小さく、やや上を向く。線は急に下りて、目のずっと手前で終わる */
const LIP = { start: 0.0028, fall: 0.82, end: 0.028 } as const;
/** 口の線の前の端だけは、丸い口先の面に沿わせる */
const LIP_FRONT = 0.0028;
const cleft = (s: number) => (s < LIP_FRONT ? lerp(0.0002, LIP.start - LIP.fall * LIP_FRONT, s / LIP_FRONT) : LIP.start - LIP.fall * s);

/** 腹の縁が竜骨のように尖る所。腹びれの付け根から肛門まで */
export const KEEL = [0.41, 0.575] as const;

const PALE = new Color(0xc6ba80);
const DORSAL = new Color(0x8a7c48);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0xc0ae6a;
const TAIL = new Color(TAIL_ROOT);

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  const dorsalAt = (u: number) => 0.466 + 0.086 * u;
  /** 背びれは腹びれより後ろから始まり、後ろへ傾いた先の丸い扇 */
  const dorsalTip = curve([[0, 0.17], [0.1, 0.214], [0.28, 0.24], [0.5, 0.231], [0.75, 0.187], [1, 0.128]]);
  const dorsalLean = curve([[0, 0.498], [0.1, 0.524], [0.28, 0.558], [0.5, 0.588], [0.75, 0.604], [1, 0.605]]);
  const analAt = (u: number) => 0.58 + 0.104 * u;
  const analTip = curve([[0, -0.123], [0.12, -0.156], [0.26, -0.17], [0.5, -0.138], [0.78, -0.096], [1, -0.07]]);
  const analLean = curve([[0, 0.61], [0.12, 0.636], [0.26, 0.659], [0.5, 0.684], [0.78, 0.71], [1, 0.722]]);
  const tailReach = curve([[0, 0.92], [0.25, 0.933], [0.5, 0.96], [0.73, 0.986], [0.88, 1], [0.95, 0.999], [1, 0.978]]);
  const tailSpan = curve([[0, 0], [0.25, 0.031], [0.5, 0.064], [0.73, 0.096], [0.88, 0.118], [0.95, 0.127], [1, 0.129]]);
  return [
    {
      kind: FIN.soft, rays: 10, spines: 0, notch: 0, sweep: 0.008, thickness: 0.002, tint: DORSAL, side: 0,
      base: (u) => along(dorsalAt(u), top(dorsalAt(u)) - 0.004), tip: (u) => along(dorsalLean(u), dorsalTip(u)),
    },
    {
      kind: FIN.anal, rays: 12, spines: 0, notch: 0, sweep: 0.006, thickness: 0.002, tint: PALE, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.004), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.tail, rays: 19, spines: 0, notch: 0, sweep: 0, thickness: 0.003, tint: TAIL, side: 0,
      base: (u) => along(0.804 + 0.012 * (1 - (2 * u - 1) ** 2), lerp(0.0485, -0.041, u)),
      tip: (u) => {
        const p = 1 - 2 * u;
        return along(tailReach(Math.abs(p)), Math.sign(p) * tailSpan(Math.abs(p)) + 0.003);
      },
    },
  ];
}

function pairedFins(surface: Surface, side: number): FinPlan[] {
  const onSkin = (s: number, y: number, sink: number) => {
    const at = surface.at(s, surface.angleAt(s, y));
    return at.setX((at.x - sink) * side);
  };
  const pectoral = fan(new Vector3(0.38 * side, -0.14, -0.91), new Vector3(0, -1, 0), [-0.18, 0.38],
    curve([[0, 0.112], [0.12, 0.138], [0.3, 0.139], [0.65, 0.106], [1, 0.056]]));
  const pelvic = fan(new Vector3(0.24 * side, -0.56, -0.79), new Vector3(-0.2 * side, 0.3, -1), [-0.24, 0.48],
    curve([[0, 0.092], [0.18, 0.117], [0.45, 0.11], [1, 0.062]]));
  const shoulder = (u: number) => onSkin(0.212 + 0.008 * u, lerp(-0.06, -0.079, u), 0.003);
  const hip = (u: number) => onSkin(0.402 + 0.02 * u, bottom(0.412) + lerp(0.014, 0.007, u), 0.003);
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
  // 腹の側は 1 を超え、輪切りの下が V の字にすぼまる
  round: [0.98, 1.1],
  eye: { s: 0.0735, y: 0.0045, radius: 0.03 },
  gill: { s: 0.205, y: -0.006, above: 6, apex: 0.104, reach: 0.112, round: 0.005 },
  gillStep: 0.0022,
  lip: { ...LIP, line: cleft },
  // 小さな口が、前へ短い筒になって伸びる
  jaw: { open: 0.68, joint: [0.06, -0.036], reach: [0.009, 0.001], veil: 0.76, lift: 0.1, throat: 0.008, flare: 0.02, flesh: 0xcb9f88, rim: 0xd2c69c, deep: 0x1c0d0b },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
