import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** タナゴの形。写真から測った割合で、体高は体長（尾びれの先まで）の約0.24。タナゴの仲間では低く、左右に平たい */

const { lerp } = MathUtils;
const END = 0.835;

/** 鼻先は丸く、口より前へ少しかぶさる */
const top = curve([
  [0, -0.008], [0.005, 0.008], [0.013, 0.019], [0.028, 0.033], [0.05, 0.048], [0.1, 0.076], [0.15, 0.099], [0.2, 0.114], [0.26, 0.124],
  [0.33, 0.13], [0.4, 0.129], [0.45, 0.121], [0.5, 0.11], [0.55, 0.097], [0.6, 0.083], [0.66, 0.069], [0.72, 0.057], [0.77, 0.051], [0.81, 0.05], [END, 0.051],
], true);
const bottom = curve([
  [0, -0.016], [0.006, -0.026], [0.016, -0.035], [0.03, -0.043], [0.055, -0.053], [0.1, -0.069], [0.15, -0.084], [0.2, -0.096], [0.26, -0.106],
  [0.33, -0.112], [0.4, -0.112], [0.46, -0.108], [0.52, -0.097], [0.58, -0.078], [0.64, -0.058], [0.7, -0.045], [0.75, -0.041], [0.8, -0.043], [END, -0.046],
], true);
const width = curve([
  [0, 0], [0.006, 0.011], [0.02, 0.02], [0.045, 0.029], [0.08, 0.036], [0.13, 0.043], [0.2, 0.049], [0.3, 0.052],
  [0.4, 0.05], [0.5, 0.043], [0.6, 0.032], [0.69, 0.022], [0.76, 0.015], [0.81, 0.009], [END, 0.002],
], true);
const widest = curve([[0, -0.012], [0.05, -0.006], [0.12, -0.002], [0.3, 0], [0.5, 0.001], [END, 0.002]], true);
/** 側線は、えらの上から緩く下がり、体の真ん中を尾まで通る */
const lateral = curve([[0, 0.022], [0.19, 0.018], [0.3, 0], [0.42, -0.012], [0.55, -0.009], [0.7, 0], [0.8, 0.004], [END, 0.004]]);

/** 口は小さく下寄りで、目の前の縁より手前で終わる */
const LIP = { start: -0.012, fall: 0.44, end: 0.035 } as const;

/** 口角の短いひげ。kind は腹びれと同じ動きをさせ、色だけを分けるための値 */
export const BARBEL = { kind: FIN.pelvic + 0.3, length: 0.0165 } as const;

const DUSK = new Color(0x77714f);
/** 腹びれと尻びれの付け根。銀色の魚にも、腹の黒い雄にもなじむ、中ほどの濃さにする */
const ROOT = new Color(0x7d775c);
const AMBER = new Color(0xb58f4a);
const THREAD = new Color(0x4b4335);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0xa3955c;
const TAIL = new Color(TAIL_ROOT);

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  /** 背びれは体の真ん中から始まり、付け根が長い。前の先が高く、縁はほぼまっすぐ下がる */
  const dorsalAt = (u: number) => 0.413 + 0.187 * u;
  const dorsalTip = curve([[0, 0.196], [0.1, 0.232], [0.22, 0.226], [0.45, 0.185], [0.75, 0.133], [1, 0.094]]);
  const dorsalLean = curve([[0, 0.49], [0.1, 0.522], [0.22, 0.543], [0.45, 0.575], [0.75, 0.614], [1, 0.642]]);
  const analAt = (u: number) => 0.527 + 0.143 * u;
  const analTip = curve([[0, -0.132], [0.12, -0.15], [0.28, -0.146], [0.5, -0.122], [0.78, -0.086], [1, -0.062]]);
  const analLean = curve([[0, 0.59], [0.12, 0.62], [0.28, 0.643], [0.5, 0.666], [0.78, 0.688], [1, 0.7]]);
  /** 尾びれは深さのある二股で、上下の葉は幅広く、先はわずかに丸い */
  const tailReach = curve([[0, 0.918], [0.25, 0.928], [0.5, 0.956], [0.75, 0.985], [0.9, 1], [1, 0.974]]);
  const tailSpan = curve([[0, 0], [0.25, 0.03], [0.5, 0.055], [0.75, 0.09], [0.9, 0.117], [1, 0.123]]);
  return [
    {
      kind: FIN.soft, rays: 12, spines: 0, notch: 0, sweep: 0.006, thickness: 0.002, tint: DUSK, side: 0,
      base: (u) => along(dorsalAt(u), top(dorsalAt(u)) - 0.004), tip: (u) => along(dorsalLean(u), dorsalTip(u)),
    },
    {
      kind: FIN.anal, rays: 11, spines: 0, notch: 0, sweep: 0.005, thickness: 0.002, tint: ROOT, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.004), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.tail, rays: 19, spines: 0, notch: 0, sweep: 0, thickness: 0.003, tint: TAIL, side: 0,
      base: (u) => along(0.806 + 0.012 * (1 - (2 * u - 1) ** 2), lerp(0.047, -0.041, u)),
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
  const pectoral = fan(new Vector3(0.36 * side, -0.1, -0.93), new Vector3(0, -1, 0), [-0.16, 0.4],
    curve([[0, 0.1], [0.12, 0.124], [0.3, 0.126], [0.65, 0.096], [1, 0.05]]));
  const pelvic = fan(new Vector3(0.22 * side, -0.55, -0.8), new Vector3(-0.2 * side, 0.3, -1), [-0.22, 0.5],
    curve([[0, 0.08], [0.18, 0.102], [0.5, 0.096], [1, 0.052]]));
  const shoulder = (u: number) => onSkin(0.2 + 0.008 * u, lerp(-0.052, -0.071, u), 0.003);
  const hip = (u: number) => onSkin(0.39 + 0.018 * u, bottom(0.4) + lerp(0.012, 0.006, u), 0.003);
  // ひげは、口角から斜め後ろの下へ垂れる細い管。口が開くと口角の皮は大きく下がるので、あまり動かない少し上の後ろから生やす
  const corner = onSkin(LIP.end + 0.009, LIP.start - LIP.fall * LIP.end + 0.006, 0.001);
  const hang = new Vector3(0.62 * side, -0.68, -0.4).normalize();
  const aside = new Vector3(0, 0, 1).cross(hang).normalize();
  const ahead = new Vector3().crossVectors(hang, aside);
  const around = (u: number, radius: number, reach: number) => {
    const turn = u * Math.PI * 2 * side;
    return corner.clone().addScaledVector(aside, Math.cos(turn) * radius).addScaledVector(ahead, Math.sin(turn) * radius).addScaledVector(hang, reach);
  };
  return [
    {
      kind: FIN.pectoral, rays: 13, spines: 0, notch: 0, sweep: 0.003, thickness: 0.0015, tint: AMBER, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 8, spines: 0, notch: 0, sweep: 0.004, thickness: 0.0015, tint: ROOT, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
    {
      kind: BARBEL.kind, rays: 3, spines: 0, notch: 0, sweep: 0.0015, thickness: 0.0002, tint: THREAD, side,
      base: (u) => around(u, 0.0016, 0), tip: (u) => around(u, 0.0005, BARBEL.length),
    },
  ];
}

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  round: [1, 0.95],
  eye: { s: 0.072, y: 0.003, radius: 0.0245 },
  gill: { s: 0.193, y: -0.006, above: 6, apex: 0.095, reach: 0.108, round: 0.005 },
  gillStep: 0.0022,
  lip: LIP,
  // 小さな口が、斜め下へ短い筒になって伸びる
  jaw: { open: 0.62, joint: [0.066, -0.036], reach: [0.01, 0.006], veil: 0.82, lift: 0.1, throat: 0.008, flare: 0.018, flesh: 0xc99a8c, rim: 0xd6cbb2, deep: 0x1c0d0b },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
