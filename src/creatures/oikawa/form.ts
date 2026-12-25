import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** オイカワの形。写真から測った割合で、体高は体長の約2割 */

const { lerp } = MathUtils;
const END = 0.835;

const top = curve([
  [0, -0.002], [0.01, 0.012], [0.025, 0.024], [0.043, 0.036], [0.088, 0.056], [0.16, 0.078], [0.24, 0.091], [0.313, 0.096], [0.398, 0.095],
  [0.49, 0.086], [0.546, 0.077], [0.627, 0.063], [0.717, 0.05], [0.785, 0.042], [0.815, 0.042], [END, 0.041],
], true);
const bottom = curve([
  [0, -0.004], [0.007, -0.019], [0.02, -0.034], [0.043, -0.049], [0.088, -0.068], [0.133, -0.082], [0.223, -0.096], [0.313, -0.1],
  [0.4, -0.099], [0.456, -0.093], [0.58, -0.07], [0.672, -0.047], [0.717, -0.038], [0.785, -0.034], [0.815, -0.037], [END, -0.037],
], true);
const width = curve([
  [0, 0], [0.01, 0.013], [0.03, 0.024], [0.06, 0.034], [0.1, 0.042], [0.16, 0.05], [0.24, 0.056], [0.33, 0.057],
  [0.45, 0.053], [0.55, 0.044], [0.65, 0.032], [0.74, 0.02], [0.8, 0.011], [END, 0.002],
], true);
const widest = curve([[0, -0.003], [0.1, 0], [0.3, 0.004], [0.5, 0.004], [END, 0.002]], true);
/** 側線は、えらの後ろから腹の近くまで大きく下がる */
const lateral = curve([[0, 0.02], [0.2, 0.018], [0.26, 0], [0.34, -0.032], [0.45, -0.045], [0.58, -0.034], [0.7, -0.014], [0.78, -0.002], [END, 0.002]]);

const PALE = new Color(0xc9ccb8);
const DORSAL = new Color(0x8f937a);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0xb7b493;
const TAIL = new Color(TAIL_ROOT);

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  const dorsalAt = (u: number) => 0.396 + 0.134 * u;
  const dorsalTip = curve([[0, 0.138], [0.12, 0.17], [0.25, 0.174], [0.6, 0.136], [1, 0.094]]);
  const dorsalLean = curve([[0, 0.488], [0.12, 0.518], [0.25, 0.53], [0.6, 0.545], [1, 0.553]]);
  const analAt = (u: number) => 0.545 + 0.18 * u;
  /** 雄の尻びれは、尾の付け根に届くほど長い。雌や若い魚では、描くときに縮める */
  const analLean = curve([[0, 0.64], [0.15, 0.74], [0.3, 0.845], [0.45, 0.858], [0.6, 0.825], [0.8, 0.798], [1, 0.775]]);
  const analTip = curve([[0, -0.142], [0.15, -0.172], [0.3, -0.19], [0.45, -0.178], [0.6, -0.146], [0.8, -0.105], [1, -0.07]]);
  /** 尾びれは、上下の先が尖った深い二股 */
  const tailReach = curve([[0, 0.9], [0.25, 0.916], [0.5, 0.944], [0.75, 0.978], [0.92, 1], [1, 0.984]]);
  const tailSpan = curve([[0, 0], [0.25, 0.02], [0.5, 0.043], [0.75, 0.067], [0.92, 0.085], [1, 0.089]]);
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
      base: (u) => along(0.808 + 0.012 * (1 - (2 * u - 1) ** 2), lerp(0.04, -0.035, u)),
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
  const pectoral = fan(new Vector3(0.42 * side, -0.16, -0.9), new Vector3(0, -1, 0), [-0.2, 0.34],
    curve([[0, 0.12], [0.12, 0.146], [0.3, 0.148], [0.65, 0.112], [1, 0.058]]));
  const pelvic = fan(new Vector3(0.24 * side, -0.42, -0.88), new Vector3(-0.2 * side, 0.3, -1), [-0.2, 0.46],
    curve([[0, 0.088], [0.18, 0.108], [0.45, 0.1], [1, 0.056]]));
  const shoulder = (u: number) => onSkin(0.24 + 0.008 * u, lerp(-0.056, -0.076, u), 0.003);
  const hip = (u: number) => onSkin(0.405 + 0.018 * u, bottom(0.41) + lerp(0.012, 0.006, u), 0.003);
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
  round: [1, 0.95],
  eye: { s: 0.09, y: 0.009, radius: 0.0265 },
  gill: { s: 0.234, y: -0.004, above: 8, apex: 0.12, reach: 0.112, round: 0.005 },
  gillStep: 0.0022,
  lip: { start: -0.006, fall: 0.44, end: 0.054 },
  // 小さな口の上あごが、斜め下へ突き出す
  jaw: { open: 0.6, joint: [0.082, -0.042], reach: [0.012, 0.004], veil: 0.72, lift: 0.13, throat: 0.009, flare: 0.02, flesh: 0xc99a8c, rim: 0xd9d2c0, deep: 0x1c0d0b },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
