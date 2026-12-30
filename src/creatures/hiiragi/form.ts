import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** ヒイラギの形。写真から測った割合で、体高は体長（尾びれの先まで）の約0.36。板のように薄く、尾の付け根だけが急に細い */

const { lerp } = MathUtils;
const END = 0.832;

/** 目の上でくぼみ、うなじで盛り上がる */
const top = curve([
  [0, -0.012], [0.004, 0], [0.018, 0.017], [0.031, 0.033], [0.06, 0.062], [0.1, 0.086], [0.147, 0.109], [0.175, 0.134], [0.21, 0.157], [0.255, 0.173],
  [0.314, 0.184], [0.36, 0.182], [0.426, 0.172], [0.484, 0.158], [0.551, 0.134], [0.617, 0.101], [0.676, 0.069], [0.717, 0.046], [0.755, 0.034], [0.79, 0.031], [END, 0.036],
], true);
const bottom = curve([
  [0, -0.022], [0.006, -0.036], [0.015, -0.046], [0.031, -0.058], [0.06, -0.079], [0.1, -0.106], [0.147, -0.129], [0.21, -0.148], [0.268, -0.163],
  [0.326, -0.171], [0.4, -0.175], [0.468, -0.161], [0.534, -0.139], [0.592, -0.114], [0.651, -0.081], [0.7, -0.051], [0.742, -0.031], [0.784, -0.025], [END, -0.029],
], true);
const width = curve([
  [0, 0], [0.006, 0.012], [0.02, 0.021], [0.045, 0.031], [0.08, 0.041], [0.13, 0.048], [0.2, 0.053], [0.3, 0.054],
  [0.4, 0.049], [0.5, 0.04], [0.6, 0.029], [0.69, 0.019], [0.75, 0.014], [0.8, 0.01], [END, 0.003],
], true);
const widest = curve([[0, -0.016], [0.06, -0.008], [0.15, 0], [0.35, 0], [0.55, -0.004], [0.7, 0], [END, 0.003]], true);
/** 側線は、背に沿って高い弧を描き、尾の付け根で真ん中へ下りる */
const lateral = curve([[0, 0.05], [0.2, 0.076], [0.226, 0.082], [0.318, 0.107], [0.384, 0.109], [0.468, 0.097], [0.551, 0.076], [0.634, 0.05], [0.7, 0.02], [0.76, 0.007], [END, 0.004]]);

const PEARL = new Color(0xd9dccb);
const HONEY = new Color(0xd8c98a);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0xcfcaa4;
const TAIL = new Color(TAIL_ROOT);

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  /** 背びれは1枚につながる。2本目の棘が一番高く、後ろは低い帯になって尾の付け根まで続く */
  const spinyAt = (u: number) => lerp(0.318, 0.474, u);
  const spiny = curve([[0, 0.034], [0.143, 0.112], [0.286, 0.108], [0.43, 0.088], [0.57, 0.07], [0.71, 0.057], [0.86, 0.048], [1, 0.044]]);
  const spinyLean = curve([[0, 0.012], [0.143, 0.032], [0.286, 0.042], [0.57, 0.04], [1, 0.03]]);
  const softAt = (u: number) => lerp(0.47, 0.722, u);
  const soft = curve([[0, 0.045], [0.4, 0.043], [0.8, 0.038], [1, 0.024]]);
  const spinalAt = (u: number) => lerp(0.4, 0.735, u);
  const spinal = curve([[0, 0.028], [0.0625, 0.058], [0.125, 0.054], [0.22, 0.046], [0.6, 0.041], [0.88, 0.034], [1, 0.022]]);
  /** 尾びれは深い二股で、先が尖る */
  const tailReach = curve([[0, 0.888], [0.25, 0.905], [0.5, 0.935], [0.75, 0.97], [0.93, 1], [1, 0.992]]);
  const tailSpan = curve([[0, 0], [0.25, 0.032], [0.5, 0.062], [0.75, 0.092], [0.93, 0.115], [1, 0.121]]);
  return [
    {
      kind: FIN.spiny, rays: 8, spines: 8, notch: 0.2, sweep: 0.004, thickness: 0.002, tint: PEARL, side: 0,
      base: (u) => along(spinyAt(u), top(spinyAt(u)) - 0.004), tip: (u) => along(spinyAt(u) + spinyLean(u), top(spinyAt(u)) + spiny(u)),
    },
    {
      kind: FIN.soft, rays: 16, spines: 0, notch: 0, sweep: 0.003, thickness: 0.0016, tint: PEARL, side: 0,
      base: (u) => along(softAt(u), top(softAt(u)) - 0.004), tip: (u) => along(softAt(u) + 0.032, top(softAt(u)) + soft(u)),
    },
    {
      kind: FIN.anal, rays: 17, spines: 3, notch: 0.2, sweep: 0.003, thickness: 0.0016, tint: PEARL, side: 0,
      base: (u) => along(spinalAt(u), bottom(spinalAt(u)) + 0.004), tip: (u) => along(spinalAt(u) + 0.03, bottom(spinalAt(u)) - spinal(u)),
    },
    {
      kind: FIN.tail, rays: 17, spines: 0, notch: 0, sweep: 0, thickness: 0.003, tint: TAIL, side: 0,
      base: (u) => along(0.808 + 0.01 * (1 - (2 * u - 1) ** 2), lerp(0.031, -0.024, u)),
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
  /** 胸びれは体の中ほどの高さから、斜め上の後ろへ伸びる */
  const pectoral = fan(new Vector3(0.36 * side, 0.12, -0.92), new Vector3(0, -1, 0), [-0.22, 0.55],
    curve([[0, 0.13], [0.12, 0.158], [0.3, 0.15], [0.6, 0.106], [1, 0.05]]));
  const pelvic = fan(new Vector3(0.2 * side, -0.5, -0.84), new Vector3(-0.2 * side, 0.4, -1), [-0.16, 0.42],
    curve([[0, 0.062], [0.2, 0.08], [0.5, 0.068], [1, 0.036]]));
  const shoulder = (u: number) => onSkin(0.268 + 0.012 * u, lerp(0.004, -0.032, u), 0.003);
  const hip = (u: number) => onSkin(0.285 + 0.02 * u, bottom(0.295) + lerp(0.013, 0.006, u), 0.003);
  return [
    {
      kind: FIN.pectoral, rays: 15, spines: 0, notch: 0, sweep: 0.003, thickness: 0.0015, tint: HONEY, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 6, spines: 1, notch: 0.1, sweep: 0.004, thickness: 0.0016, tint: PEARL, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
  ];
}

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  // 背と腹の縁を、薄く締める
  round: [1.15, 1.18],
  eye: { s: 0.115, y: 0.027, radius: 0.0365 },
  gill: { s: 0.243, y: 0.014, above: 7, apex: 0.12, reach: 0.18, round: 0.006 },
  gillStep: 0.0022,
  lip: { start: -0.0175, fall: 0.62, end: 0.044 },
  // 関節を唇よりずっと下に置く。回すと下あごが前と下へ同時に送り出され、口が斜め下を向いた筒になって伸びる
  jaw: { open: 0.55, joint: [0.085, -0.12], reach: [0.052, 0.042], veil: 0.95, lift: 0.04, throat: 0.01, flare: 0.024, flesh: 0xa98a80, rim: 0xb9aea2, deep: 0x241512 },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
