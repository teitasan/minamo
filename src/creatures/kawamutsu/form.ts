import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** カワムツの形。オイカワより頭が丸く、体も尾の付け根も太い、丸太のような体つき */

const { lerp } = MathUtils;
const END = 0.838;

const top = curve([
  [0, 0], [0.008, 0.013], [0.022, 0.024], [0.043, 0.036], [0.085, 0.055], [0.15, 0.076], [0.22, 0.09], [0.3, 0.097], [0.38, 0.098],
  [0.46, 0.094], [0.54, 0.084], [0.63, 0.068], [0.72, 0.053], [0.78, 0.046], [0.815, 0.045], [END, 0.045],
], true);
const bottom = curve([
  [0, -0.004], [0.007, -0.02], [0.02, -0.035], [0.043, -0.051], [0.085, -0.071], [0.133, -0.086], [0.21, -0.098], [0.3, -0.105],
  [0.4, -0.105], [0.48, -0.098], [0.58, -0.08], [0.67, -0.058], [0.72, -0.046], [0.78, -0.039], [0.815, -0.04], [END, -0.041],
], true);
const width = curve([
  [0, 0], [0.008, 0.017], [0.025, 0.03], [0.05, 0.04], [0.085, 0.049], [0.14, 0.057], [0.22, 0.064], [0.32, 0.067],
  [0.44, 0.063], [0.55, 0.053], [0.65, 0.04], [0.74, 0.026], [0.8, 0.014], [END, 0.002],
], true);
const widest = curve([[0, -0.004], [0.1, -0.002], [0.3, 0.002], [0.5, 0.004], [END, 0.002]], true);
/** 側線は、えらの後ろから下へたわみ、尾で中ほどへ戻る */
const lateral = curve([[0, 0.02], [0.2, 0.016], [0.26, -0.004], [0.34, -0.034], [0.45, -0.046], [0.58, -0.036], [0.7, -0.016], [0.78, -0.003], [END, 0.002]]);

const YELLOW = new Color(0xc79a38);
const DORSAL = new Color(0x7d6430);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0xc2a648;
const TAIL = new Color(TAIL_ROOT);

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  const dorsalAt = (u: number) => 0.418 + 0.112 * u;
  /** 背びれは、先の丸い扇 */
  const dorsalTip = curve([[0, 0.146], [0.12, 0.183], [0.28, 0.194], [0.55, 0.176], [0.8, 0.146], [1, 0.11]]);
  const dorsalLean = curve([[0, 0.476], [0.12, 0.506], [0.28, 0.532], [0.55, 0.562], [0.8, 0.574], [1, 0.566]]);
  const analAt = (u: number) => 0.578 + 0.135 * u;
  /** 雄の尻びれは、真ん中から後ろの条が長い。雌や若い魚では、描くときに縮める */
  const analLean = curve([[0, 0.64], [0.15, 0.69], [0.32, 0.75], [0.5, 0.803], [0.66, 0.832], [0.82, 0.82], [1, 0.77]]);
  const analTip = curve([[0, -0.124], [0.15, -0.146], [0.32, -0.163], [0.5, -0.171], [0.66, -0.16], [0.82, -0.12], [1, -0.07]]);
  /** 尾びれの二股はオイカワより浅く、先が丸い */
  const tailReach = curve([[0, 0.916], [0.2, 0.93], [0.45, 0.962], [0.7, 0.989], [0.86, 1], [0.94, 0.997], [1, 0.976]]);
  const tailSpan = curve([[0, 0], [0.2, 0.021], [0.45, 0.05], [0.7, 0.077], [0.86, 0.094], [0.94, 0.102], [1, 0.106]]);
  return [
    {
      kind: FIN.soft, rays: 10, spines: 0, notch: 0, sweep: 0.008, thickness: 0.002, tint: DORSAL, side: 0,
      base: (u) => along(dorsalAt(u), top(dorsalAt(u)) - 0.004), tip: (u) => along(dorsalLean(u), dorsalTip(u)),
    },
    {
      kind: FIN.anal, rays: 13, spines: 0, notch: 0, sweep: 0.006, thickness: 0.002, tint: YELLOW, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.004), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.tail, rays: 19, spines: 0, notch: 0, sweep: 0, thickness: 0.003, tint: TAIL, side: 0,
      base: (u) => along(0.81 + 0.012 * (1 - (2 * u - 1) ** 2), lerp(0.043, -0.038, u)),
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
  const pectoral = fan(new Vector3(0.42 * side, -0.2, -0.9), new Vector3(0, -1, 0), [-0.2, 0.38],
    curve([[0, 0.122], [0.12, 0.148], [0.3, 0.15], [0.65, 0.116], [1, 0.062]]));
  const pelvic = fan(new Vector3(0.26 * side, -0.44, -0.86), new Vector3(-0.2 * side, 0.3, -1), [-0.22, 0.46],
    curve([[0, 0.092], [0.18, 0.112], [0.45, 0.106], [1, 0.062]]));
  const shoulder = (u: number) => onSkin(0.226 + 0.008 * u, lerp(-0.06, -0.081, u), 0.003);
  const hip = (u: number) => onSkin(0.412 + 0.02 * u, bottom(0.418) + lerp(0.013, 0.006, u), 0.003);
  return [
    {
      kind: FIN.pectoral, rays: 14, spines: 0, notch: 0, sweep: 0.003, thickness: 0.0015, tint: YELLOW, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 9, spines: 0, notch: 0, sweep: 0.004, thickness: 0.0015, tint: YELLOW, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
  ];
}

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  round: [0.96, 0.92],
  eye: { s: 0.081, y: 0.011, radius: 0.0245 },
  gill: { s: 0.222, y: -0.006, above: 8, apex: 0.112, reach: 0.116, round: 0.005 },
  gillStep: 0.0024,
  /** 口は大きく、目の前の縁の下まで、への字に裂ける */
  lip: { start: -0.004, fall: 0.46, end: 0.066 },
  // オイカワより口が大きく、小魚やエビもくわえる
  jaw: { open: 0.64, joint: [0.092, -0.047], reach: [0.014, 0.004], veil: 0.68, lift: 0.14, throat: 0.011, flare: 0.024, flesh: 0xc08c7c, rim: 0xd8c9a8, deep: 0x1b0c0a },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
