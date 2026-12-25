import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** メダカの形。写真から測った割合で、体高は体長の約0.18。背は平らで、腹だけが丸い */

const { lerp } = MathUtils;
const END = 0.825;

/** 上あごの先は、下あごの先より少し後ろで、小さなこぶになる */
const top = curve([
  [0, 0.015], [0.003, 0.0175], [0.007, 0.026], [0.012, 0.0292], [0.02, 0.0305], [0.05, 0.04], [0.1, 0.0515], [0.15, 0.0595], [0.2, 0.065], [0.3, 0.0725],
  [0.4, 0.0755], [0.5, 0.075], [0.6, 0.0705], [0.645, 0.0645], [0.7, 0.0525], [0.75, 0.0445], [0.79, 0.042], [END, 0.044],
], true);
const bottom = curve([
  [0, 0.007], [0.004, -0.003], [0.02, -0.018], [0.05, -0.0395], [0.1, -0.0635], [0.15, -0.0785], [0.2, -0.0885], [0.3, -0.1005],
  [0.39, -0.1035], [0.45, -0.098], [0.5, -0.084], [0.6, -0.062], [0.7, -0.0435], [0.75, -0.037], [0.79, -0.0355], [END, -0.038],
], true);
/** 上から見ると、口先は四角く幅が広い。肩で一番太く、尾へまっすぐ細る */
const width = curve([
  [0, 0], [0.003, 0.02], [0.01, 0.032], [0.03, 0.045], [0.06, 0.0515], [0.1, 0.057], [0.13, 0.0645], [0.165, 0.0715], [0.22, 0.0745], [0.32, 0.071],
  [0.45, 0.058], [0.55, 0.046], [0.65, 0.034], [0.74, 0.0215], [0.795, 0.012], [END, 0.002],
], true);
/** 口先は平たいシャベルの形で、口の線（lip）の所が一番広い */
const widest = curve([[0, 0.0135], [0.003, 0.0123], [0.03, 0.0015], [0.1, -0.001], [0.3, -0.012], [0.45, -0.006], [0.6, 0.004], [END, 0.003]], true);
/** メダカに側線はない。うろこの並びの基準にする、体の中ほどの黒い線 */
export const MIDLINE = 0.006;
const lateral = curve([[0, 0.016], [0.1, 0.012], [0.3, MIDLINE], [END, MIDLINE]]);

const PALE = new Color(0xc6c3a6);
const DORSAL = new Color(0x8d8358);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0xc4bb92;
const TAIL = new Color(TAIL_ROOT);
/** 尻びれの始まりと終わり。付け根に沿う黒い線を描くのにも使う */
export const ANAL = [0.478, 0.703] as const;

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  /** 背びれは体のずっと後ろで、尻びれの終わりの真上 */
  const dorsalAt = (u: number) => 0.637 + 0.066 * u;
  const dorsalLean = curve([[0, 0.722], [0.2, 0.748], [0.4, 0.757], [0.7, 0.76], [1, 0.764]]);
  const dorsalTip = curve([[0, 0.152], [0.2, 0.168], [0.4, 0.157], [0.7, 0.122], [1, 0.086]]);
  const analAt = (u: number) => lerp(...ANAL, u);
  /** 雄の尻びれは、後ろの条まで長い平行四辺形。雌では、描くときに後ろほど縮めて三角にする */
  const analLean = curve([[0, 0.51], [0.08, 0.534], [0.3, 0.6], [0.6, 0.685], [0.85, 0.752], [1, 0.783]]);
  const analTip = curve([[0, -0.148], [0.08, -0.17], [0.3, -0.172], [0.6, -0.15], [0.85, -0.126], [1, -0.108]]);
  /** 尾びれは、後ろの縁がほぼまっすぐな扇 */
  const tailReach = curve([[0, 0.98], [0.5, 0.986], [0.85, 1], [1, 0.99]]);
  const tailSpan = curve([[0, 0], [0.5, 0.05], [0.85, 0.084], [1, 0.095]]);
  return [
    {
      kind: FIN.soft, rays: 6, spines: 0, notch: 0, sweep: 0.005, thickness: 0.002, tint: DORSAL, side: 0,
      base: (u) => along(dorsalAt(u), top(dorsalAt(u)) - 0.004), tip: (u) => along(dorsalLean(u), dorsalTip(u)),
    },
    {
      kind: FIN.anal, rays: 18, spines: 0, notch: 0, sweep: 0.005, thickness: 0.002, tint: PALE, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.004), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.tail, rays: 13, spines: 0, notch: 0, sweep: 0, thickness: 0.003, tint: TAIL, side: 0,
      base: (u) => along(0.798 + 0.012 * (1 - (2 * u - 1) ** 2), lerp(0.0415, -0.036, u)),
      tip: (u) => {
        const p = 1 - 2 * u;
        return along(tailReach(Math.abs(p)), Math.sign(p) * tailSpan(Math.abs(p)) + 0.004);
      },
    },
  ];
}

function pairedFins(surface: Surface, side: number): FinPlan[] {
  const onSkin = (s: number, y: number, sink: number) => {
    const at = surface.at(s, surface.angleAt(s, y));
    return at.setX((at.x - sink) * side);
  };
  /** 胸びれは体の高い所に付き、後ろの上へ伸びる */
  const pectoral = fan(new Vector3(0.46 * side, 0.16, -0.87), new Vector3(0, -1, 0), [-0.26, 0.42],
    curve([[0, 0.118], [0.15, 0.138], [0.35, 0.136], [0.7, 0.1], [1, 0.062]]));
  const pelvic = fan(new Vector3(0.24 * side, -0.4, -0.88), new Vector3(-0.2 * side, 0.3, -1), [-0.2, 0.46],
    curve([[0, 0.054], [0.25, 0.066], [0.55, 0.06], [1, 0.036]]));
  const shoulder = (u: number) => onSkin(0.238 + 0.006 * u, lerp(0.014, -0.016, u), 0.003);
  const hip = (u: number) => onSkin(0.374 + 0.014 * u, bottom(0.38) + lerp(0.012, 0.006, u), 0.003);
  return [
    {
      kind: FIN.pectoral, rays: 10, spines: 0, notch: 0, sweep: 0.003, thickness: 0.0015, tint: PALE, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 6, spines: 0, notch: 0, sweep: 0.003, thickness: 0.0015, tint: PALE, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
  ];
}

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  // 背は平たく、腹は丸い
  round: [0.86, 0.95],
  eye: { s: 0.09, y: 0.006, radius: 0.0345 },
  gill: { s: 0.196, y: -0.012, above: 9, apex: 0.115, reach: 0.115, round: 0.005 },
  gillStep: 0.002,
  // 口は上向きで、下あごの先が上あごより前へ出る
  lip: { start: 0.0135, fall: 0.4, end: 0.03 },
  jaw: { open: 0.5, joint: [0.066, -0.015], reach: [0.008, 0], veil: 0.76, lift: 0.1, throat: 0.007, flare: 0.018, flesh: 0xd2a694, rim: 0xd8cfb4, deep: 0x1c0f0c },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
