import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** ホンモロコの形。写真から測った割合で、尖った口先から、低い胴が細い尾の付け根まで流れるように続く */

const { lerp } = MathUtils;
const END = 0.835;

const top = curve([
  [0, 0.001], [0.004, 0.0098], [0.012, 0.0165], [0.025, 0.0225], [0.05, 0.0318], [0.08, 0.041], [0.12, 0.052], [0.16, 0.0615], [0.2, 0.0685],
  [0.26, 0.076], [0.32, 0.0805], [0.39, 0.0818], [0.45, 0.0765], [0.52, 0.068], [0.6, 0.058], [0.68, 0.0485], [0.75, 0.0415], [0.8, 0.0385], [END, 0.039],
], true);
const bottom = curve([
  [0, -0.006], [0.005, -0.0165], [0.018, -0.027], [0.045, -0.0405], [0.08, -0.052], [0.12, -0.0605], [0.16, -0.0665], [0.22, -0.0735],
  [0.3, -0.0785], [0.4, -0.0765], [0.5, -0.0685], [0.58, -0.0585], [0.64, -0.0485], [0.7, -0.041], [0.76, -0.037], [0.81, -0.0375], [END, -0.04],
], true);
/** 尖った口先から、なめらかに太る。タモロコより左右に平たい */
const width = curve([
  [0, 0], [0.004, 0.0108], [0.012, 0.0172], [0.03, 0.0255], [0.055, 0.0328], [0.09, 0.0395], [0.14, 0.046], [0.21, 0.0515],
  [0.3, 0.0535], [0.4, 0.0508], [0.52, 0.0425], [0.63, 0.0325], [0.73, 0.0215], [0.795, 0.0115], [END, 0.002],
], true);
const widest = curve([[0, -0.003], [0.1, -0.003], [0.3, 0.001], [0.5, 0.003], [END, -0.0005]], true);
/** 側線は、えらの後ろでゆるく下がり、あとは体の真ん中を尾まで通る */
const lateral = curve([[0, 0.014], [0.2, 0.011], [0.3, 0.001], [0.42, -0.002], [0.6, 0], [END, 0]]);

/** 口はやや上を向く。線は口先の上寄りから急に下りて、目のずっと手前で終わる */
const LIP = { start: 0.0022, fall: 0.62, end: 0.031 } as const;
/** 口の線の前の端だけは、丸い口先の面に沿わせる */
const LIP_FRONT = 0.0031;
const cleft = (s: number) => (s < LIP_FRONT ? lerp(-0.0019, LIP.start - LIP.fall * LIP_FRONT, s / LIP_FRONT) : LIP.start - LIP.fall * s);

/** 口角のひげ。瞳の幅ほどしかない。kind は腹びれと同じ動きをさせ、色だけを分けるための値 */
export const BARBEL = { kind: FIN.pelvic + 0.3, length: 0.0095 } as const;

const PALE = new Color(0xc4c6b0);
const DORSAL = new Color(0x7f8a80);
const THREAD = new Color(0xd6d2bd);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0xbfc4b2;
const TAIL = new Color(TAIL_ROOT);

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  const dorsalAt = (u: number) => 0.388 + 0.096 * u;
  /** 背びれは、先のやや尖った三角 */
  const dorsalTip = curve([[0, 0.138], [0.1, 0.184], [0.22, 0.209], [0.45, 0.182], [0.75, 0.133], [1, 0.093]]);
  const dorsalLean = curve([[0, 0.411], [0.1, 0.434], [0.22, 0.457], [0.45, 0.492], [0.75, 0.52], [1, 0.529]]);
  const analAt = (u: number) => 0.592 + 0.072 * u;
  const analTip = curve([[0, -0.1], [0.12, -0.126], [0.28, -0.137], [0.6, -0.112], [0.82, -0.088], [1, -0.068]]);
  const analLean = curve([[0, 0.614], [0.12, 0.632], [0.28, 0.65], [0.6, 0.678], [0.82, 0.692], [1, 0.697]]);
  /** 尾びれは、上下の葉が細めの二股 */
  const tailReach = curve([[0, 0.916], [0.25, 0.93], [0.5, 0.958], [0.75, 0.988], [0.9, 1], [1, 0.984]]);
  const tailSpan = curve([[0, 0], [0.25, 0.026], [0.5, 0.055], [0.75, 0.086], [0.9, 0.107], [1, 0.112]]);
  return [
    {
      kind: FIN.soft, rays: 10, spines: 0, notch: 0, sweep: 0.008, thickness: 0.002, tint: DORSAL, side: 0,
      base: (u) => along(dorsalAt(u), top(dorsalAt(u)) - 0.004), tip: (u) => along(dorsalLean(u), dorsalTip(u)),
    },
    {
      kind: FIN.anal, rays: 9, spines: 0, notch: 0, sweep: 0.007, thickness: 0.002, tint: PALE, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.004), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.tail, rays: 19, spines: 0, notch: 0, sweep: 0, thickness: 0.003, tint: TAIL, side: 0,
      base: (u) => along(0.807 + 0.012 * (1 - (2 * u - 1) ** 2), lerp(0.0365, -0.0365, u)),
      tip: (u) => {
        const p = 1 - 2 * u;
        return along(tailReach(Math.abs(p)), Math.sign(p) * tailSpan(Math.abs(p)) - 0.001);
      },
    },
  ];
}

function pairedFins(surface: Surface, side: number): FinPlan[] {
  const onSkin = (s: number, y: number, sink: number) => {
    const at = surface.at(s, surface.angleAt(s, y));
    return at.setX((at.x - sink) * side);
  };
  const pectoral = fan(new Vector3(0.44 * side, -0.2, -0.88), new Vector3(0, -1, 0), [-0.2, 0.42],
    curve([[0, 0.1], [0.12, 0.124], [0.3, 0.125], [0.65, 0.098], [1, 0.052]]));
  const pelvic = fan(new Vector3(0.27 * side, -0.5, -0.82), new Vector3(-0.2 * side, 0.3, -1), [-0.24, 0.48],
    curve([[0, 0.086], [0.18, 0.107], [0.45, 0.101], [1, 0.056]]));
  const shoulder = (u: number) => onSkin(0.198 + 0.008 * u, lerp(-0.041, -0.058, u), 0.003);
  const hip = (u: number) => onSkin(0.402 + 0.018 * u, bottom(0.411) + lerp(0.013, 0.006, u), 0.003);
  // ひげは、口角の後ろから斜め下へ垂れる細い管。口が開くと口角の皮は大きく下がるので、あまり動かない少し上から生やす
  const corner = onSkin(LIP.end + 0.009, LIP.start - LIP.fall * LIP.end + 0.004, 0.001);
  const hang = new Vector3(0.6 * side, -0.62, -0.5).normalize();
  const aside = new Vector3(0, 0, 1).cross(hang).normalize();
  const ahead = new Vector3().crossVectors(hang, aside);
  const around = (u: number, radius: number, reach: number) => {
    const turn = u * Math.PI * 2 * side;
    return corner.clone().addScaledVector(aside, Math.cos(turn) * radius).addScaledVector(ahead, Math.sin(turn) * radius).addScaledVector(hang, reach);
  };
  return [
    {
      kind: FIN.pectoral, rays: 13, spines: 0, notch: 0, sweep: 0.003, thickness: 0.0015, tint: PALE, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 8, spines: 0, notch: 0, sweep: 0.004, thickness: 0.0015, tint: PALE, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
    {
      kind: BARBEL.kind, rays: 3, spines: 0, notch: 0, sweep: 0.001, thickness: 0.0002, tint: THREAD, side,
      base: (u) => around(u, 0.0014, 0), tip: (u) => around(u, 0.0005, BARBEL.length),
    },
  ];
}

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  round: [0.98, 0.95],
  eye: { s: 0.068, y: 0.003, radius: 0.0222 },
  gill: { s: 0.19, y: -0.003, above: 8, apex: 0.106, reach: 0.098, round: 0.005 },
  gillStep: 0.0022,
  lip: { ...LIP, line: cleft },
  // 沖のプランクトンを吸う口。上あごが前へ短く突き出す
  jaw: { open: 0.68, joint: [0.06, -0.03], reach: [0.01, 0.001], veil: 0.76, lift: 0.12, throat: 0.009, flare: 0.02, flesh: 0xcba394, rim: 0xd6d0bc, deep: 0x1c0d0b },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
