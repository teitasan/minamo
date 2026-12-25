import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** アブラハヤの形。写真から測った割合で、丸みのある細長い体が、尻びれの後ろで細く長い尾の付け根になる */

const { lerp } = MathUtils;
const END = 0.826;

/** 口先は丸く、背は低い弓なり。尻びれの後ろから尾までは、ほぼ同じ細さで続く */
const top = curve([
  [0, 0.002], [0.004, 0.0138], [0.012, 0.0225], [0.025, 0.031], [0.05, 0.0425], [0.08, 0.0532], [0.12, 0.0645], [0.16, 0.0745], [0.22, 0.0845],
  [0.3, 0.0905], [0.37, 0.0915], [0.44, 0.089], [0.5, 0.08], [0.56, 0.069], [0.62, 0.0595], [0.68, 0.0515], [0.74, 0.046], [0.79, 0.045], [END, 0.047],
], true);
const bottom = curve([
  [0, -0.005], [0.006, -0.0172], [0.02, -0.0276], [0.045, -0.0387], [0.08, -0.049], [0.12, -0.0595], [0.16, -0.0675], [0.22, -0.0755],
  [0.3, -0.0815], [0.4, -0.08], [0.47, -0.073], [0.53, -0.062], [0.59, -0.0475], [0.65, -0.0385], [0.72, -0.0345], [0.78, -0.036], [END, -0.0415],
], true);
const width = curve([
  [0, 0], [0.004, 0.0128], [0.012, 0.0208], [0.03, 0.0305], [0.055, 0.0385], [0.09, 0.0455], [0.14, 0.0535], [0.21, 0.061],
  [0.3, 0.065], [0.4, 0.062], [0.5, 0.053], [0.6, 0.041], [0.69, 0.03], [0.76, 0.02], [0.8, 0.0115], [END, 0.002],
], true);
const widest = curve([[0, -0.003], [0.1, -0.001], [0.3, 0.002], [0.5, 0.004], [END, 0.003]], true);
/** 側線は、えらの後ろからゆるく下がり、尾で中ほどへ戻る */
const lateral = curve([[0, 0.02], [0.19, 0.019], [0.27, 0.005], [0.38, -0.008], [0.5, -0.008], [0.65, 0], [END, 0.003]]);

const PALE = new Color(0xb9a878);
const DORSAL = new Color(0x7a6840);
/** 胸びれの付け根は橙色。黄色いひれのカワムツと違い、色が付くのは根元だけ */
const ORANGE = new Color(0xd0641c);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0xc6b27c;
const TAIL = new Color(TAIL_ROOT);

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

/** 背びれは腹びれより後ろから始まり、背びれが終わる真下から尻びれが始まる */
export const DORSAL_BASE = [0.437, 0.536] as const;
export const ANAL_BASE = [0.536, 0.612] as const;
export const PELVIC_START = 0.394;

function medianFins(): FinPlan[] {
  const dorsalAt = (u: number) => lerp(...DORSAL_BASE, u);
  const dorsalTip = curve([[0, 0.154], [0.1, 0.184], [0.25, 0.198], [0.5, 0.183], [0.75, 0.15], [1, 0.106]]);
  const dorsalLean = curve([[0, 0.499], [0.1, 0.521], [0.25, 0.544], [0.5, 0.566], [0.75, 0.576], [1, 0.572]]);
  const analAt = (u: number) => lerp(...ANAL_BASE, u);
  const analTip = curve([[0, -0.114], [0.12, -0.143], [0.3, -0.155], [0.6, -0.133], [0.82, -0.105], [1, -0.078]]);
  const analLean = curve([[0, 0.579], [0.12, 0.601], [0.3, 0.624], [0.6, 0.65], [0.82, 0.66], [1, 0.659]]);
  /** 尾びれは、はっきり切れ込んだ二股で、先は丸い */
  const tailReach = curve([[0, 0.921], [0.25, 0.934], [0.5, 0.962], [0.74, 0.989], [0.88, 1], [0.95, 0.997], [1, 0.977]]);
  const tailSpan = curve([[0, 0], [0.25, 0.026], [0.5, 0.055], [0.74, 0.082], [0.88, 0.1], [0.95, 0.108], [1, 0.112]]);
  return [
    {
      kind: FIN.soft, rays: 10, spines: 0, notch: 0, sweep: 0.008, thickness: 0.002, tint: DORSAL, side: 0,
      base: (u) => along(dorsalAt(u), top(dorsalAt(u)) - 0.004), tip: (u) => along(dorsalLean(u), dorsalTip(u)),
    },
    {
      kind: FIN.anal, rays: 10, spines: 0, notch: 0, sweep: 0.007, thickness: 0.002, tint: PALE, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.004), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.tail, rays: 19, spines: 0, notch: 0, sweep: 0, thickness: 0.003, tint: TAIL, side: 0,
      base: (u) => along(0.798 + 0.012 * (1 - (2 * u - 1) ** 2), lerp(0.0435, -0.0375, u)),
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
  const pectoral = fan(new Vector3(0.44 * side, -0.16, -0.9), new Vector3(0, -1, 0), [-0.2, 0.4],
    curve([[0, 0.112], [0.12, 0.134], [0.3, 0.138], [0.65, 0.112], [1, 0.062]]));
  const pelvic = fan(new Vector3(0.27 * side, -0.48, -0.84), new Vector3(-0.2 * side, 0.3, -1), [-0.24, 0.48],
    curve([[0, 0.092], [0.18, 0.111], [0.45, 0.108], [1, 0.064]]));
  const shoulder = (u: number) => onSkin(0.206 + 0.008 * u, lerp(-0.036, -0.056, u), 0.003);
  const hip = (u: number) => onSkin(PELVIC_START + 0.02 * u, bottom(0.402) + lerp(0.013, 0.006, u), 0.003);
  return [
    {
      kind: FIN.pectoral, rays: 14, spines: 0, notch: 0, sweep: 0.003, thickness: 0.0015, tint: ORANGE, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 8, spines: 0, notch: 0, sweep: 0.004, thickness: 0.0015, tint: PALE, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
  ];
}

/** 口の線は、前から口角へまっすぐ下がる。前の端だけは、丸い口先の面に沿って上がる */
const LIP = { start: -0.0072, fall: 0.41 } as const;
const LIP_FRONT = 0.0047;
const cleft = (s: number) => (s < LIP_FRONT ? lerp(-0.0039, LIP.start - LIP.fall * LIP_FRONT, s / LIP_FRONT) : LIP.start - LIP.fall * s);

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  round: [0.95, 0.93],
  eye: { s: 0.078, y: 0.009, radius: 0.0235 },
  gill: { s: 0.2, y: 0, above: 8, apex: 0.108, reach: 0.1, round: 0.005 },
  gillStep: 0.002,
  /** 小さな口は、丸い口先のわずかに下に開き、目の前の縁の手前で終わる */
  lip: { ...LIP, end: 0.047, line: cleft },
  // 底の虫や流れてくる餌を吸う口。上あごが斜め下へ短く突き出す
  jaw: { open: 0.62, joint: [0.074, -0.036], reach: [0.01, 0.005], veil: 0.7, lift: 0.12, throat: 0.009, flare: 0.02, flesh: 0xc69684, rim: 0xcdbd9a, deep: 0x1b0d0a },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
